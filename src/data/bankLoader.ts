import rawBank from './questionBank.json';
import type {
  BankOverrides,
  CompanyTimeframe,
  Problem,
  ProblemCompanySummary,
  SourceInfo,
  TimeframeInfo,
} from '../types/models';

interface CompactCompanyEntry {
  c: number;
  f?: Partial<Record<CompanyTimeframe, number>>;
  r?: number;
}

interface RawBankSchema {
  schemaVersion: string;
  generatedAt: string;
  totalProblems: number;
  sources: SourceInfo[];
  supportedTimeframes: TimeframeInfo[];
  companies: string[];
  problems: Problem[];
  companyMatrix: Record<string, CompactCompanyEntry[]>;
}

const bank = rawBank as unknown as RawBankSchema;

export const BANK_LIMIT = 200;
export const BANK_SCHEMA_VERSION = bank.schemaVersion;
export const BANK_GENERATED_AT = bank.generatedAt;
export const BANK_SOURCES: SourceInfo[] = bank.sources;
export const SUPPORTED_TIMEFRAMES: TimeframeInfo[] = bank.supportedTimeframes;
export const BASE_COMPANIES: string[] = bank.companies;
export const BASE_PROBLEMS: Problem[] = bank.problems;

export const ALL_TOPICS: string[] = [
  'Arrays',
  'Strings',
  'Hashing',
  'Two Pointers',
  'Sliding Window',
  'Prefix Sum',
  'Binary Search',
  'Linked Lists',
  'Stacks',
  'Queues',
  'Recursion',
  'Backtracking',
  'Trees',
  'BST',
  'Heaps',
  'Greedy',
  'Graphs',
  'Tries',
  'Dynamic Programming',
  'Bit Manipulation',
  'Segment Trees',
];

export const BASE_PATTERNS: string[] = Array.from(
  new Set(BASE_PROBLEMS.flatMap((p) => p.patternIds))
).sort();

/**
 * Hydrates base 200 curated problems + applies user edits and 1-for-1 replacements,
 * strictly preserving the 200-problem cap.
 */
export function buildEffectiveProblems(overrides: BankOverrides): Problem[] {
  const result: Problem[] = BASE_PROBLEMS.map((base) => {
    const replacement = overrides.replacedProblems[base.id];
    const target = replacement
      ? { ...replacement, order: base.order, isCustomReplacement: true }
      : base;
    const edits = overrides.editedProblems[target.id];
    if (!edits) return target;
    return {
      ...target,
      ...edits,
      id: target.id,
      order: base.order,
      isUserEdited: true,
    };
  });
  return result.slice(0, BANK_LIMIT);
}

/**
 * Hydrates company intelligence per problem from static dataset + any user-imported company updates.
 * Strictly separates Dataset Frequency (liquidslr) from Reported Company Tags (Apna College)
 * and Verified Interview History.
 */
export function buildCompanyMap(
  overrides: BankOverrides
): Record<string, ProblemCompanySummary[]> {
  const map: Record<string, ProblemCompanySummary[]> = {};

  for (const [problemId, entries] of Object.entries(bank.companyMatrix)) {
    map[problemId] = entries.map((e) => {
      const companyName = BASE_COMPANIES[e.c] ?? 'Unknown';
      const hasFreq = Boolean(e.f && Object.keys(e.f).length > 0);
      return {
        company: companyName,
        frequencies: e.f ?? {},
        isReportedTag: Boolean(e.r),
        isVerifiedInterview: false,
        source: hasFreq
          ? e.r
            ? 'liquidslr/leetcode-company-wise-problems + Apna College Sheet'
            : 'liquidslr/leetcode-company-wise-problems'
          : 'Apna College DSA Sheet (Excel)',
        updatedAt: hasFreq ? '2026-10-20' : 'Local Workbook',
        reference: hasFreq
          ? `https://github.com/liquidslr/leetcode-company-wise-problems/tree/main/${encodeURIComponent(companyName)}`
          : "Copy of DSA by Shradha Ma'am.xlsx",
      };
    });
  }

  // Merge user-imported custom company datasets without duplicating or losing base entries
  for (const [problemId, customList] of Object.entries(
    overrides.customCompanyEntries ?? {}
  )) {
    const existing = map[problemId] ? [...map[problemId]] : [];
    for (const item of customList) {
      const idx = existing.findIndex(
        (x) => x.company.toLowerCase() === item.company.toLowerCase()
      );
      if (idx >= 0) {
        existing[idx] = {
          ...existing[idx],
          frequencies: { ...existing[idx].frequencies, ...item.frequencies },
          isReportedTag: existing[idx].isReportedTag || item.isReportedTag,
          isVerifiedInterview:
            existing[idx].isVerifiedInterview || item.isVerifiedInterview,
          updatedAt: item.updatedAt || existing[idx].updatedAt,
          source: existing[idx].source.includes(item.source)
            ? existing[idx].source
            : `${existing[idx].source} + ${item.source}`,
        };
      } else {
        existing.push(item);
      }
    }
    map[problemId] = existing;
  }

  return map;
}

/**
 * Returns the numeric frequency for a problem (either for a specific company or max across companies)
 * in the selected timeframe, or null if no numeric frequency exists. Never fabricates values.
 */
export function getProblemFrequency(
  entries: ProblemCompanySummary[] | undefined,
  timeframe: CompanyTimeframe,
  companyFilter?: string
): number | null {
  if (!entries || entries.length === 0) return null;
  const filtered = companyFilter
    ? entries.filter(
        (e) => e.company.toLowerCase() === companyFilter.toLowerCase()
      )
    : entries;

  let best: number | null = null;
  for (const e of filtered) {
    const val = e.frequencies[timeframe];
    if (typeof val === 'number' && (best === null || val > best)) {
      best = val;
    }
  }
  return best;
}

export function getAllCompanyNames(
  companyMap: Record<string, ProblemCompanySummary[]>
): string[] {
  const counts = new Map<string, number>();
  for (const list of Object.values(companyMap)) {
    for (const entry of list) {
      counts.set(entry.company, (counts.get(entry.company) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
}
