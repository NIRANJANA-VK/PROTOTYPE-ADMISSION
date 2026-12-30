import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Globe,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AdmissionCategory,
  CollegeConfig,
  DEPARTMENTS,
  DepartmentCode,
  ListType,
  PortalId,
  StudentRecord,
} from '../types/admission';
import { filterStudentsByBranch } from '../utils/analytics';
import { isDuplicateSingleEntry } from '../utils/bulkImport';
import { exportToExcelWorkbook, exportToPdfReport } from '../utils/exportUtils';
import { getLifecycleBuckets } from '../utils/workflows';
import { BulkImportModal } from './BulkImportModal';
import { LifecycleAnalyticsPanel } from './LifecycleAnalyticsPanel';

interface AdmissionPortalViewProps {
  college: CollegeConfig;
  students: StudentRecord[];
  unreadMessageCount: number;
  isReadOnlyArchive?: boolean;
  onAddStudent: (
    department: DepartmentCode,
    listType: 'REGULAR' | 'WL',
    name: string,
    phone: string,
    category: AdmissionCategory
  ) => void;
  onBulkImportStudents: (records: StudentRecord[], fileName: string) => void;
  onUpdateStudentField: (studentId: string, updates: Partial<StudentRecord>) => void;
  onDeleteStudent: (studentId: string) => void;
  onWaitlistStatusChange: (studentId: string, status: 'Confirmed' | 'Refunded') => void;
  onResolveKeamNotQualified: (studentId: string, resolution: 'SEND_TO_NRI' | 'REFUNDED') => void;
  onDrillDown: (title: string, subtitle: string, list: StudentRecord[]) => void;
  onNavigateToPortal: (portal: PortalId) => void;
  onOpenMessaging: () => void;
}

type AdmissionSection = 'DEPARTMENTS' | 'KEAM_NQ' | 'REFUNDED_ALL';

