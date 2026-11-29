import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  PencilLine,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { ExpeditionBlueprint } from '../types/campaign';

interface CompoundingPanelProps {
  blueprint: ExpeditionBlueprint;
  pledged: boolean;
  onTogglePledge: () => void;
  onClose: () => void;
  onAdjustAnswers: () => void;
  onResetProgress: () => void;
  onExploreOthers: () => void;
}

function buildMarkdownSummary(bp: ExpeditionBlueprint): string {
  const lines = [
    `# BraveMap Blueprint — ${bp.dimension.title}`,
    `**Summit:** ${bp.dimension.summitName} (${bp.dimension.theme.mapName})`,
    '',
    `## Do This Right Now (${bp.rightNowDuration})`,
    bp.rightNowAction,
    '',
    `## Daily Anchor (${bp.dailyMinutes} min / day)`,
    bp.singleDayHabit,
    '',
    `## Bravery Reframe`,
    `> ${bp.courageInsight}`,
    '',
    `## Compounding Horizon`,
    `- Expected unstructured timeline: ${bp.expectedMonths} months`,
    `- Compounded daily-step timeline: ~${bp.acceleratedMonths} months (~${bp.monthsSaved} months faster)`,
    '',
    `## Campaign Milestones`,
    ...bp.milestones.map((m) => `- **${m.horizon}** (${m.territory}): ${m.detail}`),
  ];
  return lines.join('\n');
}

