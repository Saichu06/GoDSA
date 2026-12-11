import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Attempt,
  DailyActivity,
  Problem,
  ProblemProgress,
  Revision,
} from '../types/models';
import {
  formatDuration,
  getDateRangeBounds,
  isIsoTimestampInDateRange,
  toLocalDateKey,
  type ReportRangePreset,
} from './time';
import {
  isSolvedStatus,
  isStrictlyIndependentAttempt,
} from './metrics';

export interface PdfReportOptions {
  preset: ReportRangePreset;
  customStart?: string;
  customEnd?: string;
  sections: {
    summary: boolean;
    questionsCompleted: boolean;
    patternProgress: boolean;
    topicProgress: boolean;
    practiceAnalysis: boolean;
    pendingWork: boolean;
  };
}

export interface PdfReportData {
  problems: Problem[];
  progress: Record<string, ProblemProgress>;
  attempts: Attempt[];
  revisions: Revision[];
  dailyActivity: Record<string, DailyActivity>;
}

export interface LogoAsset {
  dataUrl: string;
  aspectRatio: number; // width / height
}

// GoDSA brand palette (matches src/index.css tokens)
const NAVY: [number, number, number] = [13, 23, 48];       // #0d1730
const COBALT: [number, number, number] = [31, 79, 216];    // #1f4fd8
const SLATE_TEXT: [number, number, number] = [75, 85, 104]; // #4b5568
const SLATE_MUTED: [number, number, number] = [135, 146, 165]; // #8792a5
const SURFACE_2: [number, number, number] = [248, 249, 251]; // #f8f9fb
const LINE: [number, number, number] = [230, 232, 238];     // #e6e8ee
const STRIPE: [number, number, number] = [250, 251, 253];

/**
 * Fetches `/logo.png` from `public/logo.png` and converts it to a base64 PNG data URL
 * so jsPDF can embed the authentic GoDSA logo in the report header.
 */
export async function loadLogoDataUrl(logoPath = '/logo.png'): Promise<LogoAsset | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return null;
  }
  try {
    const res = await fetch(logoPath);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read logo'));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, aspectRatio: 3.0 }; // public/logo.png is 2172x724 (3:1)
  } catch {
    return null;
  }
}

function getReportTitle(preset: ReportRangePreset): string {
  switch (preset) {
    case 'this_week':
    case 'last_week':
      return 'Weekly Placement Report';
    case 'this_month':
      return 'Monthly Placement Report';
    case 'custom':
      return 'Custom Period Placement Report';
    case 'all_time':
      return 'All-Time Placement Report';
  }
}

/**
 * Builds the jsPDF document synchronously given the report data and optional preloaded logo.
 * Exported separately so automated tests can inspect generated PDF structure and content.
 */
