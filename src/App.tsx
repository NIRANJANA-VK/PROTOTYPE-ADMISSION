import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  ShieldCheck,
  Table2,
  Unlock,
  X,
} from 'lucide-react';
import {
  ALL_PORTALS,
  AdminMessage,
  AdmissionCategory,
  ArchivedSession,
  CollegeConfig,
  DEPARTMENTS,
  DepartmentCode,
  PortalCredential,
  PortalId,
  StudentRecord,
} from './types/admission';
import {
  buildInitializedDemoCollegeConfig,
  clearAcademicDataForDepartment,
  fillSampleAcademicDataForDepartment,
  generateInitialArchives,
  generateInitialMessages,
  generateSeedStudents,
} from './data/seedData';
import { filterStudentsByBranch } from './utils/analytics';
import { isDuplicateSingleEntry } from './utils/bulkImport';
import {
  exportDepartmentWiseZipBundle,
  exportToExcelWorkbook,
  exportToPdfReport,
} from './utils/exportUtils';
import {
  canPortalSendTo,
  getThreadMessages,
  getTotalUnreadForPortal,
} from './utils/messaging';
import {
  applyKeamQualification,
  applyWaitlistStatusTransition,
  resolveKeamNotQualifiedStudent,
} from './utils/workflows';
import { SetupPage } from './components/SetupPage';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { PortalUnlockGate } from './components/PortalUnlockGate';
import { DrillDownModal } from './components/DrillDownModal';
import { AdmissionPortalView } from './components/AdmissionPortalView';
import { DepartmentPortalView } from './components/DepartmentPortalView';
import { SuperAdminDashboardView } from './components/SuperAdminDashboardView';
import { MessagingDrawer } from './components/MessagingDrawer';
import {
  ArchiveDownloadMode,
  ArchiveSessionModal,
} from './components/ArchiveSessionModal';
import { SupabaseSchemaModal } from './components/SupabaseSchemaModal';

