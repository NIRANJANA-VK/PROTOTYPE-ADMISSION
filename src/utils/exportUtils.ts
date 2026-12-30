import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CollegeConfig,
  DEPARTMENTS,
  DepartmentCode,
  PortalId,
  StudentRecord,
  getDepartmentIntake,
} from '../types/admission';
import {
  DepartmentAnalyticsReport,
  computeDepartmentAnalytics,
  filterStudentsByBranch,
} from './analytics';
import { buildZipArchiveBytes, triggerBlobDownload, ZipEntryInput } from './sessionLifecycle';
import { getLifecycleBuckets } from './workflows';

export interface ExportOptions {
  customFilenamePrefix?: string;
  customTitle?: string;
  sessionYearOverride?: string;
  departmentIntakesOverride?: Record<DepartmentCode, number>;
}

function formatStudentRow(s: StudentRecord, idx: number) {
  return {
    'Sl. No': idx + 1,
    Session: s.sessionYear,
    Branch: s.department,
    'Name of Student': s.name,
    'Phone Number': s.phone,
    'Admission Category': s.category,
    'List Status': s.listType,
    'Waitlist Status': s.waitlistStatus || '—',
    'Confirmed From WL': s.wasConfirmedFromWl ? 'Yes' : 'No',
    'KEAM Status': s.keamStatus,
    'NRI From KEAM NQ': s.isNriFromKeam ? 'Yes' : 'No',
    'Refund Source': s.refundSource || '—',
    'WhatsApp No': s.whatsappNo || '',
    Board: s.board || '',
    'Physics Marks': s.physicsMarks ?? '',
    'Chemistry Marks': s.chemistryMarks ?? '',
    'Maths Marks': s.mathsMarks ?? '',
    'Total Marks (PCM)': s.totalMarks ?? '',
    'Plus Two (%)': s.plusTwoPercent ?? '',
    'KEAM Score': s.keamScore ?? '',
    'KEAM Rank': s.keamRank ?? '',
    Remarks: s.remarks || '',
  };
}

function buildAnalyticsKpiRows(
  scopeLabel: string,
  sessionYear: string,
  sanctionedIntake: number,
  report: DepartmentAnalyticsReport
) {
  const fillPercent =
    sanctionedIntake > 0
      ? `${((report.totalStudents / sanctionedIntake) * 100).toFixed(1)}%`
      : '—';

  const rows: { Section: string; Metric: string; Value: string | number }[] = [
    { Section: 'Overview', Metric: 'Scope', Value: scopeLabel },
    { Section: 'Overview', Metric: 'Academic Session', Value: sessionYear },
    { Section: 'Overview', Metric: 'Sanctioned Intake', Value: sanctionedIntake },
    { Section: 'Overview', Metric: 'Intake Occupancy (%)', Value: fillPercent },
    { Section: 'Overview', Metric: 'Active Students (Regular + WL)', Value: report.totalStudents },
    { Section: 'Overview', Metric: 'Regular Students', Value: report.regularCount },
    { Section: 'Overview', Metric: 'Waiting List (WL)', Value: report.wlCount },
    { Section: 'Overview', Metric: 'Confirmed From WL', Value: report.confirmedFromWlCount },
    { Section: 'Overview', Metric: 'KEAM Not Qualified', Value: report.keamNotQualifiedCount },
    { Section: 'Overview', Metric: 'NRI (From KEAM Not Qualified)', Value: report.nriFromKeamCount },
    { Section: 'Overview', Metric: 'Refunded Students', Value: report.refundedCount },
    { Section: 'Category Quota', Metric: 'Merit Count', Value: report.categoryComparison.meritCount },
    {
      Section: 'Category Quota',
      Metric: 'Management Count',
      Value: report.categoryComparison.managementCount,
    },
    { Section: 'Category Quota', Metric: 'NRI Count', Value: report.categoryComparison.nriCount },
    {
      Section: 'Category Quota',
      Metric: 'Management + NRI Total',
      Value: report.categoryComparison.totalManagementAndNri,
    },
    { Section: 'Academic', Metric: 'Academic Records Entered', Value: report.academicEnteredCount },
    { Section: 'Academic', Metric: 'Academic Records Vacant', Value: report.academicVacantCount },
    {
      Section: 'Academic',
      Metric: 'Average PCM Marks (/300)',
      Value: report.pcmAnalysis.top7Scorers.length > 0 ? report.avgPcmMarks : 'Vacant',
    },
    {
      Section: 'Academic',
      Metric: 'Average Plus Two (%)',
      Value: report.plusTwoAnalysis.highPerformers.length > 0 ? report.avgPlusTwoPercent : 'Vacant',
    },
    {
      Section: 'Academic',
      Metric: 'Average KEAM Score',
      Value: report.avgKeamScore > 0 ? report.avgKeamScore : 'Vacant',
    },
    {
      Section: 'Academic',
      Metric: 'Best KEAM Rank',
      Value: report.bestKeamRank ? `#${report.bestKeamRank}` : 'Vacant',
    },
  ];

  for (const board of report.boardDistribution) {
    rows.push({
      Section: 'Board Distribution',
      Metric: board.board,
      Value: `${board.count} (${board.percentage}%)`,
    });
  }

  for (const keamBucket of report.keamScoreDistribution) {
    rows.push({
      Section: 'KEAM Score Range',
      Metric: keamBucket.range,
      Value: `${keamBucket.count} students`,
    });
  }

  return rows;
}

