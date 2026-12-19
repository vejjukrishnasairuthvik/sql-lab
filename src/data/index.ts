import type { Challenge, Module } from './challenge-types';
import { MODULE_1 } from './challenges/m1';
import { MODULE_2 } from './challenges/m2';
import { MODULE_3 } from './challenges/m3';
import { MODULE_4 } from './challenges/m4';
import { MODULE_5 } from './challenges/m5';
import { MODULE_6 } from './challenges/m6';
import { MODULES } from './modules';

export const CHALLENGES: Challenge[] = [
  ...MODULE_1,
  ...MODULE_2,
  ...MODULE_3,
  ...MODULE_4,
  ...MODULE_5,
  ...MODULE_6,
];

export { MODULES };

export function challengesForModule(moduleId: number): Challenge[] {
  return CHALLENGES.filter((c) => c.moduleId === moduleId);
}

export function moduleOf(moduleId: number): Module {
  const m = MODULES.find((x) => x.id === moduleId);
  if (!m) throw new Error(`Unknown module ${moduleId}`);
  return m;
}

export function challengeIndex(id: string): number {
  return CHALLENGES.findIndex((c) => c.id === id);
}

export function getChallenge(id: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === id);
}
