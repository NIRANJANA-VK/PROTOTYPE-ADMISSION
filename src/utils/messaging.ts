import { AdminMessage, DEPARTMENTS, DepartmentCode, PortalId } from '../types/admission';

const DEPT_CODES: DepartmentCode[] = DEPARTMENTS.map((d) => d.code);

export function isDepartmentPortal(portal: PortalId): portal is DepartmentCode {
  return DEPT_CODES.includes(portal as DepartmentCode);
}

/**
 * Deterministic thread identifier for a 1-to-1 channel or broadcast room.
 */
export function getThreadKey(portalA: PortalId, peer: PortalId | 'ALL'): string {
  if (peer === 'ALL') return 'BROADCAST::ALL';
  return [portalA, peer].sort().join('::');
}

/**
 * Strict Two-Way Messaging Matrix:
 * - DASHBOARD ↔ All 8 Admin Portals (ADMISSION + 7 departments)
 * - ADMISSION ↔ All 7 Departments + DASHBOARD
 * - Each Department ↔ Strictly ADMISSION and DASHBOARD (never other departments)
 */
export function getAllowedPeersForPortal(portal: PortalId): PortalId[] {
  if (portal === 'DASHBOARD') {
    return ['ADMISSION', ...DEPT_CODES];
  }
  if (portal === 'ADMISSION') {
    return ['DASHBOARD', ...DEPT_CODES];
  }
  return ['ADMISSION', 'DASHBOARD'];
}

/**
 * Only Super Admin (DASHBOARD) can issue broadcast announcements to all 8 admins.
 */
export function canSendBroadcast(portal: PortalId): boolean {
  return portal === 'DASHBOARD';
}

export function canPortalSendTo(sender: PortalId, recipient: PortalId | 'ALL'): boolean {
  if (recipient === 'ALL') {
    return canSendBroadcast(sender);
  }
  if (sender === recipient) return false;
  return getAllowedPeersForPortal(sender).includes(recipient);
}

/**
 * Strict role-based channel isolation:
 * - Broadcasts from DASHBOARD are visible to all 9 portals.
 * - Direct messages are visible strictly to their sender and recipient.
 */
export function canPortalViewMessage(portal: PortalId, message: AdminMessage): boolean {
  if (message.recipientPortal === 'ALL' && message.senderPortal === 'DASHBOARD') {
    return true;
  }
  return message.senderPortal === portal || message.recipientPortal === portal;
}

export function getVisibleMessagesForPortal(
  messages: AdminMessage[],
  portal: PortalId
): AdminMessage[] {
  return messages.filter((m) => canPortalViewMessage(portal, m));
}

export function getThreadMessages(
  messages: AdminMessage[],
  portal: PortalId,
  peer: PortalId | 'ALL'
): AdminMessage[] {
  if (peer === 'ALL') {
    return messages
      .filter((m) => m.recipientPortal === 'ALL' && m.senderPortal === 'DASHBOARD')
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }
  if (!getAllowedPeersForPortal(portal).includes(peer)) {
    return [];
  }
  return messages
    .filter(
      (m) =>
        (m.senderPortal === portal && m.recipientPortal === peer) ||
        (m.senderPortal === peer && m.recipientPortal === portal)
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export function isMessageUnreadForPortal(message: AdminMessage, portal: PortalId): boolean {
  if (!canPortalViewMessage(portal, message)) return false;
  if (message.senderPortal === portal) return false;
  return !message.readBy.includes(portal);
}

export function getUnreadCountForThread(
  messages: AdminMessage[],
  portal: PortalId,
  peer: PortalId | 'ALL'
): number {
  return getThreadMessages(messages, portal, peer).filter((m) =>
    isMessageUnreadForPortal(m, portal)
  ).length;
}

export function getTotalUnreadForPortal(
  messages: AdminMessage[],
  portal: PortalId
): number {
  return getVisibleMessagesForPortal(messages, portal).filter((m) =>
    isMessageUnreadForPortal(m, portal)
  ).length;
}
