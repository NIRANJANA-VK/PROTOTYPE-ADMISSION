import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Settings2,
  X,
} from 'lucide-react';
import {
  ArchivedSession,
  CollegeConfig,
  DEPARTMENTS,
  DepartmentCode,
  StudentRecord,
} from '../types/admission';
import {
  exportDepartmentWiseZipBundle,
  exportToExcelWorkbook,
  exportToPdfReport,
} from '../utils/exportUtils';
import { computeNextSessionYear } from '../utils/sessionLifecycle';

export type ArchiveDownloadMode =
  | 'TOGETHER_BOTH'
  | 'TOGETHER_XLSX'
  | 'DEPT_WISE_ZIP'
  | 'NONE';

interface ArchiveSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  college: CollegeConfig;
  currentStudents: StudentRecord[];
  archives: ArchivedSession[];
  activeArchiveViewId: string | null;
  onArchiveAndStartNewSession: (
    archiveLabel: string,
    nextSessionYear: string,
    notes: string,
    downloadMode: ArchiveDownloadMode,
    openNextYearSetup: boolean
  ) => void;
  onSelectArchiveToView: (archiveId: string | null) => void;
  onRestoreDemoSampleData: () => void;
}

export const ArchiveSessionModal: React.FC<ArchiveSessionModalProps> = ({
  isOpen,
  onClose,
  college,
  currentStudents,
  archives,
  activeArchiveViewId,
  onArchiveAndStartNewSession,
  onSelectArchiveToView,
  onRestoreDemoSampleData,
}) => {
  const [archiveLabel, setArchiveLabel] = useState(college.activeSessionYear);
  const [nextSessionYear, setNextSessionYear] = useState(() =>
    computeNextSessionYear(college.activeSessionYear)
  );
  const [notes, setNotes] = useState(
    `Final B.Tech Admission & Academic Analytics Snapshot (${college.activeSessionYear})`
  );
  const [downloadMode, setDownloadMode] = useState<ArchiveDownloadMode>('TOGETHER_BOTH');
  const [openNextYearSetup, setOpenNextYearSetup] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  // Department selector for quick manual / archived department-wise downloads
  const [previewDept, setPreviewDept] = useState<DepartmentCode>('CSE');
  const [archiveDeptMap, setArchiveDeptMap] = useState<Record<string, DepartmentCode>>({});

  useEffect(() => {
    if (!isOpen) return;
    const computedNext = computeNextSessionYear(college.activeSessionYear);
    setArchiveLabel(college.activeSessionYear);
    setNextSessionYear(computedNext);
    setNotes(
      `Final B.Tech Admission & Academic Analytics Snapshot (${college.activeSessionYear})`
    );
    setConfirmReset(false);
  }, [isOpen, college.activeSessionYear]);

  if (!isOpen) return null;

  const getSelectedDeptForArchive = (archiveId: string): DepartmentCode =>
    archiveDeptMap[archiveId] || 'CSE';

  const handleExecuteArchive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmReset) return;
    const resolvedArchiveLabel = archiveLabel.trim() || college.activeSessionYear;
    const resolvedNextYear =
      nextSessionYear.trim() || computeNextSessionYear(college.activeSessionYear);

    onArchiveAndStartNewSession(
      resolvedArchiveLabel,
      resolvedNextYear,
      notes.trim(),
      downloadMode,
      openNextYearSetup
    );
    setConfirmReset(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <Archive className="h-5 w-5 text-[#1E3A8A]" />
            <div>
              <h2
                id="archive-modal-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Academic Session Rollover, Analytics Downloads &amp; Archives
              </h2>
              <p className="text-xs text-slate-500">
                {college.collegeName} · Active Cycle #{college.sessionCycleNumber || 1}:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {college.activeSessionYear}
                </span>{' '}
                ({currentStudents.length} records)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Archive Modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-6">
          {/* SECTION 1: Close Current Session & Start Next Academic Year */}
          <form
            onSubmit={handleExecuteArchive}
            className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                1. Archive {college.activeSessionYear} &amp; Start Next Academic Year Admission
              </h3>
              <span className="font-mono text-xs text-slate-500">
                {currentStudents.length} records in active session
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Current Batch Label to Archive *
                </label>
                <input
                  type="text"
                  required
                  value={archiveLabel}
                  onChange={(e) => setArchiveLabel(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Next Academic Session Year *
                </label>
                <input
                  type="text"
                  required
                  value={nextSessionYear}
                  onChange={(e) => setNextSessionYear(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Archive Snapshot Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
              />
            </div>

            {/* Download Together OR Department-Wise Options */}
            <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Download Closing Session Files &amp; Data Analytics
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Choose automatic export on rollover, or download any file immediately below
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    {
                      id: 'TOGETHER_BOTH',
                      title: 'Together (Excel + PDF)',
                      desc: 'All depts + full analytics',
                    },
                    {
                      id: 'TOGETHER_XLSX',
                      title: 'Together (Excel Only)',
                      desc: 'Multi-sheet .xlsx + analytics',
                    },
                    {
                      id: 'DEPT_WISE_ZIP',
                      title: 'Department-Wise (.zip)',
                      desc: '7 separate branch files + PDF',
                    },
                    {
                      id: 'NONE',
                      title: 'Skip Auto-Download',
                      desc: 'Archive in history only',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDownloadMode(opt.id)}
                    className={`rounded-md border p-2.5 text-left transition-colors ${
                      downloadMode === opt.id
                        ? 'border-[#1E3A8A] bg-blue-50/70'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900">{opt.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {/* Quick Manual Downloads for Current Session (Together or Single Dept) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-600">Quick Export Now:</span>
                  <button
                    type="button"
                    onClick={() =>
                      exportToExcelWorkbook(college, currentStudents, 'DASHBOARD', {
                        customFilenamePrefix: `${college.collegeCode}_Combined_${college.activeSessionYear}`,
                        sessionYearOverride: college.activeSessionYear,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-3 w-3 text-emerald-700" />
                    <span>Together .xlsx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportToPdfReport(college, currentStudents, 'DASHBOARD', {
                        customFilenamePrefix: `${college.collegeCode}_Combined_${college.activeSessionYear}`,
                        sessionYearOverride: college.activeSessionYear,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="h-3 w-3 text-[#1E3A8A]" />
                    <span>Together .pdf</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportDepartmentWiseZipBundle(college, currentStudents, 'both', {
                        includeCombinedMaster: true,
                        sessionYearOverride: college.activeSessionYear,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] hover:bg-blue-100"
                  >
                    <FileArchive className="h-3 w-3" />
                    <span>All 7 Depts (.zip)</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Select department for quick export"
                    value={previewDept}
                    onChange={(e) => setPreviewDept(e.target.value as DepartmentCode)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      exportToExcelWorkbook(college, currentStudents, previewDept, {
                        sessionYearOverride: college.activeSessionYear,
                      })
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {previewDept} .xlsx
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportToPdfReport(college, currentStudents, previewDept, {
                        sessionYearOverride: college.activeSessionYear,
                      })
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {previewDept} .pdf
                  </button>
                </div>
              </div>
            </div>

            {/* Settings Setup Option for Next Academic Year */}
            <div className="space-y-2.5 rounded-md border border-blue-200 bg-blue-50/40 p-3.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800">
                <input
                  type="checkbox"
                  checked={openNextYearSetup}
                  onChange={(e) => setOpenNextYearSetup(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1E3A8A]"
                />
                <span>
                  <strong className="flex items-center gap-1.5 text-[#1E3A8A]">
                    <Settings2 className="h-3.5 w-3.5" />
                    Re-configure Settings Setup for Next Academic Year ({nextSessionYear})
                  </strong>
                  <span className="mt-0.5 block text-[11px] text-slate-600">
                    Opens the Setup Wizard immediately after archiving so you can update college
                    info, department sanctioned seat intakes, and rotate any portal credentials for{' '}
                    {nextSessionYear}.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 border-t border-blue-200/70 pt-2.5 text-xs font-medium text-slate-900">
                <input
                  type="checkbox"
                  checked={confirmReset}
                  onChange={(e) => setConfirmReset(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1E3A8A]"
                />
                <span>
                  I confirm archiving <strong>{archiveLabel}</strong> into read-only history and
                  starting <strong>{nextSessionYear}</strong>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => {
                  onRestoreDemoSampleData();
                  onClose();
                }}
                className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore Demo Sample Dataset</span>
              </button>

              <button
                type="submit"
                disabled={!confirmReset}
                className="flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-40"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>
                  {openNextYearSetup
                    ? `Archive ${archiveLabel} & Setup ${nextSessionYear}`
                    : `Archive ${archiveLabel} & Start ${nextSessionYear}`}
                </span>
              </button>
            </div>
          </form>

          {/* SECTION 2: Archived Sessions History (Download Together OR Department-Wise) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  2. Archived Academic Sessions (Download Together or Department-Wise)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Every completed academic session remains downloadable with full data analytics or
                  viewable read-only.
                </p>
              </div>
              {activeArchiveViewId && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectArchiveToView(null);
                    onClose();
                  }}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                >
                  Return to Live Active Workspace
                </button>
              )}
            </div>

            {archives.length === 0 ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No archived sessions recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                {archives.map((arch) => {
                  const isViewing = activeArchiveViewId === arch.id;
                  const selectedDept = getSelectedDeptForArchive(arch.id);
                  const archExportOpts = {
                    sessionYearOverride: arch.sessionYear,
                    departmentIntakesOverride: arch.departmentIntakes,
                    customFilenamePrefix: `${arch.collegeCode || college.collegeCode}_Archive_${arch.sessionYear}`,
                  };
                  return (
                    <div key={arch.id} className="space-y-3 p-4 hover:bg-slate-50/70">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-900">
                              Batch {arch.sessionYear}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-xs text-[#1E3A8A]">
                              {arch.students.length} Student Records
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-xs text-slate-500">
                              Archived {new Date(arch.archivedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">{arch.notes}</p>
                        </div>

                        {isViewing ? (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectArchiveToView(null);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Viewing (Exit)</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectArchiveToView(arch.id);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View Read-Only</span>
                          </button>
                        )}
                      </div>

                      {/* Download Together vs Department-Wise Row */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                            <Download className="h-3 w-3" />
                            Together:
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              exportToExcelWorkbook(college, arch.students, 'DASHBOARD', {
                                ...archExportOpts,
                                customFilenamePrefix: `${
                                  arch.collegeCode || college.collegeCode
                                }_Together_${arch.sessionYear}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <FileSpreadsheet className="h-3 w-3 text-emerald-700" />
                            <span>All + Analytics .xlsx</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportToPdfReport(college, arch.students, 'DASHBOARD', {
                                ...archExportOpts,
                                customTitle: `${arch.collegeName || college.collegeName} (${
                                  arch.collegeCode || college.collegeCode
                                }) — Batch ${arch.sessionYear} Combined Report & Analytics`,
                                customFilenamePrefix: `${
                                  arch.collegeCode || college.collegeCode
                                }_Together_${arch.sessionYear}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <FileText className="h-3 w-3 text-[#1E3A8A]" />
                            <span>All + Analytics .pdf</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-600">
                            Department-Wise:
                          </span>
                          <select
                            aria-label={`Select department for ${arch.sessionYear}`}
                            value={selectedDept}
                            onChange={(e) =>
                              setArchiveDeptMap((prev) => ({
                                ...prev,
                                [arch.id]: e.target.value as DepartmentCode,
                              }))
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800"
                          >
                            {DEPARTMENTS.map((d) => (
                              <option key={d.code} value={d.code}>
                                {d.code}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              exportToExcelWorkbook(college, arch.students, selectedDept, {
                                ...archExportOpts,
                                customFilenamePrefix: `${
                                  arch.collegeCode || college.collegeCode
                                }_${selectedDept}_Archive_${arch.sessionYear}`,
                              })
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {selectedDept} .xlsx
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportToPdfReport(college, arch.students, selectedDept, {
                                ...archExportOpts,
                                customTitle: `${arch.collegeName || college.collegeName} (${
                                  arch.collegeCode || college.collegeCode
                                }) — ${selectedDept} Batch ${arch.sessionYear} Analytics Report`,
                                customFilenamePrefix: `${
                                  arch.collegeCode || college.collegeCode
                                }_${selectedDept}_Archive_${arch.sessionYear}`,
                              })
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {selectedDept} .pdf
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportDepartmentWiseZipBundle(college, arch.students, 'both', {
                                ...archExportOpts,
                                includeCombinedMaster: true,
                                customFilenamePrefix: `${
                                  arch.collegeCode || college.collegeCode
                                }_DeptWise_Bundle_${arch.sessionYear}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] hover:bg-blue-100"
                          >
                            <FileArchive className="h-3 w-3" />
                            <span>All 7 Depts (.zip)</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
