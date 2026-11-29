import { DimensionId } from '../../types/campaign';

export interface DimensionSummary {
  id: DimensionId;
  title: string;
  homepageKeyword: string;
  shortPromise: string;
  icon: string;
  accent: string;
  mapName: string;
  questionCount: number;
}

export const DIMENSION_SUMMARIES: DimensionSummary[] = [
  {
    id: 'intimate-relationships',
    title: 'Intimate Relationships',
    homepageKeyword: 'A deeper romantic partnership',
    shortPromise: 'Build a committed, lasting bond without waiting for perfection.',
    icon: 'heart',
    accent: '#f472b6',
    mapName: 'The Twin Shores of Hearthlight',
    questionCount: 5,
  },
  {
    id: 'family-interaction',
    title: 'Family Interaction',
    homepageKeyword: 'Stronger family bonds',
    shortPromise: 'Nurture roots, show up for loved ones, and heal quiet distance.',
    icon: 'home',
    accent: '#f59e0b',
    mapName: 'The Orchard Valley of Roots',
    questionCount: 5,
  },
  {
    id: 'friendships',
    title: 'Friendships',
    homepageKeyword: 'Better friendships',
    shortPromise: 'Turn acquaintances into real allies and build a warm circle.',
    icon: 'users',
    accent: '#fb7185',
    mapName: 'The Lantern Archipelago',
    questionCount: 5,
  },
  {
    id: 'job-career',
    title: 'Job or Career',
    homepageKeyword: 'A better job or career',
    shortPromise: 'Decompose ambition into daily craft, leverage, and bold moves.',
    icon: 'briefcase',
    accent: '#38bdf8',
    mapName: 'The Iron Peaks & Forge',
    questionCount: 5,
  },
  {
    id: 'education-creative',
    title: 'Education & Creative Engagement',
    homepageKeyword: 'Develop my intellect & creativity',
    shortPromise: 'Turn curiosity into mastery, original work, and deep intellectual joy.',
    icon: 'sparkles',
    accent: '#a78bfa',
    mapName: 'The Observatory Isles of Wonder',
    questionCount: 5,
  },
  {
    id: 'self-care',
    title: 'Mental & Physical Self-Care',
    homepageKeyword: 'Better health & mental clarity',
    shortPromise: 'Build a resilient body and calm mind through tiny daily rituals.',
    icon: 'activity',
    accent: '#34d399',
    mapName: 'The Alpine Sanctuary of Still Springs',
    questionCount: 5,
  },
  {
    id: 'civic-responsibility',
    title: 'Civic Responsibility',
    homepageKeyword: 'Contribute to my community',
    shortPromise: 'Move from passive observer to a builder of the world around you.',
    icon: 'landmark',
    accent: '#60a5fa',
    mapName: 'The Beacon Coast & Commons',
    questionCount: 5,
  },
  {
    id: 'regulating-temptations',
    title: 'Regulating Temptations',
    homepageKeyword: 'Guard my attention & resist temptations',
    shortPromise: 'Reclaim your agency from impulses, endless feeds, and destructive habits.',
    icon: 'shield',
    accent: '#f43f5e',
    mapName: 'The Watchtower Bastion & Siren Straits',
    questionCount: 5,
  },
];

export const VALID_DIMENSION_IDS = new Set<DimensionId>(
  DIMENSION_SUMMARIES.map((d) => d.id)
);