export function buildPerformancePdfDoc(
  options: PdfReportOptions,
  data: PdfReportData,
  logo: LogoAsset | null = null
): jsPDF {
  const { start, end, label } = getDateRangeBounds(
    options.preset,
    options.customStart,
    options.customEnd
  );
  const problemById = new Map(data.problems.map((p) => [p.id, p]));
  const todayKey = toLocalDateKey();

  // Strictly filter attempts & completed revisions to selected reporting period
  const rangeAttempts = data.attempts.filter((a) =>
    isIsoTimestampInDateRange(a.finishedAt, start, end)
  );
  const rangeRevisionsCompleted = data.revisions.filter(
    (r) =>
      r.completedAt &&
      r.result !== 'pending' &&
      isIsoTimestampInDateRange(r.completedAt, start, end)
  );

  // Completed questions within the selected period (actual problem records)
  const completedRows: {
    problem: Problem;
    activeSeconds: number;
    resultLabel: string;
    date: string;
  }[] = [];

  const seenCompleted = new Set<string>();
  const sortedRangeAttempts = [...rangeAttempts].sort((a, b) =>
    b.finishedAt.localeCompare(a.finishedAt)
  );
  for (const a of sortedRangeAttempts) {
    const prob = problemById.get(a.problemId);
    if (!prob) continue;
    const prog = data.progress[a.problemId];
    const solved = isSolvedStatus(prog?.status) || isStrictlyIndependentAttempt(a);
    if (solved && !seenCompleted.has(prob.id)) {
      seenCompleted.add(prob.id);
      const isIndep = isStrictlyIndependentAttempt(a);
      completedRows.push({
        problem: prob,
        activeSeconds: a.activeSeconds,
        resultLabel: isIndep ? 'Independent' : 'Assisted',
        date: toLocalDateKey(new Date(a.finishedAt)),
      });
    }
  }

  for (const prog of Object.values(data.progress)) {
    if (
      isSolvedStatus(prog.status) &&
      prog.lastSolvedAt &&
      isIsoTimestampInDateRange(prog.lastSolvedAt, start, end) &&
      !seenCompleted.has(prog.problemId)
    ) {
      const prob = problemById.get(prog.problemId);
      if (!prob) continue;
      seenCompleted.add(prob.id);
      completedRows.push({
        problem: prob,
        activeSeconds: 0,
        resultLabel: 'Manual',
        date: toLocalDateKey(new Date(prog.lastSolvedAt)),
      });
    }
  }

  const indepCount = completedRows.filter((r) => r.resultLabel === 'Independent').length;
  const assistedCount = completedRows.length - indepCount;
  const totalActiveSec = rangeAttempts.reduce((acc, a) => acc + a.activeSeconds, 0);
  const avgActiveSec =
    rangeAttempts.length > 0 ? Math.round(totalActiveSec / rangeAttempts.length) : 0;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 44;

  // Top cobalt + navy accent strip
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 4, 'F');
  doc.setFillColor(...COBALT);
  doc.rect(0, 0, pageWidth * 0.35, 4, 'F');

  // Header: GoDSA Logo on left + Report Title & Period on right
  let y = 24;
  if (logo?.dataUrl) {
    const logoH = 24;
    const logoW = logoH * logo.aspectRatio;
    doc.addImage(logo.dataUrl, 'PNG', margin, y, logoW, logoH);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(...NAVY);
    doc.text('GoDSA', margin, y + 18);
  }

  const reportTitle = getReportTitle(options.preset);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...NAVY);
  doc.text(reportTitle, pageWidth - margin, y + 10, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(`${label}   |   Generated ${todayKey}`, pageWidth - margin, y + 23, {
    align: 'right',
  });

  y += 38;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.75);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 38;
    }
  };

  const sectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(52);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(title, margin, y);

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(subtitle, pageWidth - margin, y, { align: 'right' });
    }

    doc.setDrawColor(...COBALT);
    doc.setLineWidth(1.2);
    doc.line(margin, y + 5, margin + 26, y + 5);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.5);
    doc.line(margin + 26, y + 5, pageWidth - margin, y + 5);
    y += 16;
  };

  const getLastFinalY = () =>
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 16;

  // 1. Key Performance Metrics (KPI Strip)
  if (options.sections.summary) {
    sectionHeading('Key Performance Metrics', label);
    ensureSpace(54);
    const gap = 8;
    const cardW = (contentWidth - gap * 3) / 4;
    const cardH = 46;
    const kpis = [
      {
        label: 'QUESTIONS SOLVED',
        value: String(completedRows.length),
        sub: `${indepCount} indep · ${assistedCount} assisted`,
      },
      {
        label: 'INDEPENDENT RATE',
        value:
          completedRows.length > 0
            ? `${Math.round((indepCount / completedRows.length) * 100)}%`
            : '—',
        sub: `${rangeAttempts.length} recorded attempts`,
      },
      {
        label: 'PRACTICE TIME',
        value: formatDuration(totalActiveSec),
        sub: rangeAttempts.length ? `Avg ${formatDuration(avgActiveSec)} / try` : 'No timed runs',
      },
      {
        label: 'REVISIONS DONE',
        value: String(rangeRevisionsCompleted.length),
        sub: `${rangeRevisionsCompleted.filter((r) => r.result === 'independent_pass').length} independent pass`,
      },
    ];

    kpis.forEach((kpi, idx) => {
      const cx = margin + idx * (cardW + gap);
      doc.setFillColor(...SURFACE_2);
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.6);
      doc.roundedRect(cx, y, cardW, cardH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(kpi.label, cx + 8, y + 12);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(...NAVY);
      doc.text(kpi.value, cx + 8, y + 28);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE_TEXT);
      doc.text(kpi.sub, cx + 8, y + 39);
    });

    y += cardH + 18;
  }

  // 2. Questions Completed (with actual names & clickable external links)
  if (options.sections.questionsCompleted) {
    sectionHeading(
      `Questions Completed (${completedRows.length})`,
      'Includes direct problem links'
    );
    if (completedRows.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_TEXT);
      doc.text('No completed questions recorded in the selected reporting period.', margin, y);
      y += 20;
    } else {
      autoTable(doc, {
        startY: y,
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [['Problem', 'Platform', 'Topic', 'Pattern', 'Diff', 'Time', 'Result', 'Link']],
        body: completedRows.map((row) => [
          row.problem.title,
          row.problem.platform === 'GeeksforGeeks' ? 'GFG' : row.problem.platform,
          row.problem.topic,
          row.problem.patternIds.slice(0, 2).join(', '),
          row.problem.difficulty,
          row.activeSeconds > 0 ? formatDuration(row.activeSeconds) : '—',
          row.resultLabel,
          'Open',
        ]),
        theme: 'plain',
        margin: { left: margin, right: margin, bottom: 44 },
        headStyles: {
          fillColor: NAVY,
          textColor: [255, 255, 255],
          fontSize: 7.8,
          fontStyle: 'bold',
          cellPadding: { top: 5, bottom: 5, left: 5, right: 5 },
        },
        styles: {
          fontSize: 7.6,
          cellPadding: { top: 4.5, bottom: 4.5, left: 5, right: 5 },
          textColor: NAVY,
          lineColor: LINE,
          lineWidth: 0.4,
          overflow: 'linebreak',
        },
        alternateRowStyles: { fillColor: STRIPE },
        columnStyles: {
          0: { cellWidth: 124, fontStyle: 'bold' },
          1: { cellWidth: 45 },
          2: { cellWidth: 67 },
          3: { cellWidth: 87 },
          4: { cellWidth: 38 },
          5: { cellWidth: 42 },
          6: { cellWidth: 62 },
          7: { cellWidth: 43, textColor: COBALT, fontStyle: 'bold', halign: 'center' },
        },
        didDrawCell: (hookData) => {
          if (hookData.section === 'body' && hookData.column.index === 7) {
            const row = completedRows[hookData.row.index];
            if (row?.problem.url) {
              doc.link(
                hookData.cell.x,
                hookData.cell.y,
                hookData.cell.width,
                hookData.cell.height,
                { url: row.problem.url }
              );
            }
          }
        },
      });
      y = getLastFinalY();
    }
  }

  // 3. Pattern-wise Progress
  if (options.sections.patternProgress) {
    sectionHeading('Pattern-wise Progress', 'Within selected period');
    const patMap = new Map<string, { solved: number; indep: number }>();
    for (const r of completedRows) {
      for (const pat of r.problem.patternIds) {
        const cur = patMap.get(pat) ?? { solved: 0, indep: 0 };
        cur.solved++;
        if (r.resultLabel === 'Independent') cur.indep++;
        patMap.set(pat, cur);
      }
    }
    const patRows = Array.from(patMap.entries())
      .sort((a, b) => b[1].solved - a[1].solved)
      .map(([name, v]) => [
        name,
        String(v.solved),
        String(v.indep),
        `${Math.round((v.indep / v.solved) * 100)}%`,
      ]);
    if (patRows.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_TEXT);
      doc.text('No pattern completions recorded in this period.', margin, y);
      y += 18;
    } else {
      autoTable(doc, {
        startY: y,
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [['Pattern', 'Completed', 'Independent', 'Independent Rate']],
        body: patRows,
        theme: 'plain',
        margin: { left: margin, right: margin, bottom: 44 },
        headStyles: {
          fillColor: COBALT,
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
          cellPadding: 5,
        },
        styles: {
          fontSize: 8,
          cellPadding: 4.5,
          textColor: NAVY,
          lineColor: LINE,
          lineWidth: 0.4,
        },
        alternateRowStyles: { fillColor: STRIPE },
      });
      y = getLastFinalY();
    }
  }

  // 4. Topic-wise Progress
  if (options.sections.topicProgress) {
    sectionHeading('Topic-wise Progress', 'Within selected period');
    const topicMap = new Map<string, { total: number; indep: number }>();
    for (const r of completedRows) {
      const cur = topicMap.get(r.problem.topic) ?? { total: 0, indep: 0 };
      cur.total++;
      if (r.resultLabel === 'Independent') cur.indep++;
      topicMap.set(r.problem.topic, cur);
    }
    const topicRows = Array.from(topicMap.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([t, v]) => [t, String(v.total), String(v.indep)]);
    if (topicRows.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_TEXT);
      doc.text('No topic completions recorded in this period.', margin, y);
      y += 18;
    } else {
      autoTable(doc, {
        startY: y,
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [['Topic', 'Completed', 'Independent']],
        body: topicRows,
        theme: 'plain',
        margin: { left: margin, right: margin, bottom: 44 },
        headStyles: {
          fillColor: NAVY,
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
          cellPadding: 5,
        },
        styles: {
          fontSize: 8,
          cellPadding: 4.5,
          textColor: NAVY,
          lineColor: LINE,
          lineWidth: 0.4,
        },
        alternateRowStyles: { fillColor: STRIPE },
      });
      y = getLastFinalY();
    }
  }

  // 5. Practice & Revision Analysis
  if (options.sections.practiceAnalysis) {
    sectionHeading('Practice & Revision Analysis');
    const revIndep = rangeRevisionsCompleted.filter(
      (r) => r.result === 'independent_pass'
    ).length;
    const revStruggled = rangeRevisionsCompleted.filter(
      (r) => r.result === 'struggled'
    ).length;
    autoTable(doc, {
      startY: y,
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      head: [['Performance Metric', 'Recorded Value']],
      body: [
        ['Total Practice Attempts', String(rangeAttempts.length)],
        ['Total Active Solving Time', formatDuration(totalActiveSec)],
        [
          'Average Active Solving Time',
          rangeAttempts.length ? formatDuration(avgActiveSec) : '—',
        ],
        [
          'Independent Attempt Rate',
          rangeAttempts.length
            ? `${Math.round((rangeAttempts.filter(isStrictlyIndependentAttempt).length / rangeAttempts.length) * 100)}%`
            : '—',
        ],
        ['Revisions Completed in Period', String(rangeRevisionsCompleted.length)],
        ['Revisions Passed Independently', String(revIndep)],
        ['Revisions Marked Struggled', String(revStruggled)],
      ],
      theme: 'plain',
      margin: { left: margin, right: margin, bottom: 44 },
      headStyles: {
        fillColor: NAVY,
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold',
        cellPadding: 5,
      },
      styles: {
        fontSize: 8.2,
        cellPadding: 4.5,
        textColor: NAVY,
        lineColor: LINE,
        lineWidth: 0.4,
      },
      alternateRowStyles: { fillColor: STRIPE },
      columnStyles: {
        1: { fontStyle: 'bold', halign: 'right' },
      },
    });
    y = getLastFinalY();
  }

  // 6. Pending Work
  if (options.sections.pendingWork) {
    sectionHeading('Pending Work & Revisions Due');
    const unsolvedProblems = data.problems.filter(
      (p) => data.progress[p.id]?.status === 'Attempted'
    );
    const overdueRevs = data.revisions.filter(
      (r) => !r.completedAt && r.result === 'pending' && r.dueAt <= todayKey
    );

    const pendingRows: { title: string; type: string; detail: string; url: string }[] = [];
    for (const p of unsolvedProblems) {
      pendingRows.push({
        title: p.title,
        type: 'Unsolved Attempt',
        detail: `${p.topic} · ${p.difficulty}`,
        url: p.url,
      });
    }
    for (const r of overdueRevs) {
      const p = problemById.get(r.problemId);
      if (!p) continue;
      pendingRows.push({
        title: p.title,
        type: r.dueAt < todayKey ? 'Overdue Revision' : 'Due Today',
        detail: `Due ${r.dueAt} (Day ${r.intervalDays})`,
        url: p.url,
      });
    }

    if (pendingRows.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_TEXT);
      doc.text('No unsolved attempts or overdue revisions pending.', margin, y);
    } else {
      autoTable(doc, {
        startY: y,
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [['Problem', 'Category', 'Details', 'Link']],
        body: pendingRows.map((r) => [r.title, r.type, r.detail, 'Open']),
        theme: 'plain',
        margin: { left: margin, right: margin, bottom: 44 },
        headStyles: {
          fillColor: NAVY,
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
          cellPadding: 5,
        },
        styles: {
          fontSize: 7.8,
          cellPadding: 4.5,
          textColor: NAVY,
          lineColor: LINE,
          lineWidth: 0.4,
        },
        alternateRowStyles: { fillColor: STRIPE },
        columnStyles: {
          0: { fontStyle: 'bold' },
          3: { cellWidth: 44, textColor: COBALT, fontStyle: 'bold', halign: 'center' },
        },
        didDrawCell: (hookData) => {
          if (hookData.section === 'body' && hookData.column.index === 3) {
            const row = pendingRows[hookData.row.index];
            if (row?.url) {
              doc.link(
                hookData.cell.x,
                hookData.cell.y,
                hookData.cell.width,
                hookData.cell.height,
                { url: row.url }
              );
            }
          }
        },
      });
    }
  }

  // Restrained footer with hairline rule & page numbering on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const fy = pageHeight - 28;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.5);
    doc.line(margin, fy, pageWidth - margin, fy);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      'GoDSA — Solve with purpose. Prepare for placements.',
      margin,
      fy + 13
    );
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - margin,
      fy + 13,
      { align: 'right' }
    );
  }

  return doc;
}

export async function generatePerformancePdf(
  options: PdfReportOptions,
  data: PdfReportData
): Promise<void> {
  const logo = await loadLogoDataUrl('/logo.png');
  const doc = buildPerformancePdfDoc(options, data, logo);
  const safePreset = options.preset.replace(/[^a-z0-9_]/gi, '_');
  doc.save(`GoDSA_Report_${safePreset}_${toLocalDateKey()}.pdf`);
}
