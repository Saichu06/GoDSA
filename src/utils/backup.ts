import type {
  Attempt,
  BackupPayload,
  BankOverrides,
  DailyActivity,
  FlexibleFocus,
  ProblemProgress,
  Revision,
  RoutineEntry,
  UserPreferences,
} from '../types/models';
import { DEFAULT_PREFERENCES, DEFAULT_ROUTINE, EMPTY_BANK_OVERRIDES } from '../db/database';

export const BACKUP_SCHEMA_VERSION = '1.0.0';
const SUPPORTED_SCHEMA_VERSIONS = new Set(['1.0.0']);

export function createBackupPayload(state: {
  progress: Record<string, ProblemProgress>;
  attempts: Attempt[];
  revisions: Revision[];
  dailyActivity: Record<string, DailyActivity>;
  routine: RoutineEntry[];
  flexibleFocus: FlexibleFocus | null;
  preferences: UserPreferences;
  bankOverrides: BankOverrides;
}): BackupPayload {
  const progressArr = Object.values(state.progress);
  const dailyArr = Object.values(state.dailyActivity);

  return {
    app: 'GoDSA',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    counts: {
      progress: progressArr.length,
      attempts: state.attempts.length,
      revisions: state.revisions.length,
      dailyActivity: dailyArr.length,
      routine: state.routine.length,
      editedProblems: Object.keys(state.bankOverrides.editedProblems).length,
      replacedProblems: Object.keys(state.bankOverrides.replacedProblems).length,
    },
    data: {
      progress: progressArr,
      attempts: state.attempts,
      revisions: state.revisions,
      dailyActivity: dailyArr,
      routine: state.routine,
      flexibleFocus: state.flexibleFocus,
      preferences: state.preferences,
      bankOverrides: state.bankOverrides,
    },
  };
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  payload: BackupPayload | null;
  preview: {
    exportedAt: string;
    schemaVersion: string;
    incomingCounts: BackupPayload['counts'];
    duplicates: {
      progress: number;
      attempts: number;
      revisions: number;
      dailyActivity: number;
    };
    netNew: {
      progress: number;
      attempts: number;
      revisions: number;
      dailyActivity: number;
    };
  } | null;
}

