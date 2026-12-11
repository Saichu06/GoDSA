import type {
  Attempt,
  DailyActivity,
  Difficulty,
  Platform,
  Problem,
  ProblemCompanySummary,
  ProblemProgress,
  Revision,
} from '../types/models';
import { toLocalDateKey } from './time';

/**
 * Enforces the strict GoDSA rule: a solution obtained after viewing the editorial
 * NEVER counts as an independent solve.
 */
export function isStrictlyIndependentAttempt(attempt: Attempt): boolean {
  return Boolean(attempt.independent && !attempt.solutionViewed);
}

export function isSolvedStatus(status?: string): boolean {
  return status === 'Solved' || status === 'Mastered' || status === 'Needs Revision';
}

/**
 * Weighted Problem Mastery (0.0 to 1.0):
 * - Not Started / Attempted only: 0.00
 * - Solved (assisted / editorial viewed / manual status without independent attempt): 0.45
 * - Independently solved (no solution viewed): 0.75
 * - +0.15 for 1 independent revision pass, +0.25 for 2+ independent passes or Mastered status (capped at 1.0)
 */
export function computeProblemMasteryScore(
  progress: ProblemProgress | undefined,
  problemAttempts: Attempt[],
  problemRevisions: Revision[]
): number {
  const status = progress?.status ?? 'Not Started';
  if (status === 'Not Started' || status === 'Attempted') {
    return 0;
  }

  const hasIndependentAttempt = problemAttempts.some(isStrictlyIndependentAttempt);
  const independentRevPasses = problemRevisions.filter(
    (r) => r.result === 'independent_pass'
  ).length;

  let score = hasIndependentAttempt ? 0.75 : 0.45;
  if (status === 'Needs Revision') {
    score = Math.min(score, 0.5);
  }
  if (independentRevPasses >= 2 || status === 'Mastered') {
    score = Math.min(1, score + 0.25);
  } else if (independentRevPasses === 1) {
    score = Math.min(1, score + 0.15);
  }
  return score;
}

export interface CategoryStats {
  name: string;
  total: number;
  attempted: number;
  solved: number;
  independentlySolved: number;
  assistedSolved: number;
  revisionPending: number;
  mastered: number;
  masteryPercent: number;
  independentRate: number | null;
  failedOrStruggledCount: number;
  avgActiveSeconds: number | null;
}

