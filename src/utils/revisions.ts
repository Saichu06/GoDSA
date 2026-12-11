import type { Revision, RevisionResult } from '../types/models';
import { addDaysToDateKey, toLocalDateKey } from './time';

// Default spaced repetition schedule: Day 1 -> Day 3 -> Day 7 -> Day 14 -> Day 30
export const REVISION_INTERVALS = [1, 3, 7, 14, 30] as const;

export function createInitialRevision(
  problemId: string,
  solvedIndependently: boolean,
  todayKey: string = toLocalDateKey()
): Revision {
  // Independent solve starts at stage 0 (Day 1) or stage 1 (Day 3) -> keeping Day 1 as stage 0 per default schedule
  const stage = solvedIndependently ? 0 : 0;
  const intervalDays = REVISION_INTERVALS[stage];
  return {
    id: `rev-${problemId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    problemId,
    dueAt: addDaysToDateKey(todayKey, intervalDays),
    completedAt: null,
    result: 'pending',
    stage,
    intervalDays,
    createdAt: new Date().toISOString(),
  };
}

export function completeAndScheduleNextRevision(
  revision: Revision,
  result: Exclude<RevisionResult, 'pending'>,
  todayKey: string = toLocalDateKey()
): {
  completed: Revision;
  next: Revision | null;
  promotedToMastered: boolean;
} {
  const completed: Revision = {
    ...revision,
    completedAt: new Date().toISOString(),
    result,
  };

  if (result === 'independent_pass') {
    const nextStage = revision.stage + 1;
    if (nextStage >= REVISION_INTERVALS.length) {
      // Completed Day 30 independently -> Mastered!
      return { completed, next: null, promotedToMastered: true };
    }
    const intervalDays = REVISION_INTERVALS[nextStage];
    return {
      completed,
      next: {
        id: `rev-${revision.problemId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        problemId: revision.problemId,
        dueAt: addDaysToDateKey(todayKey, intervalDays),
        completedAt: null,
        result: 'pending',
        stage: nextStage,
        intervalDays,
        createdAt: new Date().toISOString(),
      },
      promotedToMastered: false,
    };
  }

  if (result === 'assisted_pass') {
    // Repeat current stage (or step back 1 if past stage 1)
    const nextStage = Math.max(0, revision.stage - (revision.stage >= 2 ? 1 : 0));
    const intervalDays = REVISION_INTERVALS[nextStage];
    return {
      completed,
      next: {
        id: `rev-${revision.problemId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        problemId: revision.problemId,
        dueAt: addDaysToDateKey(todayKey, intervalDays),
        completedAt: null,
        result: 'pending',
        stage: nextStage,
        intervalDays,
        createdAt: new Date().toISOString(),
      },
      promotedToMastered: false,
    };
  }

  // Struggled: reschedule earlier (reset to Day 1 / stage 0)
  const intervalDays = REVISION_INTERVALS[0];
  return {
    completed,
    next: {
      id: `rev-${revision.problemId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      problemId: revision.problemId,
      dueAt: addDaysToDateKey(todayKey, intervalDays),
      completedAt: null,
      result: 'pending',
      stage: 0,
      intervalDays,
      createdAt: new Date().toISOString(),
    },
    promotedToMastered: false,
  };
}

export function classifyPendingRevision(
  rev: Revision,
  todayKey: string = toLocalDateKey()
): 'overdue' | 'due_today' | 'upcoming' | 'completed' {
  if (rev.completedAt || rev.result !== 'pending') return 'completed';
  if (rev.dueAt < todayKey) return 'overdue';
  if (rev.dueAt === todayKey) return 'due_today';
  return 'upcoming';
}
