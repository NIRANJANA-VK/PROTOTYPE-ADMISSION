import * as XLSX from 'xlsx';
import {
  AdmissionCategory,
  DEPARTMENTS,
  DepartmentCode,
  StudentRecord,
} from '../types/admission';

export const ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.xls', '.csv'] as const;
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export type ImportColumnMapping = {
  name: string;
  phone: string;
  department: string;
  listType: string;
  category: string;
};

export type ImportRowStatus = 'VALID' | 'DUPLICATE' | 'INVALID';

export interface ValidatedImportRow {
  rowNumber: number; // 1-indexed spreadsheet row (excluding header)
  rawName: string;
  rawPhone: string;
  rawDepartment: string;
  rawListType: string;
  rawCategory: string;
  status: ImportRowStatus;
  reason?: string;
  parsed?: {
    name: string;
    phone: string;
    department: DepartmentCode;
    listType: 'REGULAR' | 'WL';
    category: AdmissionCategory;
  };
}

export interface BulkImportSummary {
  total: number;
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  rows: ValidatedImportRow[];
  validRecords: StudentRecord[];
}

const VALID_DEPARTMENTS = new Set<string>(DEPARTMENTS.map((d) => d.code));

export function normalizeDepartmentCode(raw: string): DepartmentCode | null {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (cleaned === 'ECE') return 'EC';
  if (cleaned === 'ME' || cleaned === 'MECHANICAL') return 'MECH';
  if (cleaned === 'CIVIL') return 'CE';
  if (VALID_DEPARTMENTS.has(cleaned)) return cleaned as DepartmentCode;
  return null;
}

export function normalizeListType(raw: string): 'REGULAR' | 'WL' | null {
  const cleaned = String(raw ?? '').trim().toUpperCase();
  if (!cleaned || cleaned === 'REGULAR' || cleaned === 'REG' || cleaned === 'MERIT') {
    return 'REGULAR';
  }
  if (
    cleaned === 'WL' ||
    cleaned === 'WAITLIST' ||
    cleaned === 'WAITING' ||
    cleaned === 'WAITING LIST'
  ) {
    return 'WL';
  }
  return null;
}

export function normalizeCategory(raw: string): AdmissionCategory | null {
  const cleaned = String(raw ?? '').trim().toUpperCase();
  if (!cleaned || cleaned === 'MERIT') return 'Merit';
  if (cleaned === 'MANAGEMENT' || cleaned === 'MGMT') return 'Management';
  if (cleaned === 'NRI') return 'NRI';
  return null;
}

export function normalizePhoneDigits(raw: string): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Neutralizes spreadsheet formula injection when exporting values back to CSV/XLSX.
 */
export function sanitizeSpreadsheetText(raw: string): string {
  const value = String(raw ?? '');
  if (!value) return '';
  const first = value[0];
  if (first === '=' || first === '@' || first === '\t' || first === '\r') {
    return `'${value}`;
  }
  return value;
}

export function autoDetectColumnMapping(headers: string[]): ImportColumnMapping {
  const find = (patterns: RegExp[]): string => {
    for (const pattern of patterns) {
      const match = headers.find((h) => pattern.test(h.trim().toLowerCase()));
      if (match) return match;
    }
    return '';
  };

  return {
    name: find([/student.*name/, /^name/, /full.*name/, /candidate/]),
    phone: find([/phone/, /mobile/, /contact/, /tel/]),
    department: find([/dept/, /department/, /branch/, /course/]),
    listType: find([/list/, /roster/, /type/, /waitlist/, /status/]),
    category: find([/category/, /quota/, /admission.*type/]),
  };
}

