export type DepartmentCode = 'CSE' | 'CSDS' | 'CSBS' | 'CE' | 'MECH' | 'EC' | 'EEE';

export type PortalId = 'ADMISSION' | DepartmentCode | 'DASHBOARD';

export type ListType = 'REGULAR' | 'WL' | 'KEAM_NOT_QUALIFIED' | 'REFUNDED';

export type WaitlistStatus = 'PENDING' | 'Confirmed' | 'Refunded';

export type KeamStatus = 'PENDING' | 'QUALIFIED' | 'NOT_QUALIFIED';

export type RefundSource = 'WL' | 'KEAM_NOT_QUALIFIED';

export type AdmissionCategory = 'Merit' | 'Management' | 'NRI';

export type BoardType = '' | 'CBSE' | 'State' | 'ICSE' | 'Other';

export interface DepartmentMeta {
  code: DepartmentCode;
  name: string;
  shortName: string;
  sanctionedIntake: number;
}

export const DEPARTMENTS: DepartmentMeta[] = [
  { code: 'CSE', name: 'Computer Science & Engineering', shortName: 'Comp. Science', sanctionedIntake: 180 },
  { code: 'CSDS', name: 'Computer Science & Data Science', shortName: 'Data Science', sanctionedIntake: 120 },
  { code: 'CSBS', name: 'Computer Science & Business Systems', shortName: 'Business Sys', sanctionedIntake: 60 },
  { code: 'CE', name: 'Civil Engineering', shortName: 'Civil Engg', sanctionedIntake: 60 },
  { code: 'MECH', name: 'Mechanical Engineering', shortName: 'Mechanical', sanctionedIntake: 120 },
  { code: 'EC', name: 'Electronics & Communication Engineering', shortName: 'Electronics', sanctionedIntake: 120 },
  { code: 'EEE', name: 'Electrical & Electronics Engineering', shortName: 'Electrical', sanctionedIntake: 60 },
];

export const DEFAULT_DEPARTMENT_INTAKES: Record<DepartmentCode, number> = {
  CSE: 180,
  CSDS: 120,
  CSBS: 60,
  CE: 60,
  MECH: 120,
  EC: 120,
  EEE: 60,
};

export function getDepartmentIntake(
  config: Pick<CollegeConfig, 'departmentIntakes'> | null | undefined,
  code: DepartmentCode,
  overrideIntakes?: Record<DepartmentCode, number>
): number {
  if (overrideIntakes && typeof overrideIntakes[code] === 'number') {
    return overrideIntakes[code];
  }
  if (config?.departmentIntakes && typeof config.departmentIntakes[code] === 'number') {
    return config.departmentIntakes[code];
  }
  return DEFAULT_DEPARTMENT_INTAKES[code];
}

export const ALL_PORTALS: { id: PortalId; label: string; roleDescription: string }[] = [
  { id: 'ADMISSION', label: 'ADMISSION', roleDescription: 'Central Admission Entry, Waitlist & KEAM NQ Resolution' },
  { id: 'CSE', label: 'CSE', roleDescription: 'Computer Science & Engineering Admin Portal' },
  { id: 'CSDS', label: 'CSDS', roleDescription: 'Computer Science & Data Science Admin Portal' },
  { id: 'CSBS', label: 'CSBS', roleDescription: 'Computer Science & Business Systems Admin Portal' },
  { id: 'CE', label: 'CE', roleDescription: 'Civil Engineering Admin Portal' },
  { id: 'MECH', label: 'MECH', roleDescription: 'Mechanical Engineering Admin Portal' },
  { id: 'EC', label: 'EC', roleDescription: 'Electronics & Communication Admin Portal' },
  { id: 'EEE', label: 'EEE', roleDescription: 'Electrical & Electronics Admin Portal' },
  { id: 'DASHBOARD', label: 'DASHBOARD', roleDescription: 'Super Admin Command Center & College-Wide Analytics' },
];

/**
 * Encrypted/hashed credential record for each admin portal.
 * Plaintext usernames and passwords are never persisted in client state or DB.
 */
export interface PortalCredential {
  portalId: PortalId;
  usernameHash: string;
  usernameSalt: string;
  usernameMask: string; // Redacted display hint (e.g. "ad***in")
  passwordHash: string;
  passwordSalt: string;
  algorithm: 'PBKDF2-SHA256';
  lastChangedAt: string;
}

export interface StudentRecord {
  id: string;
  sessionYear: string;
  department: DepartmentCode;
  listType: ListType;
  // Auto-synced fields from ADMISSION portal:
  name: string;
  phone: string;
  category: AdmissionCategory;
  // Waitlist & KEAM Lifecycle fields:
  waitlistStatus: WaitlistStatus | null;
  wasConfirmedFromWl: boolean;
  keamStatus: KeamStatus;
  isNriFromKeam: boolean;
  refundSource: RefundSource | null;
  statusUpdatedAt: string | null;
  statusUpdatedBy: PortalId | null;
  // Department-editable fields (Vacant / null / '' until entered by respective Department Admin):
  whatsappNo: string;
  board: BoardType;
  physicsMarks: number | null;
  chemistryMarks: number | null;
  mathsMarks: number | null;
  totalMarks: number | null;
  isTotalManualOverride?: boolean;
  plusTwoPercent: number | null;
  keamScore: number | null;
  keamRank: number | null;
  remarks: string;
  updatedAt: string;
}

export interface AdminMessage {
  id: string;
  senderPortal: PortalId;
  recipientPortal: PortalId | 'ALL';
  subject: string;
  body: string;
  createdAt: string;
  readBy: PortalId[];
  priority: 'Normal' | 'Urgent';
}

export interface ArchivedSession {
  id: string;
  sessionYear: string;
  archivedAt: string;
  archivedBy: PortalId;
  notes: string;
  collegeName?: string;
  collegeCode?: string;
  departmentIntakes?: Record<DepartmentCode, number>;
  students: StudentRecord[];
}

export interface CollegeConfig {
  collegeName: string;
  collegeCode: string;
  city: string;
  activeSessionYear: string;
  departmentIntakes?: Record<DepartmentCode, number>;
  sessionCycleNumber?: number;
  isSetupLocked: boolean;
  setupCompletedAt: string | null;
  usedDemoPreset: boolean;
  credentials: Record<PortalId, PortalCredential>;
}
