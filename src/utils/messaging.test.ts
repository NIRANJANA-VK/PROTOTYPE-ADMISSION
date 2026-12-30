import test from 'node:test';
import assert from 'node:assert/strict';
import { AdminMessage } from '../types/admission';
import {
  canPortalSendTo,
  canPortalViewMessage,
  getAllowedPeersForPortal,
  getThreadKey,
  getThreadMessages,
  getTotalUnreadForPortal,
  getVisibleMessagesForPortal,
} from './messaging';

const SAMPLE_MESSAGES: AdminMessage[] = [
  {
    id: 'm1',
    senderPortal: 'DASHBOARD',
    recipientPortal: 'ALL',
    subject: 'Broadcast',
    body: 'College-wide notice',
    createdAt: '2026-05-14T08:00:00Z',
    readBy: ['DASHBOARD'],
    priority: 'Urgent',
  },
  {
    id: 'm2',
    senderPortal: 'CSE',
    recipientPortal: 'ADMISSION',
    subject: 'CSE WL Query',
    body: 'Please confirm WL #1',
    createdAt: '2026-05-14T09:00:00Z',
    readBy: ['CSE'],
    priority: 'Normal',
  },
  {
    id: 'm3',
    senderPortal: 'EC',
    recipientPortal: 'ADMISSION',
    subject: 'EC Private Note',
    body: 'Confidential EC seat swap',
    createdAt: '2026-05-14T09:30:00Z',
    readBy: ['EC'],
    priority: 'Normal',
  },
  {
    id: 'm4',
    senderPortal: 'DASHBOARD',
    recipientPortal: 'CSE',
    subject: 'Super Admin to CSE',
    body: 'Update KEAM verification',
    createdAt: '2026-05-14T10:00:00Z',
    readBy: ['DASHBOARD'],
    priority: 'Urgent',
  },
];

test('messaging matrix enforces allowed peers and DASHBOARD-only broadcasts', () => {
  assert.deepEqual(getAllowedPeersForPortal('CSE'), ['ADMISSION', 'DASHBOARD']);
  assert.equal(getAllowedPeersForPortal('ADMISSION').length, 8);
  assert.equal(getAllowedPeersForPortal('DASHBOARD').length, 8);

  assert.equal(canPortalSendTo('DASHBOARD', 'ALL'), true);
  assert.equal(canPortalSendTo('ADMISSION', 'ALL'), false);
  assert.equal(canPortalSendTo('CSE', 'ALL'), false);
  assert.equal(canPortalSendTo('CSE', 'EC'), false);
  assert.equal(canPortalSendTo('CSE', 'ADMISSION'), true);
  assert.equal(canPortalSendTo('ADMISSION', 'EC'), true);
  assert.equal(getThreadKey('CSE', 'ADMISSION'), getThreadKey('ADMISSION', 'CSE'));
});

test('strict channel isolation hides other departments private threads', () => {
  const cseVisible = getVisibleMessagesForPortal(SAMPLE_MESSAGES, 'CSE').map((m) => m.id);
  assert.deepEqual(cseVisible, ['m1', 'm2', 'm4']);
  assert.equal(canPortalViewMessage('CSE', SAMPLE_MESSAGES[2]), false);

  const ecVisible = getVisibleMessagesForPortal(SAMPLE_MESSAGES, 'EC').map((m) => m.id);
  assert.deepEqual(ecVisible, ['m1', 'm3']);

  const admThreadWithCse = getThreadMessages(SAMPLE_MESSAGES, 'ADMISSION', 'CSE').map((m) => m.id);
  assert.deepEqual(admThreadWithCse, ['m2']);

  assert.equal(getTotalUnreadForPortal(SAMPLE_MESSAGES, 'CSE'), 2); // m1 broadcast + m4 from DASHBOARD
  assert.equal(getTotalUnreadForPortal(SAMPLE_MESSAGES, 'ADMISSION'), 3); // m1 + m2 + m3
});