export function validateAndStageImportRows(
  rawRows: Record<string, unknown>[],
  mapping: ImportColumnMapping,
  existingStudents: StudentRecord[],
  sessionYear: string,
  defaultDepartment?: DepartmentCode,
  defaultListType: 'REGULAR' | 'WL' = 'REGULAR'
): BulkImportSummary {
  const seenKeys = new Set<string>();
  const seenPhoneDept = new Set<string>();

  for (const stu of existingStudents) {
    // Active / WL / KEAM NQ records guard against duplicate re-entry
    if (stu.listType === 'REFUNDED') continue;
    const digits = normalizePhoneDigits(stu.phone);
    const nameKey = stu.name.trim().toLowerCase();
    if (digits && nameKey) seenKeys.add(`${nameKey}::${digits}`);
    if (digits.length >= 7) seenPhoneDept.add(`${stu.department}::${digits}`);
  }

  const rows: ValidatedImportRow[] = [];
  const validRecords: StudentRecord[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;
  const now = new Date().toISOString();

  rawRows.forEach((raw, idx) => {
    const rawName = String(mapping.name ? raw[mapping.name] ?? '' : '').trim();
    const rawPhone = String(mapping.phone ? raw[mapping.phone] ?? '' : '').trim();
    const rawDepartment = String(
      mapping.department ? raw[mapping.department] ?? '' : defaultDepartment ?? ''
    ).trim();
    const rawListType = String(
      mapping.listType ? raw[mapping.listType] ?? '' : defaultListType
    ).trim();
    const rawCategory = String(mapping.category ? raw[mapping.category] ?? '' : 'Merit').trim();

    const base: ValidatedImportRow = {
      rowNumber: idx + 1,
      rawName,
      rawPhone,
      rawDepartment,
      rawListType,
      rawCategory,
      status: 'VALID',
    };

    const errors: string[] = [];
    if (!rawName || rawName.length < 2) errors.push('Missing student name');

    const phoneDigits = normalizePhoneDigits(rawPhone);
    if (!rawPhone || phoneDigits.length < 7) errors.push('Invalid/missing phone');

    const department = normalizeDepartmentCode(rawDepartment || defaultDepartment || '');
    if (!department) errors.push(`Invalid department "${rawDepartment || 'blank'}"`);

    const listType = normalizeListType(rawListType || defaultListType);
    if (!listType) errors.push(`Invalid list type "${rawListType}" (use REGULAR or WL)`);

    const category = normalizeCategory(rawCategory || 'Merit');
    if (!category) errors.push(`Invalid category "${rawCategory}" (Merit/Management/NRI)`);

    if (errors.length > 0 || !department || !listType || !category) {
      invalidCount += 1;
      rows.push({
        ...base,
        status: 'INVALID',
        reason: errors.join('; '),
      });
      return;
    }

    const namePhoneKey = `${rawName.toLowerCase()}::${phoneDigits}`;
    const deptPhoneKey = `${department}::${phoneDigits}`;

    if (seenKeys.has(namePhoneKey) || seenPhoneDept.has(deptPhoneKey)) {
      duplicateCount += 1;
      rows.push({
        ...base,
        status: 'DUPLICATE',
        reason: 'Matches an existing student or earlier row in this file',
        parsed: { name: rawName, phone: rawPhone, department, listType, category },
      });
      return;
    }

    seenKeys.add(namePhoneKey);
    seenPhoneDept.add(deptPhoneKey);

    const record: StudentRecord = {
      id: `stu-imp-${Date.now()}-${idx}`,
      sessionYear,
      department,
      listType,
      name: rawName,
      phone: rawPhone,
      category,
      waitlistStatus: listType === 'WL' ? 'PENDING' : null,
      wasConfirmedFromWl: false,
      keamStatus: 'PENDING',
      isNriFromKeam: false,
      refundSource: null,
      statusUpdatedAt: now,
      statusUpdatedBy: 'ADMISSION',
      whatsappNo: '',
      board: '',
      physicsMarks: null,
      chemistryMarks: null,
      mathsMarks: null,
      totalMarks: null,
      isTotalManualOverride: false,
      plusTwoPercent: null,
      keamScore: null,
      keamRank: null,
      remarks: '',
      updatedAt: now,
    };

    validCount += 1;
    validRecords.push(record);
    rows.push({
      ...base,
      status: 'VALID',
      parsed: { name: rawName, phone: rawPhone, department, listType, category },
    });
  });

  return {
    total: rawRows.length,
    validCount,
    duplicateCount,
    invalidCount,
    rows,
    validRecords,
  };
}

export function isDuplicateSingleEntry(
  existingStudents: StudentRecord[],
  department: DepartmentCode,
  name: string,
  phone: string
): boolean {
  const digits = normalizePhoneDigits(phone);
  const nameKey = name.trim().toLowerCase();
  if (!digits || digits.length < 7) return false;
  return existingStudents.some((stu) => {
    if (stu.listType === 'REFUNDED') return false;
    const stuDigits = normalizePhoneDigits(stu.phone);
    return (
      (stu.department === department && stuDigits === digits) ||
      (stu.name.trim().toLowerCase() === nameKey && stuDigits === digits)
    );
  });
}

export async function parseUploadedSpreadsheetFile(
  file: File
): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    throw new Error('Unsupported file format. Please upload a .xlsx, .xls, or .csv file.');
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('File exceeds the 5 MB upload limit.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (matrix.length < 2) {
    throw new Error('Upload must include a header row and at least one student data row.');
  }

  const headers = (matrix[0] as unknown[])
    .map((cell, i) => String(cell ?? '').trim() || `Column ${i + 1}`);

  const rows: Record<string, unknown>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const arr = matrix[r] as unknown[];
    const hasAnyValue = arr.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      obj[h] = arr[cIdx] ?? '';
    });
    rows.push(obj);
  }

  if (rows.length === 0) {
    throw new Error('No non-empty student rows found below the header row.');
  }

  return { headers, rows };
}

export function downloadSampleImportTemplate(): void {
  const templateRows = [
    {
      'Name of Student': 'Arjun Krishna S.',
      'Phone Number': '+91 98471 11223',
      Department: 'CSE',
      'List Type': 'REGULAR',
      'Admission Category': 'Merit',
    },
    {
      'Name of Student': 'Lakshmi Priya M.',
      'Phone Number': '+91 98471 22334',
      Department: 'EC',
      'List Type': 'WL',
      'Admission Category': 'Management',
    },
    {
      'Name of Student': 'Nevin Thomas',
      'Phone Number': '+91 98471 33445',
      Department: 'MECH',
      'List Type': 'REGULAR',
      'Admission Category': 'NRI',
    },
    {
      'Name of Student': 'Aiswarya Nair',
      'Phone Number': '+91 98471 44556',
      Department: 'EEE',
      'List Type': 'WL',
      'Admission Category': 'Merit',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(templateRows);
  ws['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Student_Import_Template');

  const instructions = [
    { Column: 'Name of Student', Required: 'Yes', AcceptedValues: 'Full student name (min 2 characters)' },
    { Column: 'Phone Number', Required: 'Yes', AcceptedValues: 'Contact phone number (min 7 digits)' },
    { Column: 'Department', Required: 'Yes', AcceptedValues: 'CSE, CSDS, CSBS, CE, MECH, EC, EEE' },
    { Column: 'List Type', Required: 'Optional', AcceptedValues: 'REGULAR (default) or WL' },
    { Column: 'Admission Category', Required: 'Optional', AcceptedValues: 'Merit (default), Management, or NRI' },
  ];
  const wsHelp = XLSX.utils.json_to_sheet(instructions);
  wsHelp['!cols'] = [{ wch: 20 }, { wch: 10 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, wsHelp, 'Validation_Guide');

  XLSX.writeFile(wb, 'AcadMetrix_Student_Import_Template.xlsx');
}
