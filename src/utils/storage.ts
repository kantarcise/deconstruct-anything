import { CampaignDimension, DimensionId } from '../types/campaign';

export interface SavedCampaignState {
  answers: Record<string, string>;
  activeIndex: number;
  pledged: boolean;
}

const STORAGE_KEY = 'bravemap.progress.v1';

type ProgressStore = Partial<Record<DimensionId, SavedCampaignState>>;

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function sanitizeAnswers(raw: unknown): Record<string, string> {
  if (!isPlainRecord(raw)) return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && typeof v === 'string' && k.length > 0 && v.length > 0) {
      clean[k] = v;
    }
  }
  return clean;
}

function sanitizeIndex(raw: unknown, maxIndex: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(maxIndex, Math.floor(raw)));
}

export function loadAllProgress(): ProgressStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return {};

    const store: ProgressStore = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (!isPlainRecord(entry)) continue;
      store[key as DimensionId] = {
        answers: sanitizeAnswers(entry.answers),
        activeIndex: sanitizeIndex(entry.activeIndex, 10),
        pledged: Boolean(entry.pledged),
      };
    }
    return store;
  } catch {
    return {};
  }
}

export function loadCampaignProgress(dimension: CampaignDimension): SavedCampaignState {
  const all = loadAllProgress();
  const saved = all[dimension.id];
  if (!saved) {
    return { answers: {}, activeIndex: 0, pledged: false };
  }

  // Strictly whitelist valid questionId -> optionId pairs for this dimension
  const validAnswers: Record<string, string> = {};
  for (const q of dimension.questions) {
    const chosen = saved.answers[q.id];
    if (chosen && q.options.some((o) => o.id === chosen)) {
      validAnswers[q.id] = chosen;
    }
  }

  return {
    answers: validAnswers,
    activeIndex: sanitizeIndex(saved.activeIndex, Math.max(0, dimension.questions.length - 1)),
    pledged: Boolean(saved.pledged),
  };
}

export function saveCampaignProgress(id: DimensionId, state: SavedCampaignState): void {
  try {
    const all = loadAllProgress();
    all[id] = {
      answers: sanitizeAnswers(state.answers),
      activeIndex: sanitizeIndex(state.activeIndex, 10),
      pledged: Boolean(state.pledged),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function getDimensionFromUrl(validIds: Set<DimensionId>): DimensionId | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const goal = params.get('goal') as DimensionId | null;
    if (goal && validIds.has(goal)) return goal;
  } catch {
    // Ignore URL errors
  }
  return null;
}

export function pushDimensionToUrl(id: DimensionId | null): void {
  try {
    const url = new URL(window.location.href);
    const current = url.searchParams.get('goal');
    if (id && current === id) return;
    if (!id && !current) return;

    if (id) {
      url.searchParams.set('goal', id);
    } else {
      url.searchParams.delete('goal');
    }
    window.history.pushState({ goal: id }, '', url.toString());
  } catch {
    // Ignore history API errors
  }
}
