import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Building2,
  ChevronDown,
  ChevronRight,
  Edit3,
  ExternalLink,
  Filter,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ALL_TOPICS,
  BANK_LIMIT,
  SUPPORTED_TIMEFRAMES,
  getProblemFrequency,
} from '../data/bankLoader';
import {
  DifficultyBadge,
  PlatformTag,
  PriorityBadge,
} from '../components/Badges';
import {
  CompanyImportModal,
  EditProblemModal,
  ReplaceProblemModal,
} from '../components/ProblemModals';
import {
  Badge,
  Button,
  Card,
  CardBody,
  Checkbox,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui';
import type {
  CompanyTimeframe,
  Difficulty,
  Priority,
  Problem,
  ProblemStatus,
} from '../types/models';
import { formatDuration, toLocalDateKey } from '../utils/time';

type SortKey =
  | 'order'
  | 'title'
  | 'difficulty'
  | 'frequency'
  | 'recent'
  | 'solveTime'
  | 'priority'
  | 'status';

const DIFF_RANK: Record<Difficulty, number> = { Easy: 1, Medium: 2, Hard: 3 };
const PRIO_RANK: Record<Priority, number> = { High: 1, Medium: 2, Low: 3 };
const STATUS_RANK: Record<ProblemStatus, number> = {
  'Not Started': 1,
  Attempted: 2,
  'Needs Revision': 3,
  Solved: 4,
  Mastered: 5,
};

const ALL_STATUSES: ProblemStatus[] = [
  'Not Started',
  'Attempted',
  'Solved',
  'Needs Revision',
  'Mastered',
];

export const ProblemBankPage: React.FC = () => {
  const {
    problems,
    companyMap,
    allCompanies,
    allPatterns,
    progress,
    attempts,
    revisions,
    updateProblemStatus,
    updateProblemNotes,
    openInPractice,
    preferences,
    updatePreferences,
  } = useApp();

  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<string>('ALL');
  const [topic, setTopic] = useState<string>('ALL');
  const [pattern, setPattern] = useState<string>('ALL');
  const [difficulty, setDifficulty] = useState<string>('ALL');
  const [company, setCompany] = useState<string>('ALL');
  const [timeframe, setTimeframe] = useState<CompanyTimeframe>(
    preferences.defaultCompanyTimeframe
  );
  const [priority, setPriority] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [revisionDueOnly, setRevisionDueOnly] = useState(false);
  const [dateAddedFilter, setDateAddedFilter] = useState('');

  const [sortKey, setSortKey] = useState<SortKey>('order');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingProblem, setEditingProblem] = useState<Problem | null>(null);
  const [replacingTargetId, setReplacingTargetId] = useState<string | null>(null);
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [showImportCompany, setShowImportCompany] = useState(false);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const todayKey = toLocalDateKey();

  const dueRevisionSet = useMemo(
    () =>
      new Set(
        revisions
          .filter((r) => !r.completedAt && r.result === 'pending' && r.dueAt <= todayKey)
          .map((r) => r.problemId)
      ),
    [revisions, todayKey]
  );

  const avgSolveTimeByProblem = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const a of attempts) {
      if (a.activeSeconds <= 0) continue;
      const cur = map.get(a.problemId) ?? { sum: 0, count: 0 };
      cur.sum += a.activeSeconds;
      cur.count++;
      map.set(a.problemId, cur);
    }
    const res = new Map<string, number>();
    for (const [k, v] of map.entries()) res.set(k, Math.round(v.sum / v.count));
    return res;
  }, [attempts]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = problems.filter((p) => {
      const prog = progress[p.id];
      const st: ProblemStatus = prog?.status ?? 'Not Started';
      const cos = companyMap[p.id] ?? [];

      if (q) {
        const titleMatch = p.title.toLowerCase().includes(q);
        const coMatch = cos.some((c) => c.company.toLowerCase().includes(q));
        const idMatch = (p.platformId ?? '').toLowerCase() === q;
        if (!titleMatch && !coMatch && !idMatch) return false;
      }
      if (platform !== 'ALL' && p.platform !== platform) return false;
      if (topic !== 'ALL' && p.topic !== topic) return false;
      if (pattern !== 'ALL' && !p.patternIds.includes(pattern)) return false;
      if (difficulty !== 'ALL' && p.difficulty !== difficulty) return false;
      if (priority !== 'ALL' && p.priority !== priority) return false;
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (revisionDueOnly && !dueRevisionSet.has(p.id)) return false;
      if (dateAddedFilter) {
        const added = (prog?.addedAt ?? p.addedAt ?? p.sourceUpdatedAt ?? '').slice(0, 10);
        if (added < dateAddedFilter) return false;
      }
      if (company !== 'ALL') {
        const hasCo = cos.some((c) => c.company.toLowerCase() === company.toLowerCase());
        if (!hasCo) return false;
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'order') return (a.order - b.order) * mult;
      if (sortKey === 'title') return a.title.localeCompare(b.title) * mult;
      if (sortKey === 'difficulty') return (DIFF_RANK[a.difficulty] - DIFF_RANK[b.difficulty]) * mult;
      if (sortKey === 'priority') return (PRIO_RANK[a.priority] - PRIO_RANK[b.priority]) * mult;
      if (sortKey === 'status') {
        const sa = progress[a.id]?.status ?? 'Not Started';
        const sb = progress[b.id]?.status ?? 'Not Started';
        return (STATUS_RANK[sa] - STATUS_RANK[sb]) * mult;
      }
      if (sortKey === 'frequency') {
        const fa =
          getProblemFrequency(
            companyMap[a.id],
            timeframe,
            company !== 'ALL' ? company : undefined
          ) ?? -1;
        const fb =
          getProblemFrequency(
            companyMap[b.id],
            timeframe,
            company !== 'ALL' ? company : undefined
          ) ?? -1;
        return (fa - fb) * mult;
      }
      if (sortKey === 'solveTime') {
        const ta = avgSolveTimeByProblem.get(a.id) ?? -1;
        const tb = avgSolveTimeByProblem.get(b.id) ?? -1;
        return (ta - tb) * mult;
      }
      if (sortKey === 'recent') {
        const da = progress[a.id]?.updatedAt ?? a.addedAt ?? '';
        const db = progress[b.id]?.updatedAt ?? b.addedAt ?? '';
        return da.localeCompare(db) * mult;
      }
      return 0;
    });
  }, [
    problems,
    progress,
    companyMap,
    search,
    platform,
    topic,
    pattern,
    difficulty,
    priority,
    statusFilter,
    revisionDueOnly,
    dueRevisionSet,
    dateAddedFilter,
    company,
    sortKey,
    sortDir,
    timeframe,
    avgSolveTimeByProblem,
  ]);

  const resetFilters = () => {
    setSearch('');
    setPlatform('ALL');
    setTopic('ALL');
    setPattern('ALL');
    setDifficulty('ALL');
    setCompany('ALL');
    setPriority('ALL');
    setStatusFilter('ALL');
    setRevisionDueOnly(false);
    setDateAddedFilter('');
  };

  const handleSortSelect = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'frequency' || key === 'recent' ? 'desc' : 'asc');
    }
  };

  const activeFilterCount = [
    Boolean(search.trim()),
    platform !== 'ALL',
    topic !== 'ALL',
    pattern !== 'ALL',
    difficulty !== 'ALL',
    company !== 'ALL',
    priority !== 'ALL',
    statusFilter !== 'ALL',
    revisionDueOnly,
    Boolean(dateAddedFilter),
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <PageHeader
        meta={
          <Badge tone="neutral" mono>
            {filteredAndSorted.length} shown / {BANK_LIMIT} total
          </Badge>
        }
        description="Solve on the original external platform; track attempts, status, company frequency, and revisions here."
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setShowImportCompany(true)}>
              Import Company CSV
            </Button>
            <Button
              variant="primary"
              icon={PlusCircle}
              onClick={() => {
                setReplacingTargetId(null);
                setShowReplaceModal(true);
              }}
            >
              Add / Replace Problem
            </Button>
          </>
        }
      />

      {/* Combined Filter & Sort Bar */}
      <Card as="div">
        <CardBody className="space-y-2.5 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search problem title, LC ID, or company name..."
                className="pl-8"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-fg-subtle whitespace-nowrap">Timeframe</span>
              <Select
                value={timeframe}
                onChange={(e) => {
                  const tf = e.target.value as CompanyTimeframe;
                  setTimeframe(tf);
                  updatePreferences({ defaultCompanyTimeframe: tf });
                }}
                aria-label="Company frequency timeframe"
                className="w-36"
              >
                {SUPPORTED_TIMEFRAMES.map((tf) => (
                  <option key={tf.id} value={tf.id}>
                    {tf.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-fg-subtle whitespace-nowrap">Sort</span>
              <Select
                value={sortKey}
                onChange={(e) => handleSortSelect(e.target.value as SortKey)}
                aria-label="Sort problems by"
                className="w-40"
              >
                <option value="order">Curated Order</option>
                <option value="title">Problem Name</option>
                <option value="difficulty">Difficulty</option>
                <option value="frequency">Company Frequency</option>
                <option value="priority">Placement Priority</option>
                <option value="status">Status</option>
                <option value="solveTime">Avg Solve Time</option>
                <option value="recent">Recently Updated</option>
              </Select>
              <Button
                variant="secondary"
                size="md"
                icon={ArrowDownUp}
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                title="Toggle sort direction"
                className="font-mono text-xs"
              >
                {sortDir === 'asc' ? 'ASC' : 'DESC'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <Select fieldSize="sm" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Filter by topic">
              <option value="ALL">All Topics</option>
              {ALL_TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>

            <Select fieldSize="sm" value={pattern} onChange={(e) => setPattern(e.target.value)} aria-label="Filter by pattern">
              <option value="ALL">All Patterns</option>
              {allPatterns.map((pat) => (
                <option key={pat} value={pat}>
                  {pat}
                </option>
              ))}
            </Select>

            <Select fieldSize="sm" value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Filter by company">
              <option value="ALL">All Companies ({allCompanies.length})</option>
              {allCompanies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select fieldSize="sm" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Filter by difficulty">
              <option value="ALL">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </Select>

            <Select fieldSize="sm" value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Filter by platform">
              <option value="ALL">All Platforms</option>
              <option value="LeetCode">LeetCode</option>
              <option value="GeeksforGeeks">GeeksforGeeks</option>
              <option value="HackerRank">HackerRank</option>
              <option value="Other">Other</option>
            </Select>

            <Select fieldSize="sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option value="ALL">All Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <Select
                fieldSize="sm"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                aria-label="Filter by priority"
                className="w-36"
              >
                <option value="ALL">All Priorities</option>
                <option value="High">High Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="Low">Low Priority</option>
              </Select>

              <Checkbox
                checked={revisionDueOnly}
                onChange={(e) => setRevisionDueOnly(e.target.checked)}
                label={`Revision due only (${dueRevisionSet.size})`}
              />

              <label className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
                <span>Added since</span>
                <Input
                  fieldSize="sm"
                  type="date"
                  value={dateAddedFilter}
                  onChange={(e) => setDateAddedFilter(e.target.value)}
                  className="w-36"
                />
              </label>
            </div>

            {activeFilterCount > 0 && (
              <Button variant="ghost" size="xs" icon={Filter} onClick={resetFilters}>
                Reset {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''}
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Compact Problem Table */}
      <Card>
        <div className="w-full overflow-x-auto rounded-lg">
          <table className="gd-table w-full">
            <thead>
              <tr>
                <th className="w-11">#</th>
                <th className="min-w-[200px]">Problem</th>
                <th className="w-[160px]">Topic &amp; Patterns</th>
                <th className="w-[74px]">Diff</th>
                <th className="w-[72px]">Priority</th>
                <th className="w-[155px]">Companies</th>
                <th className="gd-num w-[76px]">Freq ({timeframe})</th>
                <th className="w-[124px]">Status</th>
                <th className="w-[104px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSorted.map((p) => {
                const prog = progress[p.id];
                const status: ProblemStatus = prog?.status ?? 'Not Started';
                const cos = companyMap[p.id] ?? [];
                const freq = getProblemFrequency(
                  cos,
                  timeframe,
                  company !== 'ALL' ? company : undefined
                );
                const isExpanded = expandedId === p.id;
                const probAttempts = attempts.filter((a) => a.problemId === p.id);
                const avgSec = avgSolveTimeByProblem.get(p.id);

                return (
                  <React.Fragment key={p.id}>
                    <tr className="gd-row">
                      <td className="font-mono text-xs text-fg-subtle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : p.id)}
                          className="inline-flex items-center gap-1 hover:text-fg"
                          aria-expanded={isExpanded}
                          aria-label={`Toggle details for ${p.title}`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-fg-muted shrink-0" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-fg-subtle shrink-0" />
                          )}
                          <span className="tnum">{p.order}</span>
                        </button>
                      </td>

                      <td>
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="mt-0.5 shrink-0">
                            <PlatformTag platform={p.platform} />
                          </span>
                          <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-fg hover:text-accent-fg inline-flex items-center gap-1 leading-snug"
                            >
                              <span>{p.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 text-fg-subtle" />
                            </a>
                            {dueRevisionSet.has(p.id) && (
                              <Badge tone="warning">Rev Due</Badge>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="text-xs font-medium text-fg whitespace-nowrap">{p.topic}</div>
                        <div className="text-[11px] text-fg-subtle truncate max-w-[155px]" title={p.patternIds.join(', ')}>
                          {p.patternIds.join(', ')}
                        </div>
                      </td>

                      <td className="whitespace-nowrap">
                        <DifficultyBadge difficulty={p.difficulty} />
                      </td>

                      <td className="whitespace-nowrap">
                        <PriorityBadge priority={p.priority} />
                      </td>

                      <td>
                        {cos.length === 0 ? (
                          <span className="text-xs text-fg-subtle">—</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1">
                            {cos.slice(0, 2).map((c) => (
                              <Badge key={c.company} tone="neutral">
                                {c.company}
                              </Badge>
                            ))}
                            {cos.length > 2 && (
                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : p.id)}
                                className="gd-link text-[11px] font-mono"
                              >
                                +{cos.length - 2}
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="gd-num text-fg-muted whitespace-nowrap">
                        {freq !== null ? freq.toFixed(1) : '—'}
                      </td>

                      <td>
                        <Select
                          fieldSize="sm"
                          value={status}
                          onChange={(e) =>
                            updateProblemStatus(p.id, e.target.value as ProblemStatus)
                          }
                          aria-label={`Status for ${p.title}`}
                          className="w-[116px] text-[11px] font-medium"
                        >
                          {ALL_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </Select>
                      </td>

                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="secondary"
                            size="xs"
                            iconOnly
                            icon={ExternalLink}
                            href={p.url}
                            title="Open external problem"
                            aria-label={`Open ${p.title} on ${p.platform}`}
                          />
                          <Button
                            variant="primary"
                            size="xs"
                            icon={Play}
                            onClick={() => openInPractice(p.id)}
                            title="Practice with timer"
                          >
                            Practice
                          </Button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-surface-2/70">
                        <td colSpan={9} className="p-4">
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            {/* Left: Metadata, Sources & Notes */}
                            <div className="lg:col-span-6 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-subtle">
                                  <span className="font-mono">
                                    ID: {p.id}
                                    {p.platformId ? ` (#${p.platformId})` : ''}
                                  </span>
                                  <span>·</span>
                                  <span>Updated: {p.sourceUpdatedAt}</span>
                                  {avgSec !== undefined && (
                                    <>
                                      <span>·</span>
                                      <span className="font-mono text-fg-muted">
                                        Avg: {formatDuration(avgSec)} ({probAttempts.length} attempts)
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    variant="secondary"
                                    size="xs"
                                    icon={Edit3}
                                    onClick={() => setEditingProblem(p)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="xs"
                                    icon={RefreshCw}
                                    onClick={() => {
                                      setReplacingTargetId(p.id);
                                      setShowReplaceModal(true);
                                    }}
                                  >
                                    Replace Slot
                                  </Button>
                                </div>
                              </div>

                              <div>
                                <div className="gd-eyebrow mb-1.5">
                                  Source Attribution &amp; Original Metadata
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {p.sourceIds.map((sid) => {
                                    const meta = p.sourceMeta?.[sid];
                                    const origDiff = meta?.difficulty
                                      ? ` (${String(meta.difficulty)})`
                                      : '';
                                    return (
                                      <Badge key={sid} tone="neutral">
                                        {sid}
                                        {origDiff}
                                      </Badge>
                                    );
                                  })}
                                </div>
                                {p.remarks && (
                                  <p className="mt-1.5 text-xs text-fg-muted">
                                    Sheet remark: {p.remarks}
                                  </p>
                                )}
                              </div>

                              <div>
                                <label className="gd-eyebrow block mb-1.5">Personal Notes</label>
                                <Textarea
                                  rows={3}
                                  value={notesDraft[p.id] ?? prog?.notes ?? ''}
                                  onChange={(e) =>
                                    setNotesDraft((prev) => ({
                                      ...prev,
                                      [p.id]: e.target.value,
                                    }))
                                  }
                                  onBlur={() => {
                                    if (notesDraft[p.id] !== undefined) {
                                      updateProblemNotes(p.id, notesDraft[p.id]);
                                    }
                                  }}
                                  placeholder="Key invariant, edge cases, complexity notes..."
                                />
                              </div>
                            </div>

                            {/* Right: Company Intelligence */}
                            <div className="lg:col-span-6 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="gd-eyebrow flex items-center gap-1.5">
                                  <Building2 className="h-3.5 w-3.5" />
                                  Company Intelligence ({cos.length})
                                </div>
                                <span className="text-[11px] text-fg-subtle">
                                  Community datasets &ne; verified interview history
                                </span>
                              </div>

                              {cos.length === 0 ? (
                                <p className="text-xs text-fg-subtle py-2">
                                  No company associations found in the imported datasets.
                                </p>
                              ) : (
                                <div className="max-h-48 overflow-y-auto rounded-md border border-line bg-surface">
                                  <table className="gd-table text-[11px]">
                                    <thead>
                                      <tr>
                                        <th>Company</th>
                                        <th>Provenance</th>
                                        <th className="gd-num">30d</th>
                                        <th className="gd-num">90d</th>
                                        <th className="gd-num">6m</th>
                                        <th className="gd-num">&gt;6m</th>
                                        <th className="gd-num">All</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {cos.slice(0, 30).map((c) => {
                                        const hasFreq = Object.keys(c.frequencies).length > 0;
                                        return (
                                          <tr key={c.company} className="gd-row">
                                            <td className="font-medium text-fg">{c.company}</td>
                                            <td>
                                              {c.isVerifiedInterview ? (
                                                <Badge tone="success">Verified</Badge>
                                              ) : hasFreq && c.isReportedTag ? (
                                                <Badge tone="accent">Dataset + Tag</Badge>
                                              ) : hasFreq ? (
                                                <Badge tone="neutral">Dataset Freq</Badge>
                                              ) : (
                                                <Badge tone="warning">Reported Tag</Badge>
                                              )}
                                            </td>
                                            <td className="gd-num">{c.frequencies['30d'] ?? '—'}</td>
                                            <td className="gd-num">{c.frequencies['90d'] ?? '—'}</td>
                                            <td className="gd-num">{c.frequencies['6m'] ?? '—'}</td>
                                            <td className="gd-num">{c.frequencies.gt6m ?? '—'}</td>
                                            <td className="gd-num font-semibold text-fg">
                                              {c.frequencies.all ?? '—'}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              {filteredAndSorted.length === 0 && (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon={Search}
                      title="No matching problems"
                      description="Adjust or reset your active filters to view problems in the curated 200-problem bank."
                      action={
                        activeFilterCount > 0 ? (
                          <Button variant="secondary" size="sm" onClick={resetFilters}>
                            Reset filters
                          </Button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {editingProblem && (
        <EditProblemModal
          problem={editingProblem}
          onClose={() => setEditingProblem(null)}
        />
      )}
      {showReplaceModal && (
        <ReplaceProblemModal
          initialTargetId={replacingTargetId ?? undefined}
          onClose={() => setShowReplaceModal(false)}
        />
      )}
      {showImportCompany && (
        <CompanyImportModal onClose={() => setShowImportCompany(false)} />
      )}
    </div>
  );
};