function buildTopPerformersAnalyticsRows(report: DepartmentAnalyticsReport) {
  const rows: {
    'Analytics Category': string;
    Rank: number;
    Branch: string;
    'Name of Student': string;
    Category: string;
    List: string;
    Board: string;
    'Plus Two (%)': string | number;
    'PCM Total (/300)': string | number;
    'P / C / M': string;
    'KEAM Score': string | number;
    'KEAM Rank': string | number;
  }[] = [];

  const pushGroup = (label: string, list: StudentRecord[]) => {
    list.forEach((s, idx) => {
      rows.push({
        'Analytics Category': label,
        Rank: idx + 1,
        Branch: s.department,
        'Name of Student': s.name,
        Category: s.category,
        List: s.listType,
        Board: s.board || '—',
        'Plus Two (%)': s.plusTwoPercent ?? '—',
        'PCM Total (/300)': s.totalMarks ?? '—',
        'P / C / M':
          s.physicsMarks !== null || s.chemistryMarks !== null || s.mathsMarks !== null
            ? `${s.physicsMarks ?? 0} / ${s.chemistryMarks ?? 0} / ${s.mathsMarks ?? 0}`
            : '—',
        'KEAM Score': s.keamScore ?? '—',
        'KEAM Rank': s.keamRank ? `#${s.keamRank}` : '—',
      });
    });
  };

  pushGroup(
    report.plusTwoAnalysis.isFallbackTop5
      ? 'Plus Two High Performers (Top 5 Fallback)'
      : 'Plus Two High Performers (> 90%)',
    report.plusTwoAnalysis.highPerformers
  );
  pushGroup('Plus Two Lowest Performers', report.plusTwoAnalysis.lowestPerformers);
  pushGroup('PCM Top 7 Highest Scorers', report.pcmAnalysis.top7Scorers);
  pushGroup('PCM Lowest Scorers', report.pcmAnalysis.lowestScorers);
  pushGroup('Top KEAM Ranks (Best First)', report.topKeamRanks);

  if (rows.length === 0) {
    rows.push({
      'Analytics Category': 'No academic marks entered yet',
      Rank: 0,
      Branch: '—',
      'Name of Student': 'Awaiting Department Admin Entry',
      Category: '—',
      List: '—',
      Board: '—',
      'Plus Two (%)': '—',
      'PCM Total (/300)': '—',
      'P / C / M': '—',
      'KEAM Score': '—',
      'KEAM Rank': '—',
    });
  }

  return rows;
}

/**
 * Builds an Excel (.xlsx) workbook in memory as Uint8Array, covering both student rosters
 * and comprehensive Data Analytics (either College-Wide "Together" or Department-Wise).
 */