function downloadDailyHabitIcs(bp: ExpeditionBlueprint) {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  const end = new Date(start.getTime() + bp.dailyMinutes * 60000);
  const fmt = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

  const esc = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/[,;]/g, '\\$&');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BraveMap//Daily Anchor//EN',
    'BEGIN:VEVENT',
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    'RRULE:FREQ=DAILY;COUNT=30',
    `SUMMARY:BraveMap: ${esc(bp.dimension.title)} (${bp.dailyMinutes}m)`,
    `DESCRIPTION:${esc(bp.singleDayHabit)} — First step: ${esc(bp.rightNowAction)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bravemap-${bp.dimension.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const CompoundingPanel: React.FC<CompoundingPanelProps> = ({
  blueprint,
  pledged,
  onTogglePledge,
  onClose,
  onAdjustAnswers,
  onResetProgress,
  onExploreOthers,
}) => {
  const { dimension } = blueprint;
  const { theme } = dimension;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownSummary(blueprint));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  // SVG Compounding Chart geometry
  const W = 440;
  const H = 185;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxY = 145;

  const pts = blueprint.curveData;
  const toX = (idx: number) =>
    padL + (idx / Math.max(1, pts.length - 1)) * innerW;
  const toY = (val: number) =>
    padT + innerH - (Math.min(maxY, val) / maxY) * innerH;

  const compPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.compoundedValue).toFixed(1)}`)
    .join(' ');
  const compArea = `${compPath} L ${toX(pts.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const linearPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.unstructuredValue).toFixed(1)}`)
    .join(' ');

  const goalY = toY(100);

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="blueprint-title"
      className="blueprint-drawer animate-fade-up"
      style={{
        background: theme.cardBg,
        borderColor: `${theme.accent}55`,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: theme.accent,
              fontWeight: 600,
              marginBottom: 4,
            }}
          >
            FOG OF WAR CLEARED · EXPEDITION BLUEPRINT
          </div>
          <h2
            id="blueprint-title"
            style={{
              fontFamily: theme.displayFont,
              fontSize: '1.65rem',
              lineHeight: 1.15,
              color: '#fbf8f1',
            }}
          >
            {dimension.summitName}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close blueprint and inspect 3D map"
          title="Inspect 3D Map (Esc)"
          style={{
            padding: 8,
            borderRadius: 10,
            background: 'rgba(255,255,255,0.09)',
            color: '#f4f1ea',
          }}
        >
          <X size={17} />
        </button>
      </div>

      {/* RIGHT NOW BRAVE MICRO-STEP */}
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          background: `linear-gradient(135deg, ${theme.accent}22, rgba(255,255,255,0.04))`,
          border: `1px solid ${theme.accent}66`,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              fontWeight: 700,
              color: theme.accentSecondary,
            }}
          >
            <Flame size={14} /> DO THIS RIGHT NOW ({blueprint.rightNowDuration})
          </span>
        </div>
        <p
          style={{
            fontSize: '0.96rem',
            lineHeight: 1.5,
            color: '#fffdf8',
            fontWeight: 500,
            marginBottom: 12,
          }}
        >
          {blueprint.rightNowAction}
        </p>

        <button
          type="button"
          aria-pressed={pledged}
          onClick={onTogglePledge}
          style={{
            width: '100%',
            padding: '10px 14px',
            borderRadius: 10,
            background: pledged ? '#10b981' : theme.accent,
            color: '#090d14',
            fontWeight: 700,
            fontSize: '0.84rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            transition: 'all 0.2s ease',
          }}
        >
          <CheckCircle2 size={16} />
          {pledged
            ? 'Brave First Step Committed — Saved'
            : 'Commit to Taking This Step Today'}
        </button>
      </div>

      {/* SINGLE DAY HABIT & COURAGE REFRAME */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr',
          gap: 10,
          marginBottom: 16,
        }}
      >
        <div
          style={{
            padding: 13,
            borderRadius: 12,
            background: 'rgba(255,255,255,0.045)',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: theme.accent,
              fontWeight: 600,
              marginBottom: 5,
            }}
          >
            <Clock size={13} /> YOUR SINGLE-DAY ANCHOR ({blueprint.dailyMinutes} MIN / DAY)
          </div>
          <p style={{ fontSize: '0.87rem', lineHeight: 1.48, color: '#ebe7de' }}>
            {blueprint.singleDayHabit}
          </p>
        </div>

        <div
          style={{
            padding: 13,
            borderRadius: 12,
            background: 'rgba(255,255,255,0.035)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: theme.accentSecondary,
              fontWeight: 600,
              marginBottom: 5,
            }}
          >
            <Sparkles size={13} /> BRAVERY REFRAME
          </div>
          <p
            style={{
              fontSize: '0.84rem',
              lineHeight: 1.48,
              color: 'rgba(240, 236, 228, 0.88)',
              fontStyle: 'italic',
            }}
          >
            “{blueprint.courageInsight}”
          </p>
        </div>
      </div>

      {/* EXPONENTIAL COMPOUNDING HORIZON CHART */}
      <div
        style={{
          padding: 15,
          borderRadius: 14,
          background: 'rgba(5, 8, 15, 0.58)',
          border: '1px solid rgba(255,255,255,0.1)',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              fontWeight: 700,
              color: '#f8fafc',
            }}
          >
            <TrendingUp size={14} color={theme.accent} /> EXPONENTIAL COMPOUNDING HORIZON
          </span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '3px 9px',
              borderRadius: 999,
              background: `${theme.accent}2a`,
              color: theme.accent,
              border: `1px solid ${theme.accent}55`,
            }}
          >
            ~{blueprint.monthsSaved} mo faster than expected
          </span>
        </div>

        <p
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.45,
            color: 'rgba(235, 230, 220, 0.8)',
            marginBottom: 10,
          }}
        >
          Instead of waiting <strong style={{ color: '#fff' }}>{blueprint.expectedMonths} months</strong>{' '}
          with sporadic big pushes,{' '}
          <strong style={{ color: theme.accentSecondary }}>{blueprint.dailyMinutes} min/day</strong>{' '}
          compounds to your goal in roughly{' '}
          <strong style={{ color: theme.accent }}>{blueprint.acceleratedMonths} months</strong>.
        </p>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block' }}
          role="img"
          aria-label="Exponential compounding chart comparing daily micro-actions versus unstructured effort"
        >
          <defs>
            <linearGradient id={`compGrad-${dimension.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={theme.accent} stopOpacity="0.42" />
              <stop offset="100%" stopColor={theme.accent} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <line
            x1={padL}
            y1={goalY}
            x2={W - padR}
            y2={goalY}
            stroke={theme.accentSecondary}
            strokeOpacity="0.5"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text
            x={padL + 4}
            y={goalY - 5}
            fill={theme.accentSecondary}
            fontSize="9.5"
            fontWeight="600"
          >
            GOAL THRESHOLD (100%)
          </text>

          <line
            x1={padL}
            y1={padT + innerH}
            x2={W - padR}
            y2={padT + innerH}
            stroke="rgba(255,255,255,0.18)"
          />

          <path
            d={linearPath}
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="2"
            strokeDasharray="5 5"
          />

          <path d={compArea} fill={`url(#compGrad-${dimension.id})`} />
          <path
            d={compPath}
            fill="none"
            stroke={theme.accent}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {[0, Math.floor(pts.length / 2), pts.length - 1].map((idx) => (
            <text
              key={idx}
              x={toX(idx)}
              y={H - 8}
              textAnchor={idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle'}
              fill="rgba(255,255,255,0.72)"
              fontSize="10"
            >
              {pts[idx]?.label}
            </text>
          ))}
        </svg>

        <div
          style={{
            display: 'flex',
            gap: 16,
            marginTop: 6,
            fontSize: 11,
            color: 'rgba(255,255,255,0.78)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 12,
                height: 3,
                background: theme.accent,
                borderRadius: 2,
                display: 'inline-block',
              }}
            />
            Daily Compounding Steps
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 12,
                height: 2,
                borderTop: '2px dashed rgba(255,255,255,0.5)',
                display: 'inline-block',
              }}
            />
            Sporadic / Unstructured
          </span>
        </div>
      </div>

      {/* MILESTONE CHAIN */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            fontSize: 11,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.74)',
            fontWeight: 600,
            marginBottom: 10,
          }}
        >
          YOUR ILLUMINATED CAMPAIGN TRAIL
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {blueprint.milestones.map((m, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                gap: 11,
                alignItems: 'flex-start',
                padding: '9px 11px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.04)',
                borderLeft: `3px solid ${
                  idx === blueprint.milestones.length - 1
                    ? theme.accentSecondary
                    : theme.accent
                }`,
              }}
            >
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 11,
                    marginBottom: 2,
                  }}
                >
                  <span style={{ color: theme.accent, fontWeight: 700 }}>
                    {m.horizon}
                  </span>
                  <span style={{ color: 'rgba(255,255,255,0.72)' }}>
                    {m.territory}
                  </span>
                </div>
                <div style={{ fontSize: '0.84rem', color: '#f3efe6', lineHeight: 1.4 }}>
                  {m.detail}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Export / Share Actions */}
      <div className="no-print" style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button
          type="button"
          onClick={handleCopy}
          style={{
            flex: 1,
            padding: '9px 10px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.07)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.79rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {copied ? <Check size={14} color="#34d399" /> : <Copy size={14} />}
          {copied ? 'Copied Markdown' : 'Copy Blueprint'}
        </button>
        <button
          type="button"
          onClick={() => downloadDailyHabitIcs(blueprint)}
          style={{
            flex: 1,
            padding: '9px 10px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.07)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.79rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <CalendarPlus size={14} /> Add Daily Habit (.ics)
        </button>
      </div>

      {/* Navigation & Edit Actions */}
      <div className="no-print" style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          onClick={onAdjustAnswers}
          style={{
            flex: 1,
            padding: '9px 10px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.07)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.8rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <PencilLine size={14} /> Adjust Answers
        </button>
        <button
          type="button"
          onClick={onResetProgress}
          aria-label="Reset campaign progress"
          title="Reset all answers for this campaign"
          style={{
            padding: '9px 11px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.8rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          onClick={onExploreOthers}
          style={{
            flex: 1,
            padding: '9px 10px',
            borderRadius: 10,
            background: `${theme.accent}24`,
            border: `1px solid ${theme.accent}66`,
            color: '#fff',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          Other 7 Goals
        </button>
      </div>
    </aside>
  );
};