export function validateBackupJson(
  rawText: string,
  existing: {
    progress: Record<string, ProblemProgress>;
    attempts: Attempt[];
    revisions: Revision[];
    dailyActivity: Record<string, DailyActivity>;
  }
): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      errors: ['File is not valid JSON.'],
      warnings: [],
      payload: null,
      preview: null,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      valid: false,
      errors: ['Backup root must be a JSON object.'],
      warnings: [],
      payload: null,
      preview: null,
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'GoDSA') {
    errors.push('Invalid backup source: missing app identifier "GoDSA".');
  }
  if (typeof obj.schemaVersion !== 'string' || !SUPPORTED_SCHEMA_VERSIONS.has(obj.schemaVersion)) {
    errors.push(`Unsupported schemaVersion "${String(obj.schemaVersion)}". Expected ${BACKUP_SCHEMA_VERSION}.`);
  }
  if (typeof obj.exportedAt !== 'string' || Number.isNaN(new Date(obj.exportedAt).getTime())) {
    errors.push('Missing or invalid exportedAt timestamp.');
  }

  const data = obj.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object') {
    errors.push('Missing "data" object in backup.');
  }

  if (errors.length > 0 || !data) {
    return { valid: false, errors, warnings, payload: null, preview: null };
  }

  const progress = Array.isArray(data.progress) ? (data.progress as ProblemProgress[]) : null;
  const attempts = Array.isArray(data.attempts) ? (data.attempts as Attempt[]) : null;
  const revisions = Array.isArray(data.revisions) ? (data.revisions as Revision[]) : null;
  const dailyActivity = Array.isArray(data.dailyActivity)
    ? (data.dailyActivity as DailyActivity[])
    : null;
  const routine = Array.isArray(data.routine) ? (data.routine as RoutineEntry[]) : DEFAULT_ROUTINE;

  if (!progress || !attempts || !revisions || !dailyActivity) {
    errors.push('Backup data arrays (progress, attempts, revisions, dailyActivity) must be valid arrays.');
    return { valid: false, errors, warnings, payload: null, preview: null };
  }

  // Validate record IDs
  const seenAttemptIds = new Set<string>();
  for (const a of attempts) {
    if (!a || typeof a.id !== 'string' || !a.id.trim() || typeof a.problemId !== 'string') {
      errors.push('Found an attempt record with missing id or problemId.');
      break;
    }
    if (seenAttemptIds.has(a.id)) {
      warnings.push(`Backup file contains duplicate attempt ID: ${a.id} (will be deduplicated).`);
    }
    seenAttemptIds.add(a.id);
  }

  const seenRevIds = new Set<string>();
  for (const r of revisions) {
    if (!r || typeof r.id !== 'string' || !r.id.trim() || typeof r.problemId !== 'string') {
      errors.push('Found a revision record with missing id or problemId.');
      break;
    }
    if (seenRevIds.has(r.id)) {
      warnings.push(`Backup file contains duplicate revision ID: ${r.id} (will be deduplicated).`);
    }
    seenRevIds.add(r.id);
  }

  for (const p of progress) {
    if (!p || typeof p.problemId !== 'string' || !p.problemId.trim()) {
      errors.push('Found a progress record with missing problemId.');
      break;
    }
  }

  for (const d of dailyActivity) {
    if (!d || typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
      errors.push('Found a dailyActivity record with invalid date format (expected YYYY-MM-DD).');
      break;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, payload: null, preview: null };
  }

  const existingAttemptIds = new Set(existing.attempts.map((a) => a.id));
  const existingRevIds = new Set(existing.revisions.map((r) => r.id));

  const dupProgress = progress.filter((p) => Boolean(existing.progress[p.problemId])).length;
  const dupAttempts = attempts.filter((a) => existingAttemptIds.has(a.id)).length;
  const dupRevs = revisions.filter((r) => existingRevIds.has(r.id)).length;
  const dupDaily = dailyActivity.filter((d) => Boolean(existing.dailyActivity[d.date])).length;

  const bankOverrides: BankOverrides = {
    ...EMPTY_BANK_OVERRIDES,
    ...((data.bankOverrides as Partial<BankOverrides>) ?? {}),
  };

  const payload: BackupPayload = {
    app: 'GoDSA',
    schemaVersion: obj.schemaVersion as string,
    exportedAt: obj.exportedAt as string,
    counts: {
      progress: progress.length,
      attempts: attempts.length,
      revisions: revisions.length,
      dailyActivity: dailyActivity.length,
      routine: routine.length,
      editedProblems: Object.keys(bankOverrides.editedProblems).length,
      replacedProblems: Object.keys(bankOverrides.replacedProblems).length,
    },
    data: {
      progress,
      attempts,
      revisions,
      dailyActivity,
      routine,
      flexibleFocus: (data.flexibleFocus as FlexibleFocus | null) ?? null,
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...((data.preferences as Partial<UserPreferences>) ?? {}),
      },
      bankOverrides,
    },
  };

  return {
    valid: true,
    errors: [],
    warnings,
    payload,
    preview: {
      exportedAt: payload.exportedAt,
      schemaVersion: payload.schemaVersion,
      incomingCounts: payload.counts,
      duplicates: {
        progress: dupProgress,
        attempts: dupAttempts,
        revisions: dupRevs,
        dailyActivity: dupDaily,
      },
      netNew: {
        progress: progress.length - dupProgress,
        attempts: attempts.length - dupAttempts,
        revisions: revisions.length - dupRevs,
        dailyActivity: dailyActivity.length - dupDaily,
      },
    },
  };
}

/**
 * Pure merge of incoming backup with existing local state — deduplicates by ID
 * and keeps the most recently updated progress/revision records without data loss.
 */