export function buildExcelWorkbookBytes(
  college: CollegeConfig,
  students: StudentRecord[],
  scopePortal: PortalId,
  options?: ExportOptions
): { bytes: Uint8Array; filename: string } {
  const wb = XLSX.utils.book_new();
  const sessionYear = options?.sessionYearOverride || college.activeSessionYear;
  const intakesOverride = options?.departmentIntakesOverride;

  if (scopePortal === 'DASHBOARD' || scopePortal === 'ADMISSION') {
    const summaryRows = DEPARTMENTS.map((dept) => {
      const deptStudents = filterStudentsByBranch(students, dept.code);
      const report = computeDepartmentAnalytics(deptStudents);
      const intake = getDepartmentIntake(college, dept.code, intakesOverride);
      return {
        Branch: dept.code,
        'Department Name': dept.name,
        'Sanctioned Intake': intake,
        'Occupancy (%)': intake > 0 ? `${((report.totalStudents / intake) * 100).toFixed(1)}%` : '—',
        'Active Total (Reg+WL)': report.totalStudents,
        'Regular List': report.regularCount,
        'Waiting List (WL)': report.wlCount,
        'Confirmed From WL': report.confirmedFromWlCount,
        'KEAM Not Qualified': report.keamNotQualifiedCount,
        'NRI From KEAM NQ': report.nriFromKeamCount,
        'Refunded Students': report.refundedCount,
        'Merit Count': report.categoryComparison.meritCount,
        'Management Count': report.categoryComparison.managementCount,
        'NRI Count': report.categoryComparison.nriCount,
        'Academic Entered': report.academicEnteredCount,
        'Academic Vacant': report.academicVacantCount,
        'Avg PCM Total (/300)': report.avgPcmMarks || 'Pending',
        'Avg Plus Two (%)': report.avgPlusTwoPercent || 'Pending',
        'Best KEAM Rank': report.bestKeamRank ? `#${report.bestKeamRank}` : 'Pending',
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'College_Summary');

    const totalCollegeIntake = DEPARTMENTS.reduce(
      (sum, d) => sum + getDepartmentIntake(college, d.code, intakesOverride),
      0
    );
    const collegeReport = computeDepartmentAnalytics(students);
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        buildAnalyticsKpiRows(
          `${college.collegeName} (All 7 Branches)`,
          sessionYear,
          totalCollegeIntake,
          collegeReport
        )
      ),
      'College_Analytics_KPIs'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildTopPerformersAnalyticsRows(collegeReport)),
      'College_Top_Performers'
    );

    const deptAnalyticsRows = DEPARTMENTS.map((dept) => {
      const deptStudents = filterStudentsByBranch(students, dept.code);
      const r = computeDepartmentAnalytics(deptStudents);
      const topPlusTwo = r.plusTwoAnalysis.highPerformers[0];
      const topPcm = r.pcmAnalysis.top7Scorers[0];
      const topKeam = r.topKeamRanks[0];
      return {
        Branch: dept.code,
        'High Performers (>90% +2)': r.plusTwoAnalysis.isFallbackTop5
          ? `0 (Fallback Top ${r.plusTwoAnalysis.highPerformers.length})`
          : r.plusTwoAnalysis.highPerformers.length,
        'Highest +2 (%)': topPlusTwo ? `${topPlusTwo.name} (${topPlusTwo.plusTwoPercent}%)` : 'Vacant',
        'Highest PCM (/300)': topPcm ? `${topPcm.name} (${topPcm.totalMarks})` : 'Vacant',
        'Best KEAM Rank': topKeam ? `${topKeam.name} (#${topKeam.keamRank})` : 'Vacant',
        'Avg PCM (/300)': r.avgPcmMarks || 'Vacant',
        'Avg +2 (%)': r.avgPlusTwoPercent || 'Vacant',
        CBSE: r.boardDistribution.find((b) => b.board === 'CBSE')?.count ?? 0,
        State: r.boardDistribution.find((b) => b.board === 'State')?.count ?? 0,
        ICSE: r.boardDistribution.find((b) => b.board === 'ICSE')?.count ?? 0,
        'KEAM 500-600': r.keamScoreDistribution[0]?.count ?? 0,
        'KEAM 450-499': r.keamScoreDistribution[1]?.count ?? 0,
      };
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(deptAnalyticsRows),
      'Dept_Analytics_Breakdown'
    );

    const allBuckets = getLifecycleBuckets(students);
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        allBuckets.keamNotQualified.length > 0
          ? allBuckets.keamNotQualified.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No KEAM Not Qualified records' }]
      ),
      'KEAM_Not_Qualified'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        allBuckets.refunded.length > 0
          ? allBuckets.refunded.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No Refunded records' }]
      ),
      'Refunded_Students'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        allBuckets.confirmed.length > 0
          ? allBuckets.confirmed.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No Confirmed from WL records' }]
      ),
      'Confirmed_From_WL'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        allBuckets.nriFromKeam.length > 0
          ? allBuckets.nriFromKeam.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No NRI from KEAM NQ records' }]
      ),
      'NRI_From_KEAM_NQ'
    );

    for (const dept of DEPARTMENTS) {
      const regStudents = filterStudentsByBranch(students, dept.code, 'REGULAR');
      const wlStudents = filterStudentsByBranch(students, dept.code, 'WL');

      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          regStudents.length > 0
            ? regStudents.map(formatStudentRow)
            : [{ 'Sl. No': '-', 'Name of Student': 'No Regular records' }]
        ),
        `${dept.code}`
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          wlStudents.length > 0
            ? wlStudents.map(formatStudentRow)
            : [{ 'Sl. No': '-', 'Name of Student': 'No Waiting List records' }]
        ),
        `${dept.code}_WL`
      );
    }
  } else {
    const deptCode = scopePortal as DepartmentCode;
    const deptStudents = filterStudentsByBranch(students, deptCode);
    const buckets = getLifecycleBuckets(deptStudents);
    const report = computeDepartmentAnalytics(deptStudents);
    const intake = getDepartmentIntake(college, deptCode, intakesOverride);

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        deptStudents.length > 0
          ? deptStudents.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': `No ${deptCode} records` }]
      ),
      `${deptCode}_All_Records`
    );
    const regularRows = deptStudents.filter((s) => s.listType === 'REGULAR');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        regularRows.length > 0
          ? regularRows.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No Regular records' }]
      ),
      `${deptCode}_Regular`
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        buckets.waitingList.length > 0
          ? buckets.waitingList.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No Waiting List records' }]
      ),
      `${deptCode}_WL`
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        buckets.keamNotQualified.length > 0
          ? buckets.keamNotQualified.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No KEAM Not Qualified records' }]
      ),
      `${deptCode}_KEAM_NQ`
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        buckets.refunded.length > 0
          ? buckets.refunded.map(formatStudentRow)
          : [{ 'Sl. No': '-', 'Name of Student': 'No Refunded records' }]
      ),
      `${deptCode}_Refunded`
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildAnalyticsKpiRows(deptCode, sessionYear, intake, report)),
      `${deptCode}_Analytics_KPIs`
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildTopPerformersAnalyticsRows(report)),
      `${deptCode}_Top_Performers`
    );
  }

  const prefix =
    options?.customFilenamePrefix || `${college.collegeCode}_${scopePortal}_${sessionYear}`;
  const cleanName = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  const bytes = out instanceof Uint8Array ? out : new Uint8Array(out);
  return { bytes, filename: `${cleanName}_Report.xlsx` };
}

