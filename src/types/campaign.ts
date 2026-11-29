export type DimensionId =
  | 'intimate-relationships'
  | 'family-interaction'
  | 'friendships'
  | 'job-career'
  | 'education-creative'
  | 'self-care'
  | 'civic-responsibility'
  | 'regulating-temptations';

export type TerrainStyle =
  | 'twin-shores'
  | 'orchard-valley'
  | 'lantern-archipelago'
  | 'iron-peaks'
  | 'observatory-isles'
  | 'alpine-sanctuary'
  | 'beacon-coast'
  | 'watchtower-straits';

export interface DimensionTheme {
  /** Primary brand accent hex */
  accent: string;
  /** Secondary highlight hex */
  accentSecondary: string;
  /** Deep background / sky color */
  bgDeep: string;
  /** Surface card background rgba */
  cardBg: string;
  /** Primary terrain base hex */
  terrainBase: string;
  /** Elevated terrain / ridge hex */
  terrainHigh: string;
  /** Water or chasm hex */
  waterColor: string;
  /** Fog of war cloud color */
  fogColor: string;
  /** Illuminated trail color */
  trailColor: string;
  /** Particle glow color */
  particleColor: string;
  /** Display font family */
  displayFont: string;
  /** Terrain topography style */
  terrainStyle: TerrainStyle;
  /** Evocative map region name */
  mapName: string;
  /** Brand tagline for this dimension */
  brandTag: string;
}

export interface AnswerOption {
  id: string;
  label: string;
  sublabel: string;
  /** Numeric weight affecting daily minutes, compounding speed, or horizon */
  dailyMinutes?: number;
  /** Expected unstructured months if user doesn't decompose */
  expectedMonths?: number;
  /** Compounding multiplier (higher = faster leverage) */
  compoundingFactor?: number;
  /** Concrete micro-action contribution */
  microActionSeed?: string;
  /** Daily anchor contribution */
  dailyAnchorSeed?: string;
  /** Blocker reframing courage note */
  courageReframe?: string;
}

export interface QuestionNode {
  id: string;
  /** Role in the decomposition graph */
  role: 'current-state' | 'daily-capacity' | 'time-horizon' | 'core-friction' | 'leverage-anchor';
  /** Age of Empires territory name on the 3D map */
  territoryName: string;
  /** Short camp subtitle */
  territorySubtitle: string;
  /** Normalized 3D map position (x: -1..1, z: -1..1) */
  mapPos: [number, number];
  /** The question asked when the user clicks this territory */
  question: string;
  /** Why answering this question unlocks bravery */
  whyItMatters: string;
  options: AnswerOption[];
}

export interface CampaignDimension {
  id: DimensionId;
  title: string;
  /** Conversational keyword shown on the homepage ("Better friendships", etc.) */
  homepageKeyword: string;
  /** Short evocative subtitle on homepage */
  shortPromise: string;
  /** Full description from the 8 Dimensions framework */
  frameworkDescription: string;
  /** Icon name key */
  icon: string;
  theme: DimensionTheme;
  /** Final summit territory name */
  summitName: string;
  summitPos: [number, number];
  /** Ordered question graph (5 territories leading to the summit) */
  questions: QuestionNode[];
  /** Base milestone templates for the illuminated expedition */
  milestoneTemplates: {
    day1: string;
    week1: string;
    month1: string;
    quarter1: string;
    summit: string;
  };
}

export interface CompoundingPoint {
  day: number;
  label: string;
  compoundedValue: number;
  unstructuredValue: number;
}

export interface ExpeditionBlueprint {
  dimension: CampaignDimension;
  rightNowAction: string;
  secondaryActions: string[];
  rightNowDuration: string;
  singleDayHabit: string;
  dailyMinutes: number;
  courageInsight: string;
  extraCourageInsights: string[];
  expectedMonths: number;
  acceleratedMonths: number;
  monthsSaved: number;
  milestones: {
    horizon: string;
    territory: string;
    title: string;
    detail: string;
  }[];
  curveData: CompoundingPoint[];
}

export function isMultiSelectQuestion(q: QuestionNode): boolean {
  return (
    q.role === 'current-state' ||
    q.role === 'core-friction' ||
    q.role === 'leverage-anchor'
  );
}
