import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  ALL_PORTALS,
  CollegeConfig,
  DEFAULT_DEPARTMENT_INTAKES,
  DEPARTMENTS,
  DepartmentCode,
  PortalCredential,
  PortalId,
  getDepartmentIntake,
} from '../types/admission';
import {
  DEFAULT_COLLEGE_METADATA,
  getDemoSetupPresetEntries,
} from '../data/seedData';
import { createPortalCredential } from '../utils/crypto';
import { computeNextSessionYear } from '../utils/sessionLifecycle';

interface SetupPageProps {
  collegeConfig: CollegeConfig | null;
  isNextYearSetupMode?: boolean;
  suggestedNextSessionYear?: string;
  onInitializeCollege: (config: CollegeConfig, usedDemoPreset: boolean) => void;
  onCompleteNextYearSetup?: (
    updatedConfig: CollegeConfig,
    rotatedPortals: PortalId[]
  ) => void;
  onRequestNextYearRollover?: () => void;
  onReturnToWorkspace?: () => void;
}

type DraftCredentials = Record<PortalId, { username: string; password: string }>;
type PortalRotateFlags = Record<PortalId, boolean>;

function makeEmptyDraft(): DraftCredentials {
  const draft = {} as DraftCredentials;
  for (const p of ALL_PORTALS) {
    draft[p.id] = { username: '', password: '' };
  }
  return draft;
}

function makeAllRotateFlags(value: boolean): PortalRotateFlags {
  const flags = {} as PortalRotateFlags;
  for (const p of ALL_PORTALS) {
    flags[p.id] = value;
  }
  return flags;
}

function buildIntakesDraft(
  config: CollegeConfig | null
): Record<DepartmentCode, number> {
  const out = {} as Record<DepartmentCode, number>;
  for (const dept of DEPARTMENTS) {
    out[dept.code] = getDepartmentIntake(config, dept.code);
  }
  return out;
}

