import {
  ALL_PORTALS,
  AdminMessage,
  AdmissionCategory,
  ArchivedSession,
  BoardType,
  CollegeConfig,
  DepartmentCode,
  KeamStatus,
  ListType,
  PortalCredential,
  PortalId,
  RefundSource,
  StudentRecord,
  WaitlistStatus,
} from '../types/admission';
import { createPortalCredential } from '../utils/crypto';

export const DEFAULT_COLLEGE_METADATA = {
  collegeName: 'Mar Athanasius & CET Institute of Engineering',
  collegeCode: 'MACET-KRL',
  city: 'Thiruvananthapuram, Kerala',
  activeSessionYear: '2026-27',
};

/**
 * Generates demo plaintext defaults strictly for pre-filling the Setup form when
 * the user explicitly clicks "Pre-fill Demo Configuration" during initial setup.
 * These are immediately hashed with PBKDF2-SHA256 before being stored in state.
 */
export function getDemoSetupPresetEntries(): Record<PortalId, { username: string; password: string }> {
  const entries = {} as Record<PortalId, { username: string; password: string }>;
  for (const portal of ALL_PORTALS) {
    entries[portal.id] = {
      username: `${portal.id.toLowerCase()}_admin`,
      password: `${portal.id.charAt(0).toUpperCase()}${portal.id.slice(1).toLowerCase()}Admin@2026`,
    };
  }
  return entries;
}

/**
 * Builds a single-college config initialized with PBKDF2-SHA256 hashed credentials
 * (used when launching with ?autostart=1 for instant preview).
 */
export async function buildInitializedDemoCollegeConfig(): Promise<CollegeConfig> {
  const preset = getDemoSetupPresetEntries();
  const credentials = {} as Record<PortalId, PortalCredential>;
  await Promise.all(
    ALL_PORTALS.map(async (p) => {
      credentials[p.id] = await createPortalCredential(
        p.id,
        preset[p.id].username,
        preset[p.id].password
      );
    })
  );

  return {
    ...DEFAULT_COLLEGE_METADATA,
    isSetupLocked: true,
    setupCompletedAt: new Date().toISOString(),
    usedDemoPreset: true,
    credentials,
  };
}

interface SeedStudentTemplate {
  name: string;
  department: DepartmentCode;
  listType: ListType;
  category: AdmissionCategory;
  waitlistStatus?: WaitlistStatus | null;
  wasConfirmedFromWl?: boolean;
  keamStatus?: KeamStatus;
  isNriFromKeam?: boolean;
  refundSource?: RefundSource | null;
  board: Exclude<BoardType, ''>;
  physics: number;
  chemistry: number;
  maths: number;
  plusTwoPercent: number;
  keamScore: number;
  keamRank: number;
  remarks: string;
}

