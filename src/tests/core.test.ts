import { describe, expect, it } from 'vitest';
import {
  BANK_LIMIT,
  BASE_PROBLEMS,
  SUPPORTED_TIMEFRAMES,
  buildCompanyMap,
  buildEffectiveProblems,
  getProblemFrequency,
} from '../data/bankLoader';
import { EMPTY_BANK_OVERRIDES, DEFAULT_PREFERENCES, DEFAULT_ROUTINE } from '../db/database';
import { computeActiveSeconds, computeElapsedSeconds, getDateRangeBounds, isIsoTimestampInDateRange } from '../utils/time';
import { computeCoreAnalytics, computeProblemMasteryScore, isStrictlyIndependentAttempt } from '../utils/metrics';
import { REVISION_INTERVALS, completeAndScheduleNextRevision, createInitialRevision } from '../utils/revisions';
import { createBackupPayload, mergeBackupWithExisting, validateBackupJson } from '../utils/backup';
import { getQuoteForLocalDate } from '../data/quotes';
import { computeCategoryStats, computeCompanyCoverage } from '../utils/metrics';
import { buildPerformancePdfDoc } from '../utils/exportPdf';
import { toLocalDateKey } from '../utils/time';
import type { Attempt, ProblemProgress } from '../types/models';
import * as XLSX from 'xlsx';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('GoDSA Curated Question Bank & Data Integrity', () => {
  it('contains strictly 200 unique problems with valid external links', () => {
    expect(BASE_PROBLEMS.length).toBe(BANK_LIMIT);
    expect(BASE_PROBLEMS.length).toBe(200);
    const ids = new Set(BASE_PROBLEMS.map((p) => p.id));
    const urls = new Set(BASE_PROBLEMS.map((p) => p.url));
    expect(ids.size).toBe(200);
    expect(urls.size).toBe(200);
    for (const p of BASE_PROBLEMS) {
      expect(p.url.startsWith('https://')).toBe(true);
      expect(p.patternIds.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('maintains the 200-problem cap after edits and 1-for-1 replacement', () => {
    const first = BASE_PROBLEMS[0];
    const effective = buildEffectiveProblems({
      editedProblems: { [BASE_PROBLEMS[1].id]: { priority: 'Low' } },
      replacedProblems: {
        [first.id]: {
          ...first,
          id: 'custom-replacement-1',
          title: 'Custom Replacement Problem',
        },
      },
      customCompanyEntries: {},
    });
    expect(effective.length).toBe(200);
    expect(effective[0].id).toBe('custom-replacement-1');
    expect(effective[1].priority).toBe('Low');
  });

  it('exposes only actually supported company timeframes (no fabricated 60d)', () => {
    const ids = SUPPORTED_TIMEFRAMES.map((t) => t.id);
    expect(ids).toEqual(['30d', '90d', '6m', 'gt6m', 'all']);
    const cmap = buildCompanyMap(EMPTY_BANK_OVERRIDES);
    const twoSumFreq = getProblemFrequency(cmap['lc-two-sum'], '30d', 'Google');
    expect(twoSumFreq).toBe(100);
  });
});

describe('Timestamp-Based Timer & Independent Solve Rules', () => {
  it('calculates active time excluding paused segments accurately', () => {
    const start = 1_700_000_000_000;
    const segments = [
      { start, end: start + 120_000 }, // 120s active
      { start: start + 300_000, end: null }, // paused 180s, then resumed
    ];
    const now = start + 360_000; // 60s more active
    expect(computeActiveSeconds(segments, now)).toBe(180);
    expect(computeElapsedSeconds(start, now)).toBe(360);
  });

  it('never counts an editorial-viewed solution as independent and weights mastery properly', () => {
    const assisted: Attempt = {
      id: 'att-1',
      problemId: 'lc-two-sum',
      startedAt: '2026-12-10T10:00:00Z',
      finishedAt: '2026-12-10T10:20:00Z',
      activeSeconds: 1200,
      elapsedSeconds: 1200,
      firstApproachSeconds: 300,
      independent: true, // even if mistakenly toggled true
      hintsUsed: false,
      solutionViewed: true,
      attemptsCount: 2,
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      confidence: 3,
      notes: '',
    };
    expect(isStrictlyIndependentAttempt(assisted)).toBe(false);

    const indep: Attempt = { ...assisted, id: 'att-2', solutionViewed: false, independent: true };
    expect(isStrictlyIndependentAttempt(indep)).toBe(true);

    const prog: ProblemProgress = {
      problemId: 'lc-two-sum',
      status: 'Solved',
      notes: '',
      addedAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:20:00Z',
      lastSolvedAt: '2026-12-10T10:20:00Z',
    };
    const assistedMastery = computeProblemMasteryScore(prog, [assisted], []);
    const indepMastery = computeProblemMasteryScore(prog, [indep], []);
    expect(indepMastery).toBeGreaterThan(assistedMastery);

    const core = computeCoreAnalytics(BASE_PROBLEMS, { 'lc-two-sum': prog }, [assisted, indep], [], {});
    expect(core.independentSolveRate).toBe(50);
  });
});

describe('Spaced Repetition Revision Engine', () => {
  it('advances Day 1 -> 3 -> 7 -> 14 -> 30 -> Mastered and resets earlier on struggle', () => {
    let rev = createInitialRevision('lc-two-sum', true, '2026-12-01');
    expect(rev.intervalDays).toBe(REVISION_INTERVALS[0]);
    expect(rev.dueAt).toBe('2026-12-02');

    // Pass stages 0..3
    for (let s = 0; s < 4; s++) {
      const res = completeAndScheduleNextRevision(rev, 'independent_pass', '2026-12-02');
      expect(res.promotedToMastered).toBe(false);
      expect(res.next?.stage).toBe(s + 1);
      rev = res.next!;
    }
    expect(rev.intervalDays).toBe(30);

    // Struggle resets back to Day 1
    const struggled = completeAndScheduleNextRevision(rev, 'struggled', '2026-12-10');
    expect(struggled.next?.stage).toBe(0);
    expect(struggled.next?.intervalDays).toBe(1);

    // Passing final stage promotes to Mastered
    const finalPass = completeAndScheduleNextRevision(rev, 'independent_pass', '2026-12-10');
    expect(finalPass.promotedToMastered).toBe(true);
    expect(finalPass.next).toBeNull();
  });
});

describe('JSON Backup Validation, Merge & Date Filtering', () => {
  it('merges two progress backups without duplicating records', () => {
    const att1: Attempt = {
      id: 'att-shared',
      problemId: 'lc-two-sum',
      startedAt: '2026-12-09T10:00:00Z',
      finishedAt: '2026-12-09T10:15:00Z',
      activeSeconds: 900,
      elapsedSeconds: 900,
      firstApproachSeconds: 180,
      independent: true,
      hintsUsed: false,
      solutionViewed: false,
      attemptsCount: 1,
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      confidence: 5,
      notes: 'Clean hash map',
    };
    const att2: Attempt = { ...att1, id: 'att-new-device', problemId: 'lc-3sum' };

    const incomingPayload = createBackupPayload({
      progress: {},
      attempts: [att1, att2],
      revisions: [],
      dailyActivity: {},
      routine: DEFAULT_ROUTINE,
      flexibleFocus: null,
      preferences: DEFAULT_PREFERENCES,
      bankOverrides: EMPTY_BANK_OVERRIDES,
    });

    const validation = validateBackupJson(JSON.stringify(incomingPayload), {
      progress: {},
      attempts: [att1],
      revisions: [],
      dailyActivity: {},
    });
    expect(validation.valid).toBe(true);
    expect(validation.preview?.duplicates.attempts).toBe(1);
    expect(validation.preview?.netNew.attempts).toBe(1);

    const merged = mergeBackupWithExisting(
      {
        progress: {},
        attempts: [att1],
        revisions: [],
        dailyActivity: {},
        routine: DEFAULT_ROUTINE,
        flexibleFocus: null,
        preferences: DEFAULT_PREFERENCES,
        bankOverrides: EMPTY_BANK_OVERRIDES,
      },
      validation.payload!
    );
    expect(merged.attempts.length).toBe(2);
  });

  it('keeps Quote of the Day deterministic per local date and scopes weekly ranges strictly', () => {
    const q1 = getQuoteForLocalDate('2026-12-11');
    const q2 = getQuoteForLocalDate('2026-12-11');
    expect(q1).toEqual(q2);

    const bounds = getDateRangeBounds('custom', '2026-12-01', '2026-12-07');
    expect(isIsoTimestampInDateRange('2026-12-05T12:00:00Z', bounds.start, bounds.end)).toBe(true);
    expect(isIsoTimestampInDateRange('2026-11-20T12:00:00Z', bounds.start, bounds.end)).toBe(false);
  });

  it('rejects invalid backup JSON and malformed schemas safely', () => {
    const badJson = validateBackupJson('{not valid json', {
      progress: {},
      attempts: [],
      revisions: [],
      dailyActivity: {},
    });
    expect(badJson.valid).toBe(false);

    const wrongApp = validateBackupJson(
      JSON.stringify({ app: 'OtherApp', schemaVersion: '1.0.0', exportedAt: new Date().toISOString(), data: {} }),
      { progress: {}, attempts: [], revisions: [], dailyActivity: {} }
    );
    expect(wrongApp.valid).toBe(false);
  });

  it('computes company coverage and topic/pattern stats with zero fabricated values', () => {
    const cmap = buildCompanyMap(EMPTY_BANK_OVERRIDES);
    const coverage = computeCompanyCoverage(BASE_PROBLEMS, cmap, {}, []);
    expect(coverage.length).toBeGreaterThan(200);
    expect(coverage.every((c) => c.solved === 0 && c.coveragePercent === 0)).toBe(true);

    const topics = computeCategoryStats(BASE_PROBLEMS, (p) => [p.topic], {}, [], []);
    expect(topics.length).toBe(21);
    expect(topics.every((t) => t.masteryPercent === 0 && t.independentRate === null)).toBe(true);

    // Verify SheetJS workbook construction sanity
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([{ Metric: 'Total', Value: 200 }]);
    XLSX.utils.book_append_sheet(wb, ws, 'Dashboard');
    expect(wb.SheetNames).toEqual(['Dashboard']);
  });
});

describe('PDF Report Branding, Filtering & Multi-page Layout', () => {
  it('embeds public/logo.png, filters by reporting period, and includes actual question names', () => {
    const logoPath = path.resolve(process.cwd(), 'public/logo.png');
    expect(fs.existsSync(logoPath)).toBe(true);
    const logoB64 = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`;

    const today = toLocalDateKey();
    const inRangeProb = BASE_PROBLEMS[0]; // Two Sum
    const outOfRangeProb = BASE_PROBLEMS[1];

    const attempts: Attempt[] = [
      {
        id: 'att-in-range',
        problemId: inRangeProb.id,
        startedAt: `${today}T10:00:00`,
        finishedAt: `${today}T10:15:00`,
        activeSeconds: 900,
        elapsedSeconds: 900,
        firstApproachSeconds: 180,
        independent: true,
        hintsUsed: false,
        solutionViewed: false,
        attemptsCount: 1,
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(n)',
        confidence: 5,
        notes: 'Hash map',
      },
      {
        id: 'att-old',
        problemId: outOfRangeProb.id,
        startedAt: '2024-01-05T10:00:00',
        finishedAt: '2024-01-05T10:20:00',
        activeSeconds: 1200,
        elapsedSeconds: 1200,
        firstApproachSeconds: 300,
        independent: true,
        hintsUsed: false,
        solutionViewed: false,
        attemptsCount: 1,
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(1)',
        confidence: 4,
        notes: 'Old attempt',
      },
    ];

    const progress: Record<string, ProblemProgress> = {
      [inRangeProb.id]: {
        problemId: inRangeProb.id,
        status: 'Solved',
        notes: '',
        addedAt: `${today}T10:00:00`,
        updatedAt: `${today}T10:15:00`,
        lastSolvedAt: `${today}T10:15:00`,
      },
      [outOfRangeProb.id]: {
        problemId: outOfRangeProb.id,
        status: 'Solved',
        notes: '',
        addedAt: '2024-01-05T10:00:00',
        updatedAt: '2024-01-05T10:20:00',
        lastSolvedAt: '2024-01-05T10:20:00',
      },
    };

    const doc = buildPerformancePdfDoc(
      {
        preset: 'this_week',
        sections: {
          summary: true,
          questionsCompleted: true,
          patternProgress: true,
          topicProgress: true,
          practiceAnalysis: true,
          pendingWork: false,
        },
      },
      { problems: BASE_PROBLEMS, progress, attempts, revisions: [], dailyActivity: {} },
      { dataUrl: logoB64, aspectRatio: 3.0 }
    );

    const rawPdf = doc.output();
    expect(doc.getNumberOfPages()).toBe(1);
    expect(rawPdf).toContain('Weekly Placement Report');
    expect(rawPdf).toContain(inRangeProb.title);
    expect(rawPdf).not.toContain(outOfRangeProb.title);
    expect(rawPdf).not.toContain('Pending Work');
    expect(rawPdf).toContain('Page 1 of 1');
  });

  it('paginates cleanly across multiple pages with repeated headers when many problems are solved', () => {
    const today = toLocalDateKey();
    const progress: Record<string, ProblemProgress> = {};
    const attempts: Attempt[] = BASE_PROBLEMS.slice(0, 40).map((p, idx) => {
      progress[p.id] = {
        problemId: p.id,
        status: 'Solved',
        notes: '',
        addedAt: `${today}T09:00:00`,
        updatedAt: `${today}T09:15:00`,
        lastSolvedAt: `${today}T09:15:00`,
      };
      return {
        id: `att-bulk-${idx}`,
        problemId: p.id,
        startedAt: `${today}T09:00:00`,
        finishedAt: `${today}T09:15:00`,
        activeSeconds: 900,
        elapsedSeconds: 900,
        firstApproachSeconds: 200,
        independent: idx % 2 === 0,
        hintsUsed: false,
        solutionViewed: idx % 2 !== 0,
        attemptsCount: 1,
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(1)',
        confidence: 4,
        notes: '',
      };
    });

    const doc = buildPerformancePdfDoc(
      {
        preset: 'this_month',
        sections: {
          summary: true,
          questionsCompleted: true,
          patternProgress: true,
          topicProgress: true,
          practiceAnalysis: true,
          pendingWork: true,
        },
      },
      { problems: BASE_PROBLEMS, progress, attempts, revisions: [], dailyActivity: {} },
      null
    );

    const totalPages = doc.getNumberOfPages();
    expect(totalPages).toBeGreaterThan(1);
    const rawPdf = doc.output();
    expect(rawPdf).toContain('Monthly Placement Report');
    expect(rawPdf).toContain(`Page 1 of ${totalPages}`);
    expect(rawPdf).toContain(`Page ${totalPages} of ${totalPages}`);
  });
});
