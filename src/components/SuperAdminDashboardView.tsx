import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Archive,
  ArrowUpRight,
  BarChart3,
  Database,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageSquare,
  MousePointerClick,
} from 'lucide-react';
import {
  AdmissionCategory,
  CollegeConfig,
  DEPARTMENTS,
  DepartmentCode,
  PortalId,
  StudentRecord,
  getDepartmentIntake,
} from '../types/admission';
import {
  computeCrossDepartmentCategoryData,
  filterStudentsByBranch,
  filterStudentsByCategory,
} from '../utils/analytics';
import {
  exportDepartmentWiseZipBundle,
  exportToExcelWorkbook,
  exportToPdfReport,
} from '../utils/exportUtils';
import { DepartmentAnalyticsPanel } from './DepartmentAnalyticsPanel';
import { LifecycleAnalyticsPanel } from './LifecycleAnalyticsPanel';

interface SuperAdminDashboardViewProps {
  college: CollegeConfig;
  students: StudentRecord[];
  unreadMessageCount: number;
  onDrillDown: (title: string, subtitle: string, students: StudentRecord[]) => void;
  onNavigateToPortal: (portal: PortalId) => void;
  onOpenMessaging: () => void;
  onOpenArchiveModal: () => void;
  onOpenSchemaModal: () => void;
}

