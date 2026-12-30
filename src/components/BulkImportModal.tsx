import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { DepartmentCode, StudentRecord } from '../types/admission';
import {
  ImportColumnMapping,
  autoDetectColumnMapping,
  downloadSampleImportTemplate,
  parseUploadedSpreadsheetFile,
  validateAndStageImportRows,
} from '../utils/bulkImport';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionYear: string;
  defaultDepartment: DepartmentCode;
  existingStudents: StudentRecord[];
  onImportStudents: (records: StudentRecord[], fileName: string) => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  isOpen,
  onClose,
  sessionYear,
  defaultDepartment,
  existingStudents,
  onImportStudents,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<ImportColumnMapping>({
    name: '',
    phone: '',
    department: '',
    listType: '',
    category: '',
  });
  const [fallbackDept, setFallbackDept] = useState<DepartmentCode>(defaultDepartment);
  const [fallbackListType, setFallbackListType] = useState<'REGULAR' | 'WL'>('REGULAR');
  const [parseError, setParseError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const summary = useMemo(() => {
    if (rawRows.length === 0) return null;
    return validateAndStageImportRows(
      rawRows,
      mapping,
      existingStudents,
      sessionYear,
      fallbackDept,
      fallbackListType
    );
  }, [rawRows, mapping, existingStudents, sessionYear, fallbackDept, fallbackListType]);

  if (!isOpen) return null;

  const resetUpload = () => {
    setFileName('');
    setHeaders([]);
    setRawRows([]);
    setParseError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelected = async (file: File) => {
    setParseError('');
    try {
      const parsed = await parseUploadedSpreadsheetFile(file);
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoDetectColumnMapping(parsed.headers));
    } catch (err) {
      resetUpload();
      setParseError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
    }
  };

  const handleConfirmImport = () => {
    if (!summary || summary.validRecords.length === 0) return;
    onImportStudents(summary.validRecords, fileName || 'bulk_import');
    resetUpload();
    onClose();
  };

  const mappingFields: { key: keyof ImportColumnMapping; label: string; required?: boolean }[] = [
    { key: 'name', label: 'Name of Student', required: true },
    { key: 'phone', label: 'Phone Number', required: true },
    { key: 'department', label: 'Department Code (CSE..EEE)' },
    { key: 'listType', label: 'List Type (REGULAR / WL)' },
    { key: 'category', label: 'Admission Category' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 id="bulk-import-title" className="font-display text-sm font-bold text-slate-900">
                Bulk Excel / CSV Student Import — ADMISSION Portal
              </h2>
              <p className="text-xs text-slate-500">
                Upload .xlsx, .xls, or .csv files, map columns, validate duplicates, and auto-sync
                all valid rows across branches.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadSampleImportTemplate}
              className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-[#1E3A8A]" />
              <span>Download Template (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Bulk Import Modal"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {parseError && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Step 1: Dropzone / File Picker */}
          {rawRows.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFileSelected(file);
              }}
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors ${
                isDragging
                  ? 'border-[#1E3A8A] bg-blue-50/50'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
              }`}
            >
              <Upload className="h-8 w-8 text-[#1E3A8A]" />
              <p className="mt-3 font-display text-sm font-semibold text-slate-900">
                Drop your Excel or CSV file here, or browse from disk
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supported formats: <span className="font-mono">.xlsx</span>,{' '}
                <span className="font-mono">.xls</span>, <span className="font-mono">.csv</span>{' '}
                (Max 5 MB · Valid departments: CSE, CSDS, CSBS, CE, MECH, EC, EEE)
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                aria-label="Upload student spreadsheet file"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileSelected(file);
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
              >
                Choose Spreadsheet File
              </button>
            </div>
          ) : (
            <>
              {/* Uploaded File Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  <span className="font-semibold text-slate-900">{fileName}</span>
                  <span className="font-mono text-slate-500">
                    ({rawRows.length} data rows detected)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={resetUpload}
                  className="font-medium text-[#1E3A8A] hover:underline"
                >
                  Choose Different File
                </button>
              </div>

              {/* Step 2: Column Mapping */}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xs font-bold text-slate-900">
                      Step 1 — Verify Column Mapping
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Auto-detected columns from your file header row. Adjust any mapping below to
                      re-validate live.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-slate-500">Fallback if blank:</span>
                    <select
                      value={fallbackDept}
                      onChange={(e) => setFallbackDept(e.target.value as DepartmentCode)}
                      aria-label="Fallback Department"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                    >
                      {(['CSE', 'CSDS', 'CSBS', 'CE', 'MECH', 'EC', 'EEE'] as DepartmentCode[]).map(
                        (d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      value={fallbackListType}
                      onChange={(e) => setFallbackListType(e.target.value as 'REGULAR' | 'WL')}
                      aria-label="Fallback List Type"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                    >
                      <option value="REGULAR">REGULAR</option>
                      <option value="WL">WL</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {mappingFields.map((field) => (
                    <div key={field.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        {field.label} {field.required && <span className="text-red-600">*</span>}
                      </label>
                      <select
                        value={mapping[field.key]}
                        onChange={(e) =>
                          setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        aria-label={`Map ${field.label}`}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                      >
                        <option value="">
                          {field.required ? '— Select column —' : '— Use fallback / default —'}
                        </option>
                        {headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Validation Summary Strip */}
              {summary && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
                    <div className="text-[11px] text-slate-500">Total Rows</div>
                    <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {summary.total}
                    </div>
                  </div>
                  <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                    <div className="text-[11px] text-emerald-800">Ready to Import</div>
                    <div className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                      {summary.validCount}
                    </div>
                  </div>
                  <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                    <div className="text-[11px] text-amber-800">Duplicates Skipped</div>
                    <div className="font-mono text-lg font-bold text-amber-700 tabular-nums">
                      {summary.duplicateCount}
                    </div>
                  </div>
                  <div className="rounded-md border border-red-200 bg-red-50/70 px-3.5 py-2.5">
                    <div className="text-[11px] text-red-800">Invalid Rows</div>
                    <div className="font-mono text-lg font-bold text-red-700 tabular-nums">
                      {summary.invalidCount}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Preview Table */}
              {summary && (
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700">
                    Step 2 — Validation Preview ({summary.rows.length} rows)
                  </div>
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-slate-600">
                        <tr className="border-b border-slate-200">
                          <th className="px-3 py-2 font-semibold">#</th>
                          <th className="px-3 py-2 font-semibold">Name of Student</th>
                          <th className="px-3 py-2 font-semibold">Phone</th>
                          <th className="px-3 py-2 font-semibold">Dept</th>
                          <th className="px-3 py-2 font-semibold">List</th>
                          <th className="px-3 py-2 font-semibold">Category</th>
                          <th className="px-3 py-2 font-semibold">Validation Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {summary.rows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={
                              row.status === 'INVALID'
                                ? 'bg-red-50/40'
                                : row.status === 'DUPLICATE'
                                ? 'bg-amber-50/40'
                                : ''
                            }
                          >
                            <td className="px-3 py-2 font-mono text-slate-500">{row.rowNumber}</td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {row.parsed?.name || row.rawName || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700">
                              {row.parsed?.phone || row.rawPhone || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-[#1E3A8A]">
                              {row.parsed?.department || row.rawDepartment || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700">
                              {row.parsed?.listType || row.rawListType || '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {row.parsed?.category || row.rawCategory || '—'}
                            </td>
                            <td className="px-3 py-2">
                              {row.status === 'VALID' ? (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Ready
                                </span>
                              ) : row.status === 'DUPLICATE' ? (
                                <span className="font-medium text-amber-800">
                                  Duplicate · {row.reason}
                                </span>
                              ) : (
                                <span className="font-medium text-red-700">
                                  Invalid · {row.reason}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <span className="text-xs text-slate-500">
            Academic columns stay vacant until entered by the respective department admin portal.
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!summary || summary.validCount === 0}
              onClick={handleConfirmImport}
              className="flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>
                Import {summary ? summary.validCount : 0} Valid Student
                {summary?.validCount === 1 ? '' : 's'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
