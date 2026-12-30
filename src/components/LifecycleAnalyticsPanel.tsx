import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Globe,
  MousePointerClick,
  RotateCcw,
} from 'lucide-react';
import { DepartmentCode, StudentRecord } from '../types/admission';
import { computeCrossDepartmentLifecycleData } from '../utils/analytics';
import { getLifecycleBuckets } from '../utils/workflows';

interface LifecycleAnalyticsPanelProps {
  scopeTitle: string;
  students: StudentRecord[];
  departmentFilter?: DepartmentCode;
  showDepartmentBreakdown?: boolean;
  onDrillDown: (title: string, subtitle: string, filteredStudents: StudentRecord[]) => void;
}

type BucketKey = 'waitingList' | 'confirmed' | 'refunded' | 'keamNotQualified' | 'nriFromKeam';

const BUCKET_META: {
  key: BucketKey;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  borderHover: string;
  textColor: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    key: 'waitingList',
    label: 'Waiting List Students',
    shortLabel: 'WL',
    description: 'Pending Confirmed / Refunded',
    color: '#D97706',
    borderHover: 'hover:border-amber-500 hover:bg-amber-50/40',
    textColor: 'text-amber-700',
    icon: Clock,
  },
  {
    key: 'confirmed',
    label: 'Confirmed Students',
    shortLabel: 'Confirmed',
    description: 'Moved from WL to Regular',
    color: '#059669',
    borderHover: 'hover:border-emerald-500 hover:bg-emerald-50/40',
    textColor: 'text-emerald-700',
    icon: CheckCircle2,
  },
  {
    key: 'refunded',
    label: 'Refunded Students',
    shortLabel: 'Refunded',
    description: 'From WL or KEAM Not Qualified',
    color: '#DC2626',
    borderHover: 'hover:border-red-500 hover:bg-red-50/40',
    textColor: 'text-red-700',
    icon: RotateCcw,
  },
  {
    key: 'keamNotQualified',
    label: 'KEAM Not Qualified',
    shortLabel: 'KEAM NQ',
    description: 'Awaiting ADMISSION resolution',
    color: '#7C3AED',
    borderHover: 'hover:border-violet-500 hover:bg-violet-50/40',
    textColor: 'text-violet-700',
    icon: AlertCircle,
  },
  {
    key: 'nriFromKeam',
    label: 'NRI (from KEAM NQ)',
    shortLabel: 'NRI (NQ)',
    description: 'Moved from KEAM NQ to NRI',
    color: '#0D9488',
    borderHover: 'hover:border-teal-600 hover:bg-teal-50/40',
    textColor: 'text-teal-700',
    icon: Globe,
  },
];