export const SetupPage: React.FC<SetupPageProps> = ({
  collegeConfig,
  isNextYearSetupMode = false,
  suggestedNextSessionYear,
  onInitializeCollege,
  onCompleteNextYearSetup,
  onRequestNextYearRollover,
  onReturnToWorkspace,
}) => {
  const isReconfiguringForNextYear = Boolean(collegeConfig && isNextYearSetupMode);

  const [collegeName, setCollegeName] = useState(
    collegeConfig?.collegeName || DEFAULT_COLLEGE_METADATA.collegeName
  );
  const [collegeCode, setCollegeCode] = useState(
    collegeConfig?.collegeCode || DEFAULT_COLLEGE_METADATA.collegeCode
  );
  const [city, setCity] = useState(
    collegeConfig?.city || DEFAULT_COLLEGE_METADATA.city
  );
  const [activeSessionYear, setActiveSessionYear] = useState(
    isReconfiguringForNextYear
      ? suggestedNextSessionYear ||
          collegeConfig?.activeSessionYear ||
          computeNextSessionYear(DEFAULT_COLLEGE_METADATA.activeSessionYear)
      : collegeConfig?.activeSessionYear || DEFAULT_COLLEGE_METADATA.activeSessionYear
  );
  const [departmentIntakes, setDepartmentIntakes] = useState<Record<DepartmentCode, number>>(() =>
    buildIntakesDraft(collegeConfig)
  );
  const [drafts, setDrafts] = useState<DraftCredentials>(makeEmptyDraft);
  const [rotateFlags, setRotateFlags] = useState<PortalRotateFlags>(() =>
    makeAllRotateFlags(!isReconfiguringForNextYear)
  );
  const [usedPresetFlag, setUsedPresetFlag] = useState(
    Boolean(collegeConfig?.usedDemoPreset)
  );
  const [error, setError] = useState('');
  const [isHashing, setIsHashing] = useState(false);

  // If Setup is locked and we are NOT in Next Academic Year Setup mode, render the read-only verified audit screen
  if (collegeConfig?.isSetupLocked && !isReconfiguringForNextYear) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-slate-900">
                  Setup Locked for Academic Session {collegeConfig.activeSessionYear}
                </h1>
                <p className="text-xs text-slate-500">
                  Cycle #{collegeConfig.sessionCycleNumber || 1} · All 9 admin portals are
                  initialized with salted PBKDF2-SHA256 encrypted credentials.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onRequestNextYearRollover && (
                <button
                  type="button"
                  onClick={onRequestNextYearRollover}
                  className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archive &amp; Setup Next Academic Year</span>
                </button>
              )}
              {onReturnToWorkspace && (
                <button
                  type="button"
                  onClick={onReturnToWorkspace}
                  className="rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
                >
                  Return to Portal Workspace
                </button>
              )}
            </div>
          </div>

          <div className="space-y-6 p-6">
            <div className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <div className="text-[11px] font-medium text-slate-500">College Name</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {collegeConfig.collegeName}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">College Code</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[#1E3A8A]">
                  {collegeConfig.collegeCode}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Active Session Year</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                  {collegeConfig.activeSessionYear}
                </div>
              </div>
            </div>

            {/* Department Sanctioned Intake Summary */}
            <div>
              <h2 className="mb-2 text-xs font-bold text-slate-800">
                Sanctioned Intake Capacity ({collegeConfig.activeSessionYear})
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {DEPARTMENTS.map((dept) => (
                  <div
                    key={dept.code}
                    className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-center"
                  >
                    <div className="font-mono text-xs font-bold text-[#1E3A8A]">{dept.code}</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {getDepartmentIntake(collegeConfig, dept.code)} seats
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Portal</th>
                    <th className="px-4 py-2.5 font-semibold">Masked Username</th>
                    <th className="px-4 py-2.5 font-semibold">Encryption Algorithm</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Last Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {ALL_PORTALS.map((portal) => {
                    const cred = collegeConfig.credentials[portal.id];
                    return (
                      <tr key={portal.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                          {portal.label}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-700">
                          {cred.usernameMask}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {cred.algorithm} (Salted)
                        </td>
                        <td className="px-4 py-2.5 font-medium text-emerald-700">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-3 w-3" />
                            Encrypted &amp; Locked
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-500">
                          {new Date(cred.lastChangedAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-slate-500">
              Settings remain locked during the active admission cycle. When this academic session
              concludes, use <strong>Archive &amp; Setup Next Academic Year</strong> to download
              reports (together or department-wise), archive this batch, and reconfigure settings for
              the next academic year.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handlePrefillDemo = () => {
    setDrafts(getDemoSetupPresetEntries());
    setRotateFlags(makeAllRotateFlags(true));
    setUsedPresetFlag(true);
    setError('');
  };

  const handleFieldChange = (portalId: PortalId, field: 'username' | 'password', value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [portalId]: { ...prev[portalId], [field]: value },
    }));
  };

  const handleIntakeChange = (code: DepartmentCode, raw: string) => {
    const parsed = Math.max(0, Math.min(2000, Number(raw) || 0));
    setDepartmentIntakes((prev) => ({ ...prev, [code]: parsed }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!collegeName.trim() || !collegeCode.trim() || !activeSessionYear.trim()) {
      setError('College Name, College Code, and Active Session Year are required.');
      return;
    }

    for (const portal of ALL_PORTALS) {
      if (isReconfiguringForNextYear && !rotateFlags[portal.id]) {
        continue;
      }
      const entry = drafts[portal.id];
      if (!entry.username.trim() || entry.username.trim().length < 4) {
        setError(`Enter a valid username (min 4 characters) for the ${portal.id} portal.`);
        return;
      }
      if (!entry.password.trim() || entry.password.trim().length < 8) {
        setError(`Enter a secure password (min 8 characters) for the ${portal.id} portal.`);
        return;
      }
    }

    setIsHashing(true);
    try {
      const credentials = {} as Record<PortalId, PortalCredential>;
      const rotatedPortals: PortalId[] = [];

      await Promise.all(
        ALL_PORTALS.map(async (portal) => {
          if (isReconfiguringForNextYear && collegeConfig && !rotateFlags[portal.id]) {
            credentials[portal.id] = collegeConfig.credentials[portal.id];
            return;
          }
          rotatedPortals.push(portal.id);
          credentials[portal.id] = await createPortalCredential(
            portal.id,
            drafts[portal.id].username,
            drafts[portal.id].password
          );
        })
      );

      const normalizedIntakes = { ...DEFAULT_DEPARTMENT_INTAKES, ...departmentIntakes };

      if (isReconfiguringForNextYear && collegeConfig && onCompleteNextYearSetup) {
        onCompleteNextYearSetup(
          {
            ...collegeConfig,
            collegeName: collegeName.trim(),
            collegeCode: collegeCode.trim().toUpperCase(),
            city: city.trim(),
            activeSessionYear: activeSessionYear.trim(),
            departmentIntakes: normalizedIntakes,
            isSetupLocked: true,
            setupCompletedAt: new Date().toISOString(),
            usedDemoPreset: usedPresetFlag,
            credentials,
          },
          rotatedPortals
        );
        return;
      }

      onInitializeCollege(
        {
          collegeName: collegeName.trim(),
          collegeCode: collegeCode.trim().toUpperCase(),
          city: city.trim(),
          activeSessionYear: activeSessionYear.trim(),
          departmentIntakes: normalizedIntakes,
          sessionCycleNumber: 1,
          isSetupLocked: true,
          setupCompletedAt: new Date().toISOString(),
          usedDemoPreset: usedPresetFlag,
          credentials,
        },
        usedPresetFlag
      );
    } catch {
      setError('Failed to hash credentials. Ensure your browser supports Web Crypto API.');
    } finally {
      setIsHashing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Top Setup Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="font-mono text-xs font-semibold tracking-wider text-[#1E3A8A]">
              {isReconfiguringForNextYear
                ? `NEXT ACADEMIC YEAR SETUP · CYCLE #${collegeConfig?.sessionCycleNumber || 2}`
                : 'SINGLE-COLLEGE INITIALIZATION WIZARD'}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {isReconfiguringForNextYear
                ? `Configure Settings for Academic Session ${activeSessionYear}`
                : 'AcadMetrix B.Tech Admission Portal — Centralized Setup'}
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
              {isReconfiguringForNextYear
                ? 'Previous academic records are safely archived. Review or update your college profile, department sanctioned intakes, and any portal credentials for the new academic year before locking setup.'
                : 'Configure your college profile, branch seat intakes, and encrypted credentials for all 9 admin portals (ADMISSION, CSE, CSDS, CSBS, CE, MECH, EC, EEE, DASHBOARD).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isReconfiguringForNextYear && onReturnToWorkspace && (
              <button
                type="button"
                onClick={onReturnToWorkspace}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Skip Setup &amp; Open New Session
              </button>
            )}
            <button
              type="button"
              onClick={handlePrefillDemo}
              className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Pre-fill Demo Credentials</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Step 1: Single-College Profile */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="font-display text-sm font-bold text-slate-900">
              1. Single-College Profile &amp; Academic Session Year
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure institution details and the active academic admission year.
            </p>

            <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="setup-college-name"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  College Name *
                </label>
                <input
                  id="setup-college-name"
                  type="text"
                  required
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="setup-college-city"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  City / Location
                </label>
                <input
                  id="setup-college-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="setup-college-code"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  College Code *
                </label>
                <input
                  id="setup-college-code"
                  type="text"
                  required
                  value={collegeCode}
                  onChange={(e) => setCollegeCode(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs uppercase text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="setup-session-year"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Active Session Year *
                </label>
                <input
                  id="setup-session-year"
                  type="text"
                  required
                  value={activeSessionYear}
                  onChange={(e) => setActiveSessionYear(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
            </div>
          </section>

          {/* Step 2: Department Sanctioned Intake Seats */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="font-display text-sm font-bold text-slate-900">
              2. Department-Wise Sanctioned Intake Seats ({activeSessionYear})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Set approved intake capacity per branch for analytics &amp; occupancy tracking in this
              academic session.
            </p>
            <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {DEPARTMENTS.map((dept) => (
                <div key={dept.code} className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                  <label
                    htmlFor={`intake-${dept.code}`}
                    className="block font-mono text-xs font-bold text-[#1E3A8A]"
                  >
                    {dept.code}
                  </label>
                  <div className="mb-1.5 truncate text-[11px] text-slate-500">{dept.shortName}</div>
                  <input
                    id={`intake-${dept.code}`}
                    type="number"
                    min={0}
                    max={2000}
                    value={departmentIntakes[dept.code]}
                    onChange={(e) => handleIntakeChange(dept.code, e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Step 3: 9 Admin Portal Credentials */}
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#1E3A8A]" />
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    3. {isReconfiguringForNextYear ? 'Review or Rotate' : 'Initialize All'} 9 Admin
                    Portal Credentials (Salted PBKDF2-SHA256)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Min 4 characters for username, min 8 characters for password. Both are salted &amp;
                    hashed before saving.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isReconfiguringForNextYear && (
                  <>
                    <button
                      type="button"
                      onClick={() => setRotateFlags(makeAllRotateFlags(false))}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Keep All Existing
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateFlags(makeAllRotateFlags(true))}
                      className="flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] hover:bg-blue-100"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Rotate All 9</span>
                    </button>
                  </>
                )}
                {usedPresetFlag && (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    Demo Preset Active
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <th className="w-32 px-5 py-2.5 font-semibold">Portal</th>
                    <th className="px-4 py-2.5 font-semibold">Role Scope</th>
                    {isReconfiguringForNextYear && (
                      <th className="w-40 px-4 py-2.5 font-semibold">Credential Action</th>
                    )}
                    <th className="w-56 px-4 py-2.5 font-semibold">Admin Username</th>
                    <th className="w-56 px-4 py-2.5 font-semibold">Admin Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ALL_PORTALS.map((portal) => {
                    const isRotating = rotateFlags[portal.id];
                    const existingCred = collegeConfig?.credentials[portal.id];
                    return (
                      <tr key={portal.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-2 font-mono font-bold text-[#1E3A8A]">
                          {portal.label}
                        </td>
                        <td className="px-4 py-2 text-slate-600">{portal.roleDescription}</td>
                        {isReconfiguringForNextYear && (
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setRotateFlags((prev) => ({
                                  ...prev,
                                  [portal.id]: !prev[portal.id],
                                }))
                              }
                              className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                                isRotating
                                  ? 'border-blue-300 bg-blue-50 text-[#1E3A8A]'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {isRotating ? 'Setting New' : 'Keep Existing'}
                            </button>
                          </td>
                        )}
                        <td className="px-4 py-1.5">
                          {isReconfiguringForNextYear && !isRotating && existingCred ? (
                            <span className="font-mono text-slate-500">
                              Keep ({existingCred.usernameMask})
                            </span>
                          ) : (
                            <input
                              type="text"
                              required
                              autoComplete="off"
                              aria-label={`${portal.id} username`}
                              value={drafts[portal.id].username}
                              onChange={(e) =>
                                handleFieldChange(portal.id, 'username', e.target.value)
                              }
                              placeholder={`${portal.id.toLowerCase()}_admin`}
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                            />
                          )}
                        </td>
                        <td className="px-4 py-1.5">
                          {isReconfiguringForNextYear && !isRotating ? (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Lock className="h-3 w-3" />
                              Encrypted hash kept
                            </span>
                          ) : (
                            <input
                              type="password"
                              required
                              autoComplete="new-password"
                              aria-label={`${portal.id} password`}
                              value={drafts[portal.id].password}
                              onChange={(e) =>
                                handleFieldChange(portal.id, 'password', e.target.value)
                              }
                              placeholder="Min 8 characters"
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Footer Action */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-6 py-4">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Lock className="h-4 w-4 text-slate-400" />
              <span>
                {isReconfiguringForNextYear
                  ? `Saves settings for ${activeSessionYear} and locks setup for this admission cycle.`
                  : 'Once submitted, all 9 accounts are hashed with unique random salts and setup locks.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={isHashing}
              className="flex items-center gap-2 rounded-md bg-[#1E3A8A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {isHashing
                  ? 'Encrypting Credentials...'
                  : isReconfiguringForNextYear
                  ? `Save Settings & Start ${activeSessionYear} Admissions`
                  : 'Encrypt Credentials, Initialize & Lock Setup'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