/**
 * Generates and downloads a multi-sheet Excel (.xlsx) workbook covering student rosters
 * and full Data Analytics (Combined College-Wide or Department-Wise).
 */
export function exportToExcelWorkbook(
  college: CollegeConfig,
  students: StudentRecord[],
  scopePortal: PortalId,
  customFilenamePrefixOrOptions?: string | ExportOptions
): void {
  const options: ExportOptions =
    typeof customFilenamePrefixOrOptions === 'string'
      ? { customFilenamePrefix: customFilenamePrefixOrOptions }
      : customFilenamePrefixOrOptions || {};

  const { bytes, filename } = buildExcelWorkbookBytes(college, students, scopePortal, options);
  const blob = new Blob([bytes.slice()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, filename);
}

/**
 * Builds a formatted PDF Report in memory as Uint8Array, including lifecycle summary,
 * data analytics tables (Plus Two, PCM Top 7, Top KEAM Ranks, Dept Summary), and full roster.
 */
export function buildPdfReportBytes(
  college: CollegeConfig,
  students: StudentRecord[],
  scopePortal: PortalId,
  options?: ExportOptions
): { bytes: Uint8Array; filename: string } {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const sessionYear = options?.sessionYearOverride || college.activeSessionYear;
  const intakesOverride = options?.departmentIntakesOverride;
  const isCollegeWide = scopePortal === 'DASHBOARD' || scopePortal === 'ADMISSION';
  const targetStudents = isCollegeWide
    ? students
    : filterStudentsByBranch(students, scopePortal as DepartmentCode);

  const report = computeDepartmentAnalytics(targetStudents);

  const getLastY = (fallback: number) =>
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback) +
    18;

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(
    options?.customTitle ||
      `${college.collegeName} (${college.collegeCode}) — ${scopePortal} Admission & Data Analytics Report`,
    40,
    38
  );

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Academic Session: ${sessionYear}   |   Generated: ${new Date().toLocaleString()}   |   Total Records: ${targetStudents.length}`,
    40,
    54
  );

  autoTable(doc, {
    startY: 66,
    head: [
      [
        'Active (Reg+WL)',
        'Regular',
        'Waiting List',
        'Confirmed (WL)',
        'KEAM NQ',
        'NRI (KEAM NQ)',
        'Refunded',
        'Avg PCM',
        'Avg +2 (%)',
        'Best KEAM Rank',
      ],
    ],
    body: [
      [
        String(report.totalStudents),
        String(report.regularCount),
        String(report.wlCount),
        String(report.confirmedFromWlCount),
        String(report.keamNotQualifiedCount),
        String(report.nriFromKeamCount),
        String(report.refundedCount),
        report.pcmAnalysis.top7Scorers.length > 0 ? `${report.avgPcmMarks}/300` : 'Vacant',
        report.plusTwoAnalysis.highPerformers.length > 0 ? `${report.avgPlusTwoPercent}%` : 'Vacant',
        report.bestKeamRank ? `#${report.bestKeamRank}` : 'Vacant',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
  });

  if (isCollegeWide) {
    const deptSummaryY = getLastY(120);
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Department-Wise Intake, Lifecycle & Academic Summary', 40, deptSummaryY);

    autoTable(doc, {
      startY: deptSummaryY + 6,
      head: [
        [
          'Branch',
          'Intake',
          'Active',
          'Regular',
          'WL',
          'Confirmed WL',
          'KEAM NQ',
          'Refunded',
          'Merit',
          'Mgmt',
          'NRI',
          'Avg PCM',
          'Avg +2 (%)',
          'Best Rank',
        ],
      ],
      body: DEPARTMENTS.map((dept) => {
        const deptList = filterStudentsByBranch(students, dept.code);
        const r = computeDepartmentAnalytics(deptList);
        const intake = getDepartmentIntake(college, dept.code, intakesOverride);
        return [
          dept.code,
          String(intake),
          String(r.totalStudents),
          String(r.regularCount),
          String(r.wlCount),
          String(r.confirmedFromWlCount),
          String(r.keamNotQualifiedCount),
          String(r.refundedCount),
          String(r.categoryComparison.meritCount),
          String(r.categoryComparison.managementCount),
          String(r.categoryComparison.nriCount),
          r.pcmAnalysis.top7Scorers.length > 0 ? String(r.avgPcmMarks) : '—',
          r.plusTwoAnalysis.highPerformers.length > 0 ? `${r.avgPlusTwoPercent}%` : '—',
          r.bestKeamRank ? `#${r.bestKeamRank}` : '—',
        ];
      }),
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5, textColor: [15, 23, 42] },
    });
  }

  const topAnalyticsRows = buildTopPerformersAnalyticsRows(report).slice(0, 25);
  const analyticsY = getLastY(220);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Data Analytics Highlights — ${scopePortal} (${sessionYear})`, 40, analyticsY);

  autoTable(doc, {
    startY: analyticsY + 6,
    head: [
      [
        'Analytics Group',
        '#',
        'Branch',
        'Student Name',
        'Category',
        '+2 (%)',
        'PCM (/300)',
        'KEAM Rank',
      ],
    ],
    body: topAnalyticsRows.map((row) => [
      row['Analytics Category'],
      row.Rank > 0 ? String(row.Rank) : '—',
      row.Branch,
      row['Name of Student'],
      row.Category,
      String(row['Plus Two (%)']),
      String(row['PCM Total (/300)']),
      String(row['KEAM Rank']),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7, textColor: [15, 23, 42] },
  });

  const rosterStartY = getLastY(340);
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Student Lifecycle Roster (${scopePortal})`, 40, rosterStartY);

  autoTable(doc, {
    startY: rosterStartY + 8,
    head: [
      [
        'Sl.',
        'Branch',
        'List Status',
        'Name of Student',
        'Phone',
        'Category',
        'WL Status',
        'KEAM Status',
        'Phy',
        'Chem',
        'Math',
        'Total',
        '+2 (%)',
        'KEAM Rank',
        'Remarks',
      ],
    ],
    body:
      targetStudents.length > 0
        ? targetStudents.map((s, i) => [
            String(i + 1),
            s.department,
            s.listType,
            s.name,
            s.phone,
            s.isNriFromKeam ? 'NRI (KEAM NQ)' : s.category,
            s.waitlistStatus || '—',
            s.keamStatus,
            s.physicsMarks !== null ? String(s.physicsMarks) : '—',
            s.chemistryMarks !== null ? String(s.chemistryMarks) : '—',
            s.mathsMarks !== null ? String(s.mathsMarks) : '—',
            s.totalMarks !== null ? String(s.totalMarks) : '—',
            s.plusTwoPercent !== null ? `${s.plusTwoPercent}%` : '—',
            s.keamRank !== null ? `#${s.keamRank}` : '—',
            s.remarks || '—',
          ])
        : [['—', '—', '—', 'No student records for this scope', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—']],
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7 },
  });

  const prefix =
    options?.customFilenamePrefix || `${college.collegeCode}_${scopePortal}_${sessionYear}`;
  const cleanName = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return { bytes, filename: `${cleanName}_Lifecycle_Report.pdf` };
}