export function mergeBackupWithExisting(
  existing: {
    progress: Record<string, ProblemProgress>;
    attempts: Attempt[];
    revisions: Revision[];
    dailyActivity: Record<string, DailyActivity>;
    routine: RoutineEntry[];
    flexibleFocus: FlexibleFocus | null;
    preferences: UserPreferences;
    bankOverrides: BankOverrides;
  },
  incoming: BackupPayload
) {
  // 1. Progress: keep newer updatedAt; concatenate non-identical notes if both exist
  const mergedProgress: Record<string, ProblemProgress> = { ...existing.progress };
  for (const inc of incoming.data.progress) {
    const cur = mergedProgress[inc.problemId];
    if (!cur) {
      mergedProgress[inc.problemId] = inc;
    } else if (inc.updatedAt > cur.updatedAt) {
      mergedProgress[inc.problemId] = {
        ...inc,
        notes:
          inc.notes && cur.notes && inc.notes !== cur.notes && !inc.notes.includes(cur.notes)
            ? `${cur.notes}\n---\n${inc.notes}`
            : inc.notes || cur.notes,
      };
    }
  }

  // 2. Attempts: deduplicate strictly by attempt.id
  const attemptMap = new Map<string, Attempt>();
  for (const a of existing.attempts) attemptMap.set(a.id, a);
  for (const a of incoming.data.attempts) {
    if (!attemptMap.has(a.id)) attemptMap.set(a.id, a);
  }
  const mergedAttempts = Array.from(attemptMap.values()).sort((a, b) =>
    b.finishedAt.localeCompare(a.finishedAt)
  );

  // 3. Revisions: deduplicate by revision.id; prefer completed over pending
  const revMap = new Map<string, Revision>();
  for (const r of existing.revisions) revMap.set(r.id, r);
  for (const r of incoming.data.revisions) {
    const cur = revMap.get(r.id);
    if (!cur || (!cur.completedAt && r.completedAt)) {
      revMap.set(r.id, r);
    }
  }

  // 4. Daily activity: merge by date taking max of metrics (prevents double counting same day's overlapping backups)
  const mergedDaily: Record<string, DailyActivity> = { ...existing.dailyActivity };
  for (const d of incoming.data.dailyActivity) {
    const cur = mergedDaily[d.date];
    if (!cur) {
      mergedDaily[d.date] = d;
    } else {
      mergedDaily[d.date] = {
        date: d.date,
        activeSeconds: Math.max(cur.activeSeconds, d.activeSeconds),
        problemsSolved: Math.max(cur.problemsSolved, d.problemsSolved),
        problemsAttempted: Math.max(cur.problemsAttempted, d.problemsAttempted),
        revisionsCompleted: Math.max(cur.revisionsCompleted, d.revisionsCompleted),
      };
    }
  }

  // 5. Bank overrides: merge edited/replaced problems & custom company entries
  const mergedOverrides: BankOverrides = {
    editedProblems: {
      ...existing.bankOverrides.editedProblems,
      ...incoming.data.bankOverrides.editedProblems,
    },
    replacedProblems: {
      ...existing.bankOverrides.replacedProblems,
      ...incoming.data.bankOverrides.replacedProblems,
    },
    customCompanyEntries: {
      ...existing.bankOverrides.customCompanyEntries,
      ...incoming.data.bankOverrides.customCompanyEntries,
    },
  };

  const mergedCustomPatterns = Array.from(
    new Set([
      ...(existing.preferences.customPatterns ?? []),
      ...(incoming.data.preferences.customPatterns ?? []),
    ])
  );

  return {
    progress: Object.values(mergedProgress),
    attempts: mergedAttempts,
    revisions: Array.from(revMap.values()),
    dailyActivity: Object.values(mergedDaily),
    routine: existing.routine.length ? existing.routine : incoming.data.routine,
    flexibleFocus: existing.flexibleFocus ?? incoming.data.flexibleFocus,
    preferences: {
      ...existing.preferences,
      customPatterns: mergedCustomPatterns,
    },
    bankOverrides: mergedOverrides,
  };
}
