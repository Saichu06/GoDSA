import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Sliders,
  Target,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ALL_TOPICS, BANK_LIMIT } from '../data/bankLoader';
import { QuoteOfTheDay } from '../components/QuoteOfTheDay';
import { DifficultyBadge, StatusBadge } from '../components/Badges';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Chip,
  Dialog,
  EmptyState,
  Input,
  Progress,
  Segmented,
  Select,
  StatCard,
  useToast,
} from '../components/ui';
import {
  computeCategoryStats,
  computeCoreAnalytics,
  isSolvedStatus,
  isStrictlyIndependentAttempt,
} from '../utils/metrics';
import { formatDuration, toLocalDateKey } from '../utils/time';
import type { RoutineEntry } from '../types/models';

export const DashboardPage: React.FC = () => {
  const {
    problems,
    progress,
    attempts,
    revisions,
    dailyActivity,
    routine,
    flexibleFocus,
    preferences,
    updatePreferences,
    updateRoutine,
    updateFlexibleFocus,
    toggleQueueProblem,
    openInPractice,
    setActiveNav,
  } = useApp();
  const { toast } = useToast();

  const [editingRoutine, setEditingRoutine] = useState(false);
  const [routineDraft, setRoutineDraft] = useState<RoutineEntry[]>(routine);
  const [queueSearch, setQueueSearch] = useState('');
  const [showAddQueue, setShowAddQueue] = useState(false);

  const todayKey = toLocalDateKey();
  const todayWeekday = new Date().getDay();
  const problemById = useMemo(() => new Map(problems.map((p) => [p.id, p])), [problems]);

  const analytics = useMemo(
    () => computeCoreAnalytics(problems, progress, attempts, revisions, dailyActivity, todayKey),
    [problems, progress, attempts, revisions, dailyActivity, todayKey]
  );

  const topicStats = useMemo(
    () => computeCategoryStats(problems, (p) => [p.topic], progress, attempts, revisions, todayKey),
    [problems, progress, attempts, revisions, todayKey]
  );

  const patternStats = useMemo(
    () => computeCategoryStats(problems, (p) => p.patternIds, progress, attempts, revisions, todayKey),
    [problems, progress, attempts, revisions, todayKey]
  );

  const todayRoutine = useMemo(
    () => routine.find((r) => r.weekday === todayWeekday) ?? routine[0],
    [routine, todayWeekday]
  );

  const todayTopics =
    preferences.focusMode === 'routine'
      ? todayRoutine?.topicIds ?? []
      : flexibleFocus.topicIds;

  const dailyTarget =
    preferences.focusMode === 'routine'
      ? todayRoutine?.targetCount ?? preferences.dailyTarget
      : flexibleFocus.targetCount;

  const todaySolvedCount = dailyActivity[todayKey]?.problemsSolved ?? 0;
  const remainingTarget = Math.max(0, dailyTarget - todaySolvedCount);

  const todayQueue = useMemo(() => {
    if (preferences.focusMode === 'flexible' && flexibleFocus.queueProblemIds.length > 0) {
      return flexibleFocus.queueProblemIds
        .map((id) => problemById.get(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
    }
    const matching = problems.filter((p) => {
      const st = progress[p.id]?.status ?? 'Not Started';
      const inTopic = todayTopics.length === 0 || todayTopics.includes(p.topic);
      return inTopic && st !== 'Solved' && st !== 'Mastered';
    });
    return matching.slice(0, Math.max(dailyTarget, 5));
  }, [
    preferences.focusMode,
    flexibleFocus.queueProblemIds,
    problemById,
    problems,
    progress,
    todayTopics,
    dailyTarget,
  ]);

  const weakPatterns = useMemo(
    () =>
      patternStats
        .filter(
          (p) =>
            (p.independentRate !== null && p.independentRate < 65) ||
            p.failedOrStruggledCount >= 2
        )
        .sort(
          (a, b) =>
            (a.independentRate ?? 100) - (b.independentRate ?? 100) ||
            b.failedOrStruggledCount - a.failedOrStruggledCount
        )
        .slice(0, 5),
    [patternStats]
  );

  const weakTopics = useMemo(
    () =>
      topicStats
        .filter((t) => t.failedOrStruggledCount >= 1)
        .sort((a, b) => b.failedOrStruggledCount - a.failedOrStruggledCount)
        .slice(0, 4),
    [topicStats]
  );

  const dueRevisionsList = useMemo(
    () =>
      revisions
        .filter((r) => !r.completedAt && r.result === 'pending' && r.dueAt <= todayKey)
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
        .slice(0, 6),
    [revisions, todayKey]
  );

  const recentAttempts = attempts.slice(0, 5);
  const recentlySolved = useMemo(
    () =>
      Object.values(progress)
        .filter((p) => isSolvedStatus(p.status) && p.lastSolvedAt)
        .sort((a, b) => (b.lastSolvedAt ?? '').localeCompare(a.lastSolvedAt ?? ''))
        .slice(0, 5),
    [progress]
  );

  const queueCandidates = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return problems
      .filter((p) => {
        if (flexibleFocus.queueProblemIds.includes(p.id)) return false;
        if (!q) return flexibleFocus.topicIds.includes(p.topic);
        return p.title.toLowerCase().includes(q) || p.topic.toLowerCase().includes(q);
      })
      .slice(0, 8);
  }, [problems, queueSearch, flexibleFocus.queueProblemIds, flexibleFocus.topicIds]);

  const handleOpenRoutineEditor = () => {
    setRoutineDraft(routine.map((r) => ({ ...r, topicIds: [...r.topicIds] })));
    setEditingRoutine(true);
  };

  const handleSaveRoutine = async () => {
    await updateRoutine(routineDraft);
    setEditingRoutine(false);
    toast({ tone: 'success', title: 'Weekly routine updated' });
  };

  return (
    <div>
      <QuoteOfTheDay />

      {/* Top 4 Core Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
        <StatCard
          label="Total Solved"
          value={analytics.totalSolved}
          unit={`/ ${BANK_LIMIT}`}
          icon={CheckCircle2}
          footer={`${analytics.totalMastered} mastered · ${analytics.totalAttempted} touched`}
        >
          <Progress value={analytics.totalSolved} max={BANK_LIMIT} tone="accent" label="Total solved" />
        </StatCard>

        <StatCard
          label="Independent Solve Rate"
          value={analytics.independentSolveRate !== null ? `${analytics.independentSolveRate}%` : '—'}
          icon={Sliders}
          footer={`${analytics.independentAttempts} independent / ${analytics.totalAttempts} attempts`}
        >
          <Progress
            value={analytics.independentSolveRate ?? 0}
            max={100}
            tone="success"
            label="Independent solve rate"
          />
        </StatCard>

        <StatCard
          label="Active Practice Time"
          value={formatDuration(analytics.totalActiveSeconds)}
          icon={Clock}
          footer={`Today: ${formatDuration(dailyActivity[todayKey]?.activeSeconds ?? 0)} · ${analytics.weeklyActiveDays}/7 days`}
        />

        <StatCard
          label="Revisions Due"
          value={analytics.revisionsDueNow}
          icon={RotateCcw}
          action={
            analytics.revisionsDueNow > 0 ? (
              <Button variant="ghost" size="xs" onClick={() => setActiveNav('revision')}>
                Open center
              </Button>
            ) : undefined
          }
          footer={`Retention: ${analytics.revisionRetentionRate !== null ? `${analytics.revisionRetentionRate}%` : '—'}`}
        />
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Today's Focus & Problem Queue */}
        <Card className="lg:col-span-7">
          <CardHeader
            icon={Target}
            title="Today's Focus"
            description={`${todayRoutine?.label ?? 'Today'} · ${todayKey}`}
            actions={
              <>
                <Segmented
                  ariaLabel="Focus mode"
                  value={preferences.focusMode}
                  onChange={(mode) => updatePreferences({ focusMode: mode })}
                  options={[
                    { value: 'routine', label: 'Routine' },
                    { value: 'flexible', label: 'Flexible' },
                  ]}
                />
                {preferences.focusMode === 'routine' ? (
                  <Button variant="secondary" size="sm" icon={Settings2} onClick={handleOpenRoutineEditor}>
                    Edit Schedule
                  </Button>
                ) : (
                  <Button
                    variant={showAddQueue ? 'soft' : 'primary'}
                    size="sm"
                    icon={Plus}
                    onClick={() => setShowAddQueue((v) => !v)}
                  >
                    Add to Queue
                  </Button>
                )}
              </>
            }
          />

          <CardBody className="space-y-4">
            {/* Target & Topic Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-line bg-surface-2 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <div className="gd-eyebrow">
                  {preferences.focusMode === 'routine'
                    ? "Today's Scheduled Topics"
                    : "Today's Selected Topic"}
                </div>
                {preferences.focusMode === 'routine' ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {todayTopics.length > 0 ? (
                      todayTopics.map((t) => <Chip key={t}>{t}</Chip>)
                    ) : (
                      <span className="text-xs text-fg-subtle">Rest / Catch-up day</span>
                    )}
                  </div>
                ) : (
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <Select
                      fieldSize="sm"
                      value={flexibleFocus.topicIds[0] ?? 'Arrays'}
                      onChange={(e) => updateFlexibleFocus({ topicIds: [e.target.value] })}
                      className="w-44"
                      aria-label="Today's flexible topic"
                    >
                      {ALL_TOPICS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                    <Checkbox
                      checked={flexibleFocus.carryForward}
                      onChange={(e) => updateFlexibleFocus({ carryForward: e.target.checked })}
                      label="Carry incomplete forward"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div className="gd-eyebrow">Daily Target</div>
                  <div className="mt-1 flex items-center justify-end gap-1.5">
                    <span className="font-mono text-sm font-semibold text-fg tnum">
                      {todaySolvedCount} / {dailyTarget}
                    </span>
                    <span className="text-xs text-fg-subtle tnum">({remainingTarget} left)</span>
                    {preferences.focusMode === 'flexible' && (
                      <Input
                        fieldSize="sm"
                        type="number"
                        min={1}
                        max={20}
                        value={flexibleFocus.targetCount}
                        onChange={(e) =>
                          updateFlexibleFocus({
                            targetCount: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        aria-label="Daily problem target"
                        className="w-14 ml-1 text-center"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Flexible Mode Quick Add Drawer */}
            {preferences.focusMode === 'flexible' && showAddQueue && (
              <div className="rounded-md border border-accent-line bg-accent-soft/60 p-3 space-y-2">
                <Input
                  fieldSize="sm"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder="Search problems to add to today's queue..."
                />
                <div className="divide-y divide-line max-h-44 overflow-y-auto rounded border border-line bg-surface">
                  {queueCandidates.length === 0 ? (
                    <div className="p-3 text-center text-xs text-fg-subtle">
                      No matching problems outside your queue.
                    </div>
                  ) : (
                    queueCandidates.map((p) => (
                      <div key={p.id} className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-fg">
                          {p.title}{' '}
                          <span className="text-fg-subtle font-normal">({p.topic})</span>
                        </span>
                        <Button
                          variant="primary"
                          size="xs"
                          onClick={() => toggleQueueProblem(p.id)}
                        >
                          Add
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Today's Queue */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="gd-eyebrow">Today&apos;s Problem Queue ({todayQueue.length})</h3>
                <button
                  type="button"
                  onClick={() => setActiveNav('problems')}
                  className="gd-link text-xs"
                >
                  Browse all {BANK_LIMIT}
                </button>
              </div>
              {todayQueue.length === 0 ? (
                <div className="rounded-md border border-dashed border-line">
                  <EmptyState
                    compact
                    title="Queue is clear"
                    description="All problems in today's focus topics are solved. Switch to Flexible mode or pick from the Problem Bank."
                  />
                </div>
              ) : (
                <div className="divide-y divide-line rounded-md border border-line bg-surface">
                  {todayQueue.map((p) => {
                    const st = progress[p.id]?.status ?? 'Not Started';
                    return (
                      <div
                        key={p.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-hover transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[13px] font-medium text-fg hover:text-accent-fg truncate inline-flex items-center gap-1.5 max-w-full"
                          >
                            <span className="truncate">{p.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-fg-subtle" />
                          </a>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-subtle">
                            <span>{p.topic}</span>
                            <span>·</span>
                            <span className="truncate">{p.patternIds[0]}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="hidden sm:flex items-center gap-2">
                            <DifficultyBadge difficulty={p.difficulty} />
                            <StatusBadge status={st} />
                          </div>
                          <Button
                            variant="primary"
                            size="sm"
                            icon={Play}
                            onClick={() => openInPractice(p.id)}
                          >
                            Practice
                          </Button>
                          {preferences.focusMode === 'flexible' &&
                            flexibleFocus.queueProblemIds.includes(p.id) && (
                              <Button
                                variant="danger-ghost"
                                size="sm"
                                iconOnly
                                icon={Trash2}
                                onClick={() => toggleQueueProblem(p.id)}
                                title="Remove from queue"
                                aria-label={`Remove ${p.title} from queue`}
                              />
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Right: Secondary Panels */}
        <div className="lg:col-span-5 space-y-4">
          {/* Weak Areas */}
          <Card>
            <CardHeader
              icon={AlertTriangle}
              title="Weak Areas"
              actions={
                <button
                  type="button"
                  onClick={() => setActiveNav('topics')}
                  className="gd-link text-xs"
                >
                  All patterns
                </button>
              }
            />
            <CardBody>
              {weakPatterns.length === 0 && weakTopics.length === 0 ? (
                <EmptyState
                  compact
                  title="No weak patterns detected"
                  description="Record timed practice attempts and revisions to surface patterns with low independent solve rates."
                />
              ) : (
                <div className="space-y-3">
                  {weakPatterns.length > 0 && (
                    <div>
                      <div className="gd-eyebrow mb-1.5">Patterns with Low Independent Rate</div>
                      <div className="divide-y divide-line">
                        {weakPatterns.map((wp) => (
                          <div key={wp.name} className="flex items-center justify-between py-1.5 text-xs">
                            <span className="font-medium text-fg truncate pr-2">{wp.name}</span>
                            <Badge tone="warning" mono>
                              {wp.independentRate !== null
                                ? `${wp.independentRate}% indep.`
                                : `${wp.failedOrStruggledCount} assisted`}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {weakTopics.length > 0 && (
                    <div>
                      <div className="gd-eyebrow mb-1.5">Topics with Assisted / Struggled Attempts</div>
                      <div className="flex flex-wrap gap-1.5">
                        {weakTopics.map((wt) => (
                          <Badge key={wt.name} tone="warning">
                            {wt.name}
                            <span className="font-mono font-semibold tnum">({wt.failedOrStruggledCount})</span>
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Revisions Due */}
          <Card>
            <CardHeader
              icon={Calendar}
              title={`Revisions Due (${dueRevisionsList.length})`}
              actions={
                <button
                  type="button"
                  onClick={() => setActiveNav('revision')}
                  className="gd-link text-xs"
                >
                  Manage
                </button>
              }
            />
            <CardBody flush>
              {dueRevisionsList.length === 0 ? (
                <EmptyState
                  compact
                  title="No revisions due today"
                  description="Solved problems automatically enter the Day 1 → 3 → 7 → 14 → 30 cycle."
                />
              ) : (
                <div className="divide-y divide-line">
                  {dueRevisionsList.map((r) => {
                    const p = problemById.get(r.problemId);
                    if (!p) return null;
                    const overdue = r.dueAt < todayKey;
                    return (
                      <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-fg truncate">{p.title}</div>
                          <div className={overdue ? 'text-danger font-medium' : 'text-fg-subtle'}>
                            {overdue ? `Overdue (${r.dueAt})` : 'Due today'} · Day {r.intervalDays}
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => openInPractice(p.id, r.id)}
                        >
                          Revise
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Recent Activity */}
          <Card>
            <CardHeader icon={Activity} title="Recent Activity" />
            <CardBody>
              {recentAttempts.length === 0 && recentlySolved.length === 0 ? (
                <EmptyState
                  compact
                  title="No recent activity"
                  description="Start a timed session in Practice or update a problem status in the Problem Bank."
                />
              ) : (
                <div className="space-y-3.5">
                  {recentAttempts.length > 0 && (
                    <div>
                      <div className="gd-eyebrow mb-1.5">Recent Attempts</div>
                      <div className="divide-y divide-line">
                        {recentAttempts.map((a) => {
                          const p = problemById.get(a.problemId);
                          const indep = isStrictlyIndependentAttempt(a);
                          return (
                            <div key={a.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-medium text-fg">
                                {p?.title ?? a.problemId}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono text-fg-subtle tnum">
                                  {formatDuration(a.activeSeconds)}
                                </span>
                                <Badge tone={indep ? 'success' : 'warning'}>
                                  {indep ? 'Independent' : 'Assisted'}
                                </Badge>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {recentlySolved.length > 0 && (
                    <div>
                      <div className="gd-eyebrow mb-1.5">Recently Solved</div>
                      <div className="divide-y divide-line">
                        {recentlySolved.map((prog) => {
                          const p = problemById.get(prog.problemId);
                          if (!p) return null;
                          return (
                            <div key={prog.problemId} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                              <span className="truncate text-fg-muted">{p.title}</span>
                              <span className="font-mono text-[11px] text-fg-subtle shrink-0 tnum">
                                {prog.lastSolvedAt?.slice(0, 10)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Editable Weekly Routine Dialog */}
      <Dialog
        open={editingRoutine}
        onClose={() => setEditingRoutine(false)}
        title="Edit Weekly Routine Schedule"
        description="Assign focus topics and daily problem targets for each day of the week."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingRoutine(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveRoutine}>
              Save Schedule
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {[1, 2, 3, 4, 5, 6, 0].map((dayNum) => {
            const entry = routineDraft.find((r) => r.weekday === dayNum);
            if (!entry) return null;
            return (
              <div key={dayNum} className="rounded-md border border-line bg-surface-2/60 p-3">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[13px] font-semibold text-fg">{entry.label}</span>
                  <label className="flex items-center gap-2 text-xs text-fg-muted">
                    Daily target
                    <Input
                      fieldSize="sm"
                      type="number"
                      min={0}
                      max={15}
                      value={entry.targetCount}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setRoutineDraft((prev) =>
                          prev.map((r) => (r.weekday === dayNum ? { ...r, targetCount: val } : r))
                        );
                      }}
                      className="w-16 text-center"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_TOPICS.map((topic) => {
                    const selected = entry.topicIds.includes(topic);
                    return (
                      <Chip
                        key={topic}
                        selected={selected}
                        onClick={() => {
                          setRoutineDraft((prev) =>
                            prev.map((r) => {
                              if (r.weekday !== dayNum) return r;
                              const next = selected
                                ? r.topicIds.filter((t) => t !== topic)
                                : [...r.topicIds, topic];
                              return { ...r, topicIds: next };
                            })
                          );
                        }}
                      >
                        {topic}
                      </Chip>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Dialog>
    </div>
  );
};
