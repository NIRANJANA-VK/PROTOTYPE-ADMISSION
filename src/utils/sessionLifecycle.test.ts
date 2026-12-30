import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { computeNextSessionYear, buildZipArchiveBytes } from './sessionLifecycle';
import { buildExcelWorkbookBytes, buildPdfReportBytes } from './exportUtils';
import { buildInitializedDemoCollegeConfig, generateSeedStudents } from '../data/seedData';

test('computeNextSessionYear advances academic year labels sequentially across cycles', () => {
  const y1 = '2026-27';
  const y2 = computeNextSessionYear(y1);
  const y3 = computeNextSessionYear(y2);
  const y4 = computeNextSessionYear(y3);

  assert.equal(y2, '2027-28');
  assert.equal(y3, '2028-29');
  assert.equal(y4, '2029-30');
  assert.equal(computeNextSessionYear('2026-2027'), '2027-2028');
  assert.equal(computeNextSessionYear('2026'), '2027');
});

test('buildZipArchiveBytes constructs a valid PKZIP container with all entries', () => {
  const enc = new TextEncoder();
  const zipBytes = buildZipArchiveBytes([
    { filename: 'CSE/CSE_Report.xlsx', data: enc.encode('dummy-xlsx') },
    { filename: 'EC/EC_Report.pdf', data: enc.encode('dummy-pdf') },
  ]);

  // Local file header signature PK\x03\x04
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  // EOCD signature PK\x05\x06 at tail (22 bytes)
  const eocdOffset = zipBytes.length - 22;
  assert.equal(zipBytes[eocdOffset], 0x50);
  assert.equal(zipBytes[eocdOffset + 1], 0x4b);
  assert.equal(zipBytes[eocdOffset + 2], 0x05);
  assert.equal(zipBytes[eocdOffset + 3], 0x06);

  const decoded = new TextDecoder().decode(zipBytes);
  assert.ok(decoded.includes('CSE/CSE_Report.xlsx'));
  assert.ok(decoded.includes('EC/EC_Report.pdf'));
});

test('buildExcelWorkbookBytes includes full analytics sheets for Together and Department-Wise exports', async () => {
  const college = await buildInitializedDemoCollegeConfig();
  const students = generateSeedStudents('2026-27', false);

  // Together (College-Wide)
  const combined = buildExcelWorkbookBytes(college, students, 'DASHBOARD', {
    sessionYearOverride: '2026-27',
  });
  const combinedWb = XLSX.read(combined.bytes, { type: 'array' });
  assert.ok(combinedWb.SheetNames.includes('College_Summary'));
  assert.ok(combinedWb.SheetNames.includes('College_Analytics_KPIs'));
  assert.ok(combinedWb.SheetNames.includes('College_Top_Performers'));
  assert.ok(combinedWb.SheetNames.includes('Dept_Analytics_Breakdown'));
  assert.ok(combinedWb.SheetNames.includes('CSE'));
  assert.ok(combinedWb.SheetNames.includes('EEE_WL'));

  // Department-Wise (CSE)
  const cse = buildExcelWorkbookBytes(college, students, 'CSE', {
    sessionYearOverride: '2026-27',
  });
  const cseWb = XLSX.read(cse.bytes, { type: 'array' });
  assert.deepEqual(cseWb.SheetNames, [
    'CSE_All_Records',
    'CSE_Regular',
    'CSE_WL',
    'CSE_KEAM_NQ',
    'CSE_Refunded',
    'CSE_Analytics_KPIs',
    'CSE_Top_Performers',
  ]);
});

test('buildPdfReportBytes produces valid PDF output for combined and department scopes', async () => {
  const college = await buildInitializedDemoCollegeConfig();
  const students = generateSeedStudents('2025-26', false);

  const combinedPdf = buildPdfReportBytes(college, students, 'DASHBOARD', {
    sessionYearOverride: '2025-26',
  });
  const csePdf = buildPdfReportBytes(college, students, 'CSE', {
    sessionYearOverride: '2025-26',
  });

  assert.equal(new TextDecoder().decode(combinedPdf.bytes.slice(0, 5)), '%PDF-');
  assert.equal(new TextDecoder().decode(csePdf.bytes.slice(0, 5)), '%PDF-');
  assert.ok(combinedPdf.filename.includes('2025-26'));
  assert.ok(csePdf.filename.includes('CSE_2025-26'));
});