export default function App() {
  // Single-College Configuration (null until Initial Setup completes or ?autostart=1)
  const [college, setCollege] = useState<CollegeConfig | null>(null);
  const [isInitializingAutostart, setIsInitializingAutostart] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  });
  const [viewingSetupAudit, setViewingSetupAudit] = useState(false);
  const [isNextYearSetupMode, setIsNextYearSetupMode] = useState(false);
  const [pendingNextSessionYear, setPendingNextSessionYear] = useState<string | undefined>(undefined);

  // Single-College Student Records (Academic fields start vacant until Dept Admin enters them)
  const [students, setStudents] = useState<StudentRecord[]>(() =>
    generateSeedStudents('2026-27', true)
  );

  // Realtime Admin Messages & Session Archives
  const [messages, setMessages] = useState<AdminMessage[]>(() => generateInitialMessages());
  const [archives, setArchives] = useState<ArchivedSession[]>(() => generateInitialArchives());

  // Currently selected Admin Portal (one of 9 portals)
  const [activePortal, setActivePortal] = useState<PortalId>('ADMISSION');

  // Portal Unlock State (session tokens kept in memory only — never localStorage)
  const [unlockedPortals, setUnlockedPortals] = useState<PortalId[]>(['ADMISSION']);

  // Read-only Archive Viewing Mode
  const [activeArchiveViewId, setActiveArchiveViewId] = useState<string | null>(null);

  // Modals & Drawers State
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isMessagingOpen, setIsMessagingOpen] = useState(false);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Workflow Status Toast Notice
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Drill-Down Modal State
  const [drillDownState, setDrillDownState] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    students: StudentRecord[];
  }>({
    isOpen: false,
    title: '',
    subtitle: '',
    students: [],
  });

  // Support ?autostart=1 for instant demo workspace initialization
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !college) {
      buildInitializedDemoCollegeConfig()
        .then((demoCfg) => {
          setCollege(demoCfg);
          setUnlockedPortals(['ADMISSION']);
        })
        .finally(() => setIsInitializingAutostart(false));
    }
  }, [college]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setStatusNotice({ type, text });
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const activeArchiveSession = useMemo(
    () => archives.find((a) => a.id === activeArchiveViewId) || null,
    [archives, activeArchiveViewId]
  );

  const displayedStudents = activeArchiveSession ? activeArchiveSession.students : students;
  const displayedCollege = useMemo(() => {
    if (!college) return null;
    if (!activeArchiveSession) return college;
    return {
      ...college,
      activeSessionYear: activeArchiveSession.sessionYear,
      collegeName: activeArchiveSession.collegeName || college.collegeName,
      collegeCode: activeArchiveSession.collegeCode || college.collegeCode,
      departmentIntakes: activeArchiveSession.departmentIntakes || college.departmentIntakes,
    };
  }, [college, activeArchiveSession]);
  const isCurrentPortalUnlocked = unlockedPortals.includes(activePortal);

  const unreadCountForPortal = useMemo(
    () => getTotalUnreadForPortal(messages, activePortal),
    [messages, activePortal]
  );

  const totalKeamNqPending = useMemo(
    () => displayedStudents.filter((s) => s.listType === 'KEAM_NOT_QUALIFIED').length,
    [displayedStudents]
  );

  // Loading state for ?autostart=1 hashing
  if (isInitializingAutostart) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-xs font-medium text-slate-600">
        Initializing encrypted single-college workspace...
      </div>
    );
  }

  // Centralized Initial Setup Page (initial setup, next academic year setup, OR read-only audit once locked)
  if (!college || viewingSetupAudit) {
    return (
      <SetupPage
        collegeConfig={college}
        isNextYearSetupMode={isNextYearSetupMode}
        suggestedNextSessionYear={pendingNextSessionYear}
        onInitializeCollege={(config) => {
          setCollege(config);
          setStudents(generateSeedStudents(config.activeSessionYear, true));
          setUnlockedPortals(['ADMISSION']);
          setActivePortal('ADMISSION');
          setViewingSetupAudit(false);
          setIsNextYearSetupMode(false);
          setPendingNextSessionYear(undefined);
          showNotice(
            'success',
            `Setup permanently locked for ${config.collegeName} (${config.activeSessionYear}). All 9 admin accounts encrypted with PBKDF2-SHA256.`
          );
        }}
        onCompleteNextYearSetup={(updatedConfig, rotatedPortals) => {
          setCollege(updatedConfig);
          setUnlockedPortals((prev) => {
            const kept = prev.filter((p) => !rotatedPortals.includes(p));
            if (kept.length > 0) return kept;
            return rotatedPortals.includes('ADMISSION') ? [] : ['ADMISSION'];
          });
          setViewingSetupAudit(false);
          setIsNextYearSetupMode(false);
          setPendingNextSessionYear(undefined);
          showNotice(
            'success',
            `Academic Session ${updatedConfig.activeSessionYear} configured & locked (Cycle #${updatedConfig.sessionCycleNumber || 2}). Ready for new admissions!`
          );
        }}
        onRequestNextYearRollover={() => {
          setViewingSetupAudit(false);
          setIsNextYearSetupMode(false);
          setIsArchiveModalOpen(true);
        }}
        onReturnToWorkspace={
          college
            ? () => {
                setViewingSetupAudit(false);
                setIsNextYearSetupMode(false);
                setPendingNextSessionYear(undefined);
              }
            : undefined
        }
      />
    );
  }

  // Handlers for Portal Auth & Password Rotation
  const handleUpdateCredential = (portalId: PortalId, updated: PortalCredential) => {
    setCollege((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        credentials: {
          ...prev.credentials,
          [portalId]: updated,
        },
      };
    });
  };

  const handleUnlockPortal = (portalId: PortalId) => {
    setUnlockedPortals((prev) => (prev.includes(portalId) ? prev : [...prev, portalId]));
  };

  const handleLockCurrentPortal = () => {
    setUnlockedPortals((prev) => prev.filter((id) => id !== activePortal));
  };

  const handleUnlockAllForDemo = () => {
    if (!college.usedDemoPreset) return;
    setUnlockedPortals(ALL_PORTALS.map((p) => p.id));
  };

  // Student CRUD Handlers
  const handleAddStudent = (
    department: DepartmentCode,
    listType: 'REGULAR' | 'WL',
    name: string,
    phone: string,
    category: AdmissionCategory
  ) => {
    if (isDuplicateSingleEntry(students, department, name, phone)) {
      showNotice('error', `Duplicate entry blocked for ${name} in ${department}.`);
      return;
    }
    const newRecord: StudentRecord = {
      id: `stu-${Date.now()}`,
      sessionYear: college.activeSessionYear,
      department,
      listType,
      name,
      phone,
      category,
      waitlistStatus: listType === 'WL' ? 'PENDING' : null,
      wasConfirmedFromWl: false,
      keamStatus: 'PENDING',
      isNriFromKeam: false,
      refundSource: null,
      statusUpdatedAt: new Date().toISOString(),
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
      updatedAt: new Date().toISOString(),
    };
    setStudents((prev) => [newRecord, ...prev]);
    showNotice('success', `Added ${name} to ${department} ${listType === 'WL' ? 'WL' : 'Regular'} and synced live.`);
  };

  const handleBulkImportStudents = (records: StudentRecord[], fileName: string) => {
    if (activePortal !== 'ADMISSION') {
      showNotice('error', 'Only the ADMISSION portal can bulk import student records.');
      return;
    }
    if (records.length === 0) return;
    setStudents((prev) => [...records, ...prev]);
    const deptSet = Array.from(new Set(records.map((r) => r.department))).join(', ');
    showNotice(
      'success',
      `Imported ${records.length} student${records.length === 1 ? '' : 's'} from ${fileName} and synced live to ${deptSet}.`
    );
  };

  const handleUpdateStudentField = (studentId: string, updates: Partial<StudentRecord>) => {
    setStudents((prev) => prev.map((stu) => (stu.id === studentId ? { ...stu, ...updates } : stu)));
  };

  const handleDeleteStudent = (studentId: string) => {
    setStudents((prev) => prev.filter((stu) => stu.id !== studentId));
  };

  // RBAC-Enforced Waitlist Lifecycle Handler (ADMISSION Only)
  const handleWaitlistStatusChange = (studentId: string, status: 'Confirmed' | 'Refunded') => {
    const result = applyWaitlistStatusTransition(students, studentId, status, activePortal);
    if (!result.ok) {
      showNotice('error', result.error);
      return;
    }
    setStudents(result.records);
    showNotice('success', result.message);
  };

  // RBAC-Enforced KEAM Qualification Handler (Owning Department Admin Only)
  const handleKeamQualificationChange = (
    studentId: string,
    outcome: 'QUALIFIED' | 'NOT_QUALIFIED'
  ) => {
    const result = applyKeamQualification(students, studentId, outcome, activePortal);
    if (!result.ok) {
      showNotice('error', result.error);
      return;
    }
    setStudents(result.records);
    showNotice('success', result.message);
  };

  // RBAC-Enforced KEAM Not Qualified Resolution Handler (ADMISSION Only)
  const handleResolveKeamNotQualified = (
    studentId: string,
    resolution: 'SEND_TO_NRI' | 'REFUNDED'
  ) => {
    const result = resolveKeamNotQualifiedStudent(students, studentId, resolution, activePortal);
    if (!result.ok) {
      showNotice('error', result.error);
      return;
    }
    setStudents(result.records);
    showNotice('success', result.message);
  };

  const handleFillSampleAcademicMarksForBranch = (department: DepartmentCode) => {
    setStudents((prev) => fillSampleAcademicDataForDepartment(prev, department));
  };

  const handleClearAcademicMarksForBranch = (department: DepartmentCode) => {
    setStudents((prev) => clearAcademicDataForDepartment(prev, department));
  };

  // Messaging Handlers (Strict Role-Based Channel Matrix)
  const handleSendMessage = (
    senderPortal: PortalId,
    recipientPortal: PortalId | 'ALL',
    subject: string,
    body: string,
    priority: 'Normal' | 'Urgent'
  ) => {
    if (!canPortalSendTo(senderPortal, recipientPortal)) {
      showNotice(
        'error',
        `Channel policy blocked message from ${senderPortal} to ${recipientPortal}.`
      );
      return;
    }
    const newMsg: AdminMessage = {
      id: `msg-${Date.now()}`,
      senderPortal,
      recipientPortal,
      subject,
      body,
      priority,
      createdAt: new Date().toISOString(),
      readBy: [senderPortal],
    };
    setMessages((prev) => [newMsg, ...prev]);
  };

  const handleMarkThreadRead = (portal: PortalId, peer: PortalId | 'ALL') => {
    const threadIds = new Set(getThreadMessages(messages, portal, peer).map((m) => m.id));
    setMessages((prev) =>
      prev.map((m) => {
        if (!threadIds.has(m.id) || m.readBy.includes(portal)) return m;
        return { ...m, readBy: [...m.readBy, portal] };
      })
    );
  };

  const handleMarkAllReadForPortal = (portal: PortalId) => {
    setMessages((prev) =>
      prev.map((m) => {
        const isVisible =
          (m.recipientPortal === 'ALL' && m.senderPortal === 'DASHBOARD') ||
          m.recipientPortal === portal;
        if (!isVisible || m.readBy.includes(portal)) return m;
        return { ...m, readBy: [...m.readBy, portal] };
      })
    );
  };

  // Archive Session Handlers
  const handleArchiveAndStartNewSession = (
    archiveLabel: string,
    nextSessionYear: string,
    notes: string,
    downloadMode: ArchiveDownloadMode,
    openNextYearSetup: boolean
  ) => {
    if (students.length > 0) {
      const exportOpts = {
        sessionYearOverride: archiveLabel,
        departmentIntakesOverride: college.departmentIntakes,
        customFilenamePrefix: `${college.collegeCode}_Archive_Backup_${archiveLabel}`,
      };
      if (downloadMode === 'TOGETHER_BOTH') {
        exportToExcelWorkbook(college, students, 'DASHBOARD', exportOpts);
        exportToPdfReport(college, students, 'DASHBOARD', {
          ...exportOpts,
          customTitle: `${college.collegeName} (${college.collegeCode}) — Batch ${archiveLabel} Combined Report & Analytics`,
        });
      } else if (downloadMode === 'TOGETHER_XLSX') {
        exportToExcelWorkbook(college, students, 'DASHBOARD', exportOpts);
      } else if (downloadMode === 'DEPT_WISE_ZIP') {
        exportDepartmentWiseZipBundle(college, students, 'both', {
          ...exportOpts,
          includeCombinedMaster: true,
          customFilenamePrefix: `${college.collegeCode}_DeptWise_Backup_${archiveLabel}`,
        });
      }
    }

    const newArchive: ArchivedSession = {
      id: `arch-${Date.now()}`,
      sessionYear: archiveLabel,
      archivedAt: new Date().toISOString(),
      archivedBy: activePortal,
      notes,
      collegeName: college.collegeName,
      collegeCode: college.collegeCode,
      departmentIntakes: college.departmentIntakes,
      students,
    };

    setArchives((prev) => [newArchive, ...prev]);
    setStudents([]);
    setCollege((prev) =>
      prev
        ? {
            ...prev,
            activeSessionYear: nextSessionYear,
            sessionCycleNumber: (prev.sessionCycleNumber || 1) + 1,
          }
        : prev
    );
    setActiveArchiveViewId(null);

    if (openNextYearSetup) {
      setPendingNextSessionYear(nextSessionYear);
      setIsNextYearSetupMode(true);
      setViewingSetupAudit(true);
    } else {
      showNotice(
        'success',
        `Archived Batch ${archiveLabel} (${students.length} records) and started clean Session ${nextSessionYear}.`
      );
    }
  };

  const handleRestoreDemoSampleData = () => {
    setStudents(generateSeedStudents(college.activeSessionYear, true));
    setActiveArchiveViewId(null);
  };

  const openDrillDown = (title: string, subtitle: string, list: StudentRecord[]) => {
    setDrillDownState({ isOpen: true, title, subtitle, students: list });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Single-College Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            aria-label="Toggle Portal Navigation Sidebar"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            {isMobileSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActivePortal('ADMISSION');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            AcadMetrix B.Tech Platform
          </a>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setIsChangePasswordOpen(true)}
            className="hover:text-slate-900 hover:underline transition-colors whitespace-nowrap shrink-0"
          >
            Change Password ({activePortal})
          </button>
          <button
            type="button"
            onClick={() => setIsMessagingOpen(true)}
            className="hover:text-slate-900 hover:underline transition-colors whitespace-nowrap shrink-0"
          >
            Admin Comms {unreadCountForPortal > 0 ? `(${unreadCountForPortal})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setIsArchiveModalOpen(true)}
            className="hover:text-slate-900 hover:underline transition-colors whitespace-nowrap shrink-0"
          >
            Session Archives ({archives.length})
          </button>
          <button
            type="button"
            onClick={() => setIsSchemaModalOpen(true)}
            className="hover:text-slate-900 hover:underline transition-colors whitespace-nowrap shrink-0"
          >
            Supabase SQL
          </button>
          {isCurrentPortalUnlocked && (
            <button
              type="button"
              onClick={handleLockCurrentPortal}
              className="text-red-600 hover:text-red-700 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              Logout {activePortal}
            </button>
          )}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setViewingSetupAudit(true)}
            className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Setup Locked ({college.collegeCode})</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Sidebar Navigation (All 9 Admin Portals) */}
        <aside
          className={`fixed inset-y-0 left-0 z-20 w-64 shrink-0 transform overflow-y-auto border-r border-slate-200 bg-white pt-14 transition-transform lg:static lg:translate-x-0 lg:pt-0 ${
            isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex min-h-full flex-col justify-between p-3.5">
            <div className="space-y-4">
              {/* Single College Summary Card */}
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#1E3A8A]">
                    {college.collegeCode}
                  </span>
                  <span className="font-mono">Batch {college.activeSessionYear}</span>
                </div>
                <div className="mt-0.5 font-display text-xs font-bold text-slate-900">
                  {college.collegeName}
                </div>
                <div className="mt-1.5 flex items-center justify-between border-t border-slate-200 pt-1.5 text-[11px] text-slate-600">
                  <span>KEAM NQ Pending</span>
                  <span className="font-mono font-bold text-violet-700 tabular-nums">
                    {totalKeamNqPending}
                  </span>
                </div>
              </div>

              {/* Group 1: ADMISSION & DASHBOARD */}
              <div>
                <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-400">
                  1. Central &amp; Super Admin (2)
                </div>
                <div className="space-y-1">
                  {(['ADMISSION', 'DASHBOARD'] as const).map((portalId) => {
                    const isSelected = activePortal === portalId;
                    const isUnlocked = unlockedPortals.includes(portalId);
                    return (
                      <button
                        key={portalId}
                        type="button"
                        onClick={() => {
                          setActivePortal(portalId);
                          setIsMobileSidebarOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[#1E3A8A] text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {portalId === 'DASHBOARD' ? (
                            <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Table2 className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{portalId}</span>
                        </span>
                        <span className="flex items-center gap-1.5 font-mono text-[11px]">
                          <span className={isSelected ? 'text-blue-100' : 'text-slate-400'}>
                            {portalId === 'ADMISSION' ? 'Central Entry' : 'Super Admin'}
                          </span>
                          {isUnlocked ? (
                            <Unlock className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Lock className="h-3 w-3 opacity-75" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Group 2: 7 Department Admin Portals */}
              <div>
                <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-400">
                  2. Department Admin Portals (7)
                </div>
                <div className="space-y-1">
                  {DEPARTMENTS.map((dept) => {
                    const isSelected = activePortal === dept.code;
                    const isUnlocked = unlockedPortals.includes(dept.code);
                    const branchList = filterStudentsByBranch(displayedStudents, dept.code);
                    const regCount = branchList.filter((s) => s.listType === 'REGULAR').length;
                    const wlCount = branchList.filter((s) => s.listType === 'WL').length;

                    return (
                      <button
                        key={dept.code}
                        type="button"
                        onClick={() => {
                          setActivePortal(dept.code);
                          setIsMobileSidebarOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-[#1E3A8A] font-semibold text-white'
                            : 'font-medium text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="w-10 shrink-0 font-mono font-bold">{dept.code}</span>
                          <span
                            className={`truncate text-[11px] ${
                              isSelected ? 'text-blue-100' : 'text-slate-500'
                            }`}
                          >
                            {dept.shortName}
                          </span>
                        </div>

                        <div className="ml-2 flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
                          <span className={isSelected ? 'text-white' : 'text-slate-600'}>
                            {regCount}+{wlCount}WL
                          </span>
                          {isUnlocked ? (
                            <Unlock className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Lock className="h-3 w-3 opacity-70" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-xs">
              <button
                type="button"
                onClick={() => setIsChangePasswordOpen(true)}
                className="flex w-full items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#1E3A8A]" />
                <span>Change {activePortal} Password</span>
              </button>

              <button
                type="button"
                onClick={() => setIsSchemaModalOpen(true)}
                className="flex w-full items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
              >
                <Database className="h-3.5 w-3.5 text-slate-500" />
                <span>Supabase SQL &amp; RLS</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="min-w-0 flex-1 p-5 lg:p-7">
          {/* Always-Visible 9-Portal Quick Switcher Bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1.5 text-xs font-semibold text-slate-500">9 Admin Portals:</span>
              {ALL_PORTALS.map((portal) => {
                const isSelected = activePortal === portal.id;
                const isUnlocked = unlockedPortals.includes(portal.id);
                return (
                  <button
                    key={portal.id}
                    type="button"
                    onClick={() => setActivePortal(portal.id)}
                    className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>{portal.label}</span>
                    {isUnlocked ? (
                      <Unlock
                        className={`h-3 w-3 ${isSelected ? 'text-emerald-300' : 'text-emerald-600'}`}
                      />
                    ) : (
                      <Lock
                        className={`h-3 w-3 ${isSelected ? 'text-blue-200' : 'text-slate-400'}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {isCurrentPortalUnlocked && (
              <button
                type="button"
                onClick={handleLockCurrentPortal}
                className="flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3 w-3" />
                <span>Lock {activePortal}</span>
              </button>
            )}
          </div>

          {/* Workflow Status Toast Banner */}
          {statusNotice && (
            <div
              className={`mb-5 flex items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-xs font-medium ${
                statusNotice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
              role="status"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{statusNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                aria-label="Dismiss notification"
                className="text-current opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Archive Mode Banner */}
          {activeArchiveSession && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-300 bg-amber-50 px-5 py-3 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-amber-800" />
                <span>
                  <strong>Read-Only Archive:</strong> Viewing batch{' '}
                  <strong className="font-mono">{activeArchiveSession.sessionYear}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveArchiveViewId(null)}
                className="flex items-center gap-1.5 rounded bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-950"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>Exit Archive</span>
              </button>
            </div>
          )}

          {/* Active Portal Body */}
          {!isCurrentPortalUnlocked ? (
            <PortalUnlockGate
              portalId={activePortal}
              credential={college.credentials[activePortal]}
              collegeName={college.collegeName}
              usedDemoPreset={college.usedDemoPreset}
              onUnlockSuccess={handleUnlockPortal}
              onUnlockAllForDemo={handleUnlockAllForDemo}
            />
          ) : activePortal === 'DASHBOARD' ? (
            <SuperAdminDashboardView
              college={displayedCollege || college}
              students={displayedStudents}
              unreadMessageCount={unreadCountForPortal}
              onDrillDown={openDrillDown}
              onNavigateToPortal={(p) => setActivePortal(p)}
              onOpenMessaging={() => setIsMessagingOpen(true)}
              onOpenArchiveModal={() => setIsArchiveModalOpen(true)}
              onOpenSchemaModal={() => setIsSchemaModalOpen(true)}
            />
          ) : activePortal === 'ADMISSION' ? (
            <AdmissionPortalView
              college={displayedCollege || college}
              students={displayedStudents}
              unreadMessageCount={unreadCountForPortal}
              isReadOnlyArchive={Boolean(activeArchiveSession)}
              onAddStudent={handleAddStudent}
              onBulkImportStudents={handleBulkImportStudents}
              onUpdateStudentField={handleUpdateStudentField}
              onDeleteStudent={handleDeleteStudent}
              onWaitlistStatusChange={handleWaitlistStatusChange}
              onResolveKeamNotQualified={handleResolveKeamNotQualified}
              onDrillDown={openDrillDown}
              onNavigateToPortal={(p) => setActivePortal(p)}
              onOpenMessaging={() => setIsMessagingOpen(true)}
            />
          ) : (
            <DepartmentPortalView
              department={activePortal as DepartmentCode}
              college={displayedCollege || college}
              allStudents={displayedStudents}
              unreadMessageCount={unreadCountForPortal}
              isReadOnlyArchive={Boolean(activeArchiveSession)}
              onUpdateStudentField={handleUpdateStudentField}
              onKeamQualificationChange={handleKeamQualificationChange}
              onFillSampleAcademicMarksForBranch={handleFillSampleAcademicMarksForBranch}
              onClearAcademicMarksForBranch={handleClearAcademicMarksForBranch}
              onDrillDown={openDrillDown}
              onDrillDownCategory={(_cat, list, label) =>
                openDrillDown(
                  label,
                  `${(displayedCollege || college).collegeName} (${(displayedCollege || college).activeSessionYear})`,
                  list
                )
              }
              onOpenMessaging={() => setIsMessagingOpen(true)}
            />
          )}

          <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 text-xs text-slate-500">
            <div>
              <span>AcadMetrix Single-College B.Tech Admission &amp; Analytics Platform</span>
              <span className="mx-2">·</span>
              <span>
                Frontend Demonstration Mode: Sample records synced in memory (Supabase SQL &amp; RLS ready)
              </span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setViewingSetupAudit(true)}
                className="font-medium text-emerald-700 hover:underline"
              >
                View Setup Lock Status
              </button>
              <button
                type="button"
                onClick={() => setIsSchemaModalOpen(true)}
                className="font-medium text-[#1E3A8A] hover:underline"
              >
                Supabase Single-College SQL
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Modals & Drawers */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        portalId={activePortal}
        credential={college.credentials[activePortal]}
        collegeName={college.collegeName}
        onUpdateCredential={handleUpdateCredential}
      />

      <DrillDownModal
        isOpen={drillDownState.isOpen}
        onClose={() => setDrillDownState((prev) => ({ ...prev, isOpen: false }))}
        title={drillDownState.title}
        subtitle={drillDownState.subtitle}
        students={drillDownState.students}
      />

      <MessagingDrawer
        isOpen={isMessagingOpen}
        onClose={() => setIsMessagingOpen(false)}
        activePortal={activePortal}
        collegeName={college.collegeName}
        messages={messages}
        onSendMessage={handleSendMessage}
        onMarkThreadRead={handleMarkThreadRead}
        onMarkAllReadForPortal={handleMarkAllReadForPortal}
      />

      <ArchiveSessionModal
        isOpen={isArchiveModalOpen}
        onClose={() => setIsArchiveModalOpen(false)}
        college={college}
        currentStudents={students}
        archives={archives}
        activeArchiveViewId={activeArchiveViewId}
        onArchiveAndStartNewSession={handleArchiveAndStartNewSession}
        onSelectArchiveToView={setActiveArchiveViewId}
        onRestoreDemoSampleData={handleRestoreDemoSampleData}
      />

      <SupabaseSchemaModal
        isOpen={isSchemaModalOpen}
        onClose={() => setIsSchemaModalOpen(false)}
      />
    </div>
  );
}