export function computeCategoryStats(
  problems: Problem[],
  groupExtractor: (p: Problem) => string[],
  progressMap: Record<string, ProblemProgress>,
  attempts: Attempt[],
  revisions: Revision[],
  todayKey: string = toLocalDateKey()
): CategoryStats[] {
  const attemptsByProblem = new Map<string, Attempt[]>();
  for (const a of attempts) {
    const arr = attemptsByProblem.get(a.problemId) ?? [];
    arr.push(a);
    attemptsByProblem.set(a.problemId, arr);
  }

  const revisionsByProblem = new Map<string, Revision[]>();
  for (const r of revisions) {
    const arr = revisionsByProblem.get(r.problemId) ?? [];
    arr.push(r);
    revisionsByProblem.set(r.problemId, arr);
  }

  const groups = new Map<string, Problem[]>();
  for (const p of problems) {
    for (const g of groupExtractor(p)) {
      const list = groups.get(g) ?? [];
      list.push(p);
      groups.set(g, list);
    }
  }

  const results: CategoryStats[] = [];
  for (const [name, list] of groups.entries()) {
    let attempted = 0;
    let solved = 0;
    let independentlySolved = 0;
    let assistedSolved = 0;
    let revisionPending = 0;
    let mastered = 0;
    let masterySum = 0;
    let failedOrStruggled = 0;
    let activeSecSum = 0;
    let activeSecCount = 0;

    for (const p of list) {
      const prog = progressMap[p.id];
      const pAttempts = attemptsByProblem.get(p.id) ?? [];
      const pRevs = revisionsByProblem.get(p.id) ?? [];
      const status = prog?.status ?? 'Not Started';

      if (status !== 'Not Started' || pAttempts.length > 0) attempted++;

      const solvedFlag = isSolvedStatus(status);
      if (solvedFlag) {
        solved++;
        if (pAttempts.some(isStrictlyIndependentAttempt)) {
          independentlySolved++;
        } else {
          assistedSolved++;
        }
      }
      if (status === 'Mastered') mastered++;

      const hasPendingRev = pRevs.some(
        (r) => !r.completedAt && r.result === 'pending' && r.dueAt <= todayKey
      );
      if (hasPendingRev || status === 'Needs Revision') revisionPending++;

      masterySum += computeProblemMasteryScore(prog, pAttempts, pRevs);

      for (const a of pAttempts) {
        if (!isStrictlyIndependentAttempt(a)) failedOrStruggled++;
        if (a.activeSeconds > 0) {
          activeSecSum += a.activeSeconds;
          activeSecCount++;
        }
      }
      for (const r of pRevs) {
        if (r.result === 'struggled') failedOrStruggled++;
      }
    }

    const total = list.length;
    results.push({
      name,
      total,
      attempted,
      solved,
      independentlySolved,
      assistedSolved,
      revisionPending,
      mastered,
      masteryPercent: total > 0 ? Math.round((masterySum / total) * 100) : 0,
      independentRate:
        solved > 0 ? Math.round((independentlySolved / solved) * 100) : null,
      failedOrStruggledCount: failedOrStruggled,
      avgActiveSeconds:
        activeSecCount > 0 ? Math.round(activeSecSum / activeSecCount) : null,
    });
  }

  return results.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export interface CoreAnalytics {
  totalProblems: number;
  totalSolved: number;
  totalAttempted: number;
  totalMastered: number;
  independentlySolvedProblems: number;
  assistedSolvedProblems: number;
  independentSolveRate: number | null; // % across solved problems or recorded attempts
  totalAttempts: number;
  independentAttempts: number;
  assistedAttempts: number;
  avgActiveSeconds: number | null;
  totalActiveSeconds: number;
  firstAttemptSuccessRate: number | null;
  revisionsCompleted: number;
  revisionsPassedIndependently: number;
  revisionRetentionRate: number | null;
  revisionsDueNow: number;
  weeklyActiveDays: number;
  byDifficulty: Record<Difficulty, { total: number; solved: number; independent: number }>;
  byPlatform: Record<Platform, { total: number; solved: number }>;
}

export function computeCoreAnalytics(
  problems: Problem[],
  progressMap: Record<string, ProblemProgress>,
  attempts: Attempt[],
  revisions: Revision[],
  dailyActivity: Record<string, DailyActivity>,
  todayKey: string = toLocalDateKey()
): CoreAnalytics {
  const attemptsByProblem = new Map<string, Attempt[]>();
  for (const a of attempts) {
    const arr = attemptsByProblem.get(a.problemId) ?? [];
    arr.push(a);
    attemptsByProblem.set(a.problemId, arr);
  }

  let totalSolved = 0;
  let totalAttempted = 0;
  let totalMastered = 0;
  let independentlySolvedProblems = 0;
  let assistedSolvedProblems = 0;
  let firstAttemptSuccessCount = 0;
  let problemsWithAttemptsCount = 0;

  const byDifficulty: Record<
    Difficulty,
    { total: number; solved: number; independent: number }
  > = {
    Easy: { total: 0, solved: 0, independent: 0 },
    Medium: { total: 0, solved: 0, independent: 0 },
    Hard: { total: 0, solved: 0, independent: 0 },
  };

  const byPlatform: Record<Platform, { total: number; solved: number }> = {
    LeetCode: { total: 0, solved: 0 },
    GeeksforGeeks: { total: 0, solved: 0 },
    HackerRank: { total: 0, solved: 0 },
    Other: { total: 0, solved: 0 },
  };

  for (const p of problems) {
    byDifficulty[p.difficulty].total++;
    byPlatform[p.platform].total++;

    const prog = progressMap[p.id];
    const pAttempts = attemptsByProblem.get(p.id) ?? [];
    const status = prog?.status ?? 'Not Started';

    if (status !== 'Not Started' || pAttempts.length > 0) totalAttempted++;
    if (status === 'Mastered') totalMastered++;

    if (isSolvedStatus(status)) {
      totalSolved++;
      byDifficulty[p.difficulty].solved++;
      byPlatform[p.platform].solved++;
      const hasIndep = pAttempts.some(isStrictlyIndependentAttempt);
      if (hasIndep) {
        independentlySolvedProblems++;
        byDifficulty[p.difficulty].independent++;
      } else {
        assistedSolvedProblems++;
      }
    }

    if (pAttempts.length > 0) {
      problemsWithAttemptsCount++;
      const earliest = [...pAttempts].sort((a, b) =>
        a.startedAt.localeCompare(b.startedAt)
      )[0];
      if (isStrictlyIndependentAttempt(earliest) && earliest.attemptsCount <= 1) {
        firstAttemptSuccessCount++;
      }
    }
  }

  const independentAttempts = attempts.filter(isStrictlyIndependentAttempt).length;
  const assistedAttempts = attempts.length - independentAttempts;
  const totalActiveSeconds = attempts.reduce((acc, a) => acc + a.activeSeconds, 0);
  const avgActiveSeconds =
    attempts.length > 0 ? Math.round(totalActiveSeconds / attempts.length) : null;

  const completedRevs = revisions.filter((r) => r.completedAt && r.result !== 'pending');
  const passedIndepRevs = completedRevs.filter(
    (r) => r.result === 'independent_pass'
  ).length;
  const revisionsDueNow = revisions.filter(
    (r) => !r.completedAt && r.result === 'pending' && r.dueAt <= todayKey
  ).length;

  // Weekly consistency: count active days in the last 7 local days
  let weeklyActiveDays = 0;
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = toLocalDateKey(dt);
    const act = dailyActivity[key];
    if (act && (act.activeSeconds > 0 || act.problemsAttempted > 0 || act.problemsSolved > 0)) {
      weeklyActiveDays++;
    }
  }

  // Independent solve rate: based on recorded attempts if attempts exist, else solved problems
  const independentSolveRate =
    attempts.length > 0
      ? Math.round((independentAttempts / attempts.length) * 100)
      : totalSolved > 0
        ? Math.round((independentlySolvedProblems / totalSolved) * 100)
        : null;

  return {
    totalProblems: problems.length,
    totalSolved,
    totalAttempted,
    totalMastered,
    independentlySolvedProblems,
    assistedSolvedProblems,
    independentSolveRate,
    totalAttempts: attempts.length,
    independentAttempts,
    assistedAttempts,
    avgActiveSeconds,
    totalActiveSeconds,
    firstAttemptSuccessRate:
      problemsWithAttemptsCount > 0
        ? Math.round((firstAttemptSuccessCount / problemsWithAttemptsCount) * 100)
        : null,
    revisionsCompleted: completedRevs.length,
    revisionsPassedIndependently: passedIndepRevs,
    revisionRetentionRate:
      completedRevs.length > 0
        ? Math.round((passedIndepRevs / completedRevs.length) * 100)
        : null,
    revisionsDueNow,
    weeklyActiveDays,
    byDifficulty,
    byPlatform,
  };
}

