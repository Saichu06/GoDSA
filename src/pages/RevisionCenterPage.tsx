import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  REVISION_INTERVALS,
  classifyPendingRevision,
} from '../utils/revisions';
import { DifficultyBadge } from '../components/Badges';
import { toLocalDateKey } from '../utils/time';
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  Input,
  PageHeader,
  Segmented,
  Select,
  useToast,
} from '../components/ui';

type RevTab = 'due_today' | 'overdue' | 'upcoming' | 'completed';

export const RevisionCenterPage: React.FC = () => {
  const {
    problems,
    revisions,
    completeRevisionManual,
    scheduleManualRevision,
    removeRevision,
    openInPractice,
  } = useApp();
  const { toast } = useToast();

  const [tab, setTab] = useState<RevTab>('due_today');
  const [manualProbId, setManualProbId] = useState(problems[0]?.id ?? '');
  const [manualDueDate, setManualDueDate] = useState(() => toLocalDateKey());

  const todayKey = toLocalDateKey();
  const problemById = useMemo(() => new Map(problems.map((p) => [p.id, p])), [problems]);

  const buckets = useMemo(() => {
    const overdue = [];
    const due_today = [];
    const upcoming = [];
    const completed = [];

    for (const r of revisions) {
      const cat = classifyPendingRevision(r, todayKey);
      if (cat === 'overdue') overdue.push(r);
      else if (cat === 'due_today') due_today.push(r);
      else if (cat === 'upcoming') upcoming.push(r);
      else completed.push(r);
    }

    overdue.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    due_today.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    upcoming.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    completed.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

    return { overdue, due_today, upcoming, completed };
  }, [revisions, todayKey]);

  const independentPasses = buckets.completed.filter(
    (r) => r.result === 'independent_pass'
  ).length;
  const retentionRate =
    buckets.completed.length > 0
      ? Math.round((independentPasses / buckets.completed.length) * 100)
      : null;

  const activeList = buckets[tab];

  const handleScheduleManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualProbId) return;
    await scheduleManualRevision(manualProbId, manualDueDate);
    toast({ tone: 'success', title: 'Revision scheduled', description: `Due ${manualDueDate}` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        description={`Spaced schedule: Day ${REVISION_INTERVALS.join(' → ')}. Independent passes advance stages; struggles reset earlier.`}
        actions={
          <div className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface px-3 text-xs">
            <span className="text-fg-subtle">Revision Retention</span>
            <span className="font-mono font-semibold text-fg tnum">
              {retentionRate !== null ? `${retentionRate}%` : '—'}
            </span>
            <span className="font-mono text-fg-subtle tnum">
              ({independentPasses}/{buckets.completed.length})
            </span>
          </div>
        }
      />

      {/* Quick Schedule Bar */}
      <Card as="div">
        <CardBody className="p-3">
          <form onSubmit={handleScheduleManual} className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-fg-muted whitespace-nowrap">
              Schedule Revision
            </span>
            <Select
              value={manualProbId}
              onChange={(e) => setManualProbId(e.target.value)}
              aria-label="Select problem for revision"
              className="flex-1 min-w-[220px]"
            >
              {problems.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.order} — {p.title} ({p.topic})
                </option>
              ))}
            </Select>
            <Input
              type="date"
              value={manualDueDate}
              onChange={(e) => setManualDueDate(e.target.value)}
              aria-label="Revision due date"
              className="w-40"
            />
            <Button type="submit" variant="primary" icon={Plus}>
              Schedule
            </Button>
          </form>
        </CardBody>
      </Card>

      <Segmented
        ariaLabel="Revision buckets"
        value={tab}
        onChange={setTab}
        size="md"
        options={[
          { value: 'due_today', label: 'Due Today', count: buckets.due_today.length },
          { value: 'overdue', label: 'Overdue', count: buckets.overdue.length },
          { value: 'upcoming', label: 'Upcoming', count: buckets.upcoming.length },
          { value: 'completed', label: 'Completed', count: buckets.completed.length },
        ]}
      />

      <Card className="overflow-hidden">
        {activeList.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No revisions in this bucket"
            description="Solved problems automatically enter the Day 1 → 3 → 7 → 14 → 30 spaced repetition schedule."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="gd-table">
              <thead>
                <tr>
                  <th>Problem</th>
                  <th>Topic</th>
                  <th>Difficulty</th>
                  <th>Stage</th>
                  <th>Due Date</th>
                  <th className="text-right">
                    {tab === 'completed' ? 'Outcome' : 'Record Result'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {activeList.map((r) => {
                  const p = problemById.get(r.problemId);
                  if (!p) return null;
                  return (
                    <tr key={r.id} className="gd-row">
                      <td>
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-fg hover:text-accent-fg inline-flex items-center gap-1.5"
                        >
                          {p.title}
                          <ExternalLink className="h-3 w-3 text-fg-subtle shrink-0" />
                        </a>
                      </td>
                      <td className="text-xs text-fg-muted">{p.topic}</td>
                      <td>
                        <DifficultyBadge difficulty={p.difficulty} />
                      </td>
                      <td className="font-mono text-xs text-fg-muted tnum">
                        Day {r.intervalDays} ({r.stage + 1}/5)
                      </td>
                      <td
                        className={`font-mono text-xs tnum ${
                          tab === 'overdue' ? 'text-danger font-semibold' : 'text-fg-muted'
                        }`}
                      >
                        {r.dueAt}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        {tab === 'completed' ? (
                          <Badge
                            tone={
                              r.result === 'independent_pass'
                                ? 'success'
                                : r.result === 'assisted_pass'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {r.result === 'independent_pass'
                              ? 'Independent Pass'
                              : r.result === 'assisted_pass'
                                ? 'Assisted Pass'
                                : 'Struggled'}
                            {r.completedAt ? ` · ${r.completedAt.slice(0, 10)}` : ''}
                          </Badge>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={Play}
                              onClick={() => openInPractice(p.id, r.id)}
                            >
                              Timed
                            </Button>
                            <Button
                              variant="primary"
                              size="xs"
                              icon={CheckCircle2}
                              onClick={() => completeRevisionManual(r.id, 'independent_pass')}
                            >
                              Independent
                            </Button>
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => completeRevisionManual(r.id, 'assisted_pass')}
                            >
                              Assisted
                            </Button>
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={RotateCcw}
                              onClick={() => completeRevisionManual(r.id, 'struggled')}
                            >
                              Struggled
                            </Button>
                            <Button
                              variant="danger-ghost"
                              size="xs"
                              iconOnly
                              icon={Trash2}
                              onClick={() => removeRevision(r.id)}
                              title="Remove scheduled revision"
                              aria-label={`Remove revision for ${p.title}`}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
