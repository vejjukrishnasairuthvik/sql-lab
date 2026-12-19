export interface SolveRecord {
  at: string;
  attempts: number;
}

export interface LabState {
  solved: Record<string, SolveRecord>;
  drafts: Record<string, string>;
  sandboxDrafts: Record<string, string>;
  theme: 'dark' | 'light';
  lastChallenge: string;
  lastDataset: string;
}

const KEY = 'sql-mastery-lab:v1';

const EMPTY: LabState = {
  solved: {},
  drafts: {},
  sandboxDrafts: {},
  theme: 'dark',
  lastChallenge: 'm1c1',
  lastDataset: 'ecommerce',
};

export function loadState(): LabState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<LabState>;
    return {
      ...EMPTY,
      ...parsed,
      solved: parsed.solved ?? {},
      drafts: parsed.drafts ?? {},
      sandboxDrafts: parsed.sandboxDrafts ?? {},
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveState(state: LabState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: progress simply does not persist */
  }
}

export function resetState(): LabState {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return { ...EMPTY };
}

export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Consecutive days ending today (or yesterday, so a streak survives until midnight). */
export function streakFrom(solved: Record<string, SolveRecord>): number {
  const days = new Set(Object.values(solved).map((s) => s.at.slice(0, 10)));
  if (days.size === 0) return 0;
  const cursor = new Date();
  if (!days.has(todayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(todayKey(cursor))) return 0;
  }
  let streak = 0;
  while (days.has(todayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
