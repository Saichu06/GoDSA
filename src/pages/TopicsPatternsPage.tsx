import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeCategoryStats } from '../utils/metrics';
import { DifficultyBadge, StatusBadge } from '../components/Badges';
import { formatDuration } from '../utils/time';
import { Button, Card, MeterCell, PageHeader, Segmented } from '../components/ui';

export const TopicsPatternsPage: React.FC = () => {
  const { problems, progress, attempts, revisions, openInPractice } = useApp();
  const [view, setView] = useState<'topics' | 'patterns'>('topics');
  const [expanded, setExpanded] = useState<string | null>(null);

  const topicStats = useMemo(
    () => computeCategoryStats(problems, (p) => [p.topic], progress, attempts, revisions),
    [problems, progress, attempts, revisions]
  );

  const patternStats = useMemo(
    () => computeCategoryStats(problems, (p) => p.patternIds, progress, attempts, revisions),
    [problems, progress, attempts, revisions]
  );

  const rows = view === 'topics' ? topicStats : patternStats;

  return (
    <div className="space-y-4">
      <PageHeader
        description="Mastery weights independent solves (75%) and successful revisions (up to 100%) above assisted solves (45%)."
        actions={
          <Segmented
            ariaLabel="Group by topic or pattern"
            value={view}
            onChange={(v) => {
              setView(v);
              setExpanded(null);
            }}
            size="md"
            options={[
              { value: 'topics', label: 'Topics', count: topicStats.length },
              { value: 'patterns', label: 'Patterns', count: patternStats.length },
            ]}
          />
        }
      />

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="gd-table">
            <thead>
              <tr>
                <th>{view === 'topics' ? 'Topic' : 'Pattern'}</th>
                <th className="gd-num">Total</th>
                <th className="gd-num">Attempted</th>
                <th className="gd-num">Solved</th>
                <th className="gd-num">Independent</th>
                <th className="gd-num">Rev Pending</th>
                <th className="gd-num">Avg Time</th>
                <th className="w-48">Weighted Mastery</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isOpen = expanded === row.name;
                const matchingProblems = isOpen
                  ? problems.filter((p) =>
                      view === 'topics'
                        ? p.topic === row.name
                        : p.patternIds.includes(row.name)
                    )
                  : [];

                return (
                  <React.Fragment key={row.name}>
                    <tr
                      onClick={() => setExpanded(isOpen ? null : row.name)}
                      className="gd-row cursor-pointer"
                    >
                      <td className="font-medium text-fg">
                        <span className="inline-flex items-center gap-1.5">
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-fg-muted" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-fg-subtle" />
                          )}
                          {row.name}
                        </span>
                      </td>
                      <td className="gd-num text-fg-muted">{row.total}</td>
                      <td className="gd-num text-fg-subtle">{row.attempted}</td>
                      <td className="gd-num font-semibold text-fg">{row.solved}</td>
                      <td className="gd-num text-success">{row.independentlySolved}</td>
                      <td className="gd-num text-warning">{row.revisionPending}</td>
                      <td className="gd-num text-fg-subtle">
                        {row.avgActiveSeconds !== null ? formatDuration(row.avgActiveSeconds) : '—'}
                      </td>
                      <td>
                        <MeterCell percent={row.masteryPercent} />
                      </td>
                    </tr>

                    {isOpen && (
                      <tr className="bg-surface-2/70">
                        <td colSpan={8} className="px-6 py-3">
                          <div className="divide-y divide-line rounded-md border border-line bg-surface">
                            {matchingProblems.map((p) => (
                              <div
                                key={p.id}
                                className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="font-mono text-fg-subtle tnum">#{p.order}</span>
                                  <a
                                    href={p.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-medium text-fg hover:text-accent-fg inline-flex items-center gap-1 truncate"
                                  >
                                    {p.title}
                                    <ExternalLink className="h-3 w-3 text-fg-subtle shrink-0" />
                                  </a>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <DifficultyBadge difficulty={p.difficulty} />
                                  <StatusBadge status={progress[p.id]?.status ?? 'Not Started'} />
                                  <Button
                                    variant="primary"
                                    size="xs"
                                    icon={Play}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openInPractice(p.id);
                                    }}
                                  >
                                    Practice
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
