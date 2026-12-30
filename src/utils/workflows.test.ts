import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWaitlistStatusTransition,
  applyKeamQualification,
  resolveKeamNotQualifiedStudent,
  getLifecycleBuckets,
} from './workflows';
import {
  createPortalCredential,
  verifyPortalLogin,
  rotatePortalPassword,
} from './crypto';
import { StudentRecord } from '../types/admission';

function makeStudent(overrides: Partial<StudentRecord> & { id: string; name: string }): StudentRecord {
  return {
    id: overrides.id,
    sessionYear: '2026-27',
    department: overrides.department ?? 'CSE',
    listType: overrides.listType ?? 'REGULAR',
    name: overrides.name,
    phone: '+91 98470 00001',
    category: overrides.category ?? 'Management',
    waitlistStatus: overrides.waitlistStatus ?? null,
    wasConfirmedFromWl: overrides.wasConfirmedFromWl ?? false,
    keamStatus: overrides.keamStatus ?? 'PENDING',
    isNriFromKeam: overrides.isNriFromKeam ?? false,
    refundSource: overrides.refundSource ?? null,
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
  };
}

test('waitlist status transition enforces ADMISSION-only RBAC and moves records cleanly', () => {
  const initial: StudentRecord[] = [
    makeStudent({ id: 'w1', name: 'WL Confirm Candidate', department: 'EC', listType: 'WL', waitlistStatus: 'PENDING' }),
    makeStudent({ id: 'w2', name: 'WL Refund Candidate', department: 'EC', listType: 'WL', waitlistStatus: 'PENDING' }),
  ];

  // Department portal cannot change waitlist status
  const denied = applyWaitlistStatusTransition(initial, 'w1', 'Confirmed', 'EC');
  assert.equal(denied.ok, false);

  // ADMISSION confirms w1 -> moves from WL to REGULAR with wasConfirmedFromWl = true
  const confirmed = applyWaitlistStatusTransition(initial, 'w1', 'Confirmed', 'ADMISSION');
  assert.equal(confirmed.ok, true);
  if (!confirmed.ok) return;
  const w1 = confirmed.records.find((s) => s.id === 'w1')!;
  assert.equal(w1.listType, 'REGULAR');
  assert.equal(w1.waitlistStatus, 'Confirmed');
  assert.equal(w1.wasConfirmedFromWl, true);

  // ADMISSION refunds w2 -> moves from WL to REFUNDED with refundSource = 'WL'
  const refunded = applyWaitlistStatusTransition(confirmed.records, 'w2', 'Refunded', 'ADMISSION');
  assert.equal(refunded.ok, true);
  if (!refunded.ok) return;
  const w2 = refunded.records.find((s) => s.id === 'w2')!;
  assert.equal(w2.listType, 'REFUNDED');
  assert.equal(w2.waitlistStatus, 'Refunded');
  assert.equal(w2.refundSource, 'WL');
});

test('KEAM qualification routes Not Qualified students to ADMISSION and enforces owning-department access', () => {
  const initial: StudentRecord[] = [
    makeStudent({ id: 'r1', name: 'Qualified Student', department: 'CSE', listType: 'REGULAR' }),
    makeStudent({ id: 'r2', name: 'Not Qualified Student', department: 'CSE', listType: 'REGULAR' }),
  ];

  // Other department cannot toggle CSE student
  const wrongDept = applyKeamQualification(initial, 'r2', 'NOT_QUALIFIED', 'MECH');
  assert.equal(wrongDept.ok, false);

  // Owning dept marks r1 QUALIFIED -> stays in REGULAR
  const qualRes = applyKeamQualification(initial, 'r1', 'QUALIFIED', 'CSE');
  assert.equal(qualRes.ok, true);
  if (!qualRes.ok) return;
  assert.equal(qualRes.records.find((s) => s.id === 'r1')!.listType, 'REGULAR');
  assert.equal(qualRes.records.find((s) => s.id === 'r1')!.keamStatus, 'QUALIFIED');

  // Owning dept marks r2 NOT_QUALIFIED -> moves to KEAM_NOT_QUALIFIED
  const nqRes = applyKeamQualification(qualRes.records, 'r2', 'NOT_QUALIFIED', 'CSE');
  assert.equal(nqRes.ok, true);
  if (!nqRes.ok) return;
  const r2 = nqRes.records.find((s) => s.id === 'r2')!;
  assert.equal(r2.listType, 'KEAM_NOT_QUALIFIED');
  assert.equal(r2.keamStatus, 'NOT_QUALIFIED');
});

