import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Pause,
  PencilLine,
  Play,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { ExpeditionBlueprint } from '../types/campaign';

interface CompoundingPanelProps {
  blueprint: ExpeditionBlueprint;
  pledged: boolean;
  timerSecondsLeft: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  onCompleteDay1: () => void;
  onUndoDay1: () => void;
  onClose: () => void;
  onAdjustAnswers: () => void;
  onResetProgress: () => void;
  onExploreOthers: () => void;
}

const APPLE_SHORTCUT_NAME = 'Add FirstStep';
const APPLE_SHORTCUT_ICLOUD_URL =
  'https://www.icloud.com/shortcuts/f04c44dd435b4e4eb115b0e70d829b40';

function isAppleDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Mac|iPhone|iPad|iPod/i.test(ua);
}

function buildMarkdownSummary(bp: ExpeditionBlueprint): string {
  const lines = [
    `# FirstStep Blueprint — ${bp.dimension.title}`,
    `**Summit:** ${bp.dimension.summitName} (${bp.dimension.theme.mapName})`,
    '',
    `## Do This Right Now (${bp.rightNowDuration})`,
    bp.rightNowAction,
    ...(bp.secondaryActions.length > 0
      ? [
          '',
          `### Bonus Micro-${bp.secondaryActions.length === 1 ? 'Step' : 'Steps'}`,
          ...bp.secondaryActions.map((a) => `- ${a}`),
        ]
      : []),
    '',
    `## Daily Anchor (${bp.dailyMinutes} min / day)`,
    bp.singleDayHabit,
    '',
    `## Bravery Reframe`,
    `> ${bp.courageInsight}`,
    ...bp.extraCourageInsights.map((c) => `> ${c}`),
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

function escIcs(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/[\r\n]+/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

function fmtIcsLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

function fmtIcsUtc(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** RFC 5545 §3.1: fold lines longer than 75 UTF-8 octets with CRLF + single space */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const b = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74;
    if (currentBytes + b > limit) {
      out.push(current);
      current = ch;
      currentBytes = b;
    } else {
      current += ch;
      currentBytes += b;
    }
  }
  if (current) out.push(current);
  return out.join('\r\n ');
}

function buildIcsDocument(lines: string[]): string {
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

function triggerFileDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** RFC 5545 VTODO .ics containing both today's quick action and the 30-day recurring daily anchor */
function downloadTasksVtodoIcs(bp: ExpeditionBlueprint) {
  const now = new Date();
  const dueToday = new Date(now.getTime() + 60 * 60000);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  const stampUtc = fmtIcsUtc(now);
  const ts = now.getTime();

  const ics = buildIcsDocument([
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FirstStep//Tasks Export//EN',
    'BEGIN:VTODO',
    `UID:fs-now-${ts}@firststep.kantarcise.com`,
    `DTSTAMP:${stampUtc}`,
    `DUE:${fmtIcsLocal(dueToday)}`,
    `SUMMARY:FirstStep (${bp.rightNowDuration}): ${escIcs(bp.dimension.title)}`,
    `DESCRIPTION:${escIcs(bp.rightNowAction)}`,
    'PRIORITY:1',
    'STATUS:NEEDS-ACTION',
    'END:VTODO',
    'BEGIN:VTODO',
    `UID:fs-daily-${ts}@firststep.kantarcise.com`,
    `DTSTAMP:${stampUtc}`,
    `DTSTART:${fmtIcsLocal(tomorrow)}`,
    `DUE:${fmtIcsLocal(tomorrow)}`,
    'RRULE:FREQ=DAILY;COUNT=30',
    `SUMMARY:Daily Anchor (${bp.dailyMinutes}m): ${escIcs(bp.dimension.title)}`,
    `DESCRIPTION:${escIcs(bp.singleDayHabit)}`,
    'PRIORITY:5',
    'STATUS:NEEDS-ACTION',
    'END:VTODO',
    'END:VCALENDAR',
  ]);

  triggerFileDownload(
    ics,
    `firststep-tasks-${bp.dimension.id}.ics`,
    'text/calendar;charset=utf-8'
  );
}

/** RFC 5545 VEVENT .ics for Apple Calendar, Google Calendar, Outlook */
function downloadDailyHabitCalendarIcs(bp: ExpeditionBlueprint) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  const end = new Date(start.getTime() + bp.dailyMinutes * 60000);

  const ics = buildIcsDocument([
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FirstStep//Daily Anchor//EN',
    'BEGIN:VEVENT',
    `UID:fs-cal-${now.getTime()}@firststep.kantarcise.com`,
    `DTSTAMP:${fmtIcsUtc(now)}`,
    `DTSTART:${fmtIcsLocal(start)}`,
    `DTEND:${fmtIcsLocal(end)}`,
    'RRULE:FREQ=DAILY;COUNT=30',
    `SUMMARY:FirstStep: ${escIcs(bp.dimension.title)} (${bp.dailyMinutes}m)`,
    `DESCRIPTION:${escIcs(bp.singleDayHabit)} -- First step: ${escIcs(bp.rightNowAction)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]);

  triggerFileDownload(
    ics,
    `firststep-calendar-${bp.dimension.id}.ics`,
    'text/calendar;charset=utf-8'
  );
}

export const CompoundingPanel: React.FC<CompoundingPanelProps> = ({
  blueprint,
  pledged,
  timerSecondsLeft,
  timerRunning,
  onToggleTimer,
  onCompleteDay1,
  onUndoDay1,
  onClose,
  onAdjustAnswers,
  onResetProgress,
  onExploreOthers,
}) => {
  const { dimension } = blueprint;
  const { theme } = dimension;
  const [copied, setCopied] = useState(false);
  const [taskCopyStatus, setTaskCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const apple = isAppleDevice();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const mins = String(Math.floor(timerSecondsLeft / 60)).padStart(2, '0');
  const secs = String(timerSecondsLeft % 60).padStart(2, '0');

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownSummary(blueprint));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const buildTaskLines = () =>
    [
      `FirstStep Today (${blueprint.rightNowDuration}): ${blueprint.rightNowAction}`,
      `Daily Anchor (${blueprint.dailyMinutes}m/day): ${blueprint.singleDayHabit}`,
    ].join('\n');

  const handleRunAppleShortcut = () => {
    const text = buildTaskLines();
    const url = `shortcuts://run-shortcut?name=${encodeURIComponent(
      APPLE_SHORTCUT_NAME
    )}&input=text&text=${encodeURIComponent(text)}`;
    window.location.href = url;
  };

  const handleCopyTasks = () => {
    const text = buildTaskLines();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          setTaskCopyStatus('copied');
          window.setTimeout(() => setTaskCopyStatus('idle'), 2400);
        })
        .catch(() => {
          setTaskCopyStatus('error');
          window.setTimeout(() => setTaskCopyStatus('idle'), 2400);
        });
    } else {
      setTaskCopyStatus('error');
      window.setTimeout(() => setTaskCopyStatus('idle'), 2400);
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

      {/* STEP 1: GUIDED 5-MINUTE RIGHT-NOW ACTION + LIVE TIMER */}
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          background: `linear-gradient(135deg, ${theme.accent}22, rgba(255,255,255,0.04))`,
          border: `1px solid ${pledged ? '#10b98188' : `${theme.accent}66`}`,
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
              color: pledged ? '#34d399' : theme.accentSecondary,
            }}
          >
            <Flame size={14} />{' '}
            {pledged
              ? 'DAY 1 COMPLETE · MOMENTUM STARTED'
              : `DO THIS RIGHT NOW (${blueprint.rightNowDuration})`}
          </span>

          {!pledged && (
            <span
              role="timer"
              aria-label={`Five minute focus timer, ${mins} minutes and ${secs} seconds remaining`}
              style={{
                fontVariantNumeric: 'tabular-nums',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: timerRunning ? theme.accent : 'rgba(255,255,255,0.75)',
              }}
            >
              {mins}:{secs}
            </span>
          )}
        </div>

        <p
          style={{
            fontSize: '0.96rem',
            lineHeight: 1.5,
            color: '#fffdf8',
            fontWeight: 500,
            marginBottom: blueprint.secondaryActions.length > 0 ? 8 : 12,
          }}
        >
          {blueprint.rightNowAction}
        </p>

        {blueprint.secondaryActions.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              marginBottom: 12,
              paddingLeft: 10,
              borderLeft: `2px solid ${theme.accent}66`,
            }}
          >
            {blueprint.secondaryActions.map((act, idx) => (
              <p
                key={idx}
                style={{
                  fontSize: '0.8rem',
                  lineHeight: 1.44,
                  color: 'rgba(235, 230, 220, 0.8)',
                }}
              >
                <strong>Also helpful:</strong> {act}
              </p>
            ))}
          </div>
        )}

        {!pledged ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={onToggleTimer}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 10,
                background: theme.accent,
                color: '#090d14',
                fontWeight: 700,
                fontSize: '0.83rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
              }}
            >
              {timerRunning ? <Pause size={15} /> : <Play size={15} />}
              {timerRunning
                ? `Pause (${mins}:${secs})`
                : timerSecondsLeft < 300 && timerSecondsLeft > 0
                ? `Resume (${mins}:${secs})`
                : 'Start 5:00 Timer'}
            </button>

            <button
              type="button"
              aria-pressed={pledged}
              onClick={onCompleteDay1}
              style={{
                padding: '10px 13px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#fbf8f1',
                fontWeight: 600,
                fontSize: '0.82rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <CheckCircle2 size={15} /> I Did It
            </button>
          </div>
        ) : (
          <div
            style={{
              padding: '11px 12px',
              borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              fontSize: '0.82rem',
              lineHeight: 1.5,
              color: '#ecfdf5',
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              Where to go from here:
            </div>
            <div>
              1. Send tomorrow’s {blueprint.dailyMinutes}-min anchor to{' '}
              <strong>{apple ? 'Apple Reminders' : 'your task app'}</strong> or{' '}
              <strong>Calendar</strong> below.
            </div>
            <div>2. Stop here for today—don’t burn out on Day 1.</div>
            <button
              type="button"
              onClick={onUndoDay1}
              style={{
                marginTop: 8,
                padding: '4px 8px',
                borderRadius: 6,
                background: 'rgba(255,255,255,0.08)',
                fontSize: '0.75rem',
                color: 'rgba(236, 253, 245, 0.88)',
              }}
            >
              Undo Day 1 check-off
            </button>
          </div>
        )}
      </div>

      {/* REMINDERS & TASKS BRIDGE */}
      <div
        className="no-print"
        style={{
          padding: 13,
          borderRadius: 12,
          background: 'rgba(255,255,255,0.045)',
          border: '1px solid rgba(255,255,255,0.11)',
          marginBottom: 14,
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
            fontWeight: 700,
            marginBottom: 8,
          }}
        >
          <BellRing size={13} /> SEND QUICK ACTION + DAILY TODO TO YOUR TASKS
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {apple ? (
            <button
              type="button"
              onClick={handleRunAppleShortcut}
              style={{
                flex: '1 1 175px',
                padding: '9px 10px',
                borderRadius: 9,
                background: `${theme.accent}24`,
                border: `1px solid ${theme.accent}66`,
                color: '#fff',
                fontSize: '0.79rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <BellRing size={14} /> Add to Apple Reminders
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCopyTasks}
              style={{
                flex: '1 1 175px',
                padding: '9px 10px',
                borderRadius: 9,
                background: `${theme.accent}24`,
                border: `1px solid ${theme.accent}66`,
                color: '#fff',
                fontSize: '0.79rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              {taskCopyStatus === 'copied' ? (
                <Check size={14} color="#34d399" />
              ) : (
                <Copy size={14} />
              )}
              {taskCopyStatus === 'copied'
                ? 'Tasks Copied!'
                : taskCopyStatus === 'error'
                ? 'Clipboard Unavailable'
                : 'Copy Quick + Daily Tasks'}
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadTasksVtodoIcs(blueprint)}
            style={{
              flex: '1 1 140px',
              padding: '9px 10px',
              borderRadius: 9,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              color: '#fbf8f1',
              fontSize: '0.79rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <CalendarPlus size={14} /> Tasks (.ics)
          </button>
        </div>

        {apple && (
          <div
            style={{
              marginTop: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              fontSize: '0.74rem',
              color: 'rgba(235, 230, 220, 0.72)',
            }}
          >
            <span>
              First time?{' '}
              <a
                href={APPLE_SHORTCUT_ICLOUD_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: theme.accentSecondary,
                  textDecoration: 'underline',
                  fontWeight: 600,
                }}
              >
                Install 1-tap Apple Shortcut ↗
              </a>
            </span>

            <button
              type="button"
              onClick={handleCopyTasks}
              style={{
                fontSize: '0.74rem',
                color: taskCopyStatus === 'copied' ? '#34d399' : 'rgba(235, 230, 220, 0.78)',
                textDecoration: 'underline',
              }}
            >
              {taskCopyStatus === 'copied'
                ? 'Copied!'
                : taskCopyStatus === 'error'
                ? 'Copy failed'
                : 'Or copy tasks'}
            </button>
          </div>
        )}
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
          {blueprint.extraCourageInsights.map((extra, idx) => (
            <p
              key={idx}
              style={{
                marginTop: 6,
                fontSize: '0.81rem',
                lineHeight: 1.45,
                color: 'rgba(240, 236, 228, 0.76)',
                fontStyle: 'italic',
              }}
            >
              “{extra}”
            </p>
          ))}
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

      {/* Secondary Export Actions */}
      <div className="no-print" style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button
          type="button"
          onClick={handleCopyMarkdown}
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
          {copied ? 'Copied Markdown' : 'Copy Markdown'}
        </button>
        <button
          type="button"
          onClick={() => downloadDailyHabitCalendarIcs(blueprint)}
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
          <CalendarPlus size={14} /> Calendar (.ics)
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
