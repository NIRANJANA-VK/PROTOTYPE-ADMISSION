import React, { useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Lock,
  MessageSquare,
  RotateCcw,
  Search,
  Sparkles,
  Unlock,
} from 'lucide-react';
import {
  AdmissionCategory,
  BoardType,
  CollegeConfig,
  DEPARTMENTS,
  DepartmentCode,
  StudentRecord,
} from '../types/admission';
import { computePcmTotal, filterStudentsByBranch } from '../utils/analytics';
import { exportToExcelWorkbook, exportToPdfReport } from '../utils/exportUtils';
import { getLifecycleBuckets } from '../utils/workflows';
import { DepartmentAnalyticsPanel } from './DepartmentAnalyticsPanel';
import { LifecycleAnalyticsPanel } from './LifecycleAnalyticsPanel';

interface DepartmentPortalViewProps {
  department: DepartmentCode;
  college: CollegeConfig;
  allStudents: StudentRecord[];
  unreadMessageCount: number;
  isReadOnlyArchive?: boolean;
  onUpdateStudentField: (studentId: string, updates: Partial<StudentRecord>) => void;
  onKeamQualificationChange: (studentId: string, outcome: 'QUALIFIED' | 'NOT_QUALIFIED') => void;
  onFillSampleAcademicMarksForBranch: (department: DepartmentCode) => void;
  onClearAcademicMarksForBranch: (department: DepartmentCode) => void;
  onDrillDown: (title: string, subtitle: string, filteredStudents: StudentRecord[]) => void;
  onDrillDownCategory: (
    category: AdmissionCategory,
    filteredStudents: StudentRecord[],
    label: string
  ) => void;
  onOpenMessaging: () => void;
}

type DeptTab = 'REGULAR' | 'WL' | 'REFUNDED' | 'KEAM_NQ';

