import test from 'node:test';
import assert from 'node:assert/strict';
import { StudentRecord } from '../types/admission';
import {
  autoDetectColumnMapping,
  isDuplicateSingleEntry,
  normalizeDepartmentCode,
  normalizeListType,
  sanitizeSpreadsheetText,
  validateAndStageImportRows,
} from './bulkImport';

function makeExisting(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return {
    id: 'stu-existing-1',
    sessionYear: '2026-27',
    department: 'CSE',
    listType: 'REGULAR',
    name: 'Existing Student',
    phone: '+91 98471 10001',
    category: 'Merit',
    waitlistStatus: null,
    wasConfirmedFromWl: false,
    keamStatus: 'PENDING',
    isNriFromKeam: false,
    refundSource: null,
    statusUpdatedAt: null,
    statusUpdatedBy: null,
    whatsappNo: '',
    board: '',
    physicsMarks: null,
    chemistryMarks: null,
    mathsMarks: null,
    totalMarks: null,
    plusTwoPercent: null,
    keamScore: null,
    keamRank: null,
    remarks: '',
    updatedAt: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

test('autoDetectColumnMapping detects standard spreadsheet headers', () => {
  const mapping = autoDetectColumnMapping([
    'Name of Student',
    'Mobile Number',
    'Branch Code',
    'List Type',
    'Admission Quota',
  ]);
  assert.equal(mapping.name, 'Name of Student');
  assert.equal(mapping.phone, 'Mobile Number');
  assert.equal(mapping.department, 'Branch Code');
  assert.equal(mapping.listType, 'List Type');
  assert.equal(mapping.category, 'Admission Quota');
});

test('validateAndStageImportRows validates departments, detects duplicates, and normalizes fields', () => {
  const existing = [makeExisting()];
  const rawRows = [
    { Name: 'New CSE', Phone: '+91 98471 22222', Dept: 'CSE', List: 'Waiting List', Quota: 'Mgmt' },
    { Name: 'Existing Student', Phone: '9847110001', Dept: 'CSE', List: 'REGULAR', Quota: 'Merit' },
    { Name: 'In-File Dup', Phone: '+91 98471 22222', Dept: 'CSE', List: 'REGULAR', Quota: 'NRI' },
    { Name: 'Bad Dept', Phone: '+91 98471 33333', Dept: 'AERO', List: 'REGULAR', Quota: 'Merit' },
    { Name: 'Valid EC', Phone: '+91 98471 44444', Dept: 'ECE', List: 'REGULAR', Quota: 'NRI' },
  ];

  const result = validateAndStageImportRows(
    rawRows,
    { name: 'Name', phone: 'Phone', department: 'Dept', listType: 'List', category: 'Quota' },
    existing,
    '2026-27'
  );

  assert.equal(result.total, 5);
  assert.equal(result.validCount, 2);
  assert.equal(result.duplicateCount, 2);
  assert.equal(result.invalidCount, 1);
  assert.equal(result.validRecords[0].listType, 'WL');
  assert.equal(result.validRecords[0].waitlistStatus, 'PENDING');
  assert.equal(result.validRecords[0].category, 'Management');
  assert.equal(result.validRecords[1].department, 'EC');
  assert.equal(result.validRecords[1].category, 'NRI');
});

test('normalization helpers and formula neutralization work safely', () => {
  assert.equal(normalizeDepartmentCode('csds'), 'CSDS');
  assert.equal(normalizeDepartmentCode('INVALID'), null);
  assert.equal(normalizeListType('waiting'), 'WL');
  assert.equal(normalizeListType('unknown'), null);
  assert.equal(sanitizeSpreadsheetText('=CMD()'), "'=CMD()");
  assert.equal(sanitizeSpreadsheetText('+91 98471 00000'), '+91 98471 00000');
  assert.equal(isDuplicateSingleEntry([makeExisting()], 'CSE', 'Other Name', '9847110001'), true);
});
