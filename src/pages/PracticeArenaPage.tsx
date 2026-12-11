import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Flag,
  History,
  Pause,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DifficultyBadge, PlatformTag, StatusBadge } from '../components/Badges';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Notice,
  Select,
  Textarea,
  cn,
  useToast,
} from '../components/ui';
import {
  computeActiveSeconds,
  computeElapsedSeconds,
  formatDuration,
  formatTimerClock,
} from '../utils/time';
import { isStrictlyIndependentAttempt } from '../utils/metrics';

export const PracticeArenaPage: React.FC = () => {
  const {
    problems,
    progress,
    attempts,
    revisions,
    selectedPracticeProblemId,
    activeSession,
    startSession,
    pauseSession,
    resumeSession,
    markFirstApproach,
    discardSession,
    finishAndRecordAttempt,
  } = useApp();
  const { toast } = useToast();

  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    activeSession?.problemId ?? selectedPracticeProblemId ?? problems[0]?.id ?? ''
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showFinishForm, setShowFinishForm] = useState(false);
  const [manualMode, setManualMode] = useState(false);

  const [manualActiveMin, setManualActiveMin] = useState<string>('');
  const [manualFirstApproachMin, setManualFirstApproachMin] = useState<string>('');
  const [solved, setSolved] = useState(true);
  const [independent, setIndependent] = useState(true);
  const [hintsUsed, setHintsUsed] = useState(false);
  const [solutionViewed, setSolutionViewed] = useState(false);
  const [attemptsCount, setAttemptsCount] = useState(1);
  const [timeComplexity, setTimeComplexity] = useState('');
  const [spaceComplexity, setSpaceComplexity] = useState('');
  const [confidence, setConfidence] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (activeSession) {
      setSelectedId(activeSession.problemId);
    } else if (selectedPracticeProblemId) {
      setSelectedId(selectedPracticeProblemId);
    }
  }, [activeSession, selectedPracticeProblemId]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [activeSession]);

  const currentProblem = useMemo(
    () => problems.find((p) => p.id === selectedId) ?? problems[0],
    [problems, selectedId]
  );

  const problemAttempts = useMemo(
    () =>
      attempts
        .filter((a) => a.problemId === currentProblem?.id)
        .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)),
    [attempts, currentProblem]
  );

  const pendingRevisionForProblem = useMemo(
    () =>
      revisions.find(
        (r) =>
          r.problemId === currentProblem?.id && !r.completedAt && r.result === 'pending'
      ) ?? null,
    [revisions, currentProblem]
  );

  const isSessionForCurrent = Boolean(
    activeSession && currentProblem && activeSession.problemId === currentProblem.id
  );

  const liveActiveSeconds = useMemo(() => {
    if (!activeSession) return 0;
    return computeActiveSeconds(
      activeSession.segments,
      activeSession.status === 'running' ? nowMs : Date.now()
    );
  }, [activeSession, nowMs]);

  const liveElapsedSeconds = useMemo(() => {
    if (!activeSession) return 0;
    return computeElapsedSeconds(
      activeSession.startedAt,
      activeSession.status === 'running' ? nowMs : Date.now()
    );
  }, [activeSession, nowMs]);

  const filteredPickerProblems = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return problems;
    return problems.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q) ||
        String(p.order) === q
    );
  }, [problems, pickerSearch]);

  const handlePrepareFinish = async () => {
    if (activeSession && activeSession.status === 'running') {
      await pauseSession();
    }
    const mins = (liveActiveSeconds / 60).toFixed(1);
    setManualActiveMin(mins);
    setManualFirstApproachMin(
      activeSession?.firstApproachSeconds != null
        ? (activeSession.firstApproachSeconds / 60).toFixed(1)
        : ''
    );
    setManualMode(false);
    setShowFinishForm(true);
  };

  const handleOpenManualEntry = () => {
    setManualActiveMin('20');
    setManualFirstApproachMin('');
    setManualMode(true);
    setShowFinishForm(true);
  };

  const handleSolutionViewedChange = (checked: boolean) => {
    setSolutionViewed(checked);
    if (checked) {
      setIndependent(false);
    }
  };

  const handleSubmitAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProblem) return;

    const correctedActiveSec = manualActiveMin.trim()
      ? Math.max(0, Math.round(Number.parseFloat(manualActiveMin) * 60))
      : liveActiveSeconds;
    const firstApproachSec = manualFirstApproachMin.trim()
      ? Math.max(0, Math.round(Number.parseFloat(manualFirstApproachMin) * 60))
      : activeSession?.firstApproachSeconds ?? null;

    const finishedIso = new Date().toISOString();
    const startedIso =
      !manualMode && activeSession
        ? new Date(activeSession.startedAt).toISOString()
        : new Date(Date.now() - correctedActiveSec * 1000).toISOString();
    const elapsedSec =
      !manualMode && activeSession
        ? Math.max(correctedActiveSec, liveElapsedSeconds)
        : correctedActiveSec;

    await finishAndRecordAttempt({
      problemId: currentProblem.id,
      startedAt: startedIso,
      finishedAt: finishedIso,
      activeSeconds: Number.isNaN(correctedActiveSec) ? 0 : correctedActiveSec,
      elapsedSeconds: Number.isNaN(elapsedSec) ? 0 : elapsedSec,
      firstApproachSeconds:
        firstApproachSec !== null && !Number.isNaN(firstApproachSec)
          ? firstApproachSec
          : null,
      independent: solutionViewed ? false : independent,
      hintsUsed,
      solutionViewed,
      attemptsCount,
      timeComplexity,
      spaceComplexity,
      confidence,
      notes,
      solved,
      isRevision: Boolean(activeSession?.isRevision || pendingRevisionForProblem),
      revisionId: activeSession?.revisionId ?? pendingRevisionForProblem?.id ?? null,
    });

    setShowFinishForm(false);
    setManualMode(false);
    setSolved(true);
    setIndependent(true);
    setHintsUsed(false);
    setSolutionViewed(false);
    setAttemptsCount(1);
    setTimeComplexity('');
    setSpaceComplexity('');
    setConfidence(3);
    setNotes('');
    toast({
      tone: 'success',
      title: 'Attempt recorded',
      description: currentProblem.title,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Problem Selector & Active Timer */}
      <div className="lg:col-span-7 space-y-4">
        <Card as="div">
          <CardBody className="p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="gd-eyebrow">Select Problem to Practice</span>
              {activeSession && (
                <Badge tone="accent" dot>
                  Active session locked until finished or discarded
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                value={pickerSearch}
                disabled={Boolean(activeSession)}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Filter problems..."
                className="sm:col-span-4"
              />
              <Select
                value={currentProblem?.id ?? ''}
                disabled={Boolean(activeSession)}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setShowFinishForm(false);
                }}
                aria-label="Select problem"
                className="sm:col-span-8 font-medium"
              >
                {filteredPickerProblems.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.order} — {p.title} ({p.topic} · {p.difficulty})
                  </option>
                ))}
              </Select>
            </div>
          </CardBody>
        </Card>

        {/* Active Problem & Timer Panel */}
        {currentProblem && (
          <Card>
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <PlatformTag platform={currentProblem.platform} />
                  <span className="text-[15px]">{currentProblem.title}</span>
                </span>
              }
              description={
                <span className="inline-flex flex-wrap items-center gap-2 mt-0.5">
                  <DifficultyBadge difficulty={currentProblem.difficulty} />
                  <StatusBadge status={progress[currentProblem.id]?.status ?? 'Not Started'} />
                  <span>{currentProblem.topic}</span>
                  <span>·</span>
                  <span>{currentProblem.patternIds.join(', ')}</span>
                </span>
              }
              actions={
                <Button
                  variant="soft"
                  size="sm"
                  iconRight={ExternalLink}
                  href={currentProblem.url}
                >
                  Open on {currentProblem.platform}
                </Button>
              }
            />

            <CardBody className="space-y-5">
              {/* Timer Readouts */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-md border border-line bg-surface-2 p-3.5 text-center">
                  <div className="gd-eyebrow">Active Solving Time</div>
                  <div className="mt-1.5 text-2xl font-mono font-semibold text-fg tnum">
                    {isSessionForCurrent ? formatTimerClock(liveActiveSeconds) : '00:00:00'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-fg-subtle">
                    Excludes paused periods
                  </div>
                </div>

                <div className="rounded-md border border-line bg-surface-2 p-3.5 text-center">
                  <div className="gd-eyebrow">Total Elapsed</div>
                  <div className="mt-1.5 text-2xl font-mono font-semibold text-fg-muted tnum">
                    {isSessionForCurrent ? formatTimerClock(liveElapsedSeconds) : '00:00:00'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-fg-subtle">
                    Wall-clock since start
                  </div>
                </div>

                <div className="rounded-md border border-line bg-surface-2 p-3.5 text-center">
                  <div className="gd-eyebrow">First Viable Approach</div>
                  <div className="mt-1.5 text-2xl font-mono font-semibold text-accent-fg tnum">
                    {isSessionForCurrent && activeSession?.firstApproachSeconds != null
                      ? formatDuration(activeSession.firstApproachSeconds)
                      : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-fg-subtle">
                    Time to plan solution
                  </div>
                </div>
              </div>

              {/* Timer Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {!isSessionForCurrent ? (
                    <>
                      <Button
                        variant="primary"
                        icon={Play}
                        onClick={() =>
                          startSession(
                            currentProblem.id,
                            Boolean(pendingRevisionForProblem),
                            pendingRevisionForProblem?.id ?? null
                          )
                        }
                      >
                        Start Timer
                      </Button>
                      <Button variant="secondary" icon={Clock} onClick={handleOpenManualEntry}>
                        Log Manual Attempt
                      </Button>
                    </>
                  ) : (
                    <>
                      {activeSession?.status === 'running' ? (
                        <Button variant="secondary" icon={Pause} onClick={pauseSession}>
                          Pause
                        </Button>
                      ) : (
                        <Button variant="primary" icon={Play} onClick={resumeSession}>
                          Resume
                        </Button>
                      )}

                      <Button variant="secondary" icon={Flag} onClick={markFirstApproach}>
                        Mark First Approach
                      </Button>

                      <Button variant="primary" icon={Square} onClick={handlePrepareFinish}>
                        Finish Session
                      </Button>
                    </>
                  )}
                </div>

                {isSessionForCurrent && (
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() => {
                      discardSession();
                      setShowFinishForm(false);
                    }}
                  >
                    Discard
                  </Button>
                )}
              </div>

              {/* Structured Post-Session / Manual Entry Form */}
              {showFinishForm && (
                <form
                  onSubmit={handleSubmitAttempt}
                  className="pt-5 border-t border-line space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold text-fg">
                      {manualMode ? 'Log Manual Practice Attempt' : 'Record Completed Session'}
                    </h3>
                    <Button variant="ghost" size="xs" onClick={() => setShowFinishForm(false)}>
                      Cancel
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Field label="Active Time (min)" required>
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        required
                        value={manualActiveMin}
                        onChange={(e) => setManualActiveMin(e.target.value)}
                      />
                    </Field>
                    <Field label="First Approach (min)">
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        value={manualFirstApproachMin}
                        onChange={(e) => setManualFirstApproachMin(e.target.value)}
                        placeholder="Optional"
                      />
                    </Field>
                    <Field label="Attempts Required" required>
                      <Input
                        type="number"
                        min="1"
                        max="50"
                        required
                        value={attemptsCount}
                        onChange={(e) =>
                          setAttemptsCount(Math.max(1, Number(e.target.value) || 1))
                        }
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-md border border-line bg-surface-2 p-3">
                    <Checkbox
                      checked={solved}
                      onChange={(e) => setSolved(e.target.checked)}
                      label="Solved"
                    />
                    <Checkbox
                      checked={independent}
                      disabled={solutionViewed}
                      onChange={(e) => setIndependent(e.target.checked)}
                      label="Independent"
                    />
                    <Checkbox
                      checked={hintsUsed}
                      onChange={(e) => setHintsUsed(e.target.checked)}
                      label="Hints Used"
                    />
                    <Checkbox
                      checked={solutionViewed}
                      onChange={(e) => handleSolutionViewedChange(e.target.checked)}
                      label="Solution Viewed"
                    />
                  </div>

                  {solutionViewed && (
                    <Notice tone="warning">
                      Because the editorial or solution was viewed, this attempt will be recorded as Assisted rather than Independent.
                    </Notice>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Field label="Time Complexity">
                      <Input
                        value={timeComplexity}
                        onChange={(e) => setTimeComplexity(e.target.value)}
                        placeholder="e.g. O(n log n)"
                        className="font-mono"
                      />
                    </Field>
                    <Field label="Space Complexity">
                      <Input
                        value={spaceComplexity}
                        onChange={(e) => setSpaceComplexity(e.target.value)}
                        placeholder="e.g. O(n)"
                        className="font-mono"
                      />
                    </Field>
                    <Field label="Confidence (1–5)">
                      <div className="flex gap-1">
                        {([1, 2, 3, 4, 5] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setConfidence(lvl)}
                            className={cn(
                              'flex-1 h-8 rounded-md border font-mono text-xs font-semibold transition-colors',
                              confidence === lvl
                                ? 'bg-accent text-white border-accent'
                                : 'bg-surface text-fg-muted border-line-strong hover:bg-hover'
                            )}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </Field>
                  </div>

                  <Field label="Notes / Mistake Analysis">
                    <Textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="What worked, edge cases missed, or pattern insight..."
                    />
                  </Field>

                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setShowFinishForm(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary">
                      Save Attempt
                    </Button>
                  </div>
                </form>
              )}
            </CardBody>
          </Card>
        )}
      </div>

      {/* Right: Attempt History */}
      <Card className="lg:col-span-5">
        <CardHeader
          icon={History}
          title={`Attempt History (${problemAttempts.length})`}
          actions={<span className="text-xs text-fg-subtle">All attempts preserved</span>}
        />
        <CardBody>
          {problemAttempts.length === 0 ? (
            <EmptyState
              compact
              icon={History}
              title="No attempts recorded yet"
              description="Start a timer or log a manual attempt for this problem to build your history."
            />
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {problemAttempts.map((a, idx) => {
                const indep = isStrictlyIndependentAttempt(a);
                return (
                  <div
                    key={a.id}
                    className="rounded-md border border-line bg-surface-2/40 p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-fg">
                        Attempt #{problemAttempts.length - idx}
                        {a.isRevision ? ' (Revision)' : ''}
                      </span>
                      <span className="text-[11px] font-mono text-fg-subtle tnum">
                        {new Date(a.finishedAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={indep ? 'success' : 'warning'}>
                        {indep ? 'Independent' : 'Assisted'}
                      </Badge>
                      {a.hintsUsed && <Badge tone="neutral">Hints used</Badge>}
                      {a.solutionViewed && <Badge tone="danger">Solution viewed</Badge>}
                      <Badge tone="neutral" mono>
                        Confidence {a.confidence}/5
                      </Badge>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px] text-fg-muted">
                      <div>
                        Active:{' '}
                        <span className="font-mono font-semibold text-fg tnum">
                          {formatDuration(a.activeSeconds)}
                        </span>
                      </div>
                      <div>
                        Elapsed:{' '}
                        <span className="font-mono tnum">{formatDuration(a.elapsedSeconds)}</span>
                      </div>
                      <div>
                        1st Appr:{' '}
                        <span className="font-mono tnum">
                          {a.firstApproachSeconds != null
                            ? formatDuration(a.firstApproachSeconds)
                            : '—'}
                        </span>
                      </div>
                    </div>

                    {(a.timeComplexity || a.spaceComplexity) && (
                      <div className="text-[11px] font-mono text-fg-subtle">
                        Time: {a.timeComplexity || '—'} · Space: {a.spaceComplexity || '—'} · Tries: {a.attemptsCount}
                      </div>
                    )}

                    {a.notes && (
                      <p className="pt-2 border-t border-line text-fg-muted whitespace-pre-wrap">
                        {a.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
};