export interface CompanyCoverageRow {
  company: string;
  totalQuestions: number;
  solved: number;
  independentlySolved: number;
  coveragePercent: number;
  datasetCount: number;
  reportedTagCount: number;
}

export function computeCompanyCoverage(
  problems: Problem[],
  companyMap: Record<string, ProblemCompanySummary[]>,
  progressMap: Record<string, ProblemProgress>,
  attempts: Attempt[]
): CompanyCoverageRow[] {
  const indepProblemIds = new Set(
    attempts.filter(isStrictlyIndependentAttempt).map((a) => a.problemId)
  );
  const byCompany = new Map<
    string,
    {
      total: number;
      solved: number;
      indep: number;
      datasetCount: number;
      reportedTagCount: number;
    }
  >();

  for (const p of problems) {
    const entries = companyMap[p.id] ?? [];
    const solved = isSolvedStatus(progressMap[p.id]?.status);
    const indep = solved && indepProblemIds.has(p.id);

    for (const e of entries) {
      const cur = byCompany.get(e.company) ?? {
        total: 0,
        solved: 0,
        indep: 0,
        datasetCount: 0,
        reportedTagCount: 0,
      };
      cur.total++;
      if (solved) cur.solved++;
      if (indep) cur.indep++;
      if (Object.keys(e.frequencies).length > 0) cur.datasetCount++;
      if (e.isReportedTag) cur.reportedTagCount++;
      byCompany.set(e.company, cur);
    }
  }

  return Array.from(byCompany.entries())
    .map(([company, v]) => ({
      company,
      totalQuestions: v.total,
      solved: v.solved,
      independentlySolved: v.indep,
      coveragePercent: v.total > 0 ? Math.round((v.solved / v.total) * 100) : 0,
      datasetCount: v.datasetCount,
      reportedTagCount: v.reportedTagCount,
    }))
    .sort((a, b) => b.totalQuestions - a.totalQuestions || a.company.localeCompare(b.company));
}
