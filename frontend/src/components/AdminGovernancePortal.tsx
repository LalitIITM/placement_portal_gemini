import { toGoogleDriveEmbedUrl } from "../utils/validation";
import { useState } from "react";
import {
  Lock,
  AlertTriangle,
  Search,
  UserPlus,
  X,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  IndianRupee,
  LifeBuoy,
  Users,
  UserCheck,
} from "lucide-react";
import type {
  AuditEntry,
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
    handleAdminCreateUser,
    handleAdminStartEditUser,
    handleAdminSaveEditUser,
    handleAdminDeleteUser,
    setActiveTab,
    helpdeskTickets,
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

  const [exportKey, setExportKey] = useState("roster-all");
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState("ALL");
  const [auditLimit, setAuditLimit] = useState(25);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const rollOf = (email: string) => String(email || "").split("@")[0].trim().toUpperCase();
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const trainingRows = (studentRegs as RegistrationRequestRecord[]).map((st) => {
    const roll = rollOf(st.email);
    const stages: any[] = (trainingStagesByRoll && trainingStagesByRoll[roll]) || trainingStages || [];
    const sum = (list: any[], key: string) => list.reduce((acc, s) => acc + (s[key] || 0), 0);
    const l1 = stages.filter((s) => s.level === 1);
    const l2 = stages.filter((s) => s.level === 2);
    const l1Obt = sum(l1, "obtainedMarks");
    const l1Max = sum(l1, "maxMarks") || 120;
    const l2Obt = sum(l2, "obtainedMarks");
    const l2Max = sum(l2, "maxMarks") || 80;
    const l3s1 = stages.find((s) => s.id === "L3-S1");
    const l3s2 = stages.find((s) => s.id === "L3-S2");
    const subs = (activitySubmissions || []).filter((sub: any) => rollOf(sub.studentEmail) === roll);
    const ev = (evaluations || []).find((e: any) => String(e.studentRoll || "").trim().toUpperCase() === roll);
    const slot = (oneOnOneSlots || []).find((sl: any) => rollOf(sl.studentEmail) === roll);
    return {
      id: st.id,
      name: st.fullName,
      roll,
      l1Obt,
      l1Max,
      l1Passed: l1Obt >= Math.round(l1Max * 0.8),
      l2Obt,
      l2Max,
      l2Passed: l2Obt >= Math.round(l2Max * 0.6),
      l3Test: l3s1 ? `${l3s1.obtainedMarks} / ${l3s1.maxMarks}` : "not taken",
      l3Mock: l3s2?.statusText ? String(l3s2.statusText).toLowerCase() : "not done",
      points: subs
        .filter((s: any) => s.reviewStatus === "APPROVED")
        .reduce((acc: number, s: any) => acc + (s.pointsAwarded || 5), 0),
      pendingCnt: subs.filter((s: any) => s.reviewStatus === "PENDING_COORDINATOR").length,
      badgeCount: (badges || []).filter(
        (b: any) => !b.studentRoll || String(b.studentRoll).trim().toUpperCase() === roll,
      ).length,
      verdict: ev ? (ev.isPlacementReady ? "READY" : "REMEDIAL") : null,
      vivaDone: Boolean(ev),
      slotDate: slot?.date as string | undefined,
    };
  });
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const adminSection: string = ctx.adminSection || "DASHBOARD";
  const show = (section: string) => adminSection === section;

  return (
    <div className="stack">
      {adminCommandAlert && (
        <div className={`alert ${adminCommandAlert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
          <span className="grow">{adminCommandAlert.text.replace(/^BRULE-\d+:?\s*/, "")}</span>
          <button type="button" className="link-btn" onClick={() => setAdminCommandAlert(null)}>
            Dismiss
          </button>
        </div>
      )}


      {show("DASHBOARD") && (() => {
        const pending = registrations.filter((r: RegistrationRequestRecord) => r.status === "PENDING");
        const pendingRec = pending.filter((r: RegistrationRequestRecord) => r.role === "RECRUITER").length;
        const pendingExam = pending.filter((r: RegistrationRequestRecord) => r.role === "EXAMINER").length;
        const tickets = (helpdeskTickets || []) as Array<{ status: string; priority?: string }>;
        const openTickets = tickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED");
        const urgentTickets = openTickets.filter((t) => t.priority === "HIGH" || t.priority === "URGENT").length;
        const pendingActivities = (activitySubmissions || []).filter(
          (s: { reviewStatus?: string }) => s.reviewStatus === "PENDING_COORDINATOR",
        ).length;
        const acceptedFt = (offers || []).filter(
          (o: { status: string; roleType: string }) => o.status === "ACCEPTED" && o.roleType === "FULL_TIME",
        );
        const ctcs = acceptedFt.map((o: { ctcLpa: number }) => o.ctcLpa).sort((a: number, b: number) => a - b);
        const median = ctcs.length ? ctcs[Math.floor((ctcs.length - 1) / 2)] : null;
        const activeRecruiters = recruiterRegs.filter((r: RegistrationRequestRecord) => r.status === "APPROVED").length;
        const funnel = [
          ["Level 1 passed", trainingRows.filter((r) => r.l1Passed).length],
          ["Level 2 passed", trainingRows.filter((r) => r.l2Passed).length],
          ["Viva done", trainingRows.filter((r) => r.vivaDone).length],
          ["Placement ready", vivaReadyCount],
        ] as const;
        const attention = [
          pending.length > 0 && {
            key: "acc",
            icon: <UserCheck />,
            tile: "icon-tile",
            title: `${pending.length} account${pending.length === 1 ? "" : "s"} waiting for approval`,
            sub: [pendingRec && `${pendingRec} recruiter${pendingRec === 1 ? "" : "s"}`, pendingExam && `${pendingExam} examiner${pendingExam === 1 ? "" : "s"}`]
              .filter(Boolean)
              .join(", "),
            action: "Review",
            tab: "ACCOUNTS",
          },
          pendingActivities > 0 && {
            key: "act",
            icon: <ClipboardCheck />,
            tile: "icon-tile gold",
            title: `${pendingActivities} activit${pendingActivities === 1 ? "y" : "ies"} to review`,
            sub: "Submitted by students for points",
            action: "Review",
            tab: "TRAINING",
          },
          openTickets.length > 0 && {
            key: "hd",
            icon: <LifeBuoy />,
            tile: "icon-tile blue",
            title: `${openTickets.length} open helpdesk ticket${openTickets.length === 1 ? "" : "s"}`,
            sub: urgentTickets ? `${urgentTickets} marked urgent` : "None marked urgent",
            action: "Open",
            tab: "HELPDESK",
          },
        ].filter(Boolean) as Array<{ key: string; icon: JSX.Element; tile: string; title: string; sub: string; action: string; tab: string }>;

        const exports: Array<[string, string, () => void]> = [
          ["roster-all", `Everyone (${registrations.length})`, () => handleAdminDownloadRosterCsv("ALL")],
          ["roster-st", `Students (${studentRegs.length})`, () => handleAdminDownloadRosterCsv("STUDENT")],
          ["roster-rec", `Recruiters (${recruiterRegs.length})`, () => handleAdminDownloadRosterCsv("RECRUITER")],
          ["roster-ex", `Examiners (${examinerRegs.length})`, () => handleAdminDownloadRosterCsv("EXAMINER")],
          ["roster-co", `Coordinators (${coordinatorRegs.length})`, () => handleAdminDownloadRosterCsv("PLACEMENT_COORDINATOR")],
          ["training", "Training progress", handleDownloadFullTrainingReportCsv],
        ];
        if (handleDownloadExaminerVivaReportCsv) exports.push(["viva", "Viva results", handleDownloadExaminerVivaReportCsv]);
        if (handleDownloadRecruiterDrivesReportCsv) exports.push(["drives", "Drives and applications", handleDownloadRecruiterDrivesReportCsv]);
        if (handleDownloadMasterAllDataCsv) exports.push(["all", "All data", handleDownloadMasterAllDataCsv]);

        return (
          <>
            <div className="row gap-sm justify-end -mt-2">
              <select
                className="select w-auto"
                aria-label="Choose a report"
                value={exportKey}
                onChange={(e) => setExportKey(e.target.value)}
              >
                {exports.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => (exports.find(([k]) => k === exportKey) || exports[0])[2]()}
              >
                <Download />
                Export CSV
              </button>
            </div>

            <div className="grid-4">
              <div className="card stat">
                <div className="stat-label">
                  <Users />
                  Registered students
                </div>
                <div className="stat-value">{studentRegs.length}</div>
                <div className="stat-meta">{vivaReadyCount} placement ready</div>
              </div>
              <div className="card stat">
                <div className="stat-label">
                  <BadgeCheck />
                  Placed, full-time
                </div>
                <div className="stat-value">{acceptedFt.length}</div>
                <div className="stat-meta">
                  {(applications || []).length} application{(applications || []).length === 1 ? "" : "s"} so far
                </div>
              </div>
              <div className="card stat">
                <div className="stat-label">
                  <IndianRupee />
                  Median CTC
                </div>
                <div className="stat-value">
                  {median === null ? "–" : (
                    <>
                      ₹ {median} <small>LPA</small>
                    </>
                  )}
                </div>
                <div className="stat-meta">
                  {ctcs.length ? `Highest ₹ ${ctcs[ctcs.length - 1]} LPA` : "No accepted offers yet"}
                </div>
              </div>
              <div className="card stat">
                <div className="stat-label">
                  <Building2 />
                  Recruiters active
                </div>
                <div className="stat-value">{activeRecruiters}</div>
                <div className="stat-meta">
                  {jobs.length} drive{jobs.length === 1 ? "" : "s"} posted
                </div>
              </div>
            </div>

            <div className="grid-main">
              <section className="card">
                <div className="card-head">
                  <h2>Needs your attention</h2>
                </div>
                {attention.length === 0 ? (
                  <div className="empty">
                    <CheckCircle2 />
                    <p className="text-[12.5px]">Nothing waiting on you.</p>
                  </div>
                ) : (
                  <ul className="list">
                    {attention.map((a) => (
                      <li key={a.key} className="list-row">
                        <span className={a.tile}>{a.icon}</span>
                        <div className="grow">
                          <div className="list-title">{a.title}</div>
                          {a.sub && <div className="list-sub">{a.sub}</div>}
                        </div>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveTab(a.tab)}>
                          {a.action}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="card">
                <div className="card-head">
                  <h2>Training funnel</h2>
                </div>
                <div className="card-body bars">
                  {funnel.map(([label, n]) => (
                    <div key={label} className="bar-row">
                      <span>{label}</span>
                      <div className="progress gold">
                        <span style={{ width: `${studentRegs.length ? Math.round((n / studentRegs.length) * 100) : 0}%` }} />
                      </div>
                      <span className="num right">{n}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        );
      })()}

      {show("ACCOUNTS") && (() => {
        const ROLE_LABEL: Record<string, string> = {
          STUDENT: "Student",
          RECRUITER: "Recruiter",
          EXAMINER: "Examiner",
          PLACEMENT_COORDINATOR: "Coordinator",
          ADMIN: "Admin",
        };
        const STATUS: Record<string, [string, string]> = {
          APPROVED: ["Active", "badge badge-success"],
          PENDING: ["Waiting for approval", "badge badge-warning"],
          REJECTED: ["Rejected", "badge badge-danger"],
          WITHDRAWN: ["Withdrawn", "badge"],
        };
        const initialsOf = (name: string) =>
          name
            .replace(/\(.*?\)/g, "")
            .split(/\s+/)
            .filter((w) => /^[A-Za-z]/.test(w) && !/^(dr|prof|mr|ms|mrs)\.?$/i.test(w))
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join("") || "?";
        const domainNote = (r: RegistrationRequestRecord) => {
          const domain = r.email.split("@")[1]?.toLowerCase() || "";
          if (/iitm\.ac\.in$/.test(domain)) return { ok: true, text: "IITM domain" };
          if (/^(gmail|yahoo|outlook|hotmail|icloud|proton(mail)?)\./.test(domain)) return { ok: false, text: "Personal email" };
          return { ok: true, text: "Company domain" };
        };
        const pendingRegs = registrations.filter((r: RegistrationRequestRecord) => r.status === "PENDING");
        const filters: Array<[string, string]> = [
          ["ALL", "All"],
          ["STUDENT", "Students"],
          ["RECRUITER", "Recruiters"],
          ["EXAMINER", "Examiners"],
          ["PLACEMENT_COORDINATOR", "Coordinators"],
        ];
        return (
          <>
            <div className="row gap-sm justify-end -mt-2">
              <button type="button" className="btn btn-secondary" onClick={() => handleAdminDownloadRosterCsv("ALL")}>
                <Download />
                Export
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setCreatingAccount(true)}>
                <UserPlus />
                Create account
              </button>
            </div>

            {pendingRegs.length > 0 && (
              <section className="card card-accent">
                <div className="card-head">
                  <div>
                    <h2>Waiting for approval</h2>
                    <p>Check the organisation and email domain before approving.</p>
                  </div>
                  <span className="badge badge-warning plain">{pendingRegs.length} pending</span>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Role</th>
                        <th>Organisation</th>
                        <th>Email domain</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {pendingRegs.map((reg: RegistrationRequestRecord) => {
                        const note = domainNote(reg);
                        return (
                          <tr key={reg.id}>
                            <td>
                              <button type="button" className="link-btn cell-main" onClick={() => handleOpenUserDossier(reg)}>
                                {reg.fullName}
                              </button>
                              <div className="cell-sub">{reg.email}</div>
                            </td>
                            <td>
                              <span className={`badge plain ${reg.role === "EXAMINER" ? "badge-info" : "badge-brand"}`}>
                                {ROLE_LABEL[reg.role] ?? reg.role}
                              </span>
                            </td>
                            <td>{reg.orgOrDept.split("•")[0].trim()}</td>
                            <td>
                              <span className={`row gap-sm text-[13px] ${note.ok ? "" : "text-danger"}`}>
                                {note.ok ? <CheckCircle2 className="w-4 h-4 text-success" /> : <AlertTriangle className="w-4 h-4" />}
                                {note.text}
                              </span>
                            </td>
                            <td>
                              <div className="table-actions">
                                <button type="button" className="btn btn-danger btn-sm" onClick={() => handleRegistrationDecision(reg.id, "REJECTED")}>
                                  Reject
                                </button>
                                <button type="button" className="btn btn-success btn-sm" onClick={() => handleRegistrationDecision(reg.id, "APPROVED")}>
                                  Approve
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="card">
              <div className="toolbar">
                <div className="input-icon">
                  <Search />
                  <input
                    className="input"
                    placeholder="Search name, email or organisation"
                    aria-label="Search accounts"
                    value={adminDirectorySearch}
                    onChange={(e) => setAdminDirectorySearch(e.target.value)}
                  />
                </div>
                <div className="row gap-sm">
                  {filters.map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={adminDirectoryRoleFilter === key}
                      className={`chip${adminDirectoryRoleFilter === key ? " on" : ""}`}
                      onClick={() => setAdminDirectoryRoleFilter(key)}
                    >
                      {label}
                      {key === "ALL" && <span className="num">{registrations.length}</span>}
                    </button>
                  ))}
                </div>
              </div>
              {filteredDirectory.length === 0 ? (
                <div className="empty">
                  <p className="text-[12.5px]">No accounts match.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Role</th>
                        <th>Organisation or programme</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDirectory.map((reg: RegistrationRequestRecord) => {
                        const [label, cls] = STATUS[reg.status] ?? [reg.status, "badge"];
                        return (
                          <tr key={reg.id}>
                            <td>
                              <div className="row">
                                <span className="avatar avatar-sm">{initialsOf(reg.fullName)}</span>
                                <div className="min-w-0">
                                  <button type="button" className="link-btn cell-main" onClick={() => handleOpenUserDossier(reg)}>
                                    {reg.fullName}
                                  </button>
                                  <div className="cell-sub">{reg.email}</div>
                                </div>
                              </div>
                            </td>
                            <td>{ROLE_LABEL[reg.role] ?? reg.role}</td>
                            <td>{reg.orgOrDept.split("•").slice(0, 2).join(" · ")}</td>
                            <td>
                              <span className={cls}>{label}</span>
                            </td>
                            <td>
                              <div className="table-actions">
                                {confirmRemoveId === reg.id ? (
                                  <>
                                    <span className="text-[12.5px] muted">Delete this account?</span>
                                    <button
                                      type="button"
                                      className="btn btn-danger btn-sm"
                                      onClick={() => {
                                        setConfirmRemoveId(null);
                                        handleAdminDeleteUser(reg);
                                      }}
                                    >
                                      Delete
                                    </button>
                                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmRemoveId(null)}>
                                      Keep
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleAdminStartEditUser(reg)}>
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-sm text-danger"
                                      onClick={() => setConfirmRemoveId(reg.id)}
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
              )}
            </section>

            {(creatingAccount || editingRegId) && (
              <div
                className="modal-backdrop open"
                role="presentation"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setCreatingAccount(false);
                    setEditingRegId(null);
                  }
                }}
              >
                {editingRegId ? (
                  <form
                    className="modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="acc-edit-title"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAdminSaveEditUser(editingRegId);
                    }}
                  >
                    <div className="modal-head">
                      <div>
                        <h2 id="acc-edit-title">Edit account</h2>
                        <p>Changing the role or status signs the person out everywhere.</p>
                      </div>
                      <button type="button" className="icon-btn" aria-label="Close" onClick={() => setEditingRegId(null)}>
                        <X />
                      </button>
                    </div>
                    <div className="modal-body">
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="ea-name">Full name</label>
                          <input id="ea-name" className="input" required value={editRegDraft.fullName} onChange={(e) => setEditRegDraft({ ...editRegDraft, fullName: e.target.value })} />
                        </div>
                        <div className="field">
                          <label htmlFor="ea-email">Email</label>
                          <input id="ea-email" className="input" type="email" required value={editRegDraft.email} onChange={(e) => setEditRegDraft({ ...editRegDraft, email: e.target.value })} />
                        </div>
                        <div className="field">
                          <label htmlFor="ea-role">Role</label>
                          <select id="ea-role" className="select" value={editRegDraft.role} onChange={(e) => setEditRegDraft({ ...editRegDraft, role: e.target.value as Role })}>
                            {Object.entries(ROLE_LABEL)
                              .filter(([k]) => k !== "ADMIN")
                              .map(([k, l]) => (
                                <option key={k} value={k}>
                                  {l}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="ea-status">Status</label>
                          <select
                            id="ea-status"
                            className="select"
                            value={editRegDraft.status}
                            onChange={(e) => setEditRegDraft({ ...editRegDraft, status: e.target.value as RegistrationApprovalStatus })}
                          >
                            <option value="APPROVED">Active</option>
                            <option value="PENDING">Waiting for approval</option>
                            <option value="REJECTED">Rejected</option>
                          </select>
                        </div>
                        <div className="field full">
                          <label htmlFor="ea-org">Organisation or department</label>
                          <input id="ea-org" className="input" value={editRegDraft.orgOrDept} onChange={(e) => setEditRegDraft({ ...editRegDraft, orgOrDept: e.target.value })} />
                        </div>
                      </div>
                    </div>
                    <div className="modal-foot">
                      <button type="button" className="btn btn-secondary" onClick={() => setEditingRegId(null)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn btn-primary">
                        Save changes
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    className="modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="acc-new-title"
                    onSubmit={async (e) => {
                      if (await handleAdminCreateUser(e)) setCreatingAccount(false);
                    }}
                  >
                    <div className="modal-head">
                      <div>
                        <h2 id="acc-new-title">Create an account</h2>
                        <p>The person signs in with this email and password.</p>
                      </div>
                      <button type="button" className="icon-btn" aria-label="Close" onClick={() => setCreatingAccount(false)}>
                        <X />
                      </button>
                    </div>
                    <div className="modal-body">
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="na-name">Full name</label>
                          <input id="na-name" className="input" required value={adminNewFullName} onChange={(e) => setAdminNewFullName(e.target.value)} />
                        </div>
                        <div className="field">
                          <label htmlFor="na-email">Email</label>
                          <input id="na-email" className="input" type="email" required value={adminNewEmail} onChange={(e) => setAdminNewEmail(e.target.value)} />
                        </div>
                        <div className="field">
                          <label htmlFor="na-pw">Password</label>
                          <input id="na-pw" className="input" type="password" required minLength={12} autoComplete="new-password" value={adminNewPassword} onChange={(e) => setAdminNewPassword(e.target.value)} />
                          <span className="hint">At least 12 characters.</span>
                        </div>
                        <div className="field">
                          <label htmlFor="na-role">Role</label>
                          <select id="na-role" className="select" value={adminNewRole} onChange={(e) => setAdminNewRole(e.target.value as Role)}>
                            {Object.entries(ROLE_LABEL)
                              .filter(([k]) => k !== "ADMIN")
                              .map(([k, l]) => (
                                <option key={k} value={k}>
                                  {l}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="na-org">Organisation or department</label>
                          <input id="na-org" className="input" value={adminNewOrgOrDept} onChange={(e) => setAdminNewOrgOrDept(e.target.value)} />
                        </div>
                        <div className="field">
                          <label htmlFor="na-status">Status</label>
                          <select
                            id="na-status"
                            className="select"
                            value={adminNewStatus}
                            onChange={(e) => setAdminNewStatus(e.target.value as RegistrationApprovalStatus)}
                          >
                            <option value="APPROVED">Active</option>
                            <option value="PENDING">Waiting for approval</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    <div className="modal-foot">
                      <button type="button" className="btn btn-secondary" onClick={() => setCreatingAccount(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn btn-primary">
                        Create account
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </>
        );
      })()}

      {show("AUDIT") && (() => {
        const ROLE_LABEL: Record<string, string> = {
          STUDENT: "Student",
          RECRUITER: "Recruiter",
          EXAMINER: "Examiner",
          PLACEMENT_COORDINATOR: "Coordinator",
          ADMIN: "Admin",
          SYSTEM: "System",
        };
        const humanAction = (a: string) => {
          if (/LOGIN$/.test(a)) return "Signed in";
          if (/LOGOUT$/.test(a)) return "Signed out";
          const t = a.replace(/_/g, " ").toLowerCase().trim();
          return t.charAt(0).toUpperCase() + t.slice(1);
        };
        const nameById = new Map<string, string>(
          (registrations as RegistrationRequestRecord[]).map((r) => [r.id.toLowerCase(), r.fullName]),
        );
        const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
        const who = (actor: string, role: string) => {
          if (!UUID.test(actor)) return actor;
          UUID.lastIndex = 0;
          return nameById.get(actor.toLowerCase()) ?? (role === "ADMIN" ? "Placement office" : "Unknown user");
        };
        const detail = (text: string) =>
          text
            .replace(/^BRULE-\d+:?\s*/, "")
            .replace(/^User\s*•\s*/, "")
            .replace(UUID, (id) => nameById.get(id.toLowerCase()) ?? "another account");
        const actionTone = (a: string, status: string) =>
          /LOGIN|LOGOUT|SIGN/.test(a) && status !== "BLOCKED"
            ? "badge plain"
            : status === "BLOCKED" || /REJECT|DELETE|BLOCK|FAIL|REVOK/.test(a)
            ? "badge badge-danger plain"
            : /APPROV|ACCEPT|PASS|READY/.test(a)
              ? "badge badge-success plain"
              : /OFFER/.test(a)
                ? "badge badge-gold plain"
                : /CREATE|REGISTER|SCHEDUL|PUBLISH/.test(a)
                  ? "badge badge-info plain"
                  : "badge badge-brand plain";
        const q = auditSearch.trim().toLowerCase();
        const rows = (auditLogs as AuditEntry[]).filter((log) => {
          if (auditFilter === "BLOCKED" && log.status !== "BLOCKED") return false;
          if (auditFilter === "NO_SIGNIN" && /LOGIN|LOGOUT/.test(log.action)) return false;
          if (!["ALL", "BLOCKED", "NO_SIGNIN"].includes(auditFilter) && log.role !== auditFilter) return false;
          if (!q) return true;
          return `${who(log.actor, log.role)} ${log.action} ${detail(log.resource)}`.toLowerCase().includes(q);
        });
        return (
          <section className="card">
            <div className="toolbar">
              <div className="input-icon">
                <Search />
                <input
                  className="input"
                  placeholder="Search actor, action or detail"
                  aria-label="Search the audit log"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                />
              </div>
              <select className="select w-auto" aria-label="Filter entries" value={auditFilter} onChange={(e) => setAuditFilter(e.target.value)}>
                <option value="ALL">Everyone</option>
                <option value="ADMIN">Admins</option>
                <option value="PLACEMENT_COORDINATOR">Coordinators</option>
                <option value="EXAMINER">Examiners</option>
                <option value="RECRUITER">Recruiters</option>
                <option value="STUDENT">Students</option>
                <option value="NO_SIGNIN">Hide sign-ins</option>
                <option value="BLOCKED">Blocked actions only</option>
              </select>
              <span className="badge badge-success plain ml-auto">
                <Lock className="w-3 h-3" />
                Write-once
              </span>
            </div>
            {rows.length === 0 ? (
              <div className="empty">
                <p className="text-[12.5px]">{auditLogs.length === 0 ? "Nothing recorded yet." : "No entries match."}</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, auditLimit).map((log) => (
                      <tr key={log.id}>
                        <td className="num nowrap">{log.timestamp}</td>
                        <td>
                          <div className="cell-main">{who(log.actor, log.role)}</div>
                          <div className="cell-sub">{ROLE_LABEL[log.role] ?? log.role}</div>
                        </td>
                        <td>
                          <span className={actionTone(log.action, log.status)}>{humanAction(log.action)}</span>
                          {log.status === "BLOCKED" && <div className="cell-sub">Blocked</div>}
                        </td>
                        <td className="text-[13px]">{/LOGIN$|LOGOUT$/.test(log.action) ? "" : detail(log.resource)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="card-foot row-between">
              <span className="text-[13px] muted">
                Showing {Math.min(auditLimit, rows.length)} of {rows.length} entries
              </span>
              {rows.length > auditLimit && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAuditLimit((n) => n + 25)}>
                  Show more
                </button>
              )}
            </div>
          </section>
        );
      })()}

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
                        Account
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
                            Department / qualification and track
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
                            Submitted / registered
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
                          Recruiter profile and drives (
                          {postedDrives.length})
                        </h4>
                        {rec ? (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                              <div>
                                <span className="text-muted">
                                  Company name:
                                </span>{" "}
                                <span className="text-ink font-semibold">
                                  {rec.companyName}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Company type and size:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.companyType} • {rec.companySize}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Recruiter designation:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.designation}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Mobile number:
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
                                  Hiring locations:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.hiringLocations || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Work mode and hiring mode:
                                </span>{" "}
                                <span className="text-info font-semibold">
                                  {rec.workMode} • {rec.hiringMode}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Compensation range:
                                </span>{" "}
                                <span className="text-success font-semibold">
                                  {rec.compensationRange}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Target roles:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.targetRoles || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Expected headcount:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.expectedHeadcount || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Founded year:
                                </span>{" "}
                                <span className="text-ink">
                                  {rec.foundedYear || "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  CIN / GST number:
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
                                  Recruiter LinkedIn
                                </a>
                              )}
                              {rec.companyLinkedinUrl && (
                                <a
                                  href={rec.companyLinkedinUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 text-[11px] font-semibold"
                                >
                                  Company LinkedIn
                                </a>
                              )}
                              {rec.companyWebsite && (
                                <a
                                  href={rec.companyWebsite}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                                >
                                  Company website
                                </a>
                              )}
                            </div>
                            {postedDrives.length > 0 && (
                              <div className="pt-2 border-t border-line space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                                  Posted job drives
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
                          Examiner profile and evaluations (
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
                                  Mobile number:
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
                                  Evaluation domain:
                                </span>{" "}
                                <span className="text-success font-semibold">
                                  {exa.evaluationDomain}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Weekly viva capacity:
                                </span>{" "}
                                <span className="text-ink">
                                  {exa.weeklyVivaCapacity} slots / week
                                </span>
                              </div>
                              <div>
                                <span className="text-muted">
                                  Preferred time window:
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
                                  Conflict of interest policy:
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
                                  Verify LinkedIn
                                </a>
                              )}
                              {exa.portfolioOrScholarUrl && (
                                <a
                                  href={exa.portfolioOrScholarUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                                >
                                  Portfolio / Scholar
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
                                  Preview examiner CV / ID
                                </button>
                              )}
                            </div>
                            {conductedEvals.length > 0 && (
                              <div className="pt-2 border-t border-line space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                                  One-on-one viva evaluations conducted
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
                          Coordinator profile
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                          <div>
                            <span className="text-muted">Full name:</span>{" "}
                            <span className="text-ink font-semibold">
                              {r.fullName}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Official email:
                            </span>{" "}
                            <span className="text-ink">{r.email}</span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Department / unit:
                            </span>{" "}
                            <span className="text-ink">
                              {r.orgOrDept || "IITM BS Placement Training Cell"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">
                              Approval status:
                            </span>{" "}
                            <span className="text-success font-semibold">
                              {r.status}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted">Reviewed by:</span>{" "}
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
                          schedule one-on-one examiner viva slots, verify student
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
                          Academic record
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
                                Open scorecard Drive link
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
                            No BS scorecard Drive link saved yet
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
                            Roll number
                          </div>
                          <div className="text-sm font-semibold text-ink mt-0.5 font-mono">
                            {d.roll_number}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Program and level
                          </div>
                          <div className="text-xs font-semibold text-maroon-700 mt-0.5">
                            {d.program} • {d.current_level}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-line">
                          <div className="text-[10px] text-muted">
                            Standing / backlogs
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
                        Resumes ({(d.resumes || []).length} Active)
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
                                    Open Drive link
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
                                Pop out
                              </a>
                              <button
                                type="button"
                                onClick={() => setInlinePreviewDoc(null)}
                                className="px-2 py-0.5 rounded bg-[#efecea] text-ink-2 text-[10px] font-semibold"
                              >
                                Close viewer ✕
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
                        Personal details, skills and links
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
                            Personal email:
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
                          <span className="text-muted">Degree type:</span>{" "}
                          <span className="text-ink">
                            {d.degree_type}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">
                            Preferred roles:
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
                            GitHub
                          </a>
                        )}
                        {p.linkedin_url && (
                          <a
                            href={p.linkedin_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                          >
                            LinkedIn
                          </a>
                        )}
                        {p.kaggle_url && (
                          <a
                            href={p.kaggle_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                          >
                            Kaggle
                          </a>
                        )}
                        {p.portfolio_url && (
                          <a
                            href={p.portfolio_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                          >
                            Portfolio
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
    Projects ({(d.projects || []).length})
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
                Repository
              </a>
            )}
            {project.live_url && (
              <a
                href={project.live_url}
                target="_blank"
                rel="noreferrer"
                className="text-success hover:underline"
              >
                Live project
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
    Work experience ({(d.experiences || []).length})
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
                              Viva evaluations ({studentEvals.length})
                            </h4>
                            <span className="text-[11px] text-maroon-700">
                              Stage 3 vetting record
                            </span>
                          </div>
                          {studentEvals.length === 0 ? (
                            <div className="text-xs text-muted">
                              No one-on-one examiner viva evaluations recorded for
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
      {show("DASHBOARD") && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Training progress</h2>
              <p>Level 1 needs 80%, Level 2 needs 60%. The viva decides placement readiness.</p>
            </div>
          </div>
          {trainingRows.length === 0 ? (
            <div className="empty">
              <p className="text-[12.5px]">No students have registered yet.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Level 1</th>
                    <th>Level 2</th>
                    <th>Level 3</th>
                    <th className="right">Activity points</th>
                    <th className="right">Badges</th>
                    <th>Viva</th>
                  </tr>
                </thead>
                <tbody>
                  {trainingRows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="cell-main">{r.name}</div>
                        <div className="cell-sub mono">{r.roll}</div>
                      </td>
                      <td className="num">
                        {r.l1Obt} / {r.l1Max}
                        <div className="cell-sub">{r.l1Passed ? "Passed" : "In progress"}</div>
                      </td>
                      <td className="num">
                        {r.l2Obt} / {r.l2Max}
                        <div className="cell-sub">{r.l2Passed ? "Passed" : "In progress"}</div>
                      </td>
                      <td>
                        Test {r.l3Test}
                        <div className="cell-sub">Mock interview: {r.l3Mock}</div>
                      </td>
                      <td className="num right">
                        {r.points}
                        {r.pendingCnt > 0 && <div className="cell-sub">{r.pendingCnt} to review</div>}
                      </td>
                      <td className="num right">{r.badgeCount}</td>
                      <td>
                        {r.verdict === "READY" ? (
                          <span className="badge badge-success">Placement ready</span>
                        ) : r.verdict === "REMEDIAL" ? (
                          <span className="badge badge-warning">Needs another viva</span>
                        ) : r.slotDate ? (
                          <span className="text-[13px]">Booked for {r.slotDate}</span>
                        ) : (
                          <span className="muted text-[13px]">Not booked</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