export const LifecycleAnalyticsPanel: React.FC<LifecycleAnalyticsPanelProps> = ({
  scopeTitle,
  students,
  departmentFilter,
  showDepartmentBreakdown = false,
  onDrillDown,
}) => {
  const buckets = getLifecycleBuckets(students, departmentFilter);
  const crossDeptData = showDepartmentBreakdown
    ? computeCrossDepartmentLifecycleData(students)
    : [];

  const chartData = BUCKET_META.map((m) => ({
    key: m.key,
    name: m.shortLabel,
    count: buckets[m.key].length,
    color: m.color,
  }));

  const openBucket = (key: BucketKey, dept?: DepartmentCode) => {
    const meta = BUCKET_META.find((b) => b.key === key)!;
    const scopedBuckets = dept ? getLifecycleBuckets(students, dept) : buckets;
    const list = scopedBuckets[key];
    const targetLabel = dept ? `${dept} Department` : scopeTitle;
    onDrillDown(
      `${targetLabel} — ${meta.label} (${list.length})`,
      `${meta.description} · Click rows or export Excel to inspect full details`,
      list
    );
  };

  return (
    <div className="space-y-5">
      {/* 5 Clickable Lifecycle Metric Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {BUCKET_META.map((meta) => {
          const Icon = meta.icon;
          const count = buckets[meta.key].length;
          return (
            <button
              key={meta.key}
              type="button"
              onClick={() => openBucket(meta.key)}
              className={`group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors ${meta.borderHover}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">{meta.label}</span>
                <Icon className={`h-4 w-4 shrink-0 ${meta.textColor}`} />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <span className={`font-mono text-2xl font-bold tabular-nums ${meta.textColor}`}>
                  {count}
                </span>
                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400 group-hover:text-slate-700">
                  <MousePointerClick className="h-3 w-3" />
                  View list
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{meta.description}</div>
            </button>
          );
        })}
      </div>

      {/* Interactive Bar Chart (Single Scope + Optional Department-Wise Stacked Breakdown) */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          showDepartmentBreakdown ? 'lg:grid-cols-12' : ''
        }`}
      >
        <div
          className={`rounded-lg border border-slate-200 bg-white p-4 ${
            showDepartmentBreakdown ? 'lg:col-span-5' : ''
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Lifecycle Distribution — {scopeTitle}
              </h3>
              <p className="text-xs text-slate-500">Click any bar to inspect the exact student list</p>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" interval={0} tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                  }}
                />
                <Bar
                  dataKey="count"
                  name="Students"
                  radius={[4, 4, 0, 0]}
                  className="cursor-pointer"
                  onClick={(data: unknown) => {
                    const item = data as { key?: BucketKey; payload?: { key?: BucketKey } };
                    const key = item?.key || item?.payload?.key;
                    if (key) openBucket(key);
                  }}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {showDepartmentBreakdown && (
          <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Department-Wise Lifecycle Breakdown (Click Any Count)
                </h3>
                <p className="text-xs text-slate-500">
                  Stacked counts across all 7 engineering branches
                </p>
              </div>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={crossDeptData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#0F172A', fontWeight: 600 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      fontSize: '11px',
                      borderRadius: '6px',
                      border: '1px solid #CBD5E1',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="waitingList" name="WL" stackId="a" fill="#D97706" className="cursor-pointer"
                    onClick={(d: unknown) => {
                      const item = d as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) openBucket('waitingList', dept);
                    }}
                  />
                  <Bar dataKey="confirmed" name="Confirmed" stackId="a" fill="#059669" className="cursor-pointer"
                    onClick={(d: unknown) => {
                      const item = d as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) openBucket('confirmed', dept);
                    }}
                  />
                  <Bar dataKey="keamNotQualified" name="KEAM NQ" stackId="a" fill="#7C3AED" className="cursor-pointer"
                    onClick={(d: unknown) => {
                      const item = d as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) openBucket('keamNotQualified', dept);
                    }}
                  />
                  <Bar dataKey="nriFromKeam" name="NRI (KEAM NQ)" stackId="a" fill="#0D9488" className="cursor-pointer"
                    onClick={(d: unknown) => {
                      const item = d as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) openBucket('nriFromKeam', dept);
                    }}
                  />
                  <Bar dataKey="refunded" name="Refunded" stackId="a" fill="#DC2626" radius={[3, 3, 0, 0]} className="cursor-pointer"
                    onClick={(d: unknown) => {
                      const item = d as { department?: DepartmentCode; payload?: { department?: DepartmentCode } };
                      const dept = item?.department || item?.payload?.department;
                      if (dept) openBucket('refunded', dept);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 overflow-x-auto rounded border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-1.5 font-semibold">Branch</th>
                    <th className="px-2 py-1.5 text-right font-semibold text-amber-700">WL</th>
                    <th className="px-2 py-1.5 text-right font-semibold text-emerald-700">Confirmed</th>
                    <th className="px-2 py-1.5 text-right font-semibold text-red-700">Refunded</th>
                    <th className="px-2 py-1.5 text-right font-semibold text-violet-700">KEAM NQ</th>
                    <th className="px-2 py-1.5 text-right font-semibold text-teal-700">NRI (NQ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {crossDeptData.map((row) => (
                    <tr key={row.department} className="hover:bg-slate-50">
                      <td className="px-3 py-1.5 font-mono font-bold text-slate-900">
                        {row.department}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => openBucket('waitingList', row.department)}
                          className="rounded px-1.5 py-0.5 font-mono font-semibold text-amber-700 hover:bg-amber-50 tabular-nums"
                        >
                          {row.waitingList}
                        </button>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => openBucket('confirmed', row.department)}
                          className="rounded px-1.5 py-0.5 font-mono font-semibold text-emerald-700 hover:bg-emerald-50 tabular-nums"
                        >
                          {row.confirmed}
                        </button>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => openBucket('refunded', row.department)}
                          className="rounded px-1.5 py-0.5 font-mono font-semibold text-red-700 hover:bg-red-50 tabular-nums"
                        >
                          {row.refunded}
                        </button>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => openBucket('keamNotQualified', row.department)}
                          className="rounded px-1.5 py-0.5 font-mono font-semibold text-violet-700 hover:bg-violet-50 tabular-nums"
                        >
                          {row.keamNotQualified}
                        </button>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => openBucket('nriFromKeam', row.department)}
                          className="rounded px-1.5 py-0.5 font-mono font-semibold text-teal-700 hover:bg-teal-50 tabular-nums"
                        >
                          {row.nriFromKeam}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