export const SEED_TEMPLATES: SeedStudentTemplate[] = [
  // ================= CSE =================
  { name: 'Aditi Krishnan Nair', department: 'CSE', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 98, chemistry: 96, maths: 99, plusTwoPercent: 97.8, keamScore: 574, keamRank: 184, remarks: 'State Olympiad Medalist · Merit Quota' },
  { name: 'Rohan Varghese Mathew', department: 'CSE', listType: 'REGULAR', category: 'Management', keamStatus: 'QUALIFIED', board: 'ICSE', physics: 95, chemistry: 94, maths: 97, plusTwoPercent: 95.4, keamScore: 548, keamRank: 412, remarks: 'Documents verified · Fee 1st installment paid' },
  { name: 'Nandana S. Menon', department: 'CSE', listType: 'REGULAR', category: 'Management', waitlistStatus: 'Confirmed', wasConfirmedFromWl: true, keamStatus: 'QUALIFIED', board: 'State', physics: 94, chemistry: 92, maths: 96, plusTwoPercent: 94.1, keamScore: 532, keamRank: 645, remarks: 'Confirmed from CSE WL · Merit-cum-Mgmt' },
  { name: 'Aarav Jayakumar', department: 'CSE', listType: 'REGULAR', category: 'NRI', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 91, chemistry: 89, maths: 94, plusTwoPercent: 91.6, keamScore: 495, keamRank: 1480, remarks: 'NRI Sponsor: UAE Embassy attested' },
  { name: 'Meenakshi Pillai', department: 'CSE', listType: 'REGULAR', category: 'Merit', keamStatus: 'PENDING', board: 'State', physics: 93, chemistry: 95, maths: 95, plusTwoPercent: 94.5, keamScore: 541, keamRank: 510, remarks: 'Original TC submitted' },
  { name: 'Siddharth R. Kurup', department: 'CSE', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'CBSE', physics: 89, chemistry: 87, maths: 92, plusTwoPercent: 89.4, keamScore: 482, keamRank: 1890, remarks: 'Hostel allocation requested' },
  { name: 'Fathima Zahra K.', department: 'CSE', listType: 'REGULAR', category: 'NRI', keamStatus: 'NOT_QUALIFIED', isNriFromKeam: true, board: 'CBSE', physics: 92, chemistry: 90, maths: 93, plusTwoPercent: 91.8, keamScore: 180, keamRank: 0, remarks: 'Moved from KEAM Not Qualified to NRI' },
  { name: 'Devika Unnikrishnan', department: 'CSE', listType: 'REGULAR', category: 'Management', keamStatus: 'QUALIFIED', board: 'State', physics: 86, chemistry: 84, maths: 88, plusTwoPercent: 86.2, keamScore: 455, keamRank: 2740, remarks: 'All certificates verified' },
  { name: 'Gautham S. Panicker', department: 'CSE', listType: 'WL', category: 'NRI', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'ICSE', physics: 84, chemistry: 81, maths: 85, plusTwoPercent: 83.5, keamScore: 428, keamRank: 3890, remarks: 'WL #1 · NRI reserve' },
  { name: 'Vishnu Prasad M.', department: 'CSE', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 87, chemistry: 85, maths: 89, plusTwoPercent: 87.1, keamScore: 462, keamRank: 2410, remarks: 'WL #2 · Priority upgrade candidate' },
  { name: 'Ananya Thomas', department: 'CSE', listType: 'KEAM_NOT_QUALIFIED', category: 'Management', keamStatus: 'NOT_QUALIFIED', board: 'CBSE', physics: 82, chemistry: 80, maths: 84, plusTwoPercent: 82.0, keamScore: 162, keamRank: 0, remarks: 'Awaiting ADMISSION decision: NRI or Refund' },
  { name: 'Harikrishnan B.', department: 'CSE', listType: 'REFUNDED', category: 'Management', waitlistStatus: 'Refunded', refundSource: 'WL', keamStatus: 'PENDING', board: 'State', physics: 79, chemistry: 78, maths: 81, plusTwoPercent: 79.4, keamScore: 394, keamRank: 5640, remarks: 'Refund processed via NEFT' },

  // ================= CSDS =================
  { name: 'Pranav Gopalakrishnan', department: 'CSDS', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 96, chemistry: 94, maths: 98, plusTwoPercent: 96.2, keamScore: 558, keamRank: 310, remarks: 'Python & Statistics distinction' },
  { name: 'Sreelakshmi Warrier', department: 'CSDS', listType: 'REGULAR', category: 'Management', waitlistStatus: 'Confirmed', wasConfirmedFromWl: true, keamStatus: 'QUALIFIED', board: 'State', physics: 93, chemistry: 91, maths: 95, plusTwoPercent: 93.1, keamScore: 521, keamRank: 840, remarks: 'Confirmed from CSDS WL' },
  { name: 'Nikhil Cherian', department: 'CSDS', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'ICSE', physics: 90, chemistry: 88, maths: 93, plusTwoPercent: 90.5, keamScore: 488, keamRank: 1640, remarks: 'NRI Qatar Sponsor verified' },
  { name: 'Keerthana Rajeev', department: 'CSDS', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'CBSE', physics: 91, chemistry: 89, maths: 92, plusTwoPercent: 90.8, keamScore: 492, keamRank: 1520, remarks: 'Data Science aptitude rank 4' },
  { name: 'Abhinav Mohan', department: 'CSDS', listType: 'REGULAR', category: 'Management', keamStatus: 'QUALIFIED', board: 'State', physics: 87, chemistry: 85, maths: 90, plusTwoPercent: 87.4, keamScore: 465, keamRank: 2310, remarks: 'Fee receipt #DS-204' },
  { name: 'Zoya Abdul Rahim', department: 'CSDS', listType: 'REGULAR', category: 'NRI', keamStatus: 'NOT_QUALIFIED', isNriFromKeam: true, board: 'CBSE', physics: 88, chemistry: 86, maths: 89, plusTwoPercent: 87.9, keamScore: 174, keamRank: 0, remarks: 'Transferred to NRI from KEAM NQ' },
  { name: 'Rishi Nambiar', department: 'CSDS', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 94, chemistry: 91, maths: 96, plusTwoPercent: 93.8, keamScore: 530, keamRank: 690, remarks: 'KEAM Round 1 allotment' },
  { name: 'Ashwin K. Nair', department: 'CSDS', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 83, chemistry: 81, maths: 85, plusTwoPercent: 83.2, keamScore: 422, keamRank: 4120, remarks: 'WL #1 · Waiting for sliding' },
  { name: 'Diya Mary George', department: 'CSDS', listType: 'KEAM_NOT_QUALIFIED', category: 'Management', keamStatus: 'NOT_QUALIFIED', board: 'ICSE', physics: 80, chemistry: 79, maths: 82, plusTwoPercent: 80.5, keamScore: 155, keamRank: 0, remarks: 'Sent from CSDS for Admission resolution' },

  // ================= CSBS =================
  { name: 'Malavika S. Thampi', department: 'CSBS', listType: 'REGULAR', category: 'Management', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 94, chemistry: 92, maths: 95, plusTwoPercent: 93.6, keamScore: 524, keamRank: 780, remarks: 'Top CSBS Entrance Scorer' },
  { name: 'Joel Kuriakose', department: 'CSBS', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'ICSE', physics: 91, chemistry: 88, maths: 92, plusTwoPercent: 90.4, keamScore: 486, keamRank: 1690, remarks: 'NRI Kuwait documentation complete' },
  { name: 'Aparna Jayasankar', department: 'CSBS', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'State', physics: 92, chemistry: 90, maths: 94, plusTwoPercent: 92.1, keamScore: 510, keamRank: 1050, remarks: 'State Merit Quota' },
  { name: 'Kiran S. Kumar', department: 'CSBS', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'CBSE', physics: 86, chemistry: 84, maths: 88, plusTwoPercent: 86.0, keamScore: 451, keamRank: 2890, remarks: 'Documents verified' },
  { name: 'Sneha R. Shenoy', department: 'CSBS', listType: 'REGULAR', category: 'Management', keamStatus: 'QUALIFIED', board: 'State', physics: 88, chemistry: 86, maths: 89, plusTwoPercent: 87.8, keamScore: 468, keamRank: 2210, remarks: 'Day scholar' },
  { name: 'Neeraj V. Menon', department: 'CSBS', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'CBSE', physics: 84, chemistry: 82, maths: 86, plusTwoPercent: 84.1, keamScore: 432, keamRank: 3680, remarks: 'NRI Allotment Letter issued' },
  { name: 'Rahul Dev P.', department: 'CSBS', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 78, chemistry: 76, maths: 80, plusTwoPercent: 78.2, keamScore: 382, keamRank: 6320, remarks: 'WL #1 · Pending seat vacancy' },

  // ================= CE =================
  { name: 'Arjun Madhav', department: 'CE', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'State', physics: 89, chemistry: 88, maths: 90, plusTwoPercent: 89.2, keamScore: 478, keamRank: 1980, remarks: 'Civil Dept Topper · CAD certified' },
  { name: 'Lakshmi Priya N.', department: 'CE', listType: 'REGULAR', category: 'Management', waitlistStatus: 'Confirmed', wasConfirmedFromWl: true, keamStatus: 'QUALIFIED', board: 'CBSE', physics: 88, chemistry: 86, maths: 89, plusTwoPercent: 87.8, keamScore: 464, keamRank: 2340, remarks: 'Confirmed from CE WL' },
  { name: 'Mohammed Farhan', department: 'CE', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'CBSE', physics: 86, chemistry: 85, maths: 88, plusTwoPercent: 86.5, keamScore: 452, keamRank: 2810, remarks: 'NRI Oman Sponsor' },
  { name: 'Gayathri S. Nair', department: 'CE', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'State', physics: 85, chemistry: 83, maths: 87, plusTwoPercent: 85.1, keamScore: 441, keamRank: 3250, remarks: 'Verified' },
  { name: 'Vivek Chandran', department: 'CE', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'ICSE', physics: 84, chemistry: 82, maths: 86, plusTwoPercent: 84.0, keamScore: 430, keamRank: 3740, remarks: 'KEAM Allotment' },
  { name: 'Sooraj K. Pillai', department: 'CE', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'State', physics: 81, chemistry: 79, maths: 83, plusTwoPercent: 81.2, keamScore: 405, keamRank: 4890, remarks: 'Hostel opted' },
  { name: 'Anjali R. Das', department: 'CE', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 77, chemistry: 75, maths: 79, plusTwoPercent: 77.1, keamScore: 372, keamRank: 6890, remarks: 'WL #1 · Civil waiting list' },
  { name: 'Bharath Raj', department: 'CE', listType: 'REFUNDED', category: 'NRI', waitlistStatus: 'Refunded', refundSource: 'KEAM_NOT_QUALIFIED', keamStatus: 'NOT_QUALIFIED', board: 'CBSE', physics: 75, chemistry: 74, maths: 77, plusTwoPercent: 75.4, keamScore: 148, keamRank: 0, remarks: 'Refunded after KEAM NQ review' },

  // ================= MECH =================
  { name: 'Karthik Subramanian', department: 'MECH', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 95, chemistry: 91, maths: 97, plusTwoPercent: 94.4, keamScore: 536, keamRank: 590, remarks: 'Robotics Nationals finalist' },
  { name: 'Sandeep V. Nambiar', department: 'MECH', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'State', physics: 92, chemistry: 89, maths: 94, plusTwoPercent: 91.7, keamScore: 502, keamRank: 1260, remarks: 'SAE Aero club applicant' },
  { name: 'Nihal Ahmed K.', department: 'MECH', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'CBSE', physics: 89, chemistry: 87, maths: 91, plusTwoPercent: 89.1, keamScore: 476, keamRank: 2040, remarks: 'NRI Saudi Arabia Sponsor' },
  { name: 'Akshay R. Menon', department: 'MECH', listType: 'REGULAR', category: 'Management', keamStatus: 'QUALIFIED', board: 'ICSE', physics: 88, chemistry: 85, maths: 90, plusTwoPercent: 87.7, keamScore: 461, keamRank: 2460, remarks: 'Fee cleared' },
  { name: 'Dheeraj K. Verma', department: 'MECH', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'CBSE', physics: 85, chemistry: 83, maths: 87, plusTwoPercent: 85.0, keamScore: 438, keamRank: 3410, remarks: 'Physical fitness verified' },
  { name: 'Basil Poulose', department: 'MECH', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'State', physics: 83, chemistry: 80, maths: 85, plusTwoPercent: 82.8, keamScore: 419, keamRank: 4290, remarks: 'NRI Quota approved' },
  { name: 'Midhun S. Raj', department: 'MECH', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'State', physics: 91, chemistry: 88, maths: 93, plusTwoPercent: 90.8, keamScore: 494, keamRank: 1490, remarks: 'Government Merit' },
  { name: 'Jithin M. Jose', department: 'MECH', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 79, chemistry: 77, maths: 81, plusTwoPercent: 79.0, keamScore: 389, keamRank: 5910, remarks: 'WL #1 · Mechanical WL' },
  { name: 'Sachin P. Kumar', department: 'MECH', listType: 'REFUNDED', category: 'Management', waitlistStatus: 'Refunded', refundSource: 'WL', keamStatus: 'PENDING', board: 'CBSE', physics: 76, chemistry: 74, maths: 78, plusTwoPercent: 76.1, keamScore: 365, keamRank: 7210, remarks: 'Withdrew from WL · Fee refunded' },

  // ================= EC =================
  { name: 'Pavithra S. Iyer', department: 'EC', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'CBSE', physics: 97, chemistry: 94, maths: 98, plusTwoPercent: 96.4, keamScore: 562, keamRank: 265, remarks: 'VLSI Scholarship Awardee' },
  { name: 'Ashish V. George', department: 'EC', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'ICSE', physics: 93, chemistry: 91, maths: 95, plusTwoPercent: 93.0, keamScore: 518, keamRank: 890, remarks: 'Verified · Full documents submitted' },
  { name: 'Swathi Krishna', department: 'EC', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'CBSE', physics: 91, chemistry: 89, maths: 93, plusTwoPercent: 91.2, keamScore: 496, keamRank: 1420, remarks: 'NRI Abu Dhabi Sponsor' },
  { name: 'Rohit S. Ninan', department: 'EC', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'State', physics: 89, chemistry: 87, maths: 91, plusTwoPercent: 89.0, keamScore: 474, keamRank: 2090, remarks: 'Management Round 1' },
  { name: 'Amrutha K. Nair', department: 'EC', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'State', physics: 87, chemistry: 85, maths: 88, plusTwoPercent: 86.7, keamScore: 456, keamRank: 2690, remarks: 'Verified' },
  { name: 'Rehan Siddiqui', department: 'EC', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'CBSE', physics: 85, chemistry: 83, maths: 87, plusTwoPercent: 85.1, keamScore: 440, keamRank: 3320, remarks: 'NRI Quota' },
  { name: 'Tejaswini R.', department: 'EC', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'State', physics: 92, chemistry: 90, maths: 94, plusTwoPercent: 92.0, keamScore: 508, keamRank: 1110, remarks: 'State Merit' },
  { name: 'Gokul Nath P.', department: 'EC', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 81, chemistry: 79, maths: 83, plusTwoPercent: 81.0, keamScore: 404, keamRank: 4950, remarks: 'WL #1 · Electronics WL' },
  { name: 'Neha Elizabeth', department: 'EC', listType: 'KEAM_NOT_QUALIFIED', category: 'NRI', keamStatus: 'NOT_QUALIFIED', board: 'ICSE', physics: 78, chemistry: 77, maths: 80, plusTwoPercent: 78.4, keamScore: 168, keamRank: 0, remarks: 'Pending ADMISSION action' },

  // ================= EEE =================
  { name: 'Surya Narayanan', department: 'EEE', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'State', physics: 94, chemistry: 92, maths: 96, plusTwoPercent: 94.1, keamScore: 531, keamRank: 670, remarks: 'Power Systems scholarship' },
  { name: 'Divya S. Kurian', department: 'EEE', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'CBSE', physics: 91, chemistry: 89, maths: 93, plusTwoPercent: 91.0, keamScore: 493, keamRank: 1510, remarks: 'Management allotment' },
  { name: 'Albin Mathew', department: 'EEE', listType: 'REGULAR', category: 'NRI', keamStatus: 'PENDING', board: 'CBSE', physics: 88, chemistry: 86, maths: 90, plusTwoPercent: 88.0, keamScore: 467, keamRank: 2240, remarks: 'NRI Bahrain Sponsor' },
  { name: 'Parvathy M. Menon', department: 'EEE', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'State', physics: 86, chemistry: 84, maths: 88, plusTwoPercent: 86.1, keamScore: 450, keamRank: 2940, remarks: 'Certificates verified' },
  { name: 'Yadhukrishnan V.', department: 'EEE', listType: 'REGULAR', category: 'Merit', keamStatus: 'QUALIFIED', board: 'ICSE', physics: 89, chemistry: 87, maths: 91, plusTwoPercent: 89.2, keamScore: 477, keamRank: 2010, remarks: 'KEAM Merit' },
  { name: 'Shreya R. Kamath', department: 'EEE', listType: 'REGULAR', category: 'Management', keamStatus: 'PENDING', board: 'CBSE', physics: 84, chemistry: 82, maths: 85, plusTwoPercent: 83.7, keamScore: 429, keamRank: 3810, remarks: 'Fee paid' },
  { name: 'Sarath Chandran', department: 'EEE', listType: 'WL', category: 'Management', waitlistStatus: 'PENDING', keamStatus: 'PENDING', board: 'State', physics: 77, chemistry: 76, maths: 79, plusTwoPercent: 77.4, keamScore: 375, keamRank: 6710, remarks: 'WL #1 · EEE Waiting List' },
];