/**
 * Generates and downloads a formatted PDF Report including lifecycle summary,
 * data analytics highlights, and full roster.
 */
export function exportToPdfReport(
  college: CollegeConfig,
  students: StudentRecord[],
  scopePortal: PortalId,
  customTitleOrOptions?: string | ExportOptions
): void {
  const options: ExportOptions =
    typeof customTitleOrOptions === 'string'
      ? { customTitle: customTitleOrOptions }
      : customTitleOrOptions || {};

  const { bytes, filename } = buildPdfReportBytes(college, students, scopePortal, options);
  const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
  triggerBlobDownload(blob, filename);
}

/**
 * Generates and downloads a single .zip bundle containing individual Department-Wise
 * files + Data Analytics for every branch (CSE..EEE), optionally alongside the
 * combined College-Wide master workbook & PDF.
 */
export function exportDepartmentWiseZipBundle(
  college: CollegeConfig,
  students: StudentRecord[],
  format: 'xlsx' | 'pdf' | 'both' = 'both',
  options?: ExportOptions & { includeCombinedMaster?: boolean }
): void {
  const sessionYear = options?.sessionYearOverride || college.activeSessionYear;
  const entries: ZipEntryInput[] = [];

  if (options?.includeCombinedMaster) {
    if (format === 'xlsx' || format === 'both') {
      const combinedXlsx = buildExcelWorkbookBytes(college, students, 'DASHBOARD', {
        ...options,
        customFilenamePrefix: `${college.collegeCode}_Combined_All_Departments_${sessionYear}`,
      });
      entries.push({ filename: `00_Combined/${combinedXlsx.filename}`, data: combinedXlsx.bytes });
    }
    if (format === 'pdf' || format === 'both') {
      const combinedPdf = buildPdfReportBytes(college, students, 'DASHBOARD', {
        ...options,
        customFilenamePrefix: `${college.collegeCode}_Combined_All_Departments_${sessionYear}`,
      });
      entries.push({ filename: `00_Combined/${combinedPdf.filename}`, data: combinedPdf.bytes });
    }
  }

  for (const dept of DEPARTMENTS) {
    if (format === 'xlsx' || format === 'both') {
      const xlsx = buildExcelWorkbookBytes(college, students, dept.code, {
        ...options,
        customFilenamePrefix: `${college.collegeCode}_${dept.code}_${sessionYear}`,
      });
      entries.push({ filename: `${dept.code}/${xlsx.filename}`, data: xlsx.bytes });
    }
    if (format === 'pdf' || format === 'both') {
      const pdf = buildPdfReportBytes(college, students, dept.code, {
        ...options,
        customFilenamePrefix: `${college.collegeCode}_${dept.code}_${sessionYear}`,
      });
      entries.push({ filename: `${dept.code}/${pdf.filename}`, data: pdf.bytes });
    }
  }

  const zipBytes = buildZipArchiveBytes(entries);
  const cleanPrefix = (
    options?.customFilenamePrefix || `${college.collegeCode}_Department_Wise_${sessionYear}`
  ).replace(/[^a-zA-Z0-9_-]/g, '_');
  const blob = new Blob([zipBytes.slice()], { type: 'application/zip' });
  triggerBlobDownload(blob, `${cleanPrefix}.zip`);
}
