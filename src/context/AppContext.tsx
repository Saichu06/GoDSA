import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ActiveSession,
  Attempt,
  BackupPayload,
  BankOverrides,
  DailyActivity,
  FlexibleFocus,
  NavSection,
  Problem,
  ProblemCompanySummary,
  ProblemProgress,
  ProblemStatus,
  Revision,
  RevisionResult,
  RoutineEntry,
  UserPreferences,
} from '../types/models';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_ROUTINE,
  EMPTY_BANK_OVERRIDES,
  deleteRevision,
  loadAllState,
  replaceAllData,
  saveActiveSession,
  saveAttempt,
  saveBankOverrides,
  saveDailyActivity,
  saveFlexibleFocus,
  savePreferences,
  saveProgress,
  saveRevision,
  saveRoutine,
} from '../db/database';
import {
  BASE_PATTERNS,
  buildCompanyMap,
  buildEffectiveProblems,
  getAllCompanyNames,
} from '../data/bankLoader';
import {
  completeAndScheduleNextRevision,
  createInitialRevision,
} from '../utils/revisions';
import { computeActiveSeconds, toLocalDateKey } from '../utils/time';
import { isStrictlyIndependentAttempt } from '../utils/metrics';
import { mergeBackupWithExisting } from '../utils/backup';

interface RecordAttemptInput {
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
  solved: boolean;
  isRevision?: boolean;
  revisionId?: string | null;
}

interface AppContextValue {
  loading: boolean;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  selectedPracticeProblemId: string | null;
  openInPractice: (problemId: string, revisionId?: string | null) => void;

  // Derived data
  problems: Problem[];
  companyMap: Record<string, ProblemCompanySummary[]>;
  allCompanies: string[];
  allPatterns: string[];

  // Persisted state
  progress: Record<string, ProblemProgress>;
  attempts: Attempt[];
  revisions: Revision[];
  dailyActivity: Record<string, DailyActivity>;
  routine: RoutineEntry[];
  flexibleFocus: FlexibleFocus;
  preferences: UserPreferences;
  activeSession: ActiveSession | null;
  bankOverrides: BankOverrides;

  // Actions
  updateProblemStatus: (problemId: string, status: ProblemStatus, notes?: string) => Promise<void>;
  updateProblemNotes: (problemId: string, notes: string) => Promise<void>;
  editProblemMetadata: (problemId: string, patch: Partial<Problem>) => Promise<void>;
  replaceCuratedProblem: (targetProblemId: string, replacement: Omit<Problem, 'order'>) => Promise<void>;
  importCompanyDataset: (entriesByProblem: Record<string, ProblemCompanySummary[]>) => Promise<number>;
  addCustomPattern: (pattern: string) => Promise<void>;

  // Practice Timer Session actions
  startSession: (problemId: string, isRevision?: boolean, revisionId?: string | null) => Promise<void>;
  pauseSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
  markFirstApproach: () => Promise<void>;
  discardSession: () => Promise<void>;
  finishAndRecordAttempt: (input: RecordAttemptInput) => Promise<void>;

  // Revisions
  completeRevisionManual: (revisionId: string, result: Exclude<RevisionResult, 'pending'>) => Promise<void>;
  scheduleManualRevision: (problemId: string, dueAt?: string) => Promise<void>;
  removeRevision: (revisionId: string) => Promise<void>;

  // Routine & Flexible Focus
  updateRoutine: (entries: RoutineEntry[]) => Promise<void>;
  updateFlexibleFocus: (patch: Partial<FlexibleFocus>) => Promise<void>;
  toggleQueueProblem: (problemId: string) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;

  // Backup & Restore
  applyBackupMerge: (payload: BackupPayload) => Promise<void>;
  applyBackupReplace: (payload: BackupPayload) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [selectedPracticeProblemId, setSelectedPracticeProblemId] = useState<string | null>(null);