test('ADMISSION-only resolution for KEAM Not Qualified supports Send to NRI and Refunded', () => {
  const initial: StudentRecord[] = [
    makeStudent({ id: 'nq1', name: 'Move To NRI', department: 'CSDS', listType: 'KEAM_NOT_QUALIFIED', keamStatus: 'NOT_QUALIFIED' }),
    makeStudent({ id: 'nq2', name: 'Refund NQ', department: 'CE', listType: 'KEAM_NOT_QUALIFIED', keamStatus: 'NOT_QUALIFIED' }),
  ];

  // Department cannot resolve KEAM Not Qualified
  const denied = resolveKeamNotQualifiedStudent(initial, 'nq1', 'SEND_TO_NRI', 'CSDS');
  assert.equal(denied.ok, false);

  // ADMISSION sends nq1 to NRI -> CSDS Regular, category NRI, isNriFromKeam = true
  const toNri = resolveKeamNotQualifiedStudent(initial, 'nq1', 'SEND_TO_NRI', 'ADMISSION');
  assert.equal(toNri.ok, true);
  if (!toNri.ok) return;
  const nq1 = toNri.records.find((s) => s.id === 'nq1')!;
  assert.equal(nq1.listType, 'REGULAR');
  assert.equal(nq1.category, 'NRI');
  assert.equal(nq1.isNriFromKeam, true);

  // ADMISSION refunds nq2 -> REFUNDED, refundSource = 'KEAM_NOT_QUALIFIED'
  const toRefund = resolveKeamNotQualifiedStudent(toNri.records, 'nq2', 'REFUNDED', 'ADMISSION');
  assert.equal(toRefund.ok, true);
  if (!toRefund.ok) return;
  const nq2 = toRefund.records.find((s) => s.id === 'nq2')!;
  assert.equal(nq2.listType, 'REFUNDED');
  assert.equal(nq2.refundSource, 'KEAM_NOT_QUALIFIED');

  const buckets = getLifecycleBuckets(toRefund.records);
  assert.equal(buckets.nriFromKeam.length, 1);
  assert.equal(buckets.refunded.length, 1);
  assert.equal(buckets.keamNotQualified.length, 0);
});

test('crypto module hashes credentials with PBKDF2-SHA256, masks username, and enforces old password check', async () => {
  const cred = await createPortalCredential('ADMISSION', 'admission_admin', 'SecurePass@123');

  // Ensure no plaintext leaked
  assert.equal(JSON.stringify(cred).includes('SecurePass@123'), false);
  assert.equal(JSON.stringify(cred).includes('admission_admin'), false);
  assert.equal(cred.usernameMask, 'ad***in');

  // Login verification
  assert.equal(await verifyPortalLogin(cred, 'admission_admin', 'SecurePass@123'), true);
  assert.equal(await verifyPortalLogin(cred, 'ADMISSION_ADMIN', 'SecurePass@123'), true);
  assert.equal(await verifyPortalLogin(cred, 'admission_admin', 'WrongPass@123'), false);
  assert.equal(await verifyPortalLogin(cred, 'other_admin', 'SecurePass@123'), false);

  // Password rotation enforces old password verification
  const badOld = await rotatePortalPassword(cred, 'WrongOld@99', 'NewPass@456');
  assert.equal(badOld.ok, false);

  const samePass = await rotatePortalPassword(cred, 'SecurePass@123', 'SecurePass@123');
  assert.equal(samePass.ok, false);

  const rotated = await rotatePortalPassword(cred, 'SecurePass@123', 'NewStrong@456');
  assert.equal(rotated.ok, true);
  if (!rotated.ok) return;

  assert.equal(await verifyPortalLogin(rotated.updated, 'admission_admin', 'SecurePass@123'), false);
  assert.equal(await verifyPortalLogin(rotated.updated, 'admission_admin', 'NewStrong@456'), true);
});