/**
 * Generates initial single-college student records.
 * By default (keepAcademicFieldsVacant = true), department academic columns remain VACANT
 * until entered by the respective Department Admin.
 */
export function generateSeedStudents(
  sessionYear = '2026-27',
  keepAcademicFieldsVacant = true
): StudentRecord[] {
  return SEED_TEMPLATES.map((tpl, idx) => {
    const phoneNum = `9847${String(102340 + idx * 137).slice(0, 6)}`;
    const formattedPhone = `+91 ${phoneNum.slice(0, 5)} ${phoneNum.slice(5)}`;
    const totalMarks = tpl.physics + tpl.chemistry + tpl.maths;
    const isLifecycleTracked =
      tpl.listType === 'WL' ||
      tpl.listType === 'KEAM_NOT_QUALIFIED' ||
      tpl.listType === 'REFUNDED' ||
      Boolean(tpl.wasConfirmedFromWl) ||
      Boolean(tpl.isNriFromKeam);

    const base: StudentRecord = {
      id: `stu-${idx + 1}`,
      sessionYear,
      department: tpl.department,
      listType: tpl.listType,
      name: tpl.name,
      phone: formattedPhone,
      category: tpl.category,
      waitlistStatus: tpl.waitlistStatus ?? (tpl.listType === 'WL' ? 'PENDING' : null),
      wasConfirmedFromWl: Boolean(tpl.wasConfirmedFromWl),
      keamStatus: tpl.keamStatus ?? 'PENDING',
      isNriFromKeam: Boolean(tpl.isNriFromKeam),
      refundSource: tpl.refundSource ?? null,
      statusUpdatedAt: isLifecycleTracked ? '2026-05-13T10:30:00Z' : null,
      statusUpdatedBy: isLifecycleTracked
        ? tpl.listType === 'KEAM_NOT_QUALIFIED'
          ? tpl.department
          : 'ADMISSION'
        : null,
      whatsappNo: keepAcademicFieldsVacant ? '' : formattedPhone,
      board: keepAcademicFieldsVacant ? '' : tpl.board,
      physicsMarks: keepAcademicFieldsVacant ? null : tpl.physics,
      chemistryMarks: keepAcademicFieldsVacant ? null : tpl.chemistry,
      mathsMarks: keepAcademicFieldsVacant ? null : tpl.maths,
      totalMarks: keepAcademicFieldsVacant ? null : totalMarks,
      isTotalManualOverride: false,
      plusTwoPercent: keepAcademicFieldsVacant ? null : tpl.plusTwoPercent,
      keamScore: keepAcademicFieldsVacant ? null : tpl.keamScore,
      keamRank: keepAcademicFieldsVacant ? null : tpl.keamRank > 0 ? tpl.keamRank : null,
      remarks: keepAcademicFieldsVacant ? '' : tpl.remarks,
      updatedAt: '2026-05-12T11:20:00Z',
    };

    return base;
  });
}

