import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActiveSession,
  Attempt,
  BankOverrides,
  DailyActivity,
  FlexibleFocus,
  ProblemProgress,
  Revision,
  RoutineEntry,
  UserPreferences,
} from '../types/models';
import { BANK_SCHEMA_VERSION } from '../data/bankLoader';

const DB_NAME = 'GoDSA_DB';
const DB_VERSION = 1;
const ACTIVE_SESSION_LS_KEY = 'godsa_active_session_v1';

interface GoDSADBSchema extends DBSchema {
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
  progress: {
    key: string;
    value: ProblemProgress;
  };
  attempts: {
    key: string;
    value: Attempt;
    indexes: { 'by-problemId': string; 'by-finishedAt': string };
  };
  revisions: {
    key: string;
    value: Revision;
    indexes: { 'by-problemId': string; 'by-dueAt': string };
  };
  dailyActivity: {
    key: string;
    value: DailyActivity;
  };
  routine: {
    key: number;
    value: RoutineEntry;
  };
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  focusMode: 'routine',
  dailyTarget: 3,
  defaultCompanyTimeframe: 'all',
  customPatterns: [],
  bankSchemaVersion: BANK_SCHEMA_VERSION,
};

export const DEFAULT_ROUTINE: RoutineEntry[] = [
  { weekday: 1, label: 'Monday', topicIds: ['Arrays', 'Hashing', 'Prefix Sum'], targetCount: 3 },
  { weekday: 2, label: 'Tuesday', topicIds: ['Two Pointers', 'Sliding Window', 'Strings'], targetCount: 3 },
  { weekday: 3, label: 'Wednesday', topicIds: ['Binary Search', 'Recursion', 'Backtracking'], targetCount: 3 },
  { weekday: 4, label: 'Thursday', topicIds: ['Linked Lists', 'Stacks', 'Queues'], targetCount: 3 },
  { weekday: 5, label: 'Friday', topicIds: ['Trees', 'BST', 'Heaps', 'Tries'], targetCount: 3 },
  { weekday: 6, label: 'Saturday', topicIds: ['Graphs', 'Dynamic Programming', 'Greedy'], targetCount: 4 },
  { weekday: 0, label: 'Sunday', topicIds: ['Bit Manipulation', 'Segment Trees'], targetCount: 2 },
];

export const EMPTY_BANK_OVERRIDES: BankOverrides = {
  editedProblems: {},
  replacedProblems: {},
  customCompanyEntries: {},
};

let dbPromise: Promise<IDBPDatabase<GoDSADBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<GoDSADBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<GoDSADBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('progress')) {
          db.createObjectStore('progress', { keyPath: 'problemId' });
        }
        if (!db.objectStoreNames.contains('attempts')) {
          const store = db.createObjectStore('attempts', { keyPath: 'id' });
          store.createIndex('by-problemId', 'problemId');
          store.createIndex('by-finishedAt', 'finishedAt');
        }
        if (!db.objectStoreNames.contains('revisions')) {
          const store = db.createObjectStore('revisions', { keyPath: 'id' });
          store.createIndex('by-problemId', 'problemId');
          store.createIndex('by-dueAt', 'dueAt');
        }
        if (!db.objectStoreNames.contains('dailyActivity')) {
          db.createObjectStore('dailyActivity', { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains('routine')) {
          db.createObjectStore('routine', { keyPath: 'weekday' });
        }
      },
    });
  }
  return dbPromise;
}

export interface HydratedState {
  progress: Record<string, ProblemProgress>;
  attempts: Attempt[];
  revisions: Revision[];
  dailyActivity: Record<string, DailyActivity>;
  routine: RoutineEntry[];
  flexibleFocus: FlexibleFocus | null;
  preferences: UserPreferences;
  activeSession: ActiveSession | null;
  bankOverrides: BankOverrides;
}

