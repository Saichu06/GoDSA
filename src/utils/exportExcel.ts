import * as XLSX from 'xlsx';
import type {
  Attempt,
  DailyActivity,
  Problem,
  ProblemCompanySummary,
  ProblemProgress,
  Revision,
} from '../types/models';
import {
  computeCategoryStats,
  computeCompanyCoverage,
  computeCoreAnalytics,
  isStrictlyIndependentAttempt,
} from './metrics';
import { toLocalDateKey } from './time';

export function exportWorkbookXlsx(data: {
  problems: Problem[];
  companyMap: Record<string, ProblemCompanySummary[]>;
  progress: Record<string, ProblemProgress>;
  attempts: Attempt[];
  revisions: Revision[];
  dailyActivity: Record<string, DailyActivity>;
}): void {
  const wb = XLSX.utils.book_new();
  const problemById = new Map(data.problems.map((p) => [p.id, p]));
  const analytics = computeCoreAnalytics(
    data.problems,
    data.progress,
    data.attempts,
    data.revisions,
    data.dailyActivity
  );
  const topicStats = computeCategoryStats(
    data.problems,
    (p) => [p.topic],
    data.progress,
    data.attempts,
    data.revisions
  );
  const patternStats = computeCategoryStats(
    data.problems,
    (p) => p.patternIds,
    data.progress,
    data.attempts,
    data.revisions
  );
  const companyStats = computeCompanyCoverage(
    data.problems,
    data.companyMap,
    data.progress,
    data.attempts
  );

  // 1. Dashboard
  const dashboardRows = [
    { Metric: 'Export Date', Value: toLocalDateKey() },
    { Metric: 'Curated Question Bank Size', Value: analytics.totalProblems },
    { Metric: 'Total Solved', Value: analytics.totalSolved },
    { Metric: 'Independently Solved Problems', Value: analytics.independentlySolvedProblems },
    { Metric: 'Assisted / Manual Solved Problems', Value: analytics.assistedSolvedProblems },
    { Metric: 'Mastered Problems', Value: analytics.totalMastered },
    {
      Metric: 'Independent Solve Rate (%)',
      Value: analytics.independentSolveRate ?? 0,
    },
    { Metric: 'Total Recorded Attempts', Value: analytics.totalAttempts },
    { Metric: 'Total Active Practice Time (Minutes)', Value: Math.round(analytics.totalActiveSeconds / 60) },
    {
      Metric: 'Average Active Solving Time (Minutes)',
      Value: analytics.avgActiveSeconds !== null ? Number((analytics.avgActiveSeconds / 60).toFixed(1)) : 0,
    },
    {
      Metric: 'First-Attempt Success Rate (%)',
      Value: analytics.firstAttemptSuccessRate ?? 0,
    },
    { Metric: 'Revisions Completed', Value: analytics.revisionsCompleted },
    {
      Metric: 'Revision Retention Rate (%)',
      Value: analytics.revisionRetentionRate ?? 0,
    },
    { Metric: 'Revisions Due Now', Value: analytics.revisionsDueNow },
    { Metric: 'Weekly Consistency (Active Days / 7)', Value: analytics.weeklyActiveDays },
  ];
  const wsDashboard = XLSX.utils.json_to_sheet(dashboardRows);
  wsDashboard['!cols'] = [{ wch: 40 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsDashboard, 'Dashboard');

  // 2. Problem Bank
  const bankRows = data.problems.map((p) => {
    const prog = data.progress[p.id];
    const cos = data.companyMap[p.id] ?? [];
    const topCos = cos.slice(0, 8).map((c) => c.company).join(', ');
    const maxAllFreq = cos.reduce<number | null>((best, c) => {
      const f = c.frequencies.all;
      return typeof f === 'number' && (best === null || f > best) ? f : best;
    }, null);
    return {
      '#': p.order,
      ID: p.id,
      Title: p.title,
      Platform: p.platform,
      'Platform ID': p.platformId ?? '',
      Topic: p.topic,
      Patterns: p.patternIds.join('; '),
      Difficulty: p.difficulty,
      Priority: p.priority,
      Status: prog?.status ?? 'Not Started',
      'Company Count': cos.length,
      'Max All-Time Frequency': maxAllFreq ?? '',
      'Top Companies': topCos,
      Sources: p.sourceIds.join(', '),
      'Source Updated': p.sourceUpdatedAt,
      URL: p.url,
      Notes: prog?.notes ?? '',
      'Last Solved Date': prog?.lastSolvedAt ? prog.lastSolvedAt.slice(0, 10) : '',
    };
  });
  const wsBank = XLSX.utils.json_to_sheet(bankRows);
  wsBank['!cols'] = [
    { wch: 5 }, { wch: 28 }, { wch: 38 }, { wch: 14 }, { wch: 11 },
    { wch: 18 }, { wch: 32 }, { wch: 10 }, { wch: 10 }, { wch: 15 },
    { wch: 13 }, { wch: 18 }, { wch: 36 }, { wch: 28 }, { wch: 14 },
    { wch: 48 }, { wch: 30 }, { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsBank, 'Problem Bank');

  // 3. Attempt History
  const attemptRows = data.attempts.map((a) => {
    const p = problemById.get(a.problemId);
    return {
      'Attempt ID': a.id,
      'Problem ID': a.problemId,
      Problem: p?.title ?? a.problemId,
      Topic: p?.topic ?? '',
      Difficulty: p?.difficulty ?? '',
      'Started At': a.startedAt,
      'Finished At': a.finishedAt,
      'Active Seconds': a.activeSeconds,
      'Elapsed Seconds': a.elapsedSeconds,
      'First Approach Seconds': a.firstApproachSeconds ?? '',
      'Strictly Independent': isStrictlyIndependentAttempt(a) ? 'Yes' : 'No',
      'Hints Used': a.hintsUsed ? 'Yes' : 'No',
      'Solution Viewed': a.solutionViewed ? 'Yes' : 'No',
      'Attempts Required': a.attemptsCount,
      'Time Complexity': a.timeComplexity,
      'Space Complexity': a.spaceComplexity,
      'Confidence (1-5)': a.confidence,
      'Is Revision': a.isRevision ? 'Yes' : 'No',
      Notes: a.notes,
    };
  });
  const wsAttempts = XLSX.utils.json_to_sheet(
    attemptRows.length
      ? attemptRows
      : [{ 'Attempt ID': '', Problem: 'No attempts recorded yet' }]
  );
  XLSX.utils.book_append_sheet(wb, wsAttempts, 'Attempt History');

  // 4. Topic Analytics
  const wsTopics = XLSX.utils.json_to_sheet(
    topicStats.map((t) => ({
      Topic: t.name,
      'Total Questions': t.total,
      Attempted: t.attempted,
      Solved: t.solved,
      'Independently Solved': t.independentlySolved,
      'Assisted Solved': t.assistedSolved,
      Mastered: t.mastered,
      'Revision Pending': t.revisionPending,
      'Mastery (%)': t.masteryPercent,
      'Independent Rate (%)': t.independentRate ?? '',
      'Avg Active Seconds': t.avgActiveSeconds ?? '',
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsTopics, 'Topic Analytics');

  // 5. Pattern Analytics
  const wsPatterns = XLSX.utils.json_to_sheet(
    patternStats.map((t) => ({
      Pattern: t.name,
      'Total Questions': t.total,
      Attempted: t.attempted,
      Solved: t.solved,
      'Independently Solved': t.independentlySolved,
      'Assisted Solved': t.assistedSolved,
      Mastered: t.mastered,
      'Revision Pending': t.revisionPending,
      'Mastery (%)': t.masteryPercent,
      'Independent Rate (%)': t.independentRate ?? '',
      'Avg Active Seconds': t.avgActiveSeconds ?? '',
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsPatterns, 'Pattern Analytics');

  // 6. Company Analytics
  const wsCompanies = XLSX.utils.json_to_sheet(
    companyStats.map((c) => ({
      Company: c.company,
      'Associated Questions (of 200)': c.totalQuestions,
      Solved: c.solved,
      'Independently Solved': c.independentlySolved,
      'Coverage (%)': c.coveragePercent,
      'Dataset Frequency Records': c.datasetCount,
      'Reported Tag Records': c.reportedTagCount,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsCompanies, 'Company Analytics');

  // 7. Revision Schedule
  const revRows = data.revisions.map((r) => {
    const p = problemById.get(r.problemId);
    return {
      'Revision ID': r.id,
      Problem: p?.title ?? r.problemId,
      Topic: p?.topic ?? '',
      'Stage Index': r.stage,
      'Interval (Days)': r.intervalDays,
      'Due Date': r.dueAt,
      'Completed At': r.completedAt ?? '',
      Result: r.result,
    };
  });
  const wsRevisions = XLSX.utils.json_to_sheet(
    revRows.length ? revRows : [{ 'Revision ID': '', Problem: 'No revisions scheduled yet' }]
  );
  XLSX.utils.book_append_sheet(wb, wsRevisions, 'Revision Schedule');

  // 8. Daily Activity
  const dailyRows = Object.values(data.dailyActivity)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((d) => ({
      Date: d.date,
      'Active Seconds': d.activeSeconds,
      'Active Minutes': Number((d.activeSeconds / 60).toFixed(1)),
      'Problems Solved': d.problemsSolved,
      'Problems Attempted': d.problemsAttempted,
      'Revisions Completed': d.revisionsCompleted,
    }));
  const wsDaily = XLSX.utils.json_to_sheet(
    dailyRows.length ? dailyRows : [{ Date: '', 'Active Seconds': 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsDaily, 'Daily Activity');

  XLSX.writeFile(wb, `GoDSA_Workbook_${toLocalDateKey()}.xlsx`);
}
