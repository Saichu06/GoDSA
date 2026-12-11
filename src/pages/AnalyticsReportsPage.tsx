import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  computeCategoryStats,
  computeCompanyCoverage,
  computeCoreAnalytics,
} from '../utils/metrics';
import {
  formatDuration,
  getDateRangeBounds,
  isIsoTimestampInDateRange,
  toLocalDateKey,
  type ReportRangePreset,
} from '../utils/time';
import { generatePerformancePdf } from '../utils/exportPdf';
import { exportWorkbookXlsx } from '../utils/exportExcel';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Input,
  MeterCell,
  Notice,
  PageHeader,
  Progress,
  Segmented,
  StatCard,
  useToast,
} from '../components/ui';

export const AnalyticsReportsPage: React.FC = () => {
  const { problems, companyMap, progress, attempts, revisions, dailyActivity } = useApp();
  const { toast } = useToast();

  const [rangePreset, setRangePreset] = useState<ReportRangePreset>('this_week');
  const [customStart, setCustomStart] = useState(() => toLocalDateKey());
  const [customEnd, setCustomEnd] = useState(() => toLocalDateKey());
  const [companySearch, setCompanySearch] = useState('');
  const [breakdownTab, setBreakdownTab] = useState<
    'topic' | 'pattern' | 'company' | 'difficulty_platform'
  >('company');

  const [pdfSections, setPdfSections] = useState({
    summary: true,
    questionsCompleted: true,
    patternProgress: true,
    topicProgress: true,
    practiceAnalysis: true,
    pendingWork: true,
  });

  const bounds = useMemo(
    () => getDateRangeBounds(rangePreset, customStart, customEnd),
    [rangePreset, customStart, customEnd]
  );

  const rangeAttempts = useMemo(
    () =>
      attempts.filter((a) =>
        isIsoTimestampInDateRange(a.finishedAt, bounds.start, bounds.end)
      ),
    [attempts, bounds]
  );

  const rangeRevisions = useMemo(
    () =>
      revisions.filter(
        (r) =>
          !r.completedAt ||
          isIsoTimestampInDateRange(r.completedAt, bounds.start, bounds.end)
      ),
    [revisions, bounds]
  );

  const core = useMemo(
    () =>
      computeCoreAnalytics(
        problems,
        progress,
        rangeAttempts,
        rangeRevisions,
        dailyActivity
      ),
    [problems, progress, rangeAttempts, rangeRevisions, dailyActivity]
  );

  const topicStats = useMemo(
    () =>
      computeCategoryStats(
        problems,
        (p) => [p.topic],
        progress,
        rangeAttempts,
        rangeRevisions
      ),
    [problems, progress, rangeAttempts, rangeRevisions]
  );

  const patternStats = useMemo(
    () =>
      computeCategoryStats(
        problems,
        (p) => p.patternIds,
        progress,
        rangeAttempts,
        rangeRevisions
      ),
    [problems, progress, rangeAttempts, rangeRevisions]
  );

  const companyCoverage = useMemo(
    () => computeCompanyCoverage(problems, companyMap, progress, attempts),
    [problems, companyMap, progress, attempts]
  );

  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    const list = q
      ? companyCoverage.filter((c) => c.company.toLowerCase().includes(q))
      : companyCoverage;
    return list.slice(0, 40);
  }, [companyCoverage, companySearch]);

  const weakPatterns = useMemo(
    () =>
      patternStats.filter(
        (p) =>
          (p.independentRate !== null && p.independentRate < 65) ||
          p.failedOrStruggledCount >= 2
      ),
    [patternStats]
  );

  const handleDownloadPdf = async () => {
    await generatePerformancePdf(
      {
        preset: rangePreset,
        customStart,
        customEnd,
        sections: pdfSections,
      },
      { problems, progress, attempts, revisions, dailyActivity }
    );
    toast({ tone: 'success', title: 'PDF report downloaded', description: bounds.label });
  };

  const handleDownloadExcel = () => {
    exportWorkbookXlsx({
      problems,
      companyMap,
      progress,
      attempts,
      revisions,
      dailyActivity,
    });
    toast({ tone: 'success', title: 'Excel workbook exported', description: '8 worksheets generated' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        meta={<Badge tone="neutral">{bounds.label}</Badge>}
        description="All metrics are computed strictly from recorded attempts, statuses, and revisions."
        actions={
          <>
            <Button variant="primary" icon={FileText} onClick={handleDownloadPdf}>
              Export PDF Report
            </Button>
            <Button variant="secondary" icon={FileSpreadsheet} onClick={handleDownloadExcel}>
              Export Excel (.xlsx)
            </Button>
          </>
        }
      />

      {/* Period & PDF Section Controls */}
      <Card as="div">
        <CardBody className="p-3.5 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-fg-muted">Period</span>
            <Segmented
              ariaLabel="Reporting period"
              value={rangePreset}
              onChange={setRangePreset}
              options={[
                { value: 'this_week', label: 'This Week' },
                { value: 'last_week', label: 'Last Week' },
                { value: 'this_month', label: 'This Month' },
                { value: 'custom', label: 'Custom' },
                { value: 'all_time', label: 'All Time' },
              ]}
            />

            {rangePreset === 'custom' && (
              <div className="flex items-center gap-1.5">
                <Input
                  fieldSize="sm"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-36"
                  aria-label="Custom start date"
                />
                <span className="text-xs text-fg-subtle">to</span>
                <Input
                  fieldSize="sm"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-36"
                  aria-label="Custom end date"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2.5 border-t border-line">
            <span className="gd-eyebrow">PDF Sections</span>
            {(
              [
                ['summary', 'Summary'],
                ['questionsCompleted', 'Questions & Links'],
                ['patternProgress', 'Patterns'],
                ['topicProgress', 'Topics'],
                ['practiceAnalysis', 'Practice Analysis'],
                ['pendingWork', 'Pending Work'],
              ] as const
            ).map(([key, label]) => (
              <Checkbox
                key={key}
                checked={pdfSections[key]}
                onChange={(e) =>
                  setPdfSections((prev) => ({ ...prev, [key]: e.target.checked }))
                }
                label={label}
              />
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Core Metric Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
        <StatCard
          label="Solved"
          value={core.totalSolved}
          unit={`/ ${core.totalProblems}`}
          footer={`${core.independentlySolvedProblems} indep · ${core.assistedSolvedProblems} assisted`}
        >
          <Progress value={core.totalSolved} max={core.totalProblems} tone="accent" />
        </StatCard>

        <StatCard
          label="Independent Solve Rate"
          value={core.independentSolveRate !== null ? `${core.independentSolveRate}%` : '—'}
          footer={`First-attempt success: ${core.firstAttemptSuccessRate !== null ? `${core.firstAttemptSuccessRate}%` : '—'}`}
        >
          <Progress value={core.independentSolveRate ?? 0} max={100} tone="success" />
        </StatCard>

        <StatCard
          label="Avg Active Solve Time"
          value={core.avgActiveSeconds !== null ? formatDuration(core.avgActiveSeconds) : '—'}
          footer={`Total in range: ${formatDuration(core.totalActiveSeconds)} (${core.totalAttempts} attempts)`}
        />

        <StatCard
          label="Revision Retention"
          value={core.revisionRetentionRate !== null ? `${core.revisionRetentionRate}%` : '—'}
          footer={`Weekly consistency: ${core.weeklyActiveDays} / 7 active days`}
        />
      </div>

      {/* Weak Patterns Alert Strip */}
      {weakPatterns.length > 0 && (
        <Notice tone="warning" title="Weak Patterns Identified From Attempt & Revision History">
          <div className="flex flex-wrap gap-1.5 pt-1">
            {weakPatterns.map((wp) => (
              <Badge key={wp.name} tone="warning">
                {wp.name}{' '}
                <span className="font-mono font-semibold tnum">
                  ({wp.independentRate !== null ? `${wp.independentRate}% indep.` : `${wp.failedOrStruggledCount} assisted`})
                </span>
              </Badge>
            ))}
          </div>
        </Notice>
      )}

      {/* Breakdown Card */}
      <Card>
        <CardHeader
          title={
            <Segmented
              ariaLabel="Analytics breakdown view"
              value={breakdownTab}
              onChange={setBreakdownTab}
              options={[
                { value: 'company', label: 'Company Coverage' },
                { value: 'topic', label: 'Topic Mastery' },
                { value: 'pattern', label: 'Pattern Mastery' },
                { value: 'difficulty_platform', label: 'Difficulty & Platform' },
              ]}
            />
          }
          actions={
            breakdownTab === 'company' ? (
              <div className="relative w-56">
                <Search className="h-3.5 w-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  fieldSize="sm"
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder="Search companies..."
                  className="pl-8"
                />
              </div>
            ) : undefined
          }
        />

        <CardBody flush={breakdownTab !== 'difficulty_platform'}>
          {breakdownTab === 'company' && (
            <div>
              <div className="px-4 py-2.5 border-b border-line bg-surface-2/50 text-[11px] text-fg-subtle flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                Coverage across the curated 200 bank. Dataset frequencies and reported sheet tags are shown separately; neither implies verified interview history.
              </div>
              <div className="overflow-x-auto">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th className="gd-num">Questions (of 200)</th>
                      <th className="gd-num">Dataset Freq</th>
                      <th className="gd-num">Reported Tags</th>
                      <th className="gd-num">Solved</th>
                      <th className="gd-num">Independent</th>
                      <th className="w-44">Coverage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCompanies.map((c) => (
                      <tr key={c.company} className="gd-row">
                        <td className="font-medium text-fg">{c.company}</td>
                        <td className="gd-num text-fg-muted">{c.totalQuestions}</td>
                        <td className="gd-num text-fg-subtle">{c.datasetCount}</td>
                        <td className="gd-num text-fg-subtle">{c.reportedTagCount}</td>
                        <td className="gd-num font-semibold text-fg">{c.solved}</td>
                        <td className="gd-num text-success">{c.independentlySolved}</td>
                        <td>
                          <MeterCell percent={c.coveragePercent} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(breakdownTab === 'topic' || breakdownTab === 'pattern') && (
            <div className="overflow-x-auto">
              <table className="gd-table">
                <thead>
                  <tr>
                    <th>{breakdownTab === 'topic' ? 'Topic' : 'Pattern'}</th>
                    <th className="gd-num">Total</th>
                    <th className="gd-num">Solved</th>
                    <th className="gd-num">Independent</th>
                    <th className="gd-num">Avg Time</th>
                    <th className="w-48">Weighted Mastery</th>
                  </tr>
                </thead>
                <tbody>
                  {(breakdownTab === 'topic' ? topicStats : patternStats).map((row) => (
                    <tr key={row.name} className="gd-row">
                      <td className="font-medium text-fg">{row.name}</td>
                      <td className="gd-num text-fg-muted">{row.total}</td>
                      <td className="gd-num font-semibold text-fg">{row.solved}</td>
                      <td className="gd-num text-success">{row.independentlySolved}</td>
                      <td className="gd-num text-fg-subtle">
                        {row.avgActiveSeconds !== null ? formatDuration(row.avgActiveSeconds) : '—'}
                      </td>
                      <td>
                        <MeterCell percent={row.masteryPercent} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {breakdownTab === 'difficulty_platform' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-md border border-line bg-surface-2/40 p-4">
                <h3 className="gd-eyebrow mb-3.5">Difficulty Distribution</h3>
                <div className="space-y-3.5">
                  {(['Easy', 'Medium', 'Hard'] as const).map((d) => {
                    const row = core.byDifficulty[d];
                    const pct = row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
                    const tone = d === 'Easy' ? 'success' : d === 'Medium' ? 'warning' : 'danger';
                    return (
                      <div key={d} className="text-xs">
                        <div className="flex justify-between mb-1.5">
                          <span className="font-medium text-fg">{d}</span>
                          <span className="font-mono text-fg-muted tnum">
                            {row.solved} / {row.total} ({row.independent} indep · {pct}%)
                          </span>
                        </div>
                        <Progress value={pct} max={100} tone={tone} size="sm" />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-md border border-line bg-surface-2/40 p-4">
                <h3 className="gd-eyebrow mb-3.5">Platform Breakdown</h3>
                <div className="space-y-3.5">
                  {(['LeetCode', 'GeeksforGeeks', 'HackerRank', 'Other'] as const)
                    .filter((p) => core.byPlatform[p].total > 0)
                    .map((plat) => {
                      const row = core.byPlatform[plat];
                      const pct = row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
                      return (
                        <div key={plat} className="text-xs">
                          <div className="flex justify-between mb-1.5">
                            <span className="font-medium text-fg">{plat}</span>
                            <span className="font-mono text-fg-muted tnum">
                              {row.solved} / {row.total} ({pct}%)
                            </span>
                          </div>
                          <Progress value={pct} max={100} tone="accent" size="sm" />
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="flex items-center gap-1.5 text-xs text-fg-subtle px-1">
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>
          PDF reports are concise summaries with clickable external links. Use Update Progress for full JSON backups.
        </span>
      </div>
    </div>
  );
};