export async function loadAllState(): Promise<HydratedState> {
  const db = await getDB();
  const [
    progressList,
    attempts,
    revisions,
    dailyList,
    routineList,
    prefRec,
    flexRec,
    sessionRec,
    overridesRec,
  ] = await Promise.all([
    db.getAll('progress'),
    db.getAll('attempts'),
    db.getAll('revisions'),
    db.getAll('dailyActivity'),
    db.getAll('routine'),
    db.get('meta', 'preferences'),
    db.get('meta', 'flexibleFocus'),
    db.get('meta', 'activeSession'),
    db.get('meta', 'bankOverrides'),
  ]);

  const progress: Record<string, ProblemProgress> = {};
  for (const p of progressList) progress[p.problemId] = p;

  const dailyActivity: Record<string, DailyActivity> = {};
  for (const d of dailyList) dailyActivity[d.date] = d;

  let routine = routineList;
  if (routine.length === 0) {
    routine = DEFAULT_ROUTINE;
    const tx = db.transaction('routine', 'readwrite');
    for (const r of DEFAULT_ROUTINE) {
      await tx.store.put(r);
    }
    await tx.done;
  }

  const preferences: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...((prefRec?.value as Partial<UserPreferences>) ?? {}),
  };

  const bankOverrides: BankOverrides = {
    ...EMPTY_BANK_OVERRIDES,
    ...((overridesRec?.value as Partial<BankOverrides>) ?? {}),
  };

  // Recover active session from IndexedDB or localStorage fallback for bulletproof refresh persistence
  let activeSession = (sessionRec?.value as ActiveSession | null) ?? null;
  if (!activeSession) {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_LS_KEY);
      if (raw) {
        activeSession = JSON.parse(raw) as ActiveSession;
      }
    } catch {
      // ignore storage errors
    }
  }

  attempts.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  return {
    progress,
    attempts,
    revisions,
    dailyActivity,
    routine,
    flexibleFocus: (flexRec?.value as FlexibleFocus | null) ?? null,
    preferences,
    activeSession,
    bankOverrides,
  };
}

export async function saveProgress(item: ProblemProgress): Promise<void> {
  const db = await getDB();
  await db.put('progress', item);
}

export async function saveAttempt(item: Attempt): Promise<void> {
  const db = await getDB();
  await db.put('attempts', item);
}

export async function saveRevision(item: Revision): Promise<void> {
  const db = await getDB();
  await db.put('revisions', item);
}

export async function deleteRevision(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('revisions', id);
}

export async function saveDailyActivity(item: DailyActivity): Promise<void> {
  const db = await getDB();
  await db.put('dailyActivity', item);
}

export async function saveRoutine(entries: RoutineEntry[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('routine', 'readwrite');
  for (const e of entries) {
    await tx.store.put(e);
  }
  await tx.done;
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: 'preferences', value: prefs });
}

export async function saveFlexibleFocus(focus: FlexibleFocus | null): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: 'flexibleFocus', value: focus });
}

export async function saveActiveSession(session: ActiveSession | null): Promise<void> {
  try {
    if (session) {
      localStorage.setItem(ACTIVE_SESSION_LS_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(ACTIVE_SESSION_LS_KEY);
    }
  } catch {
    // ignore localStorage errors
  }
  const db = await getDB();
  await db.put('meta', { key: 'activeSession', value: session });
}

export async function saveBankOverrides(overrides: BankOverrides): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: 'bankOverrides', value: overrides });
}

export async function replaceAllData(state: {
  progress: ProblemProgress[];
  attempts: Attempt[];
  revisions: Revision[];
  dailyActivity: DailyActivity[];
  routine: RoutineEntry[];
  flexibleFocus: FlexibleFocus | null;
  preferences: UserPreferences;
  bankOverrides: BankOverrides;
}): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['progress', 'attempts', 'revisions', 'dailyActivity', 'routine', 'meta'],
    'readwrite'
  );
  await Promise.all([
    tx.objectStore('progress').clear(),
    tx.objectStore('attempts').clear(),
    tx.objectStore('revisions').clear(),
    tx.objectStore('dailyActivity').clear(),
    tx.objectStore('routine').clear(),
  ]);

  for (const p of state.progress) await tx.objectStore('progress').put(p);
  for (const a of state.attempts) await tx.objectStore('attempts').put(a);
  for (const r of state.revisions) await tx.objectStore('revisions').put(r);
  for (const d of state.dailyActivity) await tx.objectStore('dailyActivity').put(d);
  for (const rt of state.routine.length ? state.routine : DEFAULT_ROUTINE) {
    await tx.objectStore('routine').put(rt);
  }
  await tx.objectStore('meta').put({ key: 'preferences', value: state.preferences });
  await tx.objectStore('meta').put({ key: 'flexibleFocus', value: state.flexibleFocus });
  await tx.objectStore('meta').put({ key: 'bankOverrides', value: state.bankOverrides });
  await tx.done;
}