export function fillSampleAcademicDataForDepartment(
  students: StudentRecord[],
  department: DepartmentCode
): StudentRecord[] {
  return students.map((stu) => {
    if (stu.department !== department) return stu;
    const tpl = SEED_TEMPLATES.find(
      (t) => t.department === department && t.name.toLowerCase() === stu.name.toLowerCase()
    );
    const physics = tpl ? tpl.physics : 88;
    const chemistry = tpl ? tpl.chemistry : 86;
    const maths = tpl ? tpl.maths : 90;
    return {
      ...stu,
      whatsappNo: stu.phone,
      board: tpl ? tpl.board : 'CBSE',
      physicsMarks: physics,
      chemistryMarks: chemistry,
      mathsMarks: maths,
      totalMarks: physics + chemistry + maths,
      isTotalManualOverride: false,
      plusTwoPercent: tpl ? tpl.plusTwoPercent : 88.4,
      keamScore: tpl ? tpl.keamScore : 465,
      keamRank: tpl && tpl.keamRank > 0 ? tpl.keamRank : stu.keamStatus === 'NOT_QUALIFIED' ? null : 2100,
      remarks: tpl ? tpl.remarks : 'Verified by Department Admin',
      updatedAt: new Date().toISOString(),
    };
  });
}

export function clearAcademicDataForDepartment(
  students: StudentRecord[],
  department: DepartmentCode
): StudentRecord[] {
  return students.map((stu) => {
    if (stu.department !== department) return stu;
    return {
      ...stu,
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
      updatedAt: new Date().toISOString(),
    };
  });
}