export const AdmissionPortalView: React.FC<AdmissionPortalViewProps> = ({
  college,
  students,
  unreadMessageCount,
  isReadOnlyArchive = false,
  onAddStudent,
  onBulkImportStudents,
  onUpdateStudentField,
  onDeleteStudent,
  onWaitlistStatusChange,
  onResolveKeamNotQualified,
  onDrillDown,
  onNavigateToPortal,
  onOpenMessaging,
}) => {
  const [section, setSection] = useState<AdmissionSection>('DEPARTMENTS');
  const [activeDept, setActiveDept] = useState<DepartmentCode>('CSE');
  const [activeListType, setActiveListType] = useState<'REGULAR' | 'WL' | 'REFUNDED'>('REGULAR');
  const [searchQuery, setSearchQuery] = useState('');
  const [keamNqDeptFilter, setKeamNqDeptFilter] = useState<'ALL' | DepartmentCode>('ALL');
  const [refundedDeptFilter, setRefundedDeptFilter] = useState<'ALL' | DepartmentCode>('ALL');

  // Dual Data Entry State (Manual Form + Bulk Import Modal)
  const [entryDept, setEntryDept] = useState<DepartmentCode>('CSE');
  const [entryListType, setEntryListType] = useState<'REGULAR' | 'WL'>('REGULAR');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCategory, setNewCategory] = useState<AdmissionCategory>('Management');
  const [addError, setAddError] = useState('');
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  // Delete Confirmation Modal State
  const [studentPendingDelete, setStudentPendingDelete] = useState<StudentRecord | null>(null);

  const buckets = getLifecycleBuckets(students);
  const currentTabStudents = filterStudentsByBranch(
    students,
    activeDept,
    activeListType as ListType
  );
  const filteredStudents = currentTabStudents.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const keamNqList = buckets.keamNotQualified.filter((s) => {
    if (keamNqDeptFilter !== 'ALL' && s.department !== keamNqDeptFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  const refundedAllList = buckets.refunded.filter((s) => {
    if (refundedDeptFilter !== 'ALL' && s.department !== refundedDeptFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  const activeDeptMeta = DEPARTMENTS.find((d) => d.code === activeDept)!;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyArchive) return;
    if (!newName.trim() || newName.trim().length < 2) {
      setAddError('Student Name is required (min 2 characters).');
      return;
    }
    if (!newPhone.trim() || newPhone.replace(/\D/g, '').length < 7) {
      setAddError('Enter a valid Phone Number (min 7 digits).');
      return;
    }
    if (isDuplicateSingleEntry(students, entryDept, newName.trim(), newPhone.trim())) {
      setAddError(`Duplicate record detected in ${entryDept} for this student/phone.`);
      return;
    }
    onAddStudent(entryDept, entryListType, newName.trim(), newPhone.trim(), newCategory);
    setActiveDept(entryDept);
    setActiveListType(entryListType);
    setNewName('');
    setNewPhone('');
    setAddError('');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-[#1E3A8A]">
              ADMISSION CENTRAL REGISTRY
            </span>
            <span>·</span>
            <span>7 Branches × Regular / WL / Refunded</span>
            <span>·</span>
            <span>Exclusive Waitlist &amp; KEAM NQ Resolution Authority</span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900">
            {section === 'KEAM_NQ'
              ? `KEAM Not Qualified Resolution Queue (${buckets.keamNotQualified.length})`
              : section === 'REFUNDED_ALL'
              ? `Refunded Students Registry — All Departments (${buckets.refunded.length})`
              : `Central Admission Spreadsheet — ${activeDept} (${
                  activeListType === 'WL'
                    ? 'Waiting List'
                    : activeListType === 'REFUNDED'
                    ? 'Refunded List'
                    : 'Regular List'
                })`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isReadOnlyArchive && (
            <button
              type="button"
              onClick={() => setIsBulkImportOpen(true)}
              className="flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-900"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Bulk Excel / CSV Upload</span>
            </button>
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
            onClick={() => onNavigateToPortal(activeDept)}
            className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100/70"
          >
            <span>Open {activeDept} Dept Page</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => exportToExcelWorkbook(college, students, 'ADMISSION')}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Export Full Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => exportToPdfReport(college, students, 'ADMISSION')}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5 text-[#1E3A8A]" />
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* Primary Section Tabs: Department Sheets | KEAM Not Qualified | Refunded Students */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5">
        <button
          type="button"
          onClick={() => {
            setSection('DEPARTMENTS');
            setSearchQuery('');
          }}
          className={`flex items-center gap-2 rounded-md border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            section === 'DEPARTMENTS'
              ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <span>Department Rosters (7 Branches)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('KEAM_NQ');
            setSearchQuery('');
          }}
          className={`flex items-center gap-2 rounded-md border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            section === 'KEAM_NQ'
              ? 'border-violet-700 bg-violet-700 text-white'
              : 'border-violet-200 bg-violet-50/60 text-violet-800 hover:bg-violet-50'
          }`}
        >
          <AlertCircle className="h-3.5 w-3.5" />
          <span>KEAM Not Qualified</span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
              section === 'KEAM_NQ' ? 'bg-violet-900 text-white' : 'bg-violet-100 text-violet-900'
            }`}
          >
            {buckets.keamNotQualified.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('REFUNDED_ALL');
            setSearchQuery('');
          }}
          className={`flex items-center gap-2 rounded-md border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            section === 'REFUNDED_ALL'
              ? 'border-red-700 bg-red-700 text-white'
              : 'border-red-200 bg-red-50/60 text-red-800 hover:bg-red-50'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Refunded Students</span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
              section === 'REFUNDED_ALL' ? 'bg-red-900 text-white' : 'bg-red-100 text-red-900'
            }`}
          >
            {buckets.refunded.length}
          </span>
        </button>
      </div>

      {/* SECTION 1: 7 Main Department Tabs (Regular / WL / Refunded) */}
      {section === 'DEPARTMENTS' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center overflow-x-auto border-b border-slate-200 bg-slate-50/80 px-2 pt-2">
            {DEPARTMENTS.map((dept) => {
              const deptRegCount = filterStudentsByBranch(students, dept.code, 'REGULAR').length;
              const deptWlCount = filterStudentsByBranch(students, dept.code, 'WL').length;
              const isSelected = activeDept === dept.code;
              return (
                <button
                  key={dept.code}
                  type="button"
                  onClick={() => {
                    setActiveDept(dept.code);
                    setEntryDept(dept.code);
                  }}
                  className={`flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-[#1E3A8A] bg-white text-[#1E3A8A]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="font-mono">{dept.code}</span>
                  <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                    ({deptRegCount} Reg · {deptWlCount} WL)
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sub-Tabs per Department: Regular | WL | Refunded */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setActiveListType('REGULAR')}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeListType === 'REGULAR'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {activeDept} Regular (
                  {filterStudentsByBranch(students, activeDept, 'REGULAR').length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveListType('WL')}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeListType === 'WL'
                      ? 'bg-white text-amber-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {activeDept} WL ({filterStudentsByBranch(students, activeDept, 'WL').length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveListType('REFUNDED')}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeListType === 'REFUNDED'
                      ? 'bg-white text-red-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {activeDept} Refunded (
                  {filterStudentsByBranch(students, activeDept, 'REFUNDED').length})
                </button>
              </div>

              <span className="hidden text-xs text-slate-500 xl:inline">
                {activeDeptMeta.name} · Syncs live to{' '}
                <strong className="font-mono text-slate-800">{activeDept}</strong> portal
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${activeDept} students...`}
                aria-label="Search students in current admission tab"
                className="w-60 rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
              />
            </div>
          </div>

          {/* Dual Data Entry Panel: Direct Manual Entry + Bulk Excel/CSV Upload */}
          {!isReadOnlyArchive && activeListType !== 'REFUNDED' && (
            <div className="border-b border-slate-200 bg-blue-50/30 px-4 py-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#1E3A8A]">
                  Direct Manual Entry (Validated &amp; Duplicate-Checked)
                </span>
                <button
                  type="button"
                  onClick={() => setIsBulkImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] hover:bg-blue-50"
                >
                  <Upload className="h-3 w-3" />
                  <span>Or Upload Excel / CSV File (.xlsx, .xls, .csv)</span>
                </button>
              </div>
              <form onSubmit={handleQuickAdd} className="flex flex-wrap items-center gap-2.5">
                <select
                  value={entryDept}
                  onChange={(e) => setEntryDept(e.target.value as DepartmentCode)}
                  aria-label="Target Department"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <select
                  value={entryListType}
                  onChange={(e) => setEntryListType(e.target.value as 'REGULAR' | 'WL')}
                  aria-label="Target List Type"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                >
                  <option value="REGULAR">Regular / Merit</option>
                  <option value="WL">Waiting List (WL)</option>
                </select>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Name of Student *"
                  aria-label="New Student Name"
                  className="min-w-[180px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone * (+91 98470...)"
                  aria-label="New Student Phone Number"
                  className="w-44 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as AdmissionCategory)}
                  aria-label="New Student Admission Category"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                >
                  <option value="Merit">Merit</option>
                  <option value="Management">Management</option>
                  <option value="NRI">NRI</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add &amp; Auto-Sync</span>
                </button>
              </form>
              {addError && <p className="mt-1.5 text-xs font-medium text-red-600">{addError}</p>}
            </div>
          )}

          {/* Spreadsheet Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="w-16 border-r border-slate-200 px-4 py-2.5 font-semibold">Sl. No</th>
                  <th className="border-r border-slate-200 px-4 py-2.5 font-semibold">Name of Student</th>
                  <th className="w-48 border-r border-slate-200 px-4 py-2.5 font-semibold">Phone Number</th>
                  <th className="w-44 border-r border-slate-200 px-4 py-2.5 font-semibold">Admission Category</th>
                  <th className="w-56 border-r border-slate-200 px-4 py-2.5 font-semibold">
                    {activeListType === 'WL'
                      ? 'Waitlist Status (ADMISSION Only)'
                      : activeListType === 'REFUNDED'
                      ? 'Refund Source'
                      : 'Lifecycle Tags'}
                  </th>
                  <th className="w-28 px-4 py-2.5 text-center font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No records currently in{' '}
                      <strong className="font-mono text-slate-700">
                        {activeDept} {activeListType}
                      </strong>
                      .
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((stu, idx) => (
                    <tr key={stu.id} className="hover:bg-blue-50/25">
                      <td className="border-r border-slate-200 px-4 py-2 font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="border-r border-slate-200 px-2 py-1.5">
                        <input
                          type="text"
                          disabled={isReadOnlyArchive || activeListType === 'REFUNDED'}
                          aria-label={`Student Name row ${idx + 1}`}
                          value={stu.name}
                          onChange={(e) =>
                            onUpdateStudentField(stu.id, {
                              name: e.target.value,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="w-full rounded px-2 py-1 font-medium text-slate-900 hover:bg-slate-100/80 focus:bg-white focus:ring-1 focus:ring-[#1E3A8A] focus:outline-hidden"
                        />
                      </td>
                      <td className="border-r border-slate-200 px-2 py-1.5">
                        <input
                          type="text"
                          disabled={isReadOnlyArchive || activeListType === 'REFUNDED'}
                          aria-label={`Phone Number for ${stu.name}`}
                          value={stu.phone}
                          onChange={(e) =>
                            onUpdateStudentField(stu.id, {
                              phone: e.target.value,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="w-full rounded px-2 py-1 font-mono text-slate-700 hover:bg-slate-100/80 focus:bg-white focus:ring-1 focus:ring-[#1E3A8A] focus:outline-hidden"
                        />
                      </td>
                      <td className="border-r border-slate-200 px-2 py-1.5">
                        <select
                          disabled={isReadOnlyArchive || activeListType === 'REFUNDED'}
                          aria-label={`Admission Category for ${stu.name}`}
                          value={stu.category}
                          onChange={(e) =>
                            onUpdateStudentField(stu.id, {
                              category: e.target.value as AdmissionCategory,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="w-full rounded border border-transparent bg-transparent px-2 py-1 font-medium text-slate-800 hover:border-slate-300 hover:bg-white focus:border-[#1E3A8A] focus:bg-white focus:outline-hidden"
                        >
                          <option value="Merit">Merit</option>
                          <option value="Management">Management</option>
                          <option value="NRI">NRI</option>
                        </select>
                      </td>

                      {/* Lifecycle Action / Status Column */}
                      <td className="border-r border-slate-200 px-3 py-1.5">
                        {activeListType === 'WL' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isReadOnlyArchive}
                              onClick={() => onWaitlistStatusChange(stu.id, 'Confirmed')}
                              aria-label={`Confirm ${stu.name} from Waiting List`}
                              className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Confirmed
                            </button>
                            <button
                              type="button"
                              disabled={isReadOnlyArchive}
                              onClick={() => onWaitlistStatusChange(stu.id, 'Refunded')}
                              aria-label={`Refund ${stu.name} from Waiting List`}
                              className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Refunded
                            </button>
                          </div>
                        ) : activeListType === 'REFUNDED' ? (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-red-700">
                            <span>Refunded</span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600">
                              {stu.refundSource === 'KEAM_NOT_QUALIFIED'
                                ? 'From KEAM NQ'
                                : 'From WL'}
                            </span>
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                            <span className="text-emerald-700">Regular</span>
                            {stu.wasConfirmedFromWl && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-800">
                                Confirmed (WL)
                              </span>
                            )}
                            {stu.isNriFromKeam && (
                              <span className="rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-800">
                                NRI (KEAM NQ)
                              </span>
                            )}
                            {stu.keamStatus === 'QUALIFIED' && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[#1E3A8A]">
                                KEAM Qual.
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-2 text-center">
                        <button
                          type="button"
                          disabled={isReadOnlyArchive}
                          onClick={() => setStudentPendingDelete(stu)}
                          aria-label={`Delete ${stu.name}`}
                          className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: KEAM Not Qualified Aggregated Tab (STRICTLY 2 actions: Send to NRI & Refunded) */}
      {section === 'KEAM_NQ' && (
        <div className="rounded-lg border border-violet-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-violet-200 bg-violet-50/60 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-violet-950">Filter by Branch:</span>
              <button
                type="button"
                onClick={() => setKeamNqDeptFilter('ALL')}
                className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                  keamNqDeptFilter === 'ALL'
                    ? 'bg-violet-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-violet-100'
                }`}
              >
                ALL ({buckets.keamNotQualified.length})
              </button>
              {DEPARTMENTS.map((d) => {
                const cnt = buckets.keamNotQualified.filter((s) => s.department === d.code).length;
                return (
                  <button
                    key={d.code}
                    type="button"
                    onClick={() => setKeamNqDeptFilter(d.code)}
                    className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                      keamNqDeptFilter === d.code
                        ? 'bg-violet-700 text-white'
                        : 'bg-white text-slate-700 hover:bg-violet-100'
                    }`}
                  >
                    {d.code} ({cnt})
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search KEAM NQ students..."
                aria-label="Search KEAM Not Qualified students"
                className="w-56 rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-violet-700 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
            Routed from all 7 Department Admin portals. Strictly{' '}
            <strong className="text-slate-900">2 ADMISSION-only actions</strong> are permitted:{' '}
            <strong className="text-teal-700">Send to NRI</strong> or{' '}
            <strong className="text-red-700">Refunded</strong>.
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="w-14 px-4 py-2.5 font-semibold">Sl.</th>
                  <th className="w-24 px-3 py-2.5 font-semibold">Dept</th>
                  <th className="px-3 py-2.5 font-semibold">Name of Student</th>
                  <th className="px-3 py-2.5 font-semibold">Phone</th>
                  <th className="px-3 py-2.5 font-semibold">Original Quota</th>
                  <th className="px-3 py-2.5 text-right font-semibold">PCM Total</th>
                  <th className="px-3 py-2.5 text-right font-semibold">+2 (%)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">KEAM Score</th>
                  <th className="w-60 px-4 py-2.5 text-right font-semibold">
                    Resolution Actions (ADMISSION Only)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {keamNqList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                      No KEAM Not Qualified students pending resolution.
                    </td>
                  </tr>
                ) : (
                  keamNqList.map((stu, idx) => (
                    <tr key={stu.id} className="hover:bg-violet-50/20">
                      <td className="px-4 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono font-bold text-[#1E3A8A]">
                        {stu.department}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{stu.name}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">{stu.phone}</td>
                      <td className="px-3 py-2.5 text-slate-700">{stu.category}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                        {stu.totalMarks ?? 'Vacant'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                        {stu.plusTwoPercent !== null ? `${stu.plusTwoPercent.toFixed(1)}%` : 'Vacant'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                        {stu.keamScore ?? 'Vacant'}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isReadOnlyArchive}
                            onClick={() => onResolveKeamNotQualified(stu.id, 'SEND_TO_NRI')}
                            aria-label={`Send ${stu.name} to NRI`}
                            className="inline-flex items-center gap-1 rounded border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-40 whitespace-nowrap"
                          >
                            <Globe className="h-3 w-3" />
                            Send to NRI
                          </button>
                          <button
                            type="button"
                            disabled={isReadOnlyArchive}
                            onClick={() => onResolveKeamNotQualified(stu.id, 'REFUNDED')}
                            aria-label={`Refund ${stu.name}`}
                            className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Refunded
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: Aggregated Refunded Students Registry */}
      {section === 'REFUNDED_ALL' && (
        <div className="rounded-lg border border-red-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-red-200 bg-red-50/50 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-red-950">Filter by Branch:</span>
              <button
                type="button"
                onClick={() => setRefundedDeptFilter('ALL')}
                className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                  refundedDeptFilter === 'ALL'
                    ? 'bg-red-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-red-100'
                }`}
              >
                ALL ({buckets.refunded.length})
              </button>
              {DEPARTMENTS.map((d) => {
                const cnt = buckets.refunded.filter((s) => s.department === d.code).length;
                return (
                  <button
                    key={d.code}
                    type="button"
                    onClick={() => setRefundedDeptFilter(d.code)}
                    className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                      refundedDeptFilter === d.code
                        ? 'bg-red-700 text-white'
                        : 'bg-white text-slate-700 hover:bg-red-100'
                    }`}
                  >
                    {d.code} ({cnt})
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search refunded students..."
                aria-label="Search refunded students"
                className="w-56 rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-red-700 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="w-14 px-4 py-2.5 font-semibold">Sl.</th>
                  <th className="w-24 px-3 py-2.5 font-semibold">Dept</th>
                  <th className="px-3 py-2.5 font-semibold">Name of Student</th>
                  <th className="px-3 py-2.5 font-semibold">Phone</th>
                  <th className="px-3 py-2.5 font-semibold">Category</th>
                  <th className="px-3 py-2.5 font-semibold">Refund Source</th>
                  <th className="px-3 py-2.5 font-semibold">Updated By</th>
                  <th className="px-4 py-2.5 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {refundedAllList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No refunded student records found for this selection.
                    </td>
                  </tr>
                ) : (
                  refundedAllList.map((stu, idx) => (
                    <tr key={stu.id} className="hover:bg-red-50/20">
                      <td className="px-4 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                        {stu.department}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{stu.name}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">{stu.phone}</td>
                      <td className="px-3 py-2.5 text-slate-700">{stu.category}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-red-700">
                        {stu.refundSource === 'KEAM_NOT_QUALIFIED'
                          ? 'From KEAM Not Qualified'
                          : 'From Waiting List'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">
                        {stu.statusUpdatedBy || 'ADMISSION'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">{stu.remarks || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* College-Wide Clickable Lifecycle Analytics Panel on ADMISSION Page */}
      <section className="space-y-3 pt-2">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            Admission Lifecycle Analytics (Click Any Card or Bar to Drill Down)
          </h2>
          <p className="text-xs text-slate-500">
            Real-time counts across Waiting List, Confirmed, Refunded, KEAM Not Qualified, and NRI
            (moved from KEAM Not Qualified)
          </p>
        </div>
        <LifecycleAnalyticsPanel
          scopeTitle="All 7 Branches"
          students={students}
          showDepartmentBreakdown
          onDrillDown={onDrillDown}
        />
      </section>

      {/* Delete Confirmation Modal */}
      {studentPendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center gap-3 border-b border-slate-200 bg-red-50/60 px-5 py-4">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              <h2 id="delete-confirm-title" className="text-sm font-semibold text-slate-900">
                Confirm Student Deletion
              </h2>
            </div>
            <div className="space-y-3 p-5 text-xs text-slate-600">
              <p>
                Permanently remove{' '}
                <strong className="text-slate-900">{studentPendingDelete.name}</strong> from{' '}
                <strong className="font-mono text-slate-900">
                  {studentPendingDelete.department} ({studentPendingDelete.listType})
                </strong>
                ?
              </p>
              <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                This syncs immediately across {studentPendingDelete.department} and DASHBOARD.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setStudentPendingDelete(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteStudent(studentPendingDelete.id);
                  setStudentPendingDelete(null);
                }}
                className="rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Bulk Excel / CSV Import Modal */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        sessionYear={college.activeSessionYear}
        defaultDepartment={activeDept}
        existingStudents={students}
        onImportStudents={onBulkImportStudents}
      />
    </div>
  );
};
