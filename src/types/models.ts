export type Platform = 'LeetCode' | 'GeeksforGeeks' | 'HackerRank' | 'Other';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type Priority = 'High' | 'Medium' | 'Low';

export type ProblemStatus =
  | 'Not Started'
  | 'Attempted'
  | 'Solved'
  | 'Needs Revision'
  | 'Mastered';

export type CompanyTimeframe = '30d' | '90d' | '6m' | 'gt6m' | 'all';

export type CompanyDataType =
  | 'dataset_frequency'
  | 'reported_tag'
  | 'verified_interview';

export interface SourceInfo {
  id: string;
  name: string;
  url: string;
  updatedAt: string;
  rawCount: number;
  notes: string;
}

export interface TimeframeInfo {
  id: CompanyTimeframe;
  label: string;
  csvFile: string;
}

export interface Problem {
  id: string;
  order: number;
  title: string;
  platform: Platform;
  platformId: string | null;
  slug: string;
  url: string;
  topic: string;
  topicIds: string[];
  patternIds: string[];
  difficulty: Difficulty;
  priority: Priority;
  sourceIds: string[];
  sourceUpdatedAt: string;
  sourceMeta: Record<string, Record<string, unknown>>;
  remarks: string;
  isCurated: boolean;
  isUserEdited?: boolean;
  isCustomReplacement?: boolean;
  addedAt?: string;
}

export interface CompanyTag {
  problemId: string;
  company: string;
  source: string;
  dataType: CompanyDataType;
  timeframe: CompanyTimeframe | 'reported';
  frequency: number | null;
  updatedAt: string;
  reference: string;
}

export interface ProblemCompanySummary {
  company: string;
  frequencies: Partial<Record<CompanyTimeframe, number>>;
  isReportedTag: boolean;
  isVerifiedInterview?: boolean;
  source: string;
  updatedAt: string;
  reference: string;
}

export interface ProblemProgress {
  problemId: string;
  status: ProblemStatus;
  notes: string;
  addedAt: string;
  updatedAt: string;
  lastSolvedAt: string | null;
}

export interface Attempt {
  id: string;
  problemId: string;
  startedAt: string;
  finishedAt: string;
  activeSeconds: number;
  elapsedSeconds: number;
  firstApproachSeconds: number | null;
  independent: boolean;
  hintsUsed: boolean;
  solutionViewed: boolean;
  attemptsCount: number;
  timeComplexity: string;
  spaceComplexity: string;
  confidence: 1 | 2 | 3 | 4 | 5;
  notes: string;
  isRevision?: boolean;
  revisionId?: string | null;
}

export interface TimerSegment {
  start: number;
  end: number | null;
}

export interface ActiveSession {
  id: string;
  problemId: string;
  startedAt: number;
  segments: TimerSegment[];
  status: 'running' | 'paused';
  firstApproachSeconds: number | null;
  isRevision: boolean;
  revisionId: string | null;
}

export type RevisionResult =
  | 'pending'
  | 'independent_pass'
  | 'assisted_pass'
  | 'struggled';

export interface Revision {
  id: string;
  problemId: string;
  dueAt: string; // ISO date string YYYY-MM-DD
  completedAt: string | null;
  result: RevisionResult;
  stage: number; // 0=Day1, 1=Day3, 2=Day7, 3=Day14, 4=Day30
  intervalDays: number;
  createdAt: string;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD local date
  activeSeconds: number;
  problemsSolved: number;
  problemsAttempted: number;
  revisionsCompleted: number;
}

export interface RoutineEntry {
  weekday: number; // 0=Sunday, 1=Monday ... 6=Saturday
  label: string;
  topicIds: string[];
  targetCount: number;
}

export interface FlexibleFocus {
  date: string; // YYYY-MM-DD
  topicIds: string[];
  queueProblemIds: string[];
  targetCount: number;
  carryForward: boolean;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  focusMode: 'routine' | 'flexible';
  dailyTarget: number;
  defaultCompanyTimeframe: CompanyTimeframe;
  customPatterns: string[];
  bankSchemaVersion: string;
}

export interface BankOverrides {
  editedProblems: Record<string, Partial<Problem>>;
  replacedProblems: Record<string, Problem>; // replacedId -> newProblem (maintains exact 200 cap)
  customCompanyEntries: Record<string, ProblemCompanySummary[]>; // problemId -> imported/added company entries
}

export interface BackupPayload {
  app: 'GoDSA';
  schemaVersion: string;
  exportedAt: string;
  counts: {
    progress: number;
    attempts: number;
    revisions: number;
    dailyActivity: number;
    routine: number;
    editedProblems: number;
    replacedProblems: number;
  };
  data: {
    progress: ProblemProgress[];
    attempts: Attempt[];
    revisions: Revision[];
    dailyActivity: DailyActivity[];
    routine: RoutineEntry[];
    flexibleFocus: FlexibleFocus | null;
    preferences: UserPreferences;
    bankOverrides: BankOverrides;
  };
}

export type NavSection =
  | 'dashboard'
  | 'problems'
  | 'topics'
  | 'practice'
  | 'revision'
  | 'analytics'
  | 'backup';