  const [progress, setProgress] = useState<Record<string, ProblemProgress>>({});
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [dailyActivity, setDailyActivity] = useState<Record<string, DailyActivity>>({});
  const [routine, setRoutine] = useState<RoutineEntry[]>(DEFAULT_ROUTINE);
  const [flexibleFocusState, setFlexibleFocusState] = useState<FlexibleFocus | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [bankOverrides, setBankOverrides] = useState<BankOverrides>(EMPTY_BANK_OVERRIDES);

  useEffect(() => {
    let mounted = true;
    loadAllState().then((hydrated) => {
      if (!mounted) return;
      setProgress(hydrated.progress);
      setAttempts(hydrated.attempts);
      setRevisions(hydrated.revisions);
      setDailyActivity(hydrated.dailyActivity);
      setRoutine(hydrated.routine);
      setFlexibleFocusState(hydrated.flexibleFocus);
      setPreferences(hydrated.preferences);
      setActiveSession(hydrated.activeSession);
      setBankOverrides(hydrated.bankOverrides);
      if (hydrated.activeSession) {
        setSelectedPracticeProblemId(hydrated.activeSession.problemId);
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  const problems = useMemo(
    () => buildEffectiveProblems(bankOverrides),
    [bankOverrides]
  );

  const companyMap = useMemo(
    () => buildCompanyMap(bankOverrides),
    [bankOverrides]
  );

  const allCompanies = useMemo(() => getAllCompanyNames(companyMap), [companyMap]);

  const allPatterns = useMemo(() => {
    const set = new Set<string>([
      ...BASE_PATTERNS,
      ...problems.flatMap((p) => p.patternIds),
      ...(preferences.customPatterns ?? []),
    ]);
    return Array.from(set).sort();
  }, [problems, preferences.customPatterns]);

  // Flexible focus with automatic carry-forward support for incomplete questions
  const flexibleFocus: FlexibleFocus = useMemo(() => {
    const today = toLocalDateKey();
    if (!flexibleFocusState) {
      return {
        date: today,
        topicIds: ['Arrays'],
        queueProblemIds: [],
        targetCount: preferences.dailyTarget,
        carryForward: true,
      };
    }
    if (flexibleFocusState.date !== today) {
      const carried = flexibleFocusState.carryForward
        ? flexibleFocusState.queueProblemIds.filter((pid) => {
            const st = progress[pid]?.status;
            return st !== 'Solved' && st !== 'Mastered';
          })
        : [];
      return {
        ...flexibleFocusState,
        date: today,
        queueProblemIds: carried,
      };
    }
    return flexibleFocusState;
  }, [flexibleFocusState, preferences.dailyTarget, progress]);

  const openInPractice = (problemId: string, _revisionId?: string | null) => {
    setSelectedPracticeProblemId(problemId);
    setActiveNav('practice');
  };

  const updateProblemStatus = async (
    problemId: string,
    status: ProblemStatus,
    notes?: string
  ) => {
    const now = new Date().toISOString();
    const existing = progress[problemId];
    const isNowSolved = status === 'Solved' || status === 'Mastered';
    const next: ProblemProgress = {
      problemId,
      status,
      notes: notes !== undefined ? notes : (existing?.notes ?? ''),
      addedAt: existing?.addedAt ?? now,
      updatedAt: now,
      lastSolvedAt: isNowSolved ? (existing?.lastSolvedAt ?? now) : (existing?.lastSolvedAt ?? null),
    };
    setProgress((prev) => ({ ...prev, [problemId]: next }));
    await saveProgress(next);

    // If marked Solved or Needs Revision and no pending revision exists, schedule initial Day 1 revision
    if (status === 'Solved' || status === 'Needs Revision') {
      const hasPending = revisions.some(
        (r) => r.problemId === problemId && !r.completedAt && r.result === 'pending'
      );
      if (!hasPending) {
        const rev = createInitialRevision(problemId, status === 'Solved');
        setRevisions((prev) => [...prev, rev]);
        await saveRevision(rev);
      }
    }
  };

  const updateProblemNotes = async (problemId: string, notes: string) => {
    const now = new Date().toISOString();
    const existing = progress[problemId];
    const next: ProblemProgress = {
      problemId,
      status: existing?.status ?? 'Not Started',
      notes,
      addedAt: existing?.addedAt ?? now,
      updatedAt: now,
      lastSolvedAt: existing?.lastSolvedAt ?? null,
    };
    setProgress((prev) => ({ ...prev, [problemId]: next }));
    await saveProgress(next);
  };

  const editProblemMetadata = async (problemId: string, patch: Partial<Problem>) => {
    const next: BankOverrides = {
      ...bankOverrides,
      editedProblems: {
        ...bankOverrides.editedProblems,
        [problemId]: {
          ...(bankOverrides.editedProblems[problemId] ?? {}),
          ...patch,
          isUserEdited: true,
        },
      },
    };
    setBankOverrides(next);
    await saveBankOverrides(next);
  };

  const replaceCuratedProblem = async (
    targetProblemId: string,
    replacement: Omit<Problem, 'order'>
  ) => {
    // Find base slot key (if target was already a replacement, find its original base key)
    let baseKey = targetProblemId;
    for (const [k, v] of Object.entries(bankOverrides.replacedProblems)) {
      if (v.id === targetProblemId) {
        baseKey = k;
        break;
      }
    }
    const existingProblem = problems.find((p) => p.id === targetProblemId);
    const fullReplacement: Problem = {
      ...replacement,
      order: existingProblem?.order ?? 1,
      isCustomReplacement: true,
      addedAt: new Date().toISOString(),
    };
    const next: BankOverrides = {
      ...bankOverrides,
      replacedProblems: {
        ...bankOverrides.replacedProblems,
        [baseKey]: fullReplacement,
      },
    };
    setBankOverrides(next);
    await saveBankOverrides(next);
  };

  const importCompanyDataset = async (
    entriesByProblem: Record<string, ProblemCompanySummary[]>
  ): Promise<number> => {
    const nextCustom = { ...bankOverrides.customCompanyEntries };
    let updatedCount = 0;
    for (const [pid, incomingList] of Object.entries(entriesByProblem)) {
      const existingList = nextCustom[pid] ? [...nextCustom[pid]] : [];
      for (const item of incomingList) {
        const idx = existingList.findIndex(
          (x) => x.company.toLowerCase() === item.company.toLowerCase()
        );
        if (idx >= 0) {
          existingList[idx] = {
            ...existingList[idx],
            frequencies: { ...existingList[idx].frequencies, ...item.frequencies },
            isReportedTag: existingList[idx].isReportedTag || item.isReportedTag,
            isVerifiedInterview:
              existingList[idx].isVerifiedInterview || item.isVerifiedInterview,
            updatedAt: item.updatedAt,
          };
        } else {
          existingList.push(item);
        }
        updatedCount++;
      }
      nextCustom[pid] = existingList;
    }
    const next: BankOverrides = {
      ...bankOverrides,
      customCompanyEntries: nextCustom,
    };
    setBankOverrides(next);
    await saveBankOverrides(next);
    return updatedCount;
  };

  const addCustomPattern = async (pattern: string) => {
    const trimmed = pattern.trim();
    if (!trimmed) return;
    if (preferences.customPatterns.includes(trimmed)) return;
    await updatePreferences({
      customPatterns: [...preferences.customPatterns, trimmed],
    });
  };

  const startSession = async (
    problemId: string,
    isRevision = false,
    revisionId: string | null = null
  ) => {
    const now = Date.now();
    const session: ActiveSession = {
      id: `sess-${now}-${Math.random().toString(36).slice(2, 6)}`,
      problemId,
      startedAt: now,
      segments: [{ start: now, end: null }],
      status: 'running',
      firstApproachSeconds: null,
      isRevision,
      revisionId,
    };
    setActiveSession(session);
    setSelectedPracticeProblemId(problemId);
    await saveActiveSession(session);
  };

  const pauseSession = async () => {
    if (!activeSession || activeSession.status !== 'running') return;
    const now = Date.now();
    const segments = activeSession.segments.map((seg, i) =>
      i === activeSession.segments.length - 1 && seg.end === null
        ? { ...seg, end: now }
        : seg
    );
    const updated: ActiveSession = {
      ...activeSession,
      segments,
      status: 'paused',
    };
    setActiveSession(updated);
    await saveActiveSession(updated);
  };

  const resumeSession = async () => {
    if (!activeSession || activeSession.status !== 'paused') return;
    const now = Date.now();
    const updated: ActiveSession = {
      ...activeSession,
      segments: [...activeSession.segments, { start: now, end: null }],
      status: 'running',
    };
    setActiveSession(updated);
    await saveActiveSession(updated);
  };

  const markFirstApproach = async () => {
    if (!activeSession) return;
    const activeSec = computeActiveSeconds(activeSession.segments, Date.now());
    const updated: ActiveSession = {
      ...activeSession,
      firstApproachSeconds: activeSec,
    };
    setActiveSession(updated);
    await saveActiveSession(updated);
  };

  const discardSession = async () => {
    setActiveSession(null);
    await saveActiveSession(null);
  };

  const finishAndRecordAttempt = async (input: RecordAttemptInput) => {
    // Enforce rule: viewing solution NEVER counts as independent
    const strictIndependent = input.solutionViewed ? false : input.independent;
    const attempt: Attempt = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      problemId: input.problemId,
      startedAt: input.startedAt,
      finishedAt: input.finishedAt,
      activeSeconds: Math.max(0, Math.round(input.activeSeconds)),
      elapsedSeconds: Math.max(Math.round(input.activeSeconds), Math.round(input.elapsedSeconds)),
      firstApproachSeconds: input.firstApproachSeconds,
      independent: strictIndependent,
      hintsUsed: input.hintsUsed,
      solutionViewed: input.solutionViewed,
      attemptsCount: Math.max(1, Math.round(input.attemptsCount)),
      timeComplexity: input.timeComplexity.trim(),
      spaceComplexity: input.spaceComplexity.trim(),
      confidence: input.confidence,
      notes: input.notes.trim(),
      isRevision: Boolean(input.isRevision),
      revisionId: input.revisionId ?? null,
    };

    // 1. Save attempt
    setAttempts((prev) => [attempt, ...prev]);
    await saveAttempt(attempt);

    // 2. Update problem progress
    const nowIso = attempt.finishedAt;
    const prevProg = progress[input.problemId];
    let nextStatus: ProblemStatus = prevProg?.status ?? 'Attempted';
    if (input.solved) {
      if (prevProg?.status === 'Mastered') {
        nextStatus = strictIndependent ? 'Mastered' : 'Needs Revision';
      } else {
        nextStatus = strictIndependent ? 'Solved' : 'Needs Revision';
      }
    } else if (nextStatus === 'Not Started') {
      nextStatus = 'Attempted';
    }

    // 3. Handle revision completion / scheduling
    const todayKey = toLocalDateKey(new Date(attempt.finishedAt));
    let completedRevisionFlag = false;
    if (input.revisionId) {
      const targetRev = revisions.find((r) => r.id === input.revisionId);
      if (targetRev && !targetRev.completedAt) {
        const revResult: Exclude<RevisionResult, 'pending'> = !input.solved
          ? 'struggled'
          : isStrictlyIndependentAttempt(attempt)
            ? 'independent_pass'
            : 'assisted_pass';
        const { completed, next, promotedToMastered } =
          completeAndScheduleNextRevision(targetRev, revResult, todayKey);
        completedRevisionFlag = true;
        if (promotedToMastered) {
          nextStatus = 'Mastered';
        }
        setRevisions((prev) => {
          const mapped = prev.map((r) => (r.id === completed.id ? completed : r));
          return next ? [...mapped, next] : mapped;
        });
        await saveRevision(completed);
        if (next) await saveRevision(next);
      }
    } else if (input.solved) {
      const hasPending = revisions.some(
        (r) => r.problemId === input.problemId && !r.completedAt && r.result === 'pending'
      );
      if (!hasPending) {
        const initialRev = createInitialRevision(
          input.problemId,
          strictIndependent,
          todayKey
        );
        setRevisions((prev) => [...prev, initialRev]);
        await saveRevision(initialRev);
      }
    }

    const combinedNotes =
      input.notes.trim() && prevProg?.notes && !prevProg.notes.includes(input.notes.trim())
        ? `${prevProg.notes}\n[${todayKey}] ${input.notes.trim()}`
        : input.notes.trim() || (prevProg?.notes ?? '');

    const updatedProg: ProblemProgress = {
      problemId: input.problemId,
      status: nextStatus,
      notes: combinedNotes,
      addedAt: prevProg?.addedAt ?? nowIso,
      updatedAt: nowIso,
      lastSolvedAt: input.solved ? nowIso : (prevProg?.lastSolvedAt ?? null),
    };
    setProgress((prev) => ({ ...prev, [input.problemId]: updatedProg }));
    await saveProgress(updatedProg);

    // 4. Update daily activity
    const prevDay = dailyActivity[todayKey] ?? {
      date: todayKey,
      activeSeconds: 0,
      problemsSolved: 0,
      problemsAttempted: 0,
      revisionsCompleted: 0,
    };
    const nextDay: DailyActivity = {
      date: todayKey,
      activeSeconds: prevDay.activeSeconds + attempt.activeSeconds,
      problemsSolved: prevDay.problemsSolved + (input.solved ? 1 : 0),
      problemsAttempted: prevDay.problemsAttempted + 1,
      revisionsCompleted: prevDay.revisionsCompleted + (completedRevisionFlag ? 1 : 0),
    };
    setDailyActivity((prev) => ({ ...prev, [todayKey]: nextDay }));
    await saveDailyActivity(nextDay);

    // 5. Clear active session if it matches
    if (activeSession && activeSession.problemId === input.problemId) {
      setActiveSession(null);
      await saveActiveSession(null);
    }
  };

  const completeRevisionManual = async (
    revisionId: string,
    result: Exclude<RevisionResult, 'pending'>
  ) => {
    const target = revisions.find((r) => r.id === revisionId);
    if (!target || target.completedAt) return;
    const todayKey = toLocalDateKey();
    const { completed, next, promotedToMastered } =
      completeAndScheduleNextRevision(target, result, todayKey);

    setRevisions((prev) => {
      const updated = prev.map((r) => (r.id === completed.id ? completed : r));
      return next ? [...updated, next] : updated;
    });
    await saveRevision(completed);
    if (next) await saveRevision(next);

    // Update status if promoted to Mastered or struggled
    const prevProg = progress[target.problemId];
    const nowIso = new Date().toISOString();
    const newStatus: ProblemStatus = promotedToMastered
      ? 'Mastered'
      : result === 'struggled'
        ? 'Needs Revision'
        : prevProg?.status === 'Needs Revision' && result === 'independent_pass'
          ? 'Solved'
          : (prevProg?.status ?? 'Solved');
    const nextProg: ProblemProgress = {
      problemId: target.problemId,
      status: newStatus,
      notes: prevProg?.notes ?? '',
      addedAt: prevProg?.addedAt ?? nowIso,
      updatedAt: nowIso,
      lastSolvedAt: prevProg?.lastSolvedAt ?? nowIso,
    };
    setProgress((prev) => ({ ...prev, [target.problemId]: nextProg }));
    await saveProgress(nextProg);

    // Update daily activity
    const prevDay = dailyActivity[todayKey] ?? {
      date: todayKey,
      activeSeconds: 0,
      problemsSolved: 0,
      problemsAttempted: 0,
      revisionsCompleted: 0,
    };
    const nextDay: DailyActivity = {
      ...prevDay,
      revisionsCompleted: prevDay.revisionsCompleted + 1,
    };
    setDailyActivity((prev) => ({ ...prev, [todayKey]: nextDay }));
    await saveDailyActivity(nextDay);
  };

  const scheduleManualRevision = async (problemId: string, dueAt?: string) => {
    const todayKey = toLocalDateKey();
    const rev: Revision = {
      ...createInitialRevision(problemId, true, todayKey),
      dueAt: dueAt || todayKey,
    };
    setRevisions((prev) => [...prev, rev]);
    await saveRevision(rev);
  };

  const removeRevision = async (revisionId: string) => {
    setRevisions((prev) => prev.filter((r) => r.id !== revisionId));
    await deleteRevision(revisionId);
  };

  const updateRoutine = async (entries: RoutineEntry[]) => {
    setRoutine(entries);
    await saveRoutine(entries);
  };

  const updateFlexibleFocus = async (patch: Partial<FlexibleFocus>) => {
    const next: FlexibleFocus = {
      ...flexibleFocus,
      ...patch,
      date: toLocalDateKey(),
    };
    setFlexibleFocusState(next);
    await saveFlexibleFocus(next);
  };

  const toggleQueueProblem = async (problemId: string) => {
    const exists = flexibleFocus.queueProblemIds.includes(problemId);
    const nextQueue = exists
      ? flexibleFocus.queueProblemIds.filter((id) => id !== problemId)
      : [...flexibleFocus.queueProblemIds, problemId];
    await updateFlexibleFocus({ queueProblemIds: nextQueue });
  };

  const updatePreferences = async (patch: Partial<UserPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    await savePreferences(next);
  };

  const applyBackupMerge = async (payload: BackupPayload) => {
    const merged = mergeBackupWithExisting(
      {
        progress,
        attempts,
        revisions,
        dailyActivity,
        routine,
        flexibleFocus: flexibleFocusState,
        preferences,
        bankOverrides,
      },
      payload
    );
    await replaceAllData(merged);
    const reloaded = await loadAllState();
    setProgress(reloaded.progress);
    setAttempts(reloaded.attempts);
    setRevisions(reloaded.revisions);
    setDailyActivity(reloaded.dailyActivity);
    setRoutine(reloaded.routine);
    setFlexibleFocusState(reloaded.flexibleFocus);
    setPreferences(reloaded.preferences);
    setBankOverrides(reloaded.bankOverrides);
  };

  const applyBackupReplace = async (payload: BackupPayload) => {
    await replaceAllData(payload.data);
    const reloaded = await loadAllState();
    setProgress(reloaded.progress);
    setAttempts(reloaded.attempts);
    setRevisions(reloaded.revisions);
    setDailyActivity(reloaded.dailyActivity);
    setRoutine(reloaded.routine);
    setFlexibleFocusState(reloaded.flexibleFocus);
    setPreferences(reloaded.preferences);
    setBankOverrides(reloaded.bankOverrides);
  };

  return (
    <AppContext.Provider
      value={{
        loading,
        activeNav,
        setActiveNav,
        selectedPracticeProblemId,
        openInPractice,
        problems,
        companyMap,
        allCompanies,
        allPatterns,
        progress,
        attempts,
        revisions,
        dailyActivity,
        routine,
        flexibleFocus,
        preferences,
        activeSession,
        bankOverrides,
        updateProblemStatus,
        updateProblemNotes,
        editProblemMetadata,
        replaceCuratedProblem,
        importCompanyDataset,
        addCustomPattern,
        startSession,
        pauseSession,
        resumeSession,
        markFirstApproach,
        discardSession,
        finishAndRecordAttempt,
        completeRevisionManual,
        scheduleManualRevision,
        removeRevision,
        updateRoutine,
        updateFlexibleFocus,
        toggleQueueProblem,
        updatePreferences,
        applyBackupMerge,
        applyBackupReplace,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