export const DepartmentPortalView: React.FC<DepartmentPortalViewProps> = ({
  department,
  college,
  allStudents,
  unreadMessageCount,
  isReadOnlyArchive = false,
  onUpdateStudentField,
  onKeamQualificationChange,
  onFillSampleAcademicMarksForBranch,
  onClearAcademicMarksForBranch,
  onDrillDown,
  onDrillDownCategory,
  onOpenMessaging,
}) => {
  const [activeTab, setActiveTab] = useState<DeptTab>('REGULAR');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AdmissionCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const deptMeta = DEPARTMENTS.find((d) => d.code === department)!;
  const branchAll = filterStudentsByBranch(allStudents, department);
  const buckets = getLifecycleBuckets(allStudents, department);
  const regularStudents = branchAll.filter((s) => s.listType === 'REGULAR');

  const activeList =
    activeTab === 'REGULAR'
      ? regularStudents
      : activeTab === 'WL'
      ? buckets.waitingList
      : activeTab === 'REFUNDED'
      ? buckets.refunded
      : buckets.keamNotQualified;

  const activeCohort = branchAll.filter((s) => s.listType === 'REGULAR' || s.listType === 'WL');
  const enteredCount = activeCohort.filter(
    (s) =>
      s.totalMarks !== null ||
      s.plusTwoPercent !== null ||
      s.keamRank !== null ||
      s.board !== '' ||
      s.whatsappNo.trim() !== ''
  ).length;
  const vacantCount = activeCohort.length - enteredCount;

  const visibleStudents = activeList.filter((s) => {
    if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.whatsappNo.toLowerCase().includes(q) ||
      s.board.toLowerCase().includes(q) ||
      s.remarks.toLowerCase().includes(q)
    );
  });

  const handleMarkChange = (
    student: StudentRecord,
    field: 'physicsMarks' | 'chemistryMarks' | 'mathsMarks',
    rawValue: string
  ) => {
    const trimmed = rawValue.trim();
    const parsedVal = trimmed === '' ? null : Math.min(100, Math.max(0, Number(trimmed) || 0));

    const nextPhysics = field === 'physicsMarks' ? parsedVal : student.physicsMarks;
    const nextChemistry = field === 'chemistryMarks' ? parsedVal : student.chemistryMarks;
    const nextMaths = field === 'mathsMarks' ? parsedVal : student.mathsMarks;

    const nextTotal = computePcmTotal(
      nextPhysics,
      nextChemistry,
      nextMaths,
      student.isTotalManualOverride,
      student.totalMarks
    );

    onUpdateStudentField(student.id, {
      [field]: parsedVal,
      totalMarks: nextTotal,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleManualTotalOverride = (student: StudentRecord) => {
    const nextOverride = !student.isTotalManualOverride;
    const nextTotal = computePcmTotal(
      student.physicsMarks,
      student.chemistryMarks,
      student.mathsMarks,
      nextOverride,
      student.totalMarks ?? 0
    );
    onUpdateStudentField(student.id, {
      isTotalManualOverride: nextOverride,
      totalMarks: nextTotal,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleNullableNumberChange = (
    studentId: string,
    field: 'plusTwoPercent' | 'keamScore' | 'keamRank',
    rawValue: string,
    maxVal?: number,
    minVal = 0
  ) => {
    const trimmed = rawValue.trim();
    if (trimmed === '') {
      onUpdateStudentField(studentId, { [field]: null, updatedAt: new Date().toISOString() });
      return;
    }
    let num = Number(trimmed);
    if (Number.isNaN(num)) return;
    num = Math.max(minVal, num);
    if (typeof maxVal === 'number') num = Math.min(maxVal, num);
    onUpdateStudentField(studentId, { [field]: num, updatedAt: new Date().toISOString() });
  };

  const isAcademicEditable = !isReadOnlyArchive && (activeTab === 'REGULAR' || activeTab === 'WL');

  return (
    <div className="space-y-8">
      {/* Department Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-[#1E3A8A]">
              {department} ADMIN PORTAL
            </span>
            <span>·</span>
            <span>{deptMeta.name}</span>
            <span>·</span>
            <span>Waitlist Status is Read-Only (ADMISSION Only)</span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900">
            {department} Academic Spreadsheet, KEAM Qualification &amp; Analytics
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isReadOnlyArchive && (
            <>
              <button
                type="button"
                onClick={() => onFillSampleAcademicMarksForBranch(department)}
                className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Demo: Auto-Fill {department} Marks</span>
              </button>
              {enteredCount > 0 && (
                <button
                  type="button"
                  onClick={() => onClearAcademicMarksForBranch(department)}
                  className="flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear to Vacant</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onOpenMessaging}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#1E3A8A]" />
            <span>Admin Comms</span>
            {unreadMessageCount > 0 && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                {unreadMessageCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => exportToExcelWorkbook(college, allStudents, department)}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Export {department} Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => exportToPdfReport(college, allStudents, department)}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5 text-[#1E3A8A]" />
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* SECTION A: Department Lifecycle Tabs & Data Grid */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* 4 Department Sub-Tabs: Regular | WL | Refunded | KEAM NQ (Sent) */}
            <div className="inline-flex flex-wrap rounded-md border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('REGULAR')}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'REGULAR'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Regular ({regularStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('WL')}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'WL'
                    ? 'bg-white text-amber-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {department} WL ({buckets.waitingList.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('REFUNDED')}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'REFUNDED'
                    ? 'bg-white text-red-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Refunded ({buckets.refunded.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('KEAM_NQ')}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'KEAM_NQ'
                    ? 'bg-white text-violet-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                KEAM Not Qual. ({buckets.keamNotQualified.length})
              </button>
            </div>

            {/* Category Filter */}
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-1">
              {(['ALL', 'Merit', 'Management', 'NRI'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat === 'ALL' ? 'All Quotas' : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${department} roster...`}
              aria-label={`Search ${department} department spreadsheet`}
              className="w-56 rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
            />
          </div>
        </div>

        {/* Notice Strip per Tab */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/70 px-4 py-1.5 text-[11px] text-slate-600">
          {activeTab === 'REGULAR' ? (
            <>
              <span>
                <strong className="text-slate-800">KEAM Qualification:</strong> Marking a student{' '}
                <strong className="text-violet-800">Not Qualified</strong> automatically removes them
                from {department} Regular and routes their full record to the{' '}
                <strong className="font-mono text-[#1E3A8A]">ADMISSION</strong> portal.
              </span>
              <span>
                Academic Entered: <strong className="font-mono">{enteredCount}</strong> · Vacant:{' '}
                <strong className="font-mono text-amber-700">{vacantCount}</strong>
              </span>
            </>
          ) : activeTab === 'WL' ? (
            <span className="flex items-center gap-1.5 text-amber-900">
              <Lock className="h-3 w-3" />
              Waitlist Status (<strong>Confirmed / Refunded</strong>) is read-only here — only the{' '}
              <strong className="font-mono">ADMISSION</strong> portal can update it.
            </span>
          ) : activeTab === 'REFUNDED' ? (
            <span className="flex items-center gap-1.5 text-red-800">
              <RotateCcw className="h-3 w-3" />
              Read-only view of {department} students marked <strong>Refunded</strong> by the{' '}
              <strong className="font-mono">ADMISSION</strong> portal.
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-violet-900">
              <AlertCircle className="h-3 w-3" />
              Read-only view of {department} students sent to{' '}
              <strong className="font-mono">ADMISSION</strong> for <strong>Send to NRI</strong> or{' '}
              <strong>Refunded</strong> resolution.
            </span>
          )}
        </div>

        {/* Spreadsheet Table */}
        <div className="overflow-x-auto">
          <table className="min-w-[1540px] w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="w-11 border-r border-slate-200 bg-slate-100/70 px-2.5 py-2.5 font-semibold">
                  Sl.
                </th>
                <th className="min-w-[170px] border-r border-slate-200 bg-slate-100/70 px-3 py-2.5 font-semibold">
                  Name of Student
                </th>
                <th className="min-w-[125px] border-r border-slate-200 bg-slate-100/70 px-3 py-2.5 font-semibold">
                  Phone Number
                </th>
                <th className="min-w-[145px] border-r border-slate-200 bg-slate-100/70 px-3 py-2.5 font-semibold">
                  NRI / Management
                </th>
                <th className="min-w-[175px] border-r border-slate-300 bg-slate-100/70 px-3 py-2.5 font-semibold text-slate-800">
                  {activeTab === 'REGULAR'
                    ? 'KEAM Qualification'
                    : activeTab === 'WL'
                    ? 'Waitlist Status (Read-Only)'
                    : 'Lifecycle Status'}
                </th>
                <th className="min-w-[135px] border-r border-slate-200 px-3 py-2.5 font-semibold">
                  WhatsApp No
                </th>
                <th className="min-w-[105px] border-r border-slate-200 px-2.5 py-2.5 font-semibold">
                  Board
                </th>
                <th className="min-w-[72px] border-r border-slate-200 px-2 py-2.5 text-right font-semibold">
                  Physics
                </th>
                <th className="min-w-[76px] border-r border-slate-200 px-2 py-2.5 text-right font-semibold">
                  Chemistry
                </th>
                <th className="min-w-[72px] border-r border-slate-200 px-2 py-2.5 text-right font-semibold">
                  Maths
                </th>
                <th className="min-w-[102px] border-r border-slate-200 bg-blue-50/40 px-2 py-2.5 text-right font-semibold text-[#1E3A8A]">
                  Total Marks
                </th>
                <th className="min-w-[90px] border-r border-slate-200 px-2 py-2.5 text-right font-semibold">
                  Plus Two (%)
                </th>
                <th className="min-w-[85px] border-r border-slate-200 px-2 py-2.5 text-right font-semibold">
                  KEAM Score
                </th>
                <th className="min-w-[85px] border-r border-slate-200 px-2 py-2.5 text-right font-semibold">
                  KEAM Rank
                </th>
                <th className="min-w-[190px] px-3 py-2.5 font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {visibleStudents.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-4 py-10 text-center text-slate-500">
                    No student records in {department} {activeTab.replace('_', ' ')} matching this
                    filter.
                  </td>
                </tr>
              ) : (
                visibleStudents.map((stu, idx) => (
                  <tr key={stu.id} className="hover:bg-blue-50/20">
                    <td className="border-r border-slate-200 bg-slate-50/60 px-2.5 py-2 font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border-r border-slate-200 bg-slate-50/60 px-3 py-2 font-medium text-slate-900">
                      {stu.name}
                    </td>
                    <td className="border-r border-slate-200 bg-slate-50/60 px-3 py-2 font-mono text-slate-600 tabular-nums">
                      {stu.phone}
                    </td>
                    <td className="border-r border-slate-200 bg-slate-50/60 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1 text-xs">
                        <span
                          className={`font-semibold ${
                            stu.category === 'NRI'
                              ? 'text-teal-800'
                              : stu.category === 'Management'
                              ? 'text-[#1E3A8A]'
                              : 'text-slate-700'
                          }`}
                        >
                          {stu.isNriFromKeam ? 'NRI (KEAM NQ)' : stu.category}
                        </span>
                        {stu.wasConfirmedFromWl && (
                          <span className="rounded bg-emerald-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                            WL→Conf.
                          </span>
                        )}
                      </div>
                    </td>

                    {/* KEAM Toggle (Regular) | Read-Only Waitlist Status (WL) | Source Badge (Refunded / KEAM NQ) */}
                    <td className="border-r border-slate-300 bg-slate-50/60 px-2 py-1.5">
                      {activeTab === 'REGULAR' ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isReadOnlyArchive}
                            onClick={() => onKeamQualificationChange(stu.id, 'QUALIFIED')}
                            aria-label={`Mark ${stu.name} KEAM Qualified`}
                            className={`rounded border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              stu.keamStatus === 'QUALIFIED'
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-500 hover:text-emerald-700'
                            }`}
                          >
                            Qualified
                          </button>
                          <button
                            type="button"
                            disabled={isReadOnlyArchive}
                            onClick={() => onKeamQualificationChange(stu.id, 'NOT_QUALIFIED')}
                            aria-label={`Mark ${stu.name} KEAM Not Qualified`}
                            className="rounded border border-violet-300 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-40 whitespace-nowrap"
                          >
                            Not Qualified
                          </button>
                        </div>
                      ) : activeTab === 'WL' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                          <Lock className="h-2.5 w-2.5" />
                          Pending (Read-Only)
                        </span>
                      ) : activeTab === 'REFUNDED' ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-red-700">
                          Refunded ·{' '}
                          {stu.refundSource === 'KEAM_NOT_QUALIFIED' ? 'From KEAM NQ' : 'From WL'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-violet-800">
                          Sent to ADMISSION
                        </span>
                      )}
                    </td>

                    {/* Department-Editable Academic Fields (Vacant until entered) */}
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="text"
                        disabled={!isAcademicEditable}
                        aria-label={`WhatsApp Number for ${stu.name}`}
                        value={stu.whatsappNo}
                        placeholder="Enter WhatsApp..."
                        onChange={(e) =>
                          onUpdateStudentField(stu.id, {
                            whatsappNo: e.target.value,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="w-full rounded border border-transparent px-2 py-1 font-mono text-xs text-slate-800 placeholder:font-sans placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums disabled:opacity-70"
                      />
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <select
                        disabled={!isAcademicEditable}
                        aria-label={`Board for ${stu.name}`}
                        value={stu.board}
                        onChange={(e) =>
                          onUpdateStudentField(stu.id, {
                            board: e.target.value as BoardType,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className={`w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden ${
                          stu.board === '' ? 'text-slate-400' : 'text-slate-800'
                        }`}
                      >
                        <option value="">-- Select --</option>
                        <option value="CBSE">CBSE</option>
                        <option value="State">State</option>
                        <option value="ICSE">ICSE</option>
                        <option value="Other">Other</option>
                      </select>
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={!isAcademicEditable}
                        aria-label={`Physics Marks for ${stu.name}`}
                        value={stu.physicsMarks ?? ''}
                        placeholder="—"
                        onChange={(e) => handleMarkChange(stu, 'physicsMarks', e.target.value)}
                        className="spreadsheet-num w-full rounded border border-transparent px-2 py-1 text-right font-mono text-xs text-slate-900 placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums"
                      />
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={!isAcademicEditable}
                        aria-label={`Chemistry Marks for ${stu.name}`}
                        value={stu.chemistryMarks ?? ''}
                        placeholder="—"
                        onChange={(e) => handleMarkChange(stu, 'chemistryMarks', e.target.value)}
                        className="spreadsheet-num w-full rounded border border-transparent px-2 py-1 text-right font-mono text-xs text-slate-900 placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums"
                      />
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={!isAcademicEditable}
                        aria-label={`Maths Marks for ${stu.name}`}
                        value={stu.mathsMarks ?? ''}
                        placeholder="—"
                        onChange={(e) => handleMarkChange(stu, 'mathsMarks', e.target.value)}
                        className="spreadsheet-num w-full rounded border border-transparent px-2 py-1 text-right font-mono text-xs text-slate-900 placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums"
                      />
                    </td>
                    <td className="border-r border-slate-200 bg-blue-50/30 px-1.5 py-1">
                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          min={0}
                          max={300}
                          disabled={!isAcademicEditable || !stu.isTotalManualOverride}
                          aria-label={`Total Marks for ${stu.name}`}
                          value={stu.totalMarks ?? ''}
                          placeholder="Auto"
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            onUpdateStudentField(stu.id, {
                              totalMarks: raw === '' ? null : Math.max(0, Number(raw) || 0),
                              updatedAt: new Date().toISOString(),
                            });
                          }}
                          className={`spreadsheet-num w-14 rounded px-1.5 py-1 text-right font-mono text-xs font-bold placeholder:font-normal placeholder:text-slate-300 tabular-nums ${
                            stu.isTotalManualOverride
                              ? 'bg-white text-amber-800 ring-1 ring-amber-400'
                              : 'bg-transparent text-[#1E3A8A]'
                          }`}
                        />
                        {isAcademicEditable && (
                          <button
                            type="button"
                            onClick={() => handleToggleManualTotalOverride(stu)}
                            title={
                              stu.isTotalManualOverride
                                ? 'Manual override active — click to restore auto-sum'
                                : 'Auto-sum active — click to manually override'
                            }
                            aria-label={`Toggle manual total marks override for ${stu.name}`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                          >
                            {stu.isTotalManualOverride ? (
                              <Unlock className="h-3 w-3 text-amber-600" />
                            ) : (
                              <Calculator className="h-3 w-3 text-[#1E3A8A]" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        disabled={!isAcademicEditable}
                        aria-label={`Plus Two Percentage for ${stu.name}`}
                        value={stu.plusTwoPercent ?? ''}
                        placeholder="—"
                        onChange={(e) =>
                          handleNullableNumberChange(stu.id, 'plusTwoPercent', e.target.value, 100, 0)
                        }
                        className={`spreadsheet-num w-full rounded border border-transparent px-2 py-1 text-right font-mono text-xs font-semibold placeholder:font-normal placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums ${
                          (stu.plusTwoPercent ?? 0) > 90 ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      />
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="number"
                        min={0}
                        max={600}
                        disabled={!isAcademicEditable}
                        aria-label={`KEAM Score for ${stu.name}`}
                        value={stu.keamScore ?? ''}
                        placeholder="—"
                        onChange={(e) =>
                          handleNullableNumberChange(stu.id, 'keamScore', e.target.value, 600, 0)
                        }
                        className="spreadsheet-num w-full rounded border border-transparent px-2 py-1 text-right font-mono text-xs text-slate-800 placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums"
                      />
                    </td>
                    <td className="border-r border-slate-200 px-1.5 py-1">
                      <input
                        type="number"
                        min={1}
                        disabled={!isAcademicEditable}
                        aria-label={`KEAM Rank for ${stu.name}`}
                        value={stu.keamRank ?? ''}
                        placeholder="—"
                        onChange={(e) =>
                          handleNullableNumberChange(stu.id, 'keamRank', e.target.value, undefined, 1)
                        }
                        className="spreadsheet-num w-full rounded border border-transparent px-2 py-1 text-right font-mono text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden tabular-nums"
                      />
                    </td>
                    <td className="px-1.5 py-1">
                      <input
                        type="text"
                        disabled={!isAcademicEditable}
                        aria-label={`Remarks for ${stu.name}`}
                        value={stu.remarks}
                        onChange={(e) =>
                          onUpdateStudentField(stu.id, {
                            remarks: e.target.value,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        placeholder="Enter remarks..."
                        className="w-full rounded border border-transparent px-2 py-1 text-xs text-slate-700 placeholder:text-slate-300 hover:border-slate-200 hover:bg-slate-50 focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION B: Department Lifecycle Analytics (5 Clickable Cards + Chart) */}
      <div className="space-y-3">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            {department} Lifecycle Analytics (Click Any Card or Bar to View Details)
          </h2>
          <p className="text-xs text-slate-500">
            Waiting List, Confirmed from WL, Refunded, KEAM Not Qualified, and NRI (from KEAM NQ)
          </p>
        </div>
        <LifecycleAnalyticsPanel
          scopeTitle={`${department} Department`}
          students={allStudents}
          departmentFilter={department}
          onDrillDown={onDrillDown}
        />
      </div>

      {/* SECTION C: Department Academic Performance Analytics */}
      <div className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            {department} Academic Performance Analytics Engine
          </h2>
          <p className="text-xs text-slate-500">
            Computed from active {department} records ({regularStudents.length} Regular ·{' '}
            {buckets.waitingList.length} WL · {enteredCount} Academic Entered · {vacantCount} Vacant)
          </p>
        </div>

        <DepartmentAnalyticsPanel
          scopeTitle={`${department} Department`}
          scopeSubtitle={deptMeta.name}
          students={branchAll}
          onDrillDownCategory={onDrillDownCategory}
        />
      </div>
    </div>
  );
};
