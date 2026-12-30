import {
  DepartmentCode,
  PortalId,
  StudentRecord,
} from '../types/admission';

export interface WorkflowResult<T> {
  ok: true;
  records: T;
  message: string;
}

export interface WorkflowError {
  ok: false;
  error: string;
}

/**
 * Role guard: Only the ADMISSION portal may set/change Waitlist status
 * or resolve KEAM Not Qualified records.
 */
export function assertAdmissionOnly(actorPortal: PortalId, actionLabel: string): WorkflowError | null {
  if (actorPortal !== 'ADMISSION') {
    return {
      ok: false,
      error: `Access denied: Only the ADMISSION admin portal is authorized to ${actionLabel}.`,
    };
  }
  return null;
}

/**
 * Waitlist Status Lifecycle (ADMISSION Portal ONLY):
 * - 'Confirmed': Automatically moves the student from WL -> REGULAR list for their branch.
 * - 'Refunded': Automatically moves the student from WL -> REFUNDED list for their branch.
 */
export function applyWaitlistStatusTransition(
  students: StudentRecord[],
  studentId: string,
  newStatus: 'Confirmed' | 'Refunded',
  actorPortal: PortalId,
  timestamp = new Date().toISOString()
): WorkflowResult<StudentRecord[]> | WorkflowError {
  const denied = assertAdmissionOnly(actorPortal, 'change Waiting List status');
  if (denied) return denied;

  const target = students.find((s) => s.id === studentId);
  if (!target) {
    return { ok: false, error: 'Student record not found.' };
  }
  if (target.listType !== 'WL') {
    return { ok: false, error: 'Waitlist status can only be changed for students currently in the Waiting List.' };
  }

  const updated = students.map((stu) => {
    if (stu.id !== studentId) return stu;
    if (newStatus === 'Confirmed') {
      return {
        ...stu,
        listType: 'REGULAR' as const,
        waitlistStatus: 'Confirmed' as const,
        wasConfirmedFromWl: true,
        refundSource: null,
        statusUpdatedAt: timestamp,
        statusUpdatedBy: actorPortal,
        updatedAt: timestamp,
      };
    }
    return {
      ...stu,
      listType: 'REFUNDED' as const,
      waitlistStatus: 'Refunded' as const,
      refundSource: 'WL' as const,
      statusUpdatedAt: timestamp,
      statusUpdatedBy: actorPortal,
      updatedAt: timestamp,
    };
  });

  const message =
    newStatus === 'Confirmed'
      ? `${target.name} confirmed and moved from ${target.department} WL to ${target.department} Regular List.`
      : `${target.name} marked Refunded and moved from ${target.department} WL to Refunded Students.`;

  return { ok: true, records: updated, message };
}

/**
 * KEAM Qualification Workflow (Department Admin Portal for its own branch):
 * - 'QUALIFIED': Keeps the student in that department's Regular List.
 * - 'NOT_QUALIFIED': Removes student from Regular List and sends complete record to ADMISSION's KEAM Not Qualified tab.
 */
export function applyKeamQualification(
  students: StudentRecord[],
  studentId: string,
  keamOutcome: 'QUALIFIED' | 'NOT_QUALIFIED',
  actorPortal: PortalId,
  timestamp = new Date().toISOString()
): WorkflowResult<StudentRecord[]> | WorkflowError {
  const target = students.find((s) => s.id === studentId);
  if (!target) {
    return { ok: false, error: 'Student record not found.' };
  }

  if (actorPortal !== target.department) {
    return {
      ok: false,
      error: `Access denied: Only the ${target.department} Admin portal can update KEAM qualification for ${target.department} students.`,
    };
  }

  if (target.listType !== 'REGULAR') {
    return {
      ok: false,
      error: 'KEAM qualification can only be toggled for students currently in the Regular List.',
    };
  }

  const updated = students.map((stu) => {
    if (stu.id !== studentId) return stu;
    if (keamOutcome === 'QUALIFIED') {
      return {
        ...stu,
        keamStatus: 'QUALIFIED' as const,
        statusUpdatedAt: timestamp,
        statusUpdatedBy: actorPortal,
        updatedAt: timestamp,
      };
    }
    return {
      ...stu,
      listType: 'KEAM_NOT_QUALIFIED' as const,
      keamStatus: 'NOT_QUALIFIED' as const,
      statusUpdatedAt: timestamp,
      statusUpdatedBy: actorPortal,
      updatedAt: timestamp,
    };
  });

  const message =
    keamOutcome === 'QUALIFIED'
      ? `${target.name} marked KEAM Qualified and retained in ${target.department} Regular List.`
      : `${target.name} marked KEAM Not Qualified and routed to the ADMISSION portal for resolution.`;

  return { ok: true, records: updated, message };
}

/**
 * ADMISSION Portal Resolution for KEAM Not Qualified Students (STRICTLY 2 actions):
 * 1. 'SEND_TO_NRI': Moves student into NRI category under their original department's Regular List.
 * 2. 'REFUNDED': Moves student into Refunded Students under their original department.
 */
export function resolveKeamNotQualifiedStudent(
  students: StudentRecord[],
  studentId: string,
  resolution: 'SEND_TO_NRI' | 'REFUNDED',
  actorPortal: PortalId,
  timestamp = new Date().toISOString()
): WorkflowResult<StudentRecord[]> | WorkflowError {
  const denied = assertAdmissionOnly(actorPortal, 'resolve KEAM Not Qualified students');
  if (denied) return denied;

  const target = students.find((s) => s.id === studentId);
  if (!target) {
    return { ok: false, error: 'Student record not found.' };
  }
  if (target.listType !== 'KEAM_NOT_QUALIFIED') {
    return {
      ok: false,
      error: 'This resolution action is strictly reserved for KEAM Not Qualified students.',
    };
  }

  const updated = students.map((stu) => {
    if (stu.id !== studentId) return stu;
    if (resolution === 'SEND_TO_NRI') {
      return {
        ...stu,
        listType: 'REGULAR' as const,
        category: 'NRI' as const,
        isNriFromKeam: true,
        statusUpdatedAt: timestamp,
        statusUpdatedBy: actorPortal,
        updatedAt: timestamp,
      };
    }
    return {
      ...stu,
      listType: 'REFUNDED' as const,
      waitlistStatus: 'Refunded' as const,
      refundSource: 'KEAM_NOT_QUALIFIED' as const,
      statusUpdatedAt: timestamp,
      statusUpdatedBy: actorPortal,
      updatedAt: timestamp,
    };
  });

  const message =
    resolution === 'SEND_TO_NRI'
      ? `${target.name} moved to ${target.department} NRI category (Regular List).`
      : `${target.name} moved from KEAM Not Qualified to ${target.department} Refunded Students.`;

  return { ok: true, records: updated, message };
}

/**
 * Helper predicates for the 5 dedicated Lifecycle Analytics buckets.
 */
export function getLifecycleBuckets(students: StudentRecord[], department?: DepartmentCode) {
  const scoped = department ? students.filter((s) => s.department === department) : students;

  return {
    waitingList: scoped.filter((s) => s.listType === 'WL'),
    confirmed: scoped.filter((s) => s.wasConfirmedFromWl && s.listType === 'REGULAR'),
    refunded: scoped.filter((s) => s.listType === 'REFUNDED'),
    keamNotQualified: scoped.filter((s) => s.listType === 'KEAM_NOT_QUALIFIED'),
    nriFromKeam: scoped.filter((s) => s.isNriFromKeam && s.listType === 'REGULAR'),
  };
}
