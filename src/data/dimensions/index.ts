import {
  CampaignDimension,
  CompoundingPoint,
  DimensionId,
  ExpeditionBlueprint,
} from '../../types/campaign';
import { DIMENSIONS_PART_1 } from './part1';
import { DIMENSIONS_PART_2 } from './part2';

export const ALL_DIMENSIONS: CampaignDimension[] = [
  ...DIMENSIONS_PART_1,
  ...DIMENSIONS_PART_2,
];

export function getDimensionById(id: DimensionId): CampaignDimension {
  return ALL_DIMENSIONS.find((d) => d.id === id) ?? ALL_DIMENSIONS[0];
}

function formatHorizonMark(months: number): string {
  if (months < 1) {
    const weeks = Math.max(2, Math.round(months * 4.3));
    return `WEEK ${weeks}`;
  }
  const rounded = Math.round(months * 10) / 10;
  return `MONTH ${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}`;
}

export function synthesizeExpedition(
  dimension: CampaignDimension,
  answers: Record<string, string[]>
): ExpeditionBlueprint {
  let dailyMinutes = 20;
  let expectedMonths = 12;
  let compoundingProduct = 1.0;
  const microActions: string[] = [];
  let singleDayHabit =
    '20 minutes of protected daily focus dedicated to this life task.';
  const courageInsights: string[] = [];

  for (const q of dimension.questions) {
    const selectedIds = answers[q.id] ?? [];
    // Preserve user click order rather than static option order
    const selectedOpts =
      selectedIds.length > 0
        ? selectedIds
            .map((id) => q.options.find((o) => o.id === id))
            .filter((o): o is NonNullable<typeof o> => Boolean(o))
        : q.options[0]
        ? [q.options[0]]
        : [];
    if (selectedOpts.length === 0) continue;

    // Take strongest selected factor so adding a 2nd choice never lowers momentum;
    // grant small synergy only when stacking leverage anchors
    const factors = selectedOpts
      .map((o) => o.compoundingFactor)
      .filter((f): f is number => typeof f === 'number');
    if (factors.length > 0) {
      const strongest = Math.max(...factors);
      const synergy = q.role === 'leverage-anchor' && factors.length > 1 ? 1.05 : 1.0;
      compoundingProduct *= strongest * synergy;
    }

    for (const opt of selectedOpts) {
      if (opt.dailyMinutes) dailyMinutes = opt.dailyMinutes;
      if (opt.expectedMonths) expectedMonths = opt.expectedMonths;
      if (opt.microActionSeed) microActions.push(opt.microActionSeed);
      if (opt.dailyAnchorSeed) singleDayHabit = opt.dailyAnchorSeed;
      if (opt.courageReframe) courageInsights.push(opt.courageReframe);
    }
  }

  const rightNowAction =
    microActions[0] ??
    'Take one small, concrete 10-minute step today before overthinking it.';
  const secondaryActions = microActions.slice(1);
  const courageInsight =
    courageInsights[0] ??
    'Courage is not the absence of fear—it is shrinking the next step until you can take it today.';
  const extraCourageInsights = courageInsights.slice(1);

  // Daily consistency + leverage factor compresses expected timeline significantly
  const timeBoost = Math.min(1.45, 0.88 + dailyMinutes / 65);
  const effectiveSpeedup = Math.min(2.45, Math.max(1.55, compoundingProduct * timeBoost));
  const acceleratedMonths = Math.max(
    1.5,
    Math.round((expectedMonths / effectiveSpeedup) * 10) / 10
  );
  const monthsSaved = Math.max(
    0.5,
    Math.round((expectedMonths - acceleratedMonths) * 10) / 10
  );

  // Build smooth exponential compounding curve across [0 .. horizonEndDays]
  // Stopping slightly past expectedMonths while normalizing the growth curve so it never flatlines early
  const totalDays = Math.round(expectedMonths * 30);
  const targetDay = Math.round(acceleratedMonths * 30);
  const checkpoints = 12;
  const curveData: CompoundingPoint[] = [];

  for (let i = 0; i <= checkpoints; i++) {
    const day = Math.round((totalDays / checkpoints) * i);
    const ratioToTarget = day / Math.max(1, targetDay);

    // Smooth exponential curve: reaches exactly 100 at day === targetDay,
    // then continues gently compounding up toward ~136 at totalDays without flatlining
    let compoundedValue: number;
    if (ratioToTarget <= 1) {
      compoundedValue = Math.round(100 * Math.pow(ratioToTarget, 1.85));
    } else {
      const postRatio = (day - targetDay) / Math.max(1, totalDays - targetDay);
      compoundedValue = Math.round(100 + 36 * Math.pow(postRatio, 0.82));
    }

    // Unstructured / sporadic effort grows slowly & meanders below the goal threshold
    const linearRatio = day / Math.max(1, totalDays);
    const unstructuredValue = Math.round(
      Math.min(92, linearRatio * 74 + Math.sin(linearRatio * Math.PI * 2.5) * 4)
    );

    const monthMark = Math.round((day / 30) * 10) / 10;
    curveData.push({
      day,
      label: day === 0 ? 'Today' : monthMark < 1 ? `Day ${day}` : `${monthMark}m`,
      compoundedValue,
      unstructuredValue,
    });
  }

  // Ensure Milestone 4 is always strictly between Month 1 and acceleratedMonths
  const midCompoundingMonths = Math.max(
    1.2,
    Math.min(
      Math.round((acceleratedMonths - 0.3) * 10) / 10,
      Math.round(acceleratedMonths * 0.65 * 10) / 10
    )
  );
  const m4Label =
    acceleratedMonths <= 1.8
      ? `WEEK ${Math.max(5, Math.round(acceleratedMonths * 2.6))}`
      : formatHorizonMark(midCompoundingMonths);

  const qList = dimension.questions;
  const milestones = [
    {
      horizon: 'RIGHT NOW (Day 1)',
      territory: qList[0]?.territoryName ?? 'Camp I',
      title: 'Break Inertia',
      detail: dimension.milestoneTemplates.day1,
    },
    {
      horizon: 'WEEK 1 (7 Reps)',
      territory: qList[1]?.territoryName ?? 'Camp II',
      title: 'Fear Shrinks',
      detail: dimension.milestoneTemplates.week1,
    },
    {
      horizon: 'MONTH 1 (30 Reps)',
      territory: qList[2]?.territoryName ?? 'Camp III',
      title: 'Rhythm Locks In',
      detail: dimension.milestoneTemplates.month1,
    },
    {
      horizon: `${m4Label} (Compounding)`,
      territory: qList[4]?.territoryName ?? 'Outpost',
      title: 'Momentum Takes Over',
      detail: dimension.milestoneTemplates.quarter1,
    },
    {
      horizon: `${formatHorizonMark(acceleratedMonths)} (Goal Reached)`,
      territory: dimension.summitName,
      title: 'Ahead of Schedule',
      detail: dimension.milestoneTemplates.summit,
    },
  ];

  return {
    dimension,
    rightNowAction,
    secondaryActions,
    rightNowDuration: dailyMinutes <= 15 ? '5 min' : '5–10 min',
    singleDayHabit,
    dailyMinutes,
    courageInsight,
    extraCourageInsights,
    expectedMonths,
    acceleratedMonths,
    monthsSaved,
    milestones,
    curveData,
  };
}