export const SuperAdminDashboardView: React.FC<SuperAdminDashboardViewProps> = ({
  college,
  students,
  unreadMessageCount,
  onDrillDown,
  onNavigateToPortal,
  onOpenMessaging,
  onOpenArchiveModal,
  onOpenSchemaModal,
}) => {
  const [deptSectionMode, setDeptSectionMode] = useState<'ALL' | DepartmentCode>('CSE');

  const crossDeptCategoryData = computeCrossDepartmentCategoryData(students);

  const handleDrillDownCategory = (
    _category: AdmissionCategory,
    filteredStudents: StudentRecord[],
    label: string
  ) => {
    onDrillDown(
      label,
      `${college.collegeName} (${college.activeSessionYear})`,
      filteredStudents
    );
  };

  return (
    <div className="space-y-10">
      {/* Super Admin Executive Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-[#1E3A8A]">
              SUPER ADMIN COMMAND CENTER (DASHBOARD)
            </span>
            <span>·</span>
            <span>{college.collegeName}</span>
            <span>·</span>
            <span className="font-mono">Session {college.activeSessionYear}</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            College-Wide B.Tech Admissions, Lifecycle &amp; Analytics
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMessaging}
            className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100/80"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Admin Comms</span>
            {unreadMessageCount > 0 && (
              <span className="ml-1 font-mono font-bold text-red-600">
                ({unreadMessageCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => exportToExcelWorkbook(college, students, 'DASHBOARD')}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Together (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => exportToPdfReport(college, students, 'DASHBOARD')}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5 text-[#1E3A8A]" />
            <span>Together (.pdf)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportDepartmentWiseZipBundle(college, students, 'both', {
                includeCombinedMaster: true,
              })
            }
            className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100/80"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>Dept-Wise (.zip)</span>
          </button>

          <button
            type="button"
            onClick={onOpenArchiveModal}
            className="flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-900"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Archive &amp; Next Year</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: College-Wide Lifecycle Analytics (5 Dedicated Cards + Dept-Wise Stacked Chart & Matrix) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              01. Lifecycle Analytics &amp; Department-Wise Breakdown
            </h2>
            <p className="text-xs text-slate-500">
              Dedicated clickable metrics for Waiting List, Confirmed, Refunded, KEAM Not Qualified,
              and NRI (from KEAM Not Qualified)
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSchemaModal}
            className="flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A] hover:underline"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Supabase Single-College SQL &amp; RLS</span>
          </button>
        </div>

        <LifecycleAnalyticsPanel
          scopeTitle="Entire College (All 7 Branches)"
          students={students}
          showDepartmentBreakdown
          onDrillDown={onDrillDown}
        />
      </section>

      {/* SECTION 2: Combined Academic Performance Analytics */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2.5">
          <h2 className="font-display text-base font-bold text-slate-900">
            02. Combined Academic Performance Analytics (All 7 Branches)
          </h2>
          <p className="text-xs text-slate-500">
            College-wide High Performers (&gt;90% Plus Two), Top 7 PCM scorers, and Top KEAM Ranks
          </p>
        </div>

        <DepartmentAnalyticsPanel
          scopeTitle="Combined College (All 7 Branches)"
          scopeSubtitle="Aggregated across CSE, CSDS, CSBS, CE, MECH, EC, and EEE"
          students={students}
          onDrillDownCategory={handleDrillDownCategory}
        />
      </section>

      {/* SECTION 3: Cross-Department Quota Bar Graph (Management vs. NRI) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#1E3A8A]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  03. Cross-Department Quota Comparison (Management vs. NRI)
                </h2>
                <p className="text-xs text-slate-500">
                  Click any bar to inspect students for that branch and category
                </p>
              </div>
            </div>
            <span className="flex items-center gap-1 text-xs font-medium text-[#1E3A8A]">
              <MousePointerClick className="h-3.5 w-3.5" />
              Interactive Drill-Down
            </span>
          </div>

          <div className="p-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={crossDeptCategoryData}
                  margin={{ top: 10, right: 20, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="department" tick={{ fontSize: 12, fill: '#0F172A', fontWeight: 600 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '6px',
                      border: '1px solid #CBD5E1',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="Management"
                    name="Management Quota"
                    fill="#1E3A8A"
                    radius={[3, 3, 0, 0]}
                    className="cursor-pointer"
                    onClick={(data: unknown) => {
                      const item = data as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) {
                        const list = filterStudentsByCategory(students, 'Management', dept);
                        onDrillDown(
                          `${dept} — Management Category Students (${list.length})`,
                          college.collegeName,
                          list
                        );
                      }
                    }}
                  />
                  <Bar
                    dataKey="NRI"
                    name="NRI Quota"
                    fill="#0D9488"
                    radius={[3, 3, 0, 0]}
                    className="cursor-pointer"
                    onClick={(data: unknown) => {
                      const item = data as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) {
                        const list = filterStudentsByCategory(students, 'NRI', dept);
                        onDrillDown(
                          `${dept} — NRI Category Students (${list.length})`,
                          college.collegeName,
                          list
                        );
                      }
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Cross-Department Quota Matrix */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Cross-Department Quota Matrix
            </h3>
            <p className="text-xs text-slate-500">Click any count to open student list modal</p>
          </div>
          <div className="p-4">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-semibold">Branch</th>
                  <th className="py-2 pr-2 text-right font-semibold">Merit</th>
                  <th className="py-2 pr-2 text-right font-semibold">Management</th>
                  <th className="py-2 pr-2 text-right font-semibold">NRI</th>
                  <th className="py-2 text-right font-semibold">Mgmt + NRI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {crossDeptCategoryData.map((row) => (
                  <tr key={row.department} className="hover:bg-slate-50">
                    <td className="py-2 pr-2 font-mono font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => onNavigateToPortal(row.department)}
                        className="flex items-center gap-1 hover:text-[#1E3A8A] hover:underline"
                      >
                        <span>{row.department}</span>
                        <ArrowUpRight className="h-3 w-3 text-slate-400" />
                      </button>
                    </td>
                    <td className="py-2 pr-2 text-right font-mono text-slate-600 tabular-nums">
                      {row.Merit}
                    </td>
                    <td className="py-2 pr-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const list = filterStudentsByCategory(students, 'Management', row.department);
                          onDrillDown(
                            `${row.department} — Management Category (${list.length})`,
                            college.collegeName,
                            list
                          );
                        }}
                        className="rounded px-2 py-0.5 font-mono font-semibold text-[#1E3A8A] hover:bg-blue-50 tabular-nums"
                      >
                        {row.Management}
                      </button>
                    </td>
                    <td className="py-2 pr-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const list = filterStudentsByCategory(students, 'NRI', row.department);
                          onDrillDown(
                            `${row.department} — NRI Category (${list.length})`,
                            college.collegeName,
                            list
                          );
                        }}
                        className="rounded px-2 py-0.5 font-mono font-semibold text-teal-700 hover:bg-teal-50 tabular-nums"
                      >
                        {row.NRI}
                      </button>
                    </td>
                    <td className="py-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {row.totalMgmtNri}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 4: Department-Wise Complete Analytics Sections */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-[#1E3A8A]" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                04. Department-Wise Complete Analytics Sections (CSE through EEE)
              </h2>
              <p className="text-xs text-slate-500">
                Inspect each branch&apos;s complete analytics separately or expand all 7 stacked
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
            {DEPARTMENTS.map((dept) => (
              <button
                key={dept.code}
                type="button"
                onClick={() => setDeptSectionMode(dept.code)}
                className={`rounded px-3 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  deptSectionMode === dept.code
                    ? 'bg-[#1E3A8A] text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {dept.code}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDeptSectionMode('ALL')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                deptSectionMode === 'ALL'
                  ? 'bg-[#1E3A8A] text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Show All 7 Stacked
            </button>
          </div>
        </div>

        {(deptSectionMode === 'ALL'
          ? DEPARTMENTS
          : DEPARTMENTS.filter((d) => d.code === deptSectionMode)
        ).map((dept) => {
          const deptStudents = filterStudentsByBranch(students, dept.code);
          return (
            <div key={dept.code} className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-[#1E3A8A]">
                      {dept.code}
                    </span>
                    <span className="text-slate-300">·</span>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {dept.name}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Sanctioned Intake: {getDepartmentIntake(college, dept.code)} · Total Records:{' '}
                    {deptStudents.length}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateToPortal(dept.code)}
                  className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Open {dept.code} Portal</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <DepartmentAnalyticsPanel
                scopeTitle={`${dept.code} (${dept.shortName})`}
                scopeSubtitle={dept.name}
                students={deptStudents}
                onDrillDownCategory={handleDrillDownCategory}
              />
            </div>
          );
        })}
      </section>
    </div>
  );
};