export function generateInitialMessages(): AdminMessage[] {
  return [
    {
      id: 'msg-broadcast-1',
      senderPortal: 'DASHBOARD',
      recipientPortal: 'ALL',
      subject: 'Waitlist Lifecycle & KEAM Qualification Workflow Active',
      body: 'ADMISSION portal controls Waitlist Confirmed/Refunded transitions and KEAM Not Qualified resolutions (Send to NRI or Refunded). All 7 department portals display Waitlist status read-only and toggle KEAM Qualified / Not Qualified on Regular list students.',
      createdAt: '2026-05-14T09:15:00Z',
      readBy: ['DASHBOARD', 'ADMISSION'],
      priority: 'Urgent',
    },
    {
      id: 'msg-cse-adm-1',
      senderPortal: 'CSE',
      recipientPortal: 'ADMISSION',
      subject: 'CSE Waitlist Confirmation Query',
      body: 'Please confirm whether Gautham S. Panicker (CSE WL #1) can be moved to Regular after sponsor verification.',
      createdAt: '2026-05-14T09:42:00Z',
      readBy: ['CSE'],
      priority: 'Normal',
    },
    {
      id: 'msg-ec-adm-1',
      senderPortal: 'EC',
      recipientPortal: 'ADMISSION',
      subject: 'EC Private — KEAM NQ Transfer Note',
      body: 'Confidential EC thread: Neha Elizabeth submitted an NRI willingness letter after KEAM Not Qualified routing.',
      createdAt: '2026-05-14T10:05:00Z',
      readBy: ['EC'],
      priority: 'Urgent',
    },
    {
      id: 'msg-dash-adm-1',
      senderPortal: 'DASHBOARD',
      recipientPortal: 'ADMISSION',
      subject: 'Bulk Excel Roster Sync Check',
      body: 'Please upload the Round 2 spot allotment CSV using the Bulk Excel / CSV Upload tool before 5:00 PM.',
      createdAt: '2026-05-14T10:20:00Z',
      readBy: ['DASHBOARD'],
      priority: 'Normal',
    },
    {
      id: 'msg-dash-cse-1',
      senderPortal: 'DASHBOARD',
      recipientPortal: 'CSE',
      subject: 'CSE Academic Entry Reminder',
      body: 'Once ADMISSION confirms the waitlist rows, please complete Physics/Chemistry/Maths and KEAM Rank entry.',
      createdAt: '2026-05-14T10:35:00Z',
      readBy: ['DASHBOARD'],
      priority: 'Normal',
    },
  ];
}

export function generateInitialArchives(): ArchivedSession[] {
  const sampleArchivedStudents = generateSeedStudents('2025-26', false).slice(0, 18);
  return [
    {
      id: 'arch-2025-26',
      sessionYear: '2025-26',
      archivedAt: '2026-03-31T17:45:00Z',
      archivedBy: 'DASHBOARD',
      notes: 'Completed B.Tech 2025-26 Admission Cycle · Final AICTE & KTU Affiliation Snapshot',
      students: sampleArchivedStudents,
    },
  ];
}
