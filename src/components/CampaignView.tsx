import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Flag,
  Lock,
  Map,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CampaignDimension, isMultiSelectQuestion } from '../types/campaign';
import { synthesizeExpedition } from '../data/dimensions';
import { CampaignMapScene } from '../three/CampaignMapScene';
import { CampaignSoundscape } from '../utils/soundscape';
import { loadCampaignProgress, saveCampaignProgress } from '../utils/storage';
import { CompoundingPanel } from './CompoundingPanel';
import { DimensionIcon } from './DimensionIcon';

interface CampaignViewProps {
  dimension: CampaignDimension;
  onBack: () => void;
}

const DEFAULT_TIMER_SECONDS = 300;

export const CampaignView: React.FC<CampaignViewProps> = ({
  dimension,
  onBack,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CampaignMapScene | null>(null);
  const soundRef = useRef<CampaignSoundscape | null>(null);

  const initial = useMemo(() => loadCampaignProgress(dimension), [dimension]);
  const totalQuestions = dimension.questions.length;
  const initialAnsweredCount = dimension.questions.filter(
    (q) => (initial.answers[q.id]?.length ?? 0) > 0
  ).length;

  const [answers, setAnswers] = useState<Record<string, string[]>>(initial.answers);
  const [activeIndex, setActiveIndex] = useState<number>(
    Math.min(initial.activeIndex, totalQuestions - 1)
  );
  const [highestUnlocked, setHighestUnlocked] = useState<number>(
    Math.min(totalQuestions + 1, initialAnsweredCount + 1)
  );
  const [pledged, setPledged] = useState<boolean>(initial.pledged);
  const [showBlueprint, setShowBlueprint] = useState<boolean>(
    initialAnsweredCount >= totalQuestions
  );
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [liveStatus, setLiveStatus] = useState<string>('');

  // Draft selections for multi-select questions so toggling checkboxes never prematurely
  // triggers summit reveal or re-locks territories before the user clicks Continue
  const activeQuestion = dimension.questions[activeIndex];
  const isMulti = activeQuestion ? isMultiSelectQuestion(activeQuestion) : false;
  const [draftSelections, setDraftSelections] = useState<string[]>(
    activeQuestion ? (initial.answers[activeQuestion.id] ?? []) : []
  );

  useEffect(() => {
    if (!activeQuestion) return;
    setDraftSelections(answers[activeQuestion.id] ?? []);
  }, [activeQuestion, answers]);

  // Lifted wall-clock 5-minute timer (survives drawer close & tab switching, StrictMode-safe)
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(DEFAULT_TIMER_SECONDS);
  const [timerEndMs, setTimerEndMs] = useState<number | null>(null);
  const timerRunning = timerEndMs !== null;

  useEffect(() => {
    if (timerEndMs === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((timerEndMs - Date.now()) / 1000));
      setTimerSecondsLeft(remaining);
      if (remaining === 0) {
        setTimerEndMs(null);
        setPledged(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [timerEndMs]);

  const handleToggleTimer = useCallback(() => {
    if (timerEndMs !== null) {
      const remaining = Math.max(0, Math.ceil((timerEndMs - Date.now()) / 1000));
      setTimerSecondsLeft(remaining);
      setTimerEndMs(null);
    } else {
      const base = timerSecondsLeft > 0 ? timerSecondsLeft : DEFAULT_TIMER_SECONDS;
      setTimerSecondsLeft(base);
      setTimerEndMs(Date.now() + base * 1000);
    }
  }, [timerEndMs, timerSecondsLeft]);

  const handleCompleteDay1 = useCallback(() => {
    setTimerEndMs(null);
    setPledged(true);
  }, []);

  const handleUndoDay1 = useCallback(() => {
    setTimerEndMs(null);
    setPledged(false);
    setTimerSecondsLeft(DEFAULT_TIMER_SECONDS);
  }, []);

  // Optional synthesized Web Audio ambience (muted by default)
  useEffect(() => {
    const scape = new CampaignSoundscape(dimension.id);
    soundRef.current = scape;
    return () => {
      scape.stop();
      soundRef.current = null;
      setSoundOn(false);
    };
  }, [dimension.id]);

  const answeredCount = dimension.questions.filter(
    (q) => (answers[q.id]?.length ?? 0) > 0
  ).length;
  const allCompleted = answeredCount >= totalQuestions;
  const unlockedCount = Math.max(
    highestUnlocked,
    Math.min(totalQuestions + 1, answeredCount + 1)
  );

  const blueprint = useMemo(
    () => synthesizeExpedition(dimension, answers),
    [dimension, answers]
  );

  useEffect(() => {
    saveCampaignProgress(dimension.id, { answers, activeIndex, pledged });
  }, [dimension.id, answers, activeIndex, pledged]);

  // Mount Three.js 3D Campaign Map with graceful fallback if WebGL is unavailable
  useEffect(() => {
    if (!hostRef.current) return;
    try {
      const scene = new CampaignMapScene(hostRef.current, dimension, {
        onNodeClick: (nodeIdx) => {
          if (nodeIdx >= dimension.questions.length) {
            setShowBlueprint(true);
          } else {
            setShowBlueprint(false);
            setHudCollapsed(false);
            setActiveIndex(nodeIdx);
          }
        },
      });
      sceneRef.current = scene;
      setWebglUnavailable(false);
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [dimension]);

  useEffect(() => {
    sceneRef.current?.setProgress(unlockedCount, activeIndex, allCompleted);
  }, [unlockedCount, activeIndex, allCompleted]);

  const activeSelectedIds = isMulti
    ? draftSelections
    : activeQuestion
    ? (answers[activeQuestion.id] ?? [])
    : [];
  const { theme } = dimension;

  const commitAndAdvance = (nextAnswers: Record<string, string[]>, wasAlreadyComplete: boolean) => {
    setAnswers(nextAnswers);
    const nextAnsweredCount = dimension.questions.filter(
      (q) => (nextAnswers[q.id]?.length ?? 0) > 0
    ).length;
    setHighestUnlocked((prev) =>
      Math.max(prev, Math.min(totalQuestions + 1, nextAnsweredCount + 1))
    );
    const nowComplete = nextAnsweredCount >= totalQuestions;

    if (!wasAlreadyComplete && nowComplete) {
      setShowBlueprint(true);
      soundRef.current?.playUnlockChime(true);
      setLiveStatus(`Fog of war cleared. ${dimension.summitName} blueprint unlocked.`);
    } else if (!nowComplete) {
      soundRef.current?.playUnlockChime(false);
      // Advance forward to the next unanswered territory (or next index if editing)
      const nextAfterCurrent = dimension.questions.findIndex(
        (q, i) => i > activeIndex && (nextAnswers[q.id]?.length ?? 0) === 0
      );
      const firstUnanswered = dimension.questions.findIndex(
        (q) => (nextAnswers[q.id]?.length ?? 0) === 0
      );
      const nextIdx =
        nextAfterCurrent !== -1
          ? nextAfterCurrent
          : firstUnanswered !== -1
          ? firstUnanswered
          : Math.min(activeIndex + 1, totalQuestions - 1);
      setActiveIndex(nextIdx);
      const nextTerr = dimension.questions[nextIdx]?.territoryName;
      if (nextTerr) {
        setLiveStatus(
          `Unlocked ${nextTerr}. Fog cleared ${Math.round((nextAnsweredCount / totalQuestions) * 100)}%.`
        );
      }
    } else if (activeIndex < totalQuestions - 1) {
      const nextIdx = activeIndex + 1;
      setActiveIndex(nextIdx);
      setLiveStatus(`Updated ${activeQuestion?.territoryName}. Moved to ${dimension.questions[nextIdx]?.territoryName}.`);
    } else {
      setShowBlueprint(true);
      setLiveStatus(`Updated ${activeQuestion?.territoryName}. Blueprint ready.`);
    }
  };

  const handleSelectOption = (questionId: string, optionId: string) => {
    if (isMulti) {
      setDraftSelections((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]
      );
      return;
    }

    const nextAnswers = { ...answers, [questionId]: [optionId] };
    commitAndAdvance(nextAnswers, allCompleted);
  };

  const handleContinueMulti = () => {
    if (!activeQuestion || draftSelections.length === 0) return;
    const nextAnswers = { ...answers, [activeQuestion.id]: draftSelections };
    commitAndAdvance(nextAnswers, allCompleted);
  };

  const handleAdjustAnswers = () => {
    setShowBlueprint(false);
    setHudCollapsed(false);
    setActiveIndex(0);
  };

  const handleReset = () => {
    setAnswers({});
    setDraftSelections([]);
    setHighestUnlocked(1);
    setPledged(false);
    setTimerEndMs(null);
    setTimerSecondsLeft(DEFAULT_TIMER_SECONDS);
    setActiveIndex(0);
    setShowBlueprint(false);
    setHudCollapsed(false);
    setLiveStatus('Campaign progress reset.');
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!sceneRef.current) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      sceneRef.current.nudgeOrbit(-0.18, 0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      sceneRef.current.nudgeOrbit(0.18, 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      sceneRef.current.nudgeOrbit(0, 0.1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      sceneRef.current.nudgeOrbit(0, -0.1);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      sceneRef.current.nudgeOrbit(0, 0, -2.5);
    } else if (e.key === '-') {
      e.preventDefault();
      sceneRef.current.nudgeOrbit(0, 0, 2.5);
    }
  };

  const fogPercent = Math.round((answeredCount / totalQuestions) * 100);

  return (
    <div
      className="campaign-shell"
      style={
        {
          background: theme.bgDeep,
          '--theme-accent': theme.accent,
        } as React.CSSProperties
      }
    >
      <div className="sr-only" aria-live="polite">
        {liveStatus}
      </div>

      {/* 3D Three.js Campaign Map (or graceful 2D atmospheric fallback when WebGL is unavailable) */}
      <div
        ref={hostRef}
        className="campaign-canvas-host"
        tabIndex={0}
        role="region"
        aria-label={`Interactive 3D campaign map for ${dimension.title}. Use arrow keys to orbit and plus or minus to zoom.`}
        onKeyDown={handleCanvasKeyDown}
        style={
          webglUnavailable
            ? {
                background: `radial-gradient(circle at 60% 35%, ${theme.terrainHigh}55 0%, ${theme.bgDeep} 72%)`,
              }
            : undefined
        }
      />

      {/* Top Campaign Bar */}
      <header className="campaign-topbar no-print">
        <div className="topbar-group">
          <button
            type="button"
            onClick={onBack}
            className="glass-pill"
            style={{ background: theme.cardBg }}
          >
            <ArrowLeft size={16} />
            <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>All 8 Dimensions</span>
          </button>

          <div
            className="glass-pill"
            style={{
              background: theme.cardBg,
              borderColor: `${theme.accent}44`,
            }}
          >
            <span style={{ color: theme.accent, display: 'flex' }} aria-hidden="true">
              <DimensionIcon name={dimension.icon} size={17} />
            </span>
            <div>
              <div
                style={{
                  fontSize: 10,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: theme.accent,
                  fontWeight: 700,
                }}
              >
                {theme.brandTag}
              </div>
              <div
                style={{
                  fontFamily: theme.displayFont,
                  fontSize: '1rem',
                  fontWeight: 600,
                  color: '#fbf8f1',
                }}
              >
                {theme.mapName}
              </div>
            </div>
          </div>
        </div>

        <div className="topbar-group">
          <button
            type="button"
            onClick={() => setSoundOn(soundRef.current?.toggle() ?? false)}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Mute ambient soundscape' : 'Enable ambient soundscape'}
            title={soundOn ? 'Mute ambience' : 'Play subtle map ambience'}
            className="glass-pill"
            style={{
              background: theme.cardBg,
              borderColor: soundOn ? `${theme.accent}66` : undefined,
            }}
          >
            {soundOn ? (
              <Volume2 size={15} color={theme.accent} />
            ) : (
              <VolumeX size={15} color="rgba(255,255,255,0.68)" />
            )}
          </button>

          <div className="glass-pill" style={{ background: theme.cardBg }}>
            <Compass size={15} color={theme.accentSecondary} />
            <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.88)' }}>
              Fog Cleared: <strong style={{ color: theme.accent }}>{fogPercent}%</strong>
            </span>
          </div>

          {allCompleted && !showBlueprint && (
            <button
              type="button"
              onClick={() => setShowBlueprint(true)}
              className="glass-pill"
              style={{
                background: theme.accent,
                color: '#090d14',
                fontWeight: 700,
                fontSize: '0.82rem',
              }}
            >
              <Sparkles size={15} /> Open Blueprint
            </button>
          )}
        </div>
      </header>

      {/* Active Question Territory HUD */}
      {!showBlueprint && activeQuestion && (
        <section
          className={`campaign-hud-card animate-fade-up no-print ${
            hudCollapsed ? 'collapsed' : ''
          }`}
          key={activeQuestion.id}
          style={{
            background: theme.cardBg,
            borderColor: `${theme.accent}4d`,
          }}
        >
          {/* Compact mobile horizontal territory stepper */}
          <div className="mobile-territory-bar" role="tablist" aria-label="Territories">
            {dimension.questions.map((q, idx) => {
              const isCompleted = (answers[q.id]?.length ?? 0) > 0;
              const isLocked = idx >= unlockedCount;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  disabled={isLocked}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => {
                    setActiveIndex(idx);
                    setHudCollapsed(false);
                  }}
                  className={`mobile-step-dot ${
                    isActive ? 'active' : isCompleted ? 'completed' : isLocked ? 'locked' : ''
                  }`}
                >
                  {isLocked ? <Lock size={10} /> : isCompleted ? <Check size={11} /> : idx + 1}
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: hudCollapsed ? 0 : 8,
            }}
          >
            <span
              style={{
                fontSize: 11,
                letterSpacing: '0.13em',
                textTransform: 'uppercase',
                color: theme.accent,
                fontWeight: 700,
              }}
            >
              TERRITORY {activeIndex + 1} OF {totalQuestions} · {activeQuestion.territoryName}
            </span>

            <button
              type="button"
              className="hud-collapse-btn"
              onClick={() => setHudCollapsed((v) => !v)}
              aria-expanded={!hudCollapsed}
              aria-label={hudCollapsed ? 'Expand question card' : 'Minimize question card'}
            >
              {hudCollapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          </div>

          {!hudCollapsed && (
            <>
              <h2
                style={{
                  fontFamily: theme.displayFont,
                  fontSize: '1.36rem',
                  lineHeight: 1.24,
                  color: '#fffdf8',
                  marginBottom: 6,
                }}
              >
                {activeQuestion.question}
              </h2>

              <p
                style={{
                  fontSize: '0.82rem',
                  lineHeight: 1.48,
                  color: 'rgba(235, 230, 220, 0.8)',
                  marginBottom: 14,
                }}
              >
                {activeQuestion.whyItMatters}
              </p>

              <div
                role={isMulti ? 'group' : 'radiogroup'}
                aria-label={activeQuestion.question}
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                {isMulti && (
                  <div
                    style={{
                      fontSize: 11,
                      color: theme.accentSecondary,
                      letterSpacing: '0.06em',
                      marginBottom: 2,
                      fontWeight: 600,
                    }}
                  >
                    Select one or more that fit you
                  </div>
                )}

                {activeQuestion.options.map((opt) => {
                  const isSelected = activeSelectedIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role={isMulti ? 'checkbox' : 'radio'}
                      aria-checked={isSelected}
                      className={`option-btn ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectOption(activeQuestion.id, opt.id)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            color: '#fbf8f1',
                          }}
                        >
                          {opt.label}
                        </span>
                        {isMulti && (
                          <span
                            aria-hidden="true"
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 5,
                              border: `1.5px solid ${isSelected ? theme.accent : 'rgba(255,255,255,0.28)'}`,
                              background: isSelected ? theme.accent : 'transparent',
                              color: '#090d14',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {isSelected && <Check size={12} strokeWidth={3} />}
                          </span>
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: '0.77rem',
                          color: 'rgba(225, 222, 214, 0.78)',
                          lineHeight: 1.38,
                        }}
                      >
                        {opt.sublabel}
                      </span>
                    </button>
                  );
                })}

                {isMulti && (
                  <button
                    type="button"
                    disabled={activeSelectedIds.length === 0}
                    onClick={handleContinueMulti}
                    style={{
                      marginTop: 6,
                      width: '100%',
                      padding: '11px 14px',
                      borderRadius: 11,
                      background:
                        activeSelectedIds.length > 0 ? theme.accent : 'rgba(255,255,255,0.08)',
                      color: activeSelectedIds.length > 0 ? '#090d14' : 'rgba(255,255,255,0.42)',
                      fontWeight: 700,
                      fontSize: '0.86rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                      cursor: activeSelectedIds.length > 0 ? 'pointer' : 'not-allowed',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <span>
                      {activeIndex === totalQuestions - 1
                        ? 'Reveal Expedition Blueprint'
                        : 'Continue to Next Territory'}
                    </span>
                    <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* Desktop Territory Campaign Tracker Strip */}
      {!showBlueprint && (
        <nav className="territory-strip no-print" aria-label="Campaign territories">
          {dimension.questions.map((q, idx) => {
            const isCompleted = (answers[q.id]?.length ?? 0) > 0;
            const isLocked = idx >= unlockedCount;
            const isActive = idx === activeIndex;
            return (
              <button
                key={q.id}
                type="button"
                disabled={isLocked}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => setActiveIndex(idx)}
                className={`territory-chip ${
                  isLocked ? 'locked' : isActive ? 'active' : isCompleted ? 'completed' : ''
                }`}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: isCompleted
                      ? theme.accent
                      : isActive
                      ? `${theme.accent}33`
                      : 'rgba(255,255,255,0.08)',
                    color: isCompleted ? '#090d14' : '#f8fafc',
                    flexShrink: 0,
                  }}
                >
                  {isLocked ? (
                    <Lock size={11} />
                  ) : isCompleted ? (
                    <Check size={12} />
                  ) : (
                    <Map size={11} />
                  )}
                </span>
                <span
                  style={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    color: isLocked ? 'rgba(255,255,255,0.68)' : '#f8fafc',
                  }}
                >
                  {isLocked ? 'Shrouded Territory' : q.territoryName}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            disabled={!allCompleted}
            onClick={() => setShowBlueprint(true)}
            className={`territory-chip ${!allCompleted ? 'locked' : 'active'}`}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: allCompleted
                  ? theme.accentSecondary
                  : 'rgba(255,255,255,0.08)',
                color: allCompleted ? '#090d14' : '#f8fafc',
                flexShrink: 0,
              }}
            >
              <Flag size={11} />
            </span>
            <span
              style={{
                color: allCompleted ? theme.accentSecondary : 'rgba(255,255,255,0.68)',
              }}
            >
              {allCompleted ? dimension.summitName : 'Goal Summit (Locked)'}
            </span>
          </button>
        </nav>
      )}

      {/* Final Illuminated Compounding Blueprint Drawer */}
      {showBlueprint && (
        <CompoundingPanel
          blueprint={blueprint}
          pledged={pledged}
          timerSecondsLeft={timerSecondsLeft}
          timerRunning={timerRunning}
          onToggleTimer={handleToggleTimer}
          onCompleteDay1={handleCompleteDay1}
          onUndoDay1={handleUndoDay1}
          onClose={() => setShowBlueprint(false)}
          onAdjustAnswers={handleAdjustAnswers}
          onResetProgress={handleReset}
          onExploreOthers={onBack}
        />
      )}
    </div>
  );
};
