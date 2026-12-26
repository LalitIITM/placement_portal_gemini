import { toGoogleDriveEmbedUrl } from "../utils/validation";
import { useState } from "react";
import {
  Activity,
  Briefcase,
  Plus,
  ShieldCheck,
  Upload,
  UserCheck,
} from "lucide-react";
import type {
  AuditEntry,
  JobDriveItem,
  QuizDomainOption,
  RegistrationApprovalStatus,
  RegistrationRequestRecord,
  Role,
} from "../types/portal";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AdminGovernancePortal({ ctx }: { ctx: any }) {
  const {
    registrations,
    evaluations,
    applications,
    offers,
    handleRegistrationDecision,
    handleAdminDownloadRosterCsv,
    handleDownloadFullTrainingReportCsv,
    handleDownloadExaminerVivaReportCsv,
    handleDownloadRecruiterDrivesReportCsv,
    handleDownloadMasterAllDataCsv,
    trainingStages,
    trainingStagesByRoll,
    activitySubmissions,
    oneOnOneSlots,
    badges,
    setDriveDocPreview,
    auditLogs,
    jobs,
    adminDirectoryRoleFilter,
    setAdminDirectoryRoleFilter,
    adminDirectorySearch,
    setAdminDirectorySearch,
    adminNewFullName,
    setAdminNewFullName,
    adminNewEmail,
    setAdminNewEmail,
    adminNewPassword,
    setAdminNewPassword,
    adminNewRole,
    setAdminNewRole,
    adminNewOrgOrDept,
    setAdminNewOrgOrDept,
    adminNewStatus,
    setAdminNewStatus,
    adminCommandAlert,
    setAdminCommandAlert,
    editingRegId,
    setEditingRegId,
    editRegDraft,
    setEditRegDraft,
    editingJobId,
    setEditingJobId,
    editJobDraft,
    setEditJobDraft,
    handleAdminCreateUser,
    handleAdminStartEditUser,
    handleAdminSaveEditUser,
    handleAdminDeleteUser,
    handleAdminStartEditJob,
    handleAdminSaveEditJob,
    handleAdminDeleteJob,
    setActiveTab,
  } = ctx;

  const [inlinePreviewDoc, setInlinePreviewDoc] = useState<{
    title: string;
    url: string;
  } | null>(null);
  const toEmbedUrl = (rawUrl: string) => toGoogleDriveEmbedUrl(rawUrl);

  const [studentDossierModal, setStudentDossierModal] = useState<{
    loading: boolean;
    error: string | null;
    reg: RegistrationRequestRecord;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: any | null;
  } | null>(null);

  const handleOpenUserDossier = async (reg: RegistrationRequestRecord) => {
    setInlinePreviewDoc(null);
    if (reg.role !== "STUDENT") {
      setStudentDossierModal({
        loading: false,
        error: null,
        reg,
        data: { nonStudentRole: reg.role },
      });
      return;
    }
    setStudentDossierModal({ loading: true, error: null, reg, data: null });
    try {
      const apiBase = (
        (import.meta as unknown as { env?: Record<string, string> }).env
          ?.VITE_API_BASE_URL || "http://localhost:8000"
      ).replace(/\/$/, "");
      let token = "";
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const v = localStorage.getItem(k) || "";
        if (v.startsWith("eyJ")) {
          token = v;
          break;
        }
        if (v.includes("access_token")) {
          try {
            const parsed = JSON.parse(v);
            if (parsed?.access_token) {
              token = parsed.access_token;
              break;
            }
          } catch {
            // ignore non-JSON
          }
        }
      }
      const res = await fetch(
        `${apiBase}/api/v1/students/admin/${encodeURIComponent(reg.id)}/dossier?email=${encodeURIComponent(reg.email)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody.detail ||
            `Failed to load student dossier (HTTP ${res.status})`,
        );
      }
      const data = await res.json();
      setStudentDossierModal({ loading: false, error: null, reg, data });
    } catch (err) {
      setStudentDossierModal({
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not fetch student profile from backend",
        reg,
        data: null,
      });
    }
  };

  const studentRegs = registrations.filter(
    (r: RegistrationRequestRecord) => r.role === "STUDENT",
  );
  const recruiterRegs = registrations.filter(
    (r: RegistrationRequestRecord) => r.role === "RECRUITER",
  );
  const examinerRegs = registrations.filter(
    (r: RegistrationRequestRecord) => r.role === "EXAMINER",
  );
  const coordinatorRegs = registrations.filter(
    (r: RegistrationRequestRecord) => r.role === "PLACEMENT_COORDINATOR",
  );
  const vivaReadyCount = evaluations.filter(
    (e: { isPlacementReady?: boolean }) => e.isPlacementReady,
  ).length;

  const qDir = adminDirectorySearch.trim().toLowerCase();
  const filteredDirectory = registrations.filter(
    (r: RegistrationRequestRecord) => {
      if (
        adminDirectoryRoleFilter !== "ALL" &&
        r.role !== adminDirectoryRoleFilter
      )
        return false;
      if (!qDir) return true;

      return (
        r.fullName.toLowerCase().includes(qDir) ||
        r.email.toLowerCase().includes(qDir) ||
        r.id.toLowerCase().includes(qDir) ||
        r.orgOrDept.toLowerCase().includes(qDir)
      );
    },
  );

  return (
    <div className="space-y-6">
      {adminCommandAlert && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
            adminCommandAlert.type === "OK"
              ? "bg-success-bg border-[#bfe0cd] text-success"
              : "bg-danger-bg border-[#f2c4bf] text-danger"
          }`}
        >
          <span>{adminCommandAlert.text}</span>
          <button
            type="button"
            onClick={() => setAdminCommandAlert(null)}
            className="text-muted hover:text-ink ml-4 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* 1. Executive Telemetry Overview */}
      <div className="bg-white border border-line rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-maroon-700" />
              Placement Admin Executive Command Center
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Platform-wide governance, stakeholder CRUD, direct Examiner &amp;
              Coordinator execution, and master CSV exports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("TRAINING")}
              className="px-3 py-1.5 rounded-xl bg-maroon-50 hover:bg-maroon-50 border border-maroon-100 text-maroon-700 text-xs font-semibold transition"
            >
              Open Examiner &amp; Coordinator Desk →
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("RECRUITMENT")}
              className="px-3 py-1.5 rounded-xl bg-success-bg hover:bg-success-bg border border-[#bfe0cd] text-success text-xs font-semibold transition"
            >
              Manage Drives &amp; Shortlists →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Students</div>
            <div className="text-xl font-bold text-ink mt-0.5">
              {studentRegs.length}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Recruiters</div>
            <div className="text-xl font-bold text-success mt-0.5">
              {recruiterRegs.length}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Examiners</div>
            <div className="text-xl font-bold text-maroon-700 mt-0.5">
              {examinerRegs.length}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Coordinators</div>
            <div className="text-xl font-bold text-info mt-0.5">
              {coordinatorRegs.length}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Open Drives</div>
            <div className="text-xl font-bold text-warning mt-0.5">
              {jobs.length}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Applications</div>
            <div className="text-xl font-bold text-ink mt-0.5">
              {applications.length}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Viva Cleared</div>
            <div className="text-xl font-bold text-success mt-0.5">
              {vivaReadyCount}
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-3">
            <div className="text-[11px] text-muted">Offers Rolled</div>
            <div className="text-xl font-bold text-maroon-700 mt-0.5">
              {offers.length}
            </div>
          </div>
        </div>

        {/* Role-Segmented Master CSV Data Export Bar */}
        <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-ink-2 flex items-center gap-2">
            <Upload className="w-4 h-4 text-success" />
            Export Stakeholder Directories (Excel-Ready CSV):
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleAdminDownloadRosterCsv("STUDENT")}
              className="px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-[#efecea] border border-line-strong text-ink font-semibold transition"
            >
              Students ({studentRegs.length}) .csv
            </button>
            <button
              type="button"
              onClick={() => handleAdminDownloadRosterCsv("RECRUITER")}
              className="px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-[#efecea] border border-line-strong text-success font-semibold transition"
            >
              Recruiters ({recruiterRegs.length}) .csv
            </button>
            <button
              type="button"
              onClick={() => handleAdminDownloadRosterCsv("EXAMINER")}
              className="px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-[#efecea] border border-line-strong text-maroon-700 font-semibold transition"
            >
              Examiners ({examinerRegs.length}) .csv
            </button>
            <button
              type="button"
              onClick={() =>
                handleAdminDownloadRosterCsv("PLACEMENT_COORDINATOR")
              }
              className="px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-[#efecea] border border-line-strong text-info font-semibold transition"
            >
              Coordinators ({coordinatorRegs.length}) .csv
            </button>
            <button
              type="button"
              onClick={() => handleAdminDownloadRosterCsv("ALL")}
              className="px-3.5 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold transition"
            >
              Download Complete Master Roster ({registrations.length}) .csv
            </button>
            <button
              type="button"
              onClick={handleDownloadFullTrainingReportCsv}
              className="px-3.5 py-1.5 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold transition shadow-sm"
            >
              Student Training &amp; Readiness (.csv)
            </button>
            {handleDownloadExaminerVivaReportCsv && (
              <button
                type="button"
                onClick={handleDownloadExaminerVivaReportCsv}
                className="px-3.5 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold transition shadow-sm"
              >
                Examiner 1-on-1 Vivas &amp; Workload (.csv)
              </button>
            )}
            {handleDownloadRecruiterDrivesReportCsv && (
              <button
                type="button"
                onClick={handleDownloadRecruiterDrivesReportCsv}
                className="px-3.5 py-1.5 rounded-lg bg-info hover:bg-[#1d457f] text-white font-semibold transition shadow-sm"
              >
                Recruiters &amp; Drives (.csv)
              </button>
            )}
            {handleDownloadMasterAllDataCsv && (
              <button
                type="button"
                onClick={handleDownloadMasterAllDataCsv}
                className="px-4 py-1.5 rounded-lg bg-gold-400 hover:bg-[#f2cc00] text-ink font-extrabold transition shadow-md"
              >
                ⬇ Download ALL Platform Data (Master Workbook .csv)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Create New Stakeholder Account (Admin CRUD - Create) */}
      <div className="bg-white border border-line rounded-2xl p-6">
        <h3 className="text-sm font-bold text-ink mb-3 flex items-center gap-2">
          <Plus className="w-4 h-4 text-maroon-700" />
          Provision New Stakeholder Account (Create User)
        </h3>
        <form
          onSubmit={handleAdminCreateUser}
          className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs"
        >
          <input
            type="text"
            placeholder="Full Name (e.g., Dr. Kavita Rao)"
            value={adminNewFullName}
            onChange={(e) => setAdminNewFullName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-ink"
          />
          <input
            type="email"
            placeholder="Email (e.g., kavita@iitm.ac.in)"
            value={adminNewEmail}
            onChange={(e) => setAdminNewEmail(e.target.value)}
            className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-ink"
          />
          <input
            type="password"
            placeholder="Initial Password (min. 12 characters)"
            value={adminNewPassword}
            onChange={(e) => setAdminNewPassword(e.target.value)}
            minLength={12}
            maxLength={128}
            required
            autoComplete="new-password"
            className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs"
          />
          <select
            value={adminNewRole}
            onChange={(e) =>
              setAdminNewRole(e.target.value as Exclude<Role, "ADMIN">)
            }
            className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-ink"
          >
            <option value="STUDENT">STUDENT</option>
            <option value="RECRUITER">RECRUITER</option>
            <option value="EXAMINER">EXAMINER</option>
            <option value="PLACEMENT_COORDINATOR">PLACEMENT_COORDINATOR</option>
          </select>
          <input
            type="text"
            placeholder="Department / Organization / Track"
            value={adminNewOrgOrDept}
            onChange={(e) => setAdminNewOrgOrDept(e.target.value)}
            className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-ink"
          />
          <select
            value={adminNewStatus}
            onChange={(e) =>
              setAdminNewStatus(
                e.target.value as "APPROVED" | "PENDING" | "REJECTED",
              )
            }
            className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-ink"
          >
            <option value="APPROVED">APPROVED (Active)</option>
            <option value="PENDING">PENDING</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-maroon-700 hover:bg-maroon-800 text-white font-semibold transition"
          >
            + Create Account
          </button>
        </form>
      </div>

      {/* 3. Master Stakeholder Directory & Approval Gate (Read, Update, Approve/Reject, Delete) */}
      <div className="bg-white border border-line rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-maroon-700" />
            <div>
              <h2 className="font-semibold text-ink">
                Master Stakeholder Directory &amp; Approval Gate (Full CRUD)
              </h2>
              <p className="text-xs text-muted">
                Inspect profiles, approve/reject registrations, edit
                roles/departments inline, or remove accounts.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                "ALL",
                "STUDENT",
                "RECRUITER",
                "EXAMINER",
                "PLACEMENT_COORDINATOR",
              ] as const
            ).map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setAdminDirectoryRoleFilter(rf)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  adminDirectoryRoleFilter === rf
                    ? "bg-maroon-700 text-white"
                    : "bg-surface-2 border border-line text-muted hover:text-ink"
                }`}
              >
                {rf === "ALL" ? `ALL (${registrations.length})` : rf}
              </button>
            ))}
            <input
              type="text"
              value={adminDirectorySearch}
              onChange={(e) => setAdminDirectorySearch(e.target.value)}
              placeholder="Filter name, email, org..."
              className="px-3 py-1 rounded-lg bg-surface-2 border border-line text-ink w-48"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                <th className="py-2.5 pr-3">Reg ID</th>
                <th className="py-2.5 pr-3">Applicant</th>
                <th className="py-2.5 pr-3">Role</th>
                <th className="py-2.5 pr-3">Department / Organization</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Admin CRUD Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-xs">
              {filteredDirectory.map((reg: RegistrationRequestRecord) => {
                const isEditing = editingRegId === reg.id;
                return (
                  <tr key={reg.id} className="hover:bg-surface-2 align-top">
                    <td className="py-3 pr-3 font-mono text-muted">
                      {reg.id}
                    </td>
                    <td className="py-3 pr-3">
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={editRegDraft.fullName}
                            onChange={(e) =>
                              setEditRegDraft({
                                ...editRegDraft,
                                fullName: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                          />
                          <input
                            type="email"
                            value={editRegDraft.email}
                            onChange={(e) =>
                              setEditRegDraft({
                                ...editRegDraft,
                                email: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink-2"
                          />
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenUserDossier(reg)}
                            title="Click to view complete profile dossier"
                            className="text-left font-semibold text-maroon-700 hover:text-maroon-700 underline decoration-maroon-700 hover:decoration-maroon-700 underline-offset-2 transition cursor-pointer"
                          >
                            {reg.fullName}
                          </button>
                          <div className="text-[11px] text-muted">
                            {reg.email}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      {isEditing ? (
                        <select
                          value={editRegDraft.role}
                          onChange={(e) =>
                            setEditRegDraft({
                              ...editRegDraft,
                              role: e.target.value as Exclude<Role, "ADMIN">,
                            })
                          }
                          className="px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                        >
                          <option value="STUDENT">STUDENT</option>
                          <option value="RECRUITER">RECRUITER</option>
                          <option value="EXAMINER">EXAMINER</option>
                          <option value="PLACEMENT_COORDINATOR">
                            PLACEMENT_COORDINATOR
                          </option>
                        </select>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-maroon-50 border border-maroon-100 text-maroon-700 font-semibold text-[11px]">
                          {reg.role}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-ink-2">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editRegDraft.orgOrDept}
                          onChange={(e) =>
                            setEditRegDraft({
                              ...editRegDraft,
                              orgOrDept: e.target.value,
                            })
                          }
                          className="w-full px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                        />
                      ) : (
                        <div>
                          <div>{reg.orgOrDept}</div>
                          {reg.role === "STUDENT" &&
                            reg.studentProfileDetails && (
                              <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                                <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 font-semibold">
                                  {reg.studentProfileDetails.programLevel} (
                                  {reg.studentProfileDetails.degreeType.replace(
                                    "_",
                                    " ",
                                  )}
                                  )
                                </span>
                                <span className="px-2 py-0.5 rounded bg-info-bg text-info border border-[#c9daf3] font-semibold">
                                  Track:{" "}
                                  {reg.studentProfileDetails.applyingTrack}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-success-bg text-success border border-[#bfe0cd]">
                                  Diplomas:{" "}
                                  {reg.studentProfileDetails
                                    .hasDiplomaDataScience
                                    ? "DS ✓"
                                    : "DS ✗"}{" "}
                                  •{" "}
                                  {reg.studentProfileDetails
                                    .hasDiplomaProgramming
                                    ? "Prog ✓"
                                    : "Prog ✗"}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#efecea] text-ink">
                                  CGPA:{" "}
                                  {reg.studentProfileDetails.cgpa || "N/A"} •
                                  Backlogs:{" "}
                                  {reg.studentProfileDetails.activeBacklogs}
                                </span>
                              </div>
                            )}
                        </div>
                      )}
                      {!isEditing &&
                        reg.role === "EXAMINER" &&
                        reg.examinerProfileDetails && (
                          <div className="mt-2 p-2.5 rounded-xl bg-maroon-50 border border-maroon-100 text-xs space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 font-semibold">
                                {reg.examinerProfileDetails.organization} •{" "}
                                {reg.examinerProfileDetails.designation}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#efecea] text-ink">
                                {reg.examinerProfileDetails.yearsExperience} yrs
                                exp
                              </span>
                              <span className="px-2 py-0.5 rounded bg-success-bg text-success border border-[#bfe0cd]">
                                {reg.examinerProfileDetails.evaluationDomain}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <a
                                href={reg.examinerProfileDetails.linkedinUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                              >
                                Verify LinkedIn ↗
                              </a>
                              {reg.examinerProfileDetails.cvDriveUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDriveDocPreview({
                                      title: `${reg.fullName} — Examiner CV / ID`,
                                      subtitle: `${reg.examinerProfileDetails?.organization} • ${reg.examinerProfileDetails?.designation}`,
                                      url: reg.examinerProfileDetails!
                                        .cvDriveUrl!,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 text-[11px] font-semibold"
                                >
                                  Inline Preview CV / ID
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      {!isEditing &&
                        reg.role === "RECRUITER" &&
                        reg.recruiterProfileDetails && (
                          <div className="mt-2 p-2.5 rounded-xl bg-success-bg border border-[#bfe0cd] text-xs space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-success-bg text-success font-semibold">
                                {reg.recruiterProfileDetails.companyName} •{" "}
                                {reg.recruiterProfileDetails.designation}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-info-bg text-info border border-[#c9daf3]">
                                HQ:{" "}
                                {
                                  reg.recruiterProfileDetails
                                    .headquartersLocation
                                }{" "}
                                •{" "}
                                {reg.recruiterProfileDetails.compensationRange}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <a
                                href={reg.recruiterProfileDetails.linkedinUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                              >
                                Verify LinkedIn ↗
                              </a>
                              <a
                                href={
                                  reg.recruiterProfileDetails.companyWebsite
                                }
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                              >
                                Company Website ↗
                              </a>
                            </div>
                          </div>
                        )}
                    </td>
                    <td className="py-3 pr-3">
                      {isEditing ? (
                        <select
                          value={editRegDraft.status}
                          onChange={(e) =>
                            setEditRegDraft({
                              ...editRegDraft,
                              status: e.target
                                .value as RegistrationApprovalStatus,
                            })
                          }
                          className="px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                        >
                          <option value="APPROVED">APPROVED</option>
                          <option value="PENDING">PENDING</option>
                          <option value="REJECTED">REJECTED</option>
                        </select>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            reg.status === "APPROVED"
                              ? "bg-success-bg text-success border border-[#bfe0cd]"
                              : reg.status === "PENDING"
                                ? "bg-warning-bg text-warning border border-[#f1d9a8]"
                                : "bg-danger-bg text-danger border border-[#f2c4bf]"
                          }`}
                        >
                          {reg.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAdminSaveEditUser(reg.id)}
                              className="px-2.5 py-1 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold text-[11px]"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRegId(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink font-semibold text-[11px]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenUserDossier(reg)}
                              className="px-2.5 py-1 rounded-lg bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 font-semibold text-[11px] transition"
                            >
                              Full Profile
                            </button>
                            {reg.status !== "APPROVED" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRegistrationDecision(reg.id, "APPROVED")
                                }
                                className="px-2.5 py-1 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold text-[11px] transition"
                              >
                                Approve
                              </button>
                            )}
                            {reg.status !== "REJECTED" && (
                              <button
                                type="button"
                                disabled={reg.status === "APPROVED"}
                                title={
                                  reg.status === "APPROVED"
                                    ? "Approved accounts cannot be rejected. Use Edit or Delete instead."
                                    : "Reject registration request"
                                }
                                onClick={() =>
                                  handleRegistrationDecision(reg.id, "REJECTED")
                                }
                                className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition ${
                                  reg.status === "APPROVED"
                                    ? "bg-[#efecea] text-faint border border-line-strong cursor-not-allowed opacity-60"
                                    : "bg-gold-400 hover:bg-[#f2cc00] text-ink"
                                }`}
                              >
                                Reject
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAdminStartEditUser(reg)}
                              className="px-2.5 py-1 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink font-semibold text-[11px] transition"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdminDeleteUser(reg)}
                              className="px-2.5 py-1 rounded-lg bg-danger hover:bg-[#912018] text-ink font-semibold text-[11px] transition"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Master Job Drives Oversight & CRUD */}
      <div className="bg-white border border-line rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-success" />
              Master Recruitment Drives Registry (Edit / Remove Any Drive)
            </h3>
            <p className="text-xs text-muted">
              Modify compensation, minimum CGPA, target domain, or remove drives
              across all recruiters.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("RECRUITMENT")}
            className="px-3 py-1.5 rounded-xl bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold transition"
          >
            + Publish New Drive
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Company &amp; Role</th>
                <th className="py-2 pr-3">Domain &amp; Track</th>
                <th className="py-2 pr-3">Compensation</th>
                <th className="py-2 pr-3">Min CGPA</th>
                <th className="py-2 text-right">Drive CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-xs">
              {jobs.map((job: JobDriveItem) => {
                const isJobEditing = editingJobId === job.id;
                return (
                  <tr key={job.id} className="hover:bg-surface-2">
                    <td className="py-2.5 pr-3 font-mono text-maroon-700">
                      {job.jobCode}
                    </td>
                    <td className="py-2.5 pr-3">
                      {isJobEditing ? (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={editJobDraft.companyName}
                            onChange={(e) =>
                              setEditJobDraft({
                                ...editJobDraft,
                                companyName: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                          />
                          <input
                            type="text"
                            value={editJobDraft.title}
                            onChange={(e) =>
                              setEditJobDraft({
                                ...editJobDraft,
                                title: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink-2"
                          />
                        </div>
                      ) : (
                        <>
                          <div className="font-semibold text-ink">
                            {job.companyName}
                          </div>
                          <div className="text-[11px] text-muted">
                            {job.title}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {isJobEditing ? (
                        <div className="space-y-1">
                          <select
                            value={editJobDraft.domain}
                            onChange={(e) =>
                              setEditJobDraft({
                                ...editJobDraft,
                                domain: e.target.value as QuizDomainOption,
                              })
                            }
                            className="px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                          >
                            <option value="DATA_SCIENCE">DATA_SCIENCE</option>
                            <option value="SOFTWARE_DEVELOPMENT">
                              SOFTWARE_DEVELOPMENT
                            </option>
                          </select>
                          <select
                            value={editJobDraft.roleType}
                            onChange={(e) =>
                              setEditJobDraft({
                                ...editJobDraft,
                                roleType: e.target.value as
                                  | "INTERNSHIP"
                                  | "FULL_TIME",
                              })
                            }
                            className="px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                          >
                            <option value="INTERNSHIP">INTERNSHIP</option>
                            <option value="FULL_TIME">FULL_TIME</option>
                          </select>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          <span className="px-2 py-0.5 rounded bg-[#efecea] text-ink text-[11px]">
                            {job.domain}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 text-[11px]">
                            {job.roleType}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-success font-semibold">
                      {isJobEditing ? (
                        <input
                          type="text"
                          value={editJobDraft.compensation}
                          onChange={(e) =>
                            setEditJobDraft({
                              ...editJobDraft,
                              compensation: e.target.value,
                            })
                          }
                          className="w-32 px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                        />
                      ) : (
                        job.compensation
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-ink">
                      {isJobEditing ? (
                        <input
                          type="number"
                          step="0.1"
                          value={editJobDraft.minCgpa}
                          onChange={(e) =>
                            setEditJobDraft({
                              ...editJobDraft,
                              minCgpa: e.target.value,
                            })
                          }
                          className="w-20 px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink"
                        />
                      ) : (
                        job.minCgpa.toFixed(2)
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isJobEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAdminSaveEditJob(job.id)}
                              className="px-2.5 py-1 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold text-[11px]"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingJobId(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#efecea] text-ink font-semibold text-[11px]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAdminStartEditJob(job)}
                              className="px-2.5 py-1 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink font-semibold text-[11px]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdminDeleteJob(job)}
                              className="px-2.5 py-1 rounded-lg bg-danger hover:bg-[#912018] text-ink font-semibold text-[11px]"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Immutable Governance & Audit Ledger */}
      <div className="bg-white border border-line rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-ink flex items-center gap-2">
              <Activity className="w-5 h-5 text-maroon-700" />
              Immutable Governance &amp; Audit Trail
            </h2>
            <p className="text-xs text-muted">
              Append-only ledger capturing Registration, Assessments, Examiner
              Evaluations &amp; Recruitment Eligibility Decisions
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-maroon-50 border border-maroon-100 text-maroon-700 font-semibold">
            {auditLogs.length} Events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                <th className="py-2 pr-3">ID / Time</th>
                <th className="py-2 pr-3">Actor &amp; Role</th>
                <th className="py-2 pr-3">Action &amp; Details</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-xs">
              {auditLogs.map((log: AuditEntry) => (
                <tr key={log.id} className="hover:bg-surface-2">
                  <td className="py-2.5 pr-3 font-mono text-muted">
                    <div>{log.id}</div>
                    <div className="text-[11px] text-faint">
                      {log.timestamp}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-ink">
                      {log.actor}
                    </div>
                    <div className="text-[11px] text-maroon-700">
                      {log.role}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-ink">
                      {log.action}
                    </div>
                    <div className="text-[11px] text-muted">
                      {log.resource}
                    </div>
                  </td>
                  <td className="py-2.5 text-right">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        log.status === "BLOCKED"
                          ? "bg-danger-bg text-danger border border-[#f2c4bf]"
                          : "bg-success-bg text-success border border-[#bfe0cd]"
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Student Complete Dossier Modal (Scorecard, Profile, Skills & Resumes) */}
      {studentDossierModal && (
        <div className="fixed inset-0 z-50 bg-surface-2  flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-line-strong rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-lg">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-ink">
                    {studentDossierModal.reg.fullName}
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 border border-maroon-100 text-[11px] font-semibold">
                    {studentDossierModal.reg.role} DOSSIER
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      studentDossierModal.reg.status === "APPROVED"
                        ? "bg-success-bg text-success border border-[#bfe0cd]"
                        : "bg-warning-bg text-warning border border-[#f1d9a8]"
                    }`}
                  >
                    {studentDossierModal.reg.status}
                  </span>
                </div>
                <p className="text-xs text-muted mt-1">
                  {studentDossierModal.reg.email} • ID:{" "}
                  {studentDossierModal.reg.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudentDossierModal(null)}
                className="px-3 py-1.5 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink text-xs font-semibold"
              >
                Close ✕
              </button>
            </div>

            {studentDossierModal.loading && (
              <div className="py-10 text-center text-xs text-ink-2">
                Loading student academic scorecard, profile, and resumes...
              </div>
            )}

            {studentDossierModal.error && (
              <div className="p-3.5 rounded-xl bg-danger-bg border border-[#f2c4bf] text-xs text-danger">
                {studentDossierModal.error}
              </div>
            )}

            {studentDossierModal.data &&
              studentDossierModal.reg.role !== "STUDENT" &&
              (() => {
                const r = studentDossierModal.reg;
                const rec = r.recruiterProfileDetails;
                const exa = r.examinerProfileDetails;
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const postedDrives = jobs.filter(
                  (j: any) =>
                    j.recruiterEmail?.toLowerCase() === r.email.toLowerCase(),
                );
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const conductedEvals = evaluations.filter(
                  (ev: any) =>
                    ev.examinerEmail?.toLowerCase() === r.email.toLowerCase() ||
                    ev.examinerName === r.fullName,
                );

                return (
                  <div className="space-y-4 text-xs">
                    <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
                      <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                        1. Account &amp; Institutional Overview
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">Role</div>
                          <div className="text-sm font-bold text-maroon-700 mt-0.5">
                            {r.role}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Department / Qualification &amp; Track
                          </div>
                          <div className="text-xs font-semibold text-ink mt-0.5">
                            {r.orgOrDept || "—"}
                          </div>
                          {r.role === "STUDENT" && r.studentProfileDetails && (
                            <div className="mt-1 text-[10px] text-maroon-700">
                              Level: {r.studentProfileDetails.programLevel} •
                              Track: {r.studentProfileDetails.applyingTrack} •
                              Diplomas:{" "}
                              {r.studentProfileDetails.hasDiplomaDataScience
                                ? "DS ✓"
                                : "DS ✗"}
                              ,{" "}
                              {r.studentProfileDetails.hasDiplomaProgramming
                                ? "Prog ✓"
                                : "Prog ✗"}{" "}
                              • CGPA: {r.studentProfileDetails.cgpa || "N/A"}
                            </div>
                          )}
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Submitted / Registered
                          </div>
                          <div className="text-xs font-semibold text-ink mt-0.5">
                            {r.submittedAt || "Active"}
                          </div>
                        </div>
                      </div>
                    </div>

                    {r.role === "RECRUITER" && (
                      <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
                        <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                          2. Corporate Recruiter Full Profile &amp; Drives (
                          {postedDrives.length})
                        </h4>
                        {rec ? (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                              <div>
                                <span className="text-muted">
                                  Company Name:
                                </span>{" "}
                                <span className="text-ink font-semibold">
                                  {rec.companyName}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Company Type &amp; Size:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.companyType} • {rec.companySize}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Recruiter Designation:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.designation}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Mobile Number:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.mobileNumber || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Headquarters:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.headquartersLocation}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Hiring Locations:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.hiringLocations || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Work Mode &amp; Hiring Mode:
                                </span>{" "}
                                <span className="text-info font-semibold">
                                  {rec.workMode} • {rec.hiringMode}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Compensation Range:
                                </span>{" "}
                                <span className="text-success font-semibold">
                                  {rec.compensationRange}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Target Roles:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.targetRoles || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Expected Headcount:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.expectedHeadcount || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Founded Year:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.foundedYear || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  CIN / GST Number:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.cinOrGstNumber || "—"}
                                </span>
                              </div>
                            </div>
                            {rec.companyOverview && (
                              <div className="p-2.5 rounded-lg bg-white border border-line text-[11px] text-ink-2">
                                <span className="text-muted font-semibold">
                                  Company Overview:{" "}
                                </span>
                                {rec.companyOverview}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-2 pt-1">
                              {rec.linkedinUrl && (
                                <a
                                  href={rec.linkedinUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                                >
                                  Recruiter LinkedIn ↗
                                </a>
                              )}
                              {rec.companyLinkedinUrl && (
                                <a
                                  href={rec.companyLinkedinUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 text-[11px] font-semibold"
                                >
                                  Company LinkedIn ↗
                                </a>
                              )}
                              {rec.companyWebsite && (
                                <a
                                  href={rec.companyWebsite}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                                >
                                  Company Website ↗
                                </a>
                              )}
                            </div>
                            {postedDrives.length > 0 && (
                              <div className="pt-2 border-t border-line space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                                  Posted Job Drives
                                </div>
                                {postedDrives.map((j: any) => (
                                  <div
                                    key={j.id}
                                    className="p-2 rounded-lg bg-white border border-line flex items-center justify-between text-[11px]"
                                  >
                                    <span className="text-ink font-semibold">
                                      {j.title} ({j.roleType})
                                    </span>
                                    <span className="text-success">
                                      {j.ctcOrStipend}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="text-muted">
                            No extended corporate metadata attached yet.
                          </div>
                        )}
                      </div>
                    )}

                    {r.role === "EXAMINER" && (
                      <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
                        <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                          2. Examiner Full Profile &amp; Evaluations (
                          {conductedEvals.length})
                        </h4>
                        {exa ? (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                              <div>
                                <span className="text-muted">
                                  Category:
                                </span>{" "}
                                <span className="text-maroon-700 font-semibold">
                                  {exa.category}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Mobile Number:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.mobileNumber || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Organization:
                                </span>{" "}
                                <span className="text-ink font-semibold">
                                  {exa.organization}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Designation:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.designation}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Experience:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.yearsExperience} years
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Evaluation Domain:
                                </span>{" "}
                                <span className="text-success font-semibold">
                                  {exa.evaluationDomain}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Weekly Viva Capacity:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.weeklyVivaCapacity} slots / week
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Preferred Time Window:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.preferredTimeWindow || "—"}
                                </span>
                              </div>
                              <div className="sm:col-span-2">
                                <span className="text-muted">
                                  Specializations:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.specializations || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Conflict of Interest Policy:
                                </span>{" "}
                                <span className="text-success">
                                  {exa.coiAccepted ? "Accepted ✓" : "Pending"}
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              {exa.linkedinUrl && (
                                <a
                                  href={exa.linkedinUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                                >
                                  Verify LinkedIn ↗
                                </a>
                              )}
                              {exa.portfolioOrScholarUrl && (
                                <a
                                  href={exa.portfolioOrScholarUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                                >
                                  Portfolio / Scholar ↗
                                </a>
                              )}
                              {exa.cvDriveUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDriveDocPreview({
                                      title: `${r.fullName} — Examiner CV / Credentials`,
                                      subtitle: `${exa.organization} • ${exa.designation}`,
                                      url: exa.cvDriveUrl!,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-[11px] font-semibold"
                                >
                                  Preview Examiner CV / ID
                                </button>
                              )}
                            </div>
                            {conductedEvals.length > 0 && (
                              <div className="pt-2 border-t border-line space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                                  1-on-1 Viva Evaluations Conducted
                                </div>
                                {conductedEvals.map((ev: any, i: number) => (
                                  <div
                                    key={i}
                                    className="p-2 rounded-lg bg-white border border-line flex items-center justify-between text-[11px]"
                                  >
                                    <span className="text-ink font-semibold">
                                      {ev.studentName} ({ev.studentRoll})
                                    </span>
                                    <span
                                      className={
                                        ev.verdict === "PASS" ||
                                        ev.verdict === "HIRE"
                                          ? "text-success font-semibold"
                                          : "text-warning"
                                      }
                                    >
                                      {ev.verdict} • Score:{" "}
                                      {ev.totalScore ?? ev.score ?? "—"}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="text-muted">
                            No extended examiner credentials attached yet.
                          </div>
                        )}
                      </div>
                    )}

                    {r.role === "PLACEMENT_COORDINATOR" && (
                      <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
                        <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                          2. Training Coordinator Full Profile &amp; Governance
                          Scope
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                          <div>
                            <span className="text-muted">Full Name:</span>{" "}
                            <span className="text-ink font-semibold">
                              {r.fullName}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Official Email:
                            </span>{" "}
                            <span className="text-ink">{r.email}</span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Department / Unit:
                            </span>{" "}
                            <span className="text-ink">
                              {r.orgOrDept || "IITM BS Placement Training Cell"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Approval Status:
                            </span>{" "}
                            <span className="text-success font-semibold">
                              {r.status}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">Reviewed By:</span>{" "}
                            <span className="text-ink">
                              {r.reviewedBy || "placement.admin@iitm.ac.in"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Registration ID:
                            </span>{" "}
                            <span className="text-ink font-mono">
                              {r.id}
                            </span>
                          </div>
                        </div>
                        <p className="text-ink-2 text-[11px] pt-1">
                          Authorized to publish Level 1–3 stage scores via CSV,
                          schedule 1-on-1 examiner viva slots, verify student
                          activity point Google Drive evidence, and certify
                          placement readiness across IITM BS tracks.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}

            {studentDossierModal.data &&
              studentDossierModal.reg.role === "STUDENT" &&
              (() => {
                const d = studentDossierModal.data;
                const p = d.profile || {};
                const matchedEvals = evaluations.filter(
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (ev: any) =>
                    ev.studentEmail?.toLowerCase() === d.email?.toLowerCase() ||
                    ev.studentId === d.student_id,
                );
                return (
                  <div className="space-y-5 text-xs">
                    {/* Academic Scorecard Summary */}
                    <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                          1. Academic Scorecard &amp; Standing
                        </h4>
                        {p.marksheet_drive_url || p.marksheet_file_name ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {p.marksheet_drive_url && (
                              <a
                                href={p.marksheet_drive_url}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] font-semibold text-[11px]"
                              >
                                Open Scorecard Drive Link ↗
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const targetUrl =
                                  p.marksheet_drive_url ||
                                  `https://drive.iitm.ac.in/scorecards/${encodeURIComponent(p.marksheet_file_name)}`;
                                setInlinePreviewDoc(
                                  inlinePreviewDoc?.url === targetUrl
                                    ? null
                                    : {
                                        title: `${d.full_name} — Official BS Scorecard`,
                                        url: targetUrl,
                                      },
                                );
                              }}
                              className="px-3 py-1 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] font-semibold text-[11px]"
                            >
                              {inlinePreviewDoc?.title ===
                              `${d.full_name} — Official BS Scorecard`
                                ? "Hide Inline Preview"
                                : "Inline Preview Scorecard"}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-warning">
                            No BS Scorecard Drive link saved yet
                          </span>
                        )}
                      </div>
                      {p.marksheet_drive_url && (
                        <div className="px-3 py-2 rounded-lg bg-white border border-line flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-muted shrink-0">
                            Scorecard Drive URL:
                          </span>
                          <a
                            href={p.marksheet_drive_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-info hover:text-info underline truncate font-mono"
                          >
                            {p.marksheet_drive_url}
                          </a>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">CGPA</div>
                          <div className="text-base font-bold text-success mt-0.5">
                            {d.cgpa} / 10.0
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Roll Number
                          </div>
                          <div className="text-sm font-semibold text-ink mt-0.5 font-mono">
                            {d.roll_number}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Program &amp; Level
                          </div>
                          <div className="text-xs font-semibold text-maroon-700 mt-0.5">
                            {d.program} • {d.current_level}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Standing / Backlogs
                          </div>
                          <div className="text-xs font-semibold text-ink mt-0.5">
                            {d.academic_standing} ({d.active_backlogs} backlogs)
                          </div>
                        </div>
                      </div>

                      {matchedEvals.length > 0 && (
                        <div className="pt-2 border-t border-line">
                          <div className="text-[11px] font-semibold text-maroon-700 mb-1.5">
                            Examiner Assessment &amp; Viva Scorecards (
                            {matchedEvals.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                            {matchedEvals.map((ev: any, idx: number) => (
                              <div
                                key={ev.id || idx}
                                className="p-2.5 rounded-lg bg-white border border-line flex items-center justify-between"
                              >
                                <div>
                                  <div className="font-semibold text-ink">
                                    {ev.domain || "Technical Assessment"}
                                  </div>
                                  <div className="text-[10px] text-muted">
                                    Examiner: {ev.examinerName || "Panel"}
                                  </div>
                                </div>
                                <span className="px-2 py-0.5 rounded bg-success-bg text-success font-bold">
                                  {ev.score ?? ev.vivaScore ?? "Cleared"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Uploaded Resumes */}
                    <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-2.5">
                      <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                        2. Uploaded Resumes ({(d.resumes || []).length} Active)
                      </h4>
                      {(d.resumes || []).length === 0 ? (
                        <div className="text-muted text-xs">
                          Student has not uploaded any resumes yet.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                          {d.resumes.map((r: any) => (
                            <div
                              key={r.id}
                              className="p-3 rounded-lg bg-white border border-line flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-semibold text-ink flex items-center gap-2">
                                  <span>{r.label}</span>
                                  {r.is_default && (
                                    <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 text-[10px] font-semibold">
                                      DEFAULT RESUME
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-muted mt-0.5">
                                  File: {r.file_name} •{" "}
                                  {r.file_size_label ||
                                    `${Math.max(1, Math.round((r.file_size_bytes || 0) / 1024))} KB`}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {r.drive_url && (
                                  <a
                                    href={r.drive_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-2.5 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] font-semibold text-[11px]"
                                  >
                                    Open Drive Link ↗
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const targetUrl =
                                      r.drive_url ||
                                      `https://drive.iitm.ac.in/resumes/${encodeURIComponent(r.file_name)}`;
                                    setInlinePreviewDoc(
                                      inlinePreviewDoc?.url === targetUrl
                                        ? null
                                        : {
                                            title: `${d.full_name} — ${r.label}`,
                                            url: targetUrl,
                                          },
                                    );
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold text-[11px]"
                                >
                                  {inlinePreviewDoc?.title ===
                                  `${d.full_name} — ${r.label}`
                                    ? "Hide Inline Preview"
                                    : "Inline Preview"}
                                </button>
                              </div>
                              {r.drive_url && (
                                <div className="w-full pt-1.5 mt-1 border-t border-line flex items-center gap-2 text-[11px]">
                                  <span className="text-muted shrink-0">
                                    Drive URL:
                                  </span>
                                  <a
                                    href={r.drive_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-info hover:text-info underline truncate font-mono"
                                  >
                                    {r.drive_url}
                                  </a>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {inlinePreviewDoc && (
                        <div className="mt-3 rounded-xl border border-maroon-100 bg-white overflow-hidden">
                          <div className="px-3.5 py-2 bg-maroon-50 border-b border-maroon-100 flex items-center justify-between gap-2">
                            <span className="font-semibold text-maroon-700 text-[11px] truncate">
                              Inline Document Viewer: {inlinePreviewDoc.title}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <a
                                href={inlinePreviewDoc.url}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2 py-0.5 rounded bg-info-bg text-info text-[10px] font-semibold"
                              >
                                Pop Out ↗
                              </a>
                              <button
                                type="button"
                                onClick={() => setInlinePreviewDoc(null)}
                                className="px-2 py-0.5 rounded bg-[#efecea] text-ink-2 text-[10px] font-semibold"
                              >
                                Close Viewer ✕
                              </button>
                            </div>
                          </div>
                          <iframe
                            src={toEmbedUrl(inlinePreviewDoc.url)}
                            title={inlinePreviewDoc.title}
                            className="w-full h-[460px] bg-white"
                            allow="autoplay"
                          />
                        </div>
                      )}
                    </div>

                    {/* Personal, Professional & Links */}
                    <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
                      <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                        3. Personal Details, Skills &amp; Portfolio Links
                      </h4>
                      {p.headline && (
                        <div className="text-ink font-semibold">
                          {p.headline}
                        </div>
                      )}
                      {p.bio && (
                        <p className="text-muted leading-relaxed">
                          {p.bio}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                        <div>
                          <span className="text-muted">
                            Personal Email:
                          </span>{" "}
                          <span className="text-ink">
                            {p.personal_email || "—"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">Mobile:</span>{" "}
                          <span className="text-ink">
                            {p.phone || "—"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">Location:</span>{" "}
                          <span className="text-ink">
                            {[p.city, p.state].filter(Boolean).join(", ") ||
                              "—"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">Category:</span>{" "}
                          <span className="text-ink">
                            {p.category || "GENERAL"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">Degree Type:</span>{" "}
                          <span className="text-ink">
                            {d.degree_type}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">
                            Preferred Roles:
                          </span>{" "}
                          <span className="text-ink">
                            {p.preferred_roles || "—"}
                          </span>
                        </div>
                      </div>

                      {p.is_working_professional && (
                        <div className="p-2.5 rounded-lg bg-warning-bg border border-[#f1d9a8] text-[11px] text-warning">
                          Working Professional: {p.present_company} (
                          {p.work_domain}) • {p.years_of_experience} yrs •{" "}
                          {p.work_location} • Current CTC: ₹{p.current_ctc_lpa}{" "}
                          LPA
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        {p.github_url && (
                          <a
                            href={p.github_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-[#efecea] hover:bg-line-strong text-ink text-[11px] font-semibold"
                          >
                            GitHub ↗
                          </a>
                        )}
                        {p.linkedin_url && (
                          <a
                            href={p.linkedin_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                          >
                            LinkedIn ↗
                          </a>
                        )}
                        {p.kaggle_url && (
                          <a
                            href={p.kaggle_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                          >
                            Kaggle ↗
                          </a>
                        )}
                        {p.portfolio_url && (
                          <a
                            href={p.portfolio_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                          >
                            Portfolio ↗
                          </a>
                        )}
                      </div>

                      {(d.skills || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                          {d.skills.map((s: any) => (
                            <span
                              key={s.id}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] border ${
                                s.is_verified
                                  ? "bg-success-bg border-[#bfe0cd] text-success"
                                  : "bg-white border-line-strong text-ink-2"
                              }`}
                            >
                              {s.skill_name} ({s.proficiency})
                              {s.is_verified ? " ✓" : ""}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

{/* 4. Student Projects */}
<div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
  <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
    4. Projects ({(d.projects || []).length})
  </h4>

  {(d.projects || []).length === 0 ? (
    <p className="text-xs text-muted">
      No projects have been added by this student.
    </p>
  ) : (
    <div className="space-y-2">
      {d.projects.map((project: any) => (
        <div
          key={project.id}
          className="p-3 rounded-lg bg-white border border-line space-y-1.5"
        >
          <h5 className="text-sm font-semibold text-ink">
            {project.title}
          </h5>

          {project.description && (
            <p className="text-xs text-ink-2 whitespace-pre-wrap">
              {project.description}
            </p>
          )}

          {project.tech_stack && (
            <p className="text-[11px] text-maroon-700">
              Technologies: {project.tech_stack}
            </p>
          )}

          <div className="flex flex-wrap gap-3 text-[11px]">
            {project.repo_url && (
              <a
                href={project.repo_url}
                target="_blank"
                rel="noreferrer"
                className="text-info hover:underline"
              >
                Repository ↗
              </a>
            )}
            {project.live_url && (
              <a
                href={project.live_url}
                target="_blank"
                rel="noreferrer"
                className="text-success hover:underline"
              >
                Live Project ↗
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  )}
</div>

{/* 5. Student Work Experience */}
<div className="bg-surface-2 border border-line rounded-xl p-4 space-y-3">
  <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
    5. Work Experience ({(d.experiences || []).length})
  </h4>

  {(d.experiences || []).length === 0 ? (
    <p className="text-xs text-muted">
      No work experience has been added by this student.
    </p>
  ) : (
    <div className="space-y-2">
      {d.experiences.map((experience: any) => (
        <div
          key={experience.id}
          className="p-3 rounded-lg bg-white border border-line space-y-1.5"
        >
          <h5 className="text-sm font-semibold text-ink">
            {experience.role_title}
          </h5>

          <p className="text-xs text-success">
            {experience.organization}
          </p>

          <p className="text-[11px] text-muted">
            {experience.experience_type}
            {" • "}
            {experience.start_date || "Start date unavailable"}
            {" – "}
            {experience.is_current
              ? "Present"
              : experience.end_date || "End date unavailable"}
          </p>

          {experience.description && (
            <p className="text-xs text-ink-2 whitespace-pre-wrap">
              {experience.description}
            </p>
          )}
        </div>
      ))}
    </div>
  )}
</div>

                    {/* 4. 1-on-1 Viva & Examiner Evaluation Outcomes */}
                    {(() => {
                      const rollPrefix = (d.email || "")
                        .split("@")[0]
                        .toLowerCase();
                      const nameLower = (d.full_name || "").toLowerCase();
                      const studentEvals = (evaluations || []).filter(
                        (ev: any) => {
                          const target = String(
                            ev.studentRoll || "",
                          ).toLowerCase();
                          return (
                            (rollPrefix && target.includes(rollPrefix)) ||
                            (nameLower && target.includes(nameLower)) ||
                            (d.email && target.includes(d.email.toLowerCase()))
                          );
                        },
                      );
                      return (
                        <div className="bg-surface-2 border border-line rounded-xl p-4 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <h4 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                              6. 1-on-1 Viva &amp; Examiner Evaluation Outcomes
                              ({studentEvals.length})
                            </h4>
                            <span className="text-[11px] text-maroon-700">
                              Stage 3 Vetting Record
                            </span>
                          </div>
                          {studentEvals.length === 0 ? (
                            <div className="text-xs text-muted">
                              No 1-on-1 Examiner Viva evaluations recorded for
                              this candidate yet.
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {studentEvals.map((ev: any) => (
                                <div
                                  key={ev.id}
                                  className="p-3 rounded-lg bg-white border border-line space-y-2 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                          ev.isPlacementReady
                                            ? "bg-success-bg text-success"
                                            : "bg-warning-bg text-warning"
                                        }`}
                                      >
                                        {ev.isPlacementReady
                                          ? "PLACEMENT READY"
                                          : "NOT READY"}
                                      </span>
                                      {ev.performingExceptionallyGood && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-maroon-50 text-maroon-700 font-semibold">
                                          EXCEPTIONALLY GOOD
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-muted">
                                      {ev.evaluatedAt}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                                    <div className="p-2 rounded bg-surface-2 border border-line">
                                      <span className="text-muted block">
                                        Programming
                                      </span>
                                      <span className="font-bold text-ink">
                                        {ev.programmingRating} / 5
                                      </span>
                                    </div>
                                    <div className="p-2 rounded bg-surface-2 border border-line">
                                      <span className="text-muted block">
                                        Data Science
                                      </span>
                                      <span className="font-bold text-ink">
                                        {ev.dataScienceRating} / 5
                                      </span>
                                    </div>
                                    <div className="p-2 rounded bg-surface-2 border border-line">
                                      <span className="text-muted block">
                                        Communication
                                      </span>
                                      <span className="font-bold text-ink">
                                        {ev.communicationRating} / 5
                                      </span>
                                    </div>
                                  </div>
                                  <div className="text-[11px]">
                                    <span className="text-muted">
                                      Observed Skillsets:{" "}
                                    </span>
                                    <span className="text-ink">
                                      {(ev.skillsets || []).join(", ")}
                                    </span>
                                  </div>
                                  {ev.notes && (
                                    <div className="text-[11px] text-ink-2">
                                      <span className="text-muted">
                                        Examiner Remarks:{" "}
                                      </span>
                                      {ev.notes}
                                    </div>
                                  )}
                                  {ev.examinerEmail && (
                                    <div className="text-[10px] text-faint font-mono">
                                      Examiner: {ev.examinerEmail}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}
          </div>
        </div>
      )}

      {/* Consolidated Student Training & Readiness Matrix (L1-L3 + IIC Points + Badges + Viva) */}
      <div className="bg-white border border-line rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">
              Student Training &amp; Readiness Matrix (L1–L3, IIC Activity
              Points &amp; Viva)
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Real-time per-student progression across Level 1 Soft Skills
              (80%), Level 2 Focus Finder (60%), Level 3 Hire Tracking, IIC
              Activity Points, and Examiner Viva Sign-off.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadFullTrainingReportCsv}
            className="px-3.5 py-2 rounded-xl bg-success hover:bg-[#17643f] text-white text-xs font-semibold shadow-sm"
          >
            Export Full Training Matrix (.csv)
          </button>
        </div>

        {(() => {
          const studentRows = (registrations || []).filter(
            (r: any) => r.role === "STUDENT",
          );
          if (studentRows.length === 0) {
            return (
              <div className="p-4 rounded-xl bg-surface-2 border border-line text-xs text-muted">
                No registered student records found.
              </div>
            );
          }
          return (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-muted border-b border-line">
                  <tr>
                    <th className="py-2.5 px-3">Student &amp; Roll</th>
                    <th className="py-2.5 px-3">Level 1 (80% Cutoff)</th>
                    <th className="py-2.5 px-3">Level 2 (60% Cutoff)</th>
                    <th className="py-2.5 px-3">Level 3 (Test / AI Mock)</th>
                    <th className="py-2.5 px-3">IIC Activity Pts</th>
                    <th className="py-2.5 px-3">Quiz Badges</th>
                    <th className="py-2.5 px-3">1-on-1 Viva Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-surface-2">
                  {studentRows.map((st: any) => {
                    const roll = String(st.email || "")
                      .split("@")[0]
                      .trim()
                      .toUpperCase();
                    const stages =
                      (trainingStagesByRoll && trainingStagesByRoll[roll]) ||
                      trainingStages ||
                      [];
                    const l1 = stages.filter((s: any) => s.level === 1);
                    const l2 = stages.filter((s: any) => s.level === 2);
                    const l1Obt = l1.reduce(
                      (acc: number, s: any) => acc + (s.obtainedMarks || 0),
                      0,
                    );
                    const l1Max =
                      l1.reduce(
                        (acc: number, s: any) => acc + (s.maxMarks || 0),
                        0,
                      ) || 120;
                    const l2Obt = l2.reduce(
                      (acc: number, s: any) => acc + (s.obtainedMarks || 0),
                      0,
                    );
                    const l2Max =
                      l2.reduce(
                        (acc: number, s: any) => acc + (s.maxMarks || 0),
                        0,
                      ) || 80;
                    const l3s1 = stages.find((s: any) => s.id === "L3-S1");
                    const l3s2 = stages.find((s: any) => s.id === "L3-S2");
                    const subs = (activitySubmissions || []).filter(
                      (sub: any) =>
                        String(sub.studentEmail || "")
                          .split("@")[0]
                          .trim()
                          .toUpperCase() === roll,
                    );
                    const approvedPts = subs
                      .filter((s: any) => s.reviewStatus === "APPROVED")
                      .reduce(
                        (acc: number, s: any) => acc + (s.pointsAwarded || 5),
                        0,
                      );
                    const pendingCnt = subs.filter(
                      (s: any) => s.reviewStatus === "PENDING_COORDINATOR",
                    ).length;
                    const stBadges = (badges || []).filter(
                      (b: any) =>
                        !b.studentRoll ||
                        String(b.studentRoll).trim().toUpperCase() === roll,
                    );
                    const ev = (evaluations || []).find(
                      (e: any) =>
                        String(e.studentRoll || "")
                          .trim()
                          .toUpperCase() === roll,
                    );
                    const slot = (oneOnOneSlots || []).find(
                      (sl: any) =>
                        String(sl.studentEmail || "")
                          .split("@")[0]
                          .trim()
                          .toUpperCase() === roll,
                    );

                    return (
                      <tr key={st.id} className="hover:bg-white">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-ink">
                            {st.fullName}
                          </div>
                          <div className="font-mono text-[11px] text-maroon-700">
                            {roll}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`font-semibold ${l1Obt >= Math.round(l1Max * 0.8) ? "text-success" : "text-warning"}`}
                          >
                            {l1Obt}/{l1Max}
                          </span>
                          <span className="block text-[10px] text-muted">
                            {l1Obt >= Math.round(l1Max * 0.8)
                              ? "PASSED"
                              : "In Progress"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`font-semibold ${l2Obt >= Math.round(l2Max * 0.6) ? "text-success" : "text-warning"}`}
                          >
                            {l2Obt}/{l2Max}
                          </span>
                          <span className="block text-[10px] text-muted">
                            {l2Obt >= Math.round(l2Max * 0.6)
                              ? "PASSED"
                              : "In Progress"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-ink">
                          <div>
                            Test:{" "}
                            {l3s1
                              ? `${l3s1.obtainedMarks}/${l3s1.maxMarks}`
                              : "0/25"}
                          </div>
                          <div className="text-muted">
                            Mock: {l3s2?.statusText || "Pending"}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-success">
                            {approvedPts} pts
                          </span>
                          {pendingCnt > 0 && (
                            <span className="block text-[10px] text-warning">
                              {pendingCnt} pending review
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-ink">
                          {stBadges.length} badge(s)
                        </td>
                        <td className="py-2.5 px-3">
                          {ev ? (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                ev.isPlacementReady
                                  ? "bg-success-bg text-success"
                                  : "bg-warning-bg text-warning"
                              }`}
                            >
                              {ev.isPlacementReady
                                ? "PLACEMENT READY"
                                : "REMEDIAL"}
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted">
                              {slot
                                ? `Scheduled (${slot.date})`
                                : "Pending Viva"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
