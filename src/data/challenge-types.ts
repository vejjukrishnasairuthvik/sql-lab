import type { DatasetKey } from './types';

export type Level = 'warmup' | 'core' | 'stretch';

export interface ConceptCard {
  title: string;
  points: string[];
  snippet?: string;
}

export interface Challenge {
  id: string;
  moduleId: number;
  title: string;
  dataset: DatasetKey;
  level: Level;
  /** The problem statement, shown in the Lesson & Prompt tab. */
  prompt: string;
  /** Exact output columns, in order. */
  expectedColumns: string[];
  /** Human description of the required ordering, or '' when none is required. */
  ordering: string;
  orderMatters: boolean;
  starter: string;
  reference: string;
  hints: [string, string, string];
  walkthrough: string[];
  concept: ConceptCard;
}

export interface LessonBlock {
  heading: string;
  body: string;
  code?: string;
}

export interface Module {
  id: number;
  slug: string;
  title: string;
  goal: string;
  dataset: DatasetKey;
  lesson: LessonBlock[];
  pitfalls: string[];
  dialect: string;
}
