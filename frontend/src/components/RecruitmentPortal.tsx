import { useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  FileText,
  CheckCircle2,
  Search,
  Plus,
  X,
  Download,
} from "lucide-react";
import type {
  AppStatusOption,
  JobApplicationRecord,
  JobDriveItem,
  JobRoleTypeOption,
  QuizDomainOption,
  RegistrationRequestRecord,
} from "../types/portal";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function RecruitmentPortal({ ctx }: { ctx: any }) {
  const [adminPosting, setAdminPosting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const {
    activeJdModalJob,
    applications,
    handleCreateNewDrive,
    handleJdPdfUpload,
    handleOpenRecruiterCandidateDossier,
    handleUpdateApplicationStatus,
    jobAlert,
    jobs,
    newApplicationDeadline,
    newCompany,
    newCompensation,
    newJdPdfName,
    newJdText,
    newJobCode,
    newJobDomain,
    newJobTitle,
    newLocation,
    newMaxBacklogs,
    newMinCgpa,
    newOpeningsCount,
    newRequireReady,
    newRequiredSkillsInput,
    newRoleType,
    newSelectionRounds,
    newWorkMode,
    opportunitySearchQuery,
    opportunityTrackFilter,
    recruiterShowAllDrives,
    recruiterWorkspaceView,
    registrations,
    setActiveJdModalJob,
    setActiveTab,
    setJobAlert,
    setNewApplicationDeadline,
    setNewCompany,
    setNewCompensation,
    setNewJdPdfDataUrl,
    setNewJdPdfName,
    setNewJdText,
    setNewJobCode,
    setNewJobDomain,
    setNewJobTitle,
    setNewLocation,
    setNewMaxBacklogs,
    setNewMinCgpa,
    setNewOpeningsCount,
    setNewRequireReady,
    setNewRequiredSkillsInput,
    setNewRoleType,
    setNewSelectionRounds,
    setNewWorkMode,
    setOpportunitySearchQuery,
    setOpportunityTrackFilter,
    setRecruiterWorkspaceView,
    user,
  } = ctx;


  return (
    <div className="stack">
      {jobAlert && (
        <div className={`alert ${jobAlert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
          {jobAlert.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
          <span className="grow">{jobAlert.text}</span>
          <button type="button" className="link-btn" onClick={() => setJobAlert(null)}>
            Dismiss
          </button>
        </div>
      )}

      {user.role === "RECRUITER" &&
        ctx.recruiterSection !== "CANDIDATES" &&
        (() => {
          const matchedReg = registrations.find(
            (r: RegistrationRequestRecord) =>
              r.email.toLowerCase() === user.email.toLowerCase() &&
              r.role === "RECRUITER",
          );
          const myCompanyName = (
            matchedReg?.recruiterProfileDetails?.companyName ||
            matchedReg?.orgOrDept?.split("(")[0] ||
            newCompany ||
            ""
          ).trim();
          const myCompanyJobs = jobs.filter(
            (j: JobDriveItem) =>
              j.postedByEmail?.toLowerCase() === user.email.toLowerCase() ||
              (myCompanyName &&
                j.companyName
                  .toLowerCase()
                  .includes(myCompanyName.toLowerCase())),
          );
          const scopedJobsCount = recruiterShowAllDrives
            ? jobs.length
            : myCompanyJobs.length;
          return (
            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={recruiterWorkspaceView === "MY_DRIVES"}
                onClick={() => setRecruiterWorkspaceView("MY_DRIVES")}
                className={`tab${recruiterWorkspaceView === "MY_DRIVES" ? " active" : ""}`}
              >
                My drives <span className="count">{scopedJobsCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={recruiterWorkspaceView === "POST_DRIVE"}
                onClick={() => setRecruiterWorkspaceView("POST_DRIVE")}
                className={`tab${recruiterWorkspaceView === "POST_DRIVE" ? " active" : ""}`}
              >
                Post a new drive
              </button>
            </div>
          );
        })()}

      {/* Post a new drive (recruiter tab, or admin on demand) */}
      {((user.role === "ADMIN" && adminPosting) ||
        (user.role === "RECRUITER" && recruiterWorkspaceView === "POST_DRIVE")) && (
        <form
          id="post-drive"
          className="card scroll-mt-20"
          onSubmit={(e) => {
            const ok = handleCreateNewDrive(e);
            if (ok && user.role === "ADMIN") setAdminPosting(false);
          }}
        >
          <div className="card-head">
            <div>
              <h2>Post a new drive</h2>
              <p>One drive per role. Students who don't meet the rules below can't apply.</p>
            </div>
            {user.role === "RECRUITER" && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const matched = registrations.find(
                    (r: RegistrationRequestRecord) =>
                      r.email.toLowerCase() === user.email.toLowerCase() && r.role === "RECRUITER",
                  );
                  const d = matched?.recruiterProfileDetails;
                  if (d) {
                    if (d.companyName) setNewCompany(d.companyName);
                    if (d.hiringLocations) setNewLocation(d.hiringLocations);
                    if (d.compensationRange) setNewCompensation(d.compensationRange);
                  } else if (matched?.orgOrDept) {
                    setNewCompany(matched.orgOrDept.split("(")[0].trim());
                  }
                }}
              >
                Fill from company profile
              </button>
            )}
            {user.role === "ADMIN" && (
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setAdminPosting(false)}>
                <X />
              </button>
            )}
          </div>
          <div className="card-body stack">
            <div>
              <div className="section-title">The role</div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="nd-title">Role title</label>
                  <input id="nd-title" className="input" required value={newJobTitle} onChange={(e) => setNewJobTitle(e.target.value)} placeholder="Data analyst" />
                </div>
                <div className="field">
                  <label htmlFor="nd-company">Company</label>
                  <input id="nd-company" className="input" required value={newCompany} onChange={(e) => setNewCompany(e.target.value)} />
                </div>
                <div className="field">
                  <span className="label">Type</span>
                  <div className="segmented self-start">
                    {(
                      [
                        ["INTERNSHIP", "Internship"],
                        ["FULL_TIME", "Full-time"],
                      ] as const
                    ).map(([v, l]) => (
                      <button key={v} type="button" className={newRoleType === v ? "on" : ""} onClick={() => setNewRoleType(v as JobRoleTypeOption)}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="nd-domain">Domain</label>
                  <select
                    id="nd-domain"
                    className="select"
                    required
                    value={newJobDomain}
                    onChange={(e) => setNewJobDomain(e.target.value as QuizDomainOption | "")}
                  >
                    <option value="">Choose a domain</option>
                    <option value="DATA_SCIENCE">Data science</option>
                    <option value="SOFTWARE_DEVELOPMENT">Software development</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="nd-pay">Pay</label>
                  <input id="nd-pay" className="input" value={newCompensation} onChange={(e) => setNewCompensation(e.target.value)} placeholder="₹ 9.5 LPA or ₹ 40,000 / month" />
                </div>
                <div className="field">
                  <label htmlFor="nd-openings">Openings</label>
                  <input id="nd-openings" className="input num" type="number" min="1" value={newOpeningsCount} onChange={(e) => setNewOpeningsCount(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="nd-loc">Location</label>
                  <input id="nd-loc" className="input" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} placeholder="Chennai" />
                </div>
                <div className="field">
                  <label htmlFor="nd-mode">Work mode</label>
                  <select id="nd-mode" className="select" value={newWorkMode} onChange={(e) => setNewWorkMode(e.target.value as "HYBRID" | "ONSITE" | "REMOTE")}>
                    <option value="HYBRID">Hybrid</option>
                    <option value="ONSITE">On-site</option>
                    <option value="REMOTE">Remote</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="nd-code">Drive code</label>
                  <input id="nd-code" className="input mono" required value={newJobCode} onChange={(e) => setNewJobCode(e.target.value)} placeholder="RICOH-DA-2027-01" />
                  <span className="hint">Your own reference. Must be unique.</span>
                </div>
                <div className="field">
                  <label htmlFor="nd-deadline">Apply by</label>
                  <input id="nd-deadline" className="input" type="date" required value={newApplicationDeadline} onChange={(e) => setNewApplicationDeadline(e.target.value)} />
                </div>
              </div>
            </div>

            <div>
              <div className="section-title">Who can apply</div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="nd-cgpa">Minimum CGPA</label>
                  <input id="nd-cgpa" className="input num" type="number" step="0.1" min="0" max="10" value={newMinCgpa} onChange={(e) => setNewMinCgpa(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="nd-backlogs">Most active backlogs allowed</label>
                  <input id="nd-backlogs" className="input num" type="number" min="0" value={newMaxBacklogs} onChange={(e) => setNewMaxBacklogs(e.target.value)} />
                </div>
                <div className="field full">
                  <label className="check">
                    <input type="checkbox" checked={newRequireReady} onChange={(e) => setNewRequireReady(e.target.checked)} />
                    Only students who have passed the placement office viva
                  </label>
                </div>
              </div>
            </div>

            <div>
              <div className="section-title">Job description</div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="nd-skills">Skills</label>
                  <input id="nd-skills" className="input" value={newRequiredSkillsInput} onChange={(e) => setNewRequiredSkillsInput(e.target.value)} placeholder="Python, SQL, statistics" />
                  <span className="hint">Separate with commas.</span>
                </div>
                <div className="field">
                  <label htmlFor="nd-rounds">Selection rounds</label>
                  <input id="nd-rounds" className="input" value={newSelectionRounds} onChange={(e) => setNewSelectionRounds(e.target.value)} placeholder="Online test, technical interview, HR" />
                </div>
                <div className="field full">
                  <label htmlFor="nd-jd">Description</label>
                  <textarea id="nd-jd" className="input textarea" rows={5} value={newJdText} onChange={(e) => setNewJdText(e.target.value)} placeholder="What the role involves, who you're looking for, and anything about pay or duration." />
                  <span className="hint">Paste the description, attach a PDF, or both.</span>
                </div>
                <div className="field full">
                  <div className="row gap-sm">
                    <label className="btn btn-secondary btn-sm cursor-pointer">
                      <FileText />
                      {newJdPdfName ? "Replace PDF" : "Attach PDF"}
                      <input type="file" accept="application/pdf,.pdf" onChange={handleJdPdfUpload} className="hidden" />
                    </label>
                    {newJdPdfName ? (
                      <>
                        <span className="text-[13px] truncate">{newJdPdfName}</span>
                        <button
                          type="button"
                          className="link-btn text-danger"
                          onClick={() => {
                            setNewJdPdfName("");
                            setNewJdPdfDataUrl("");
                          }}
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="hint">PDF up to 2.5 MB</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="card-foot justify-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => (user.role === "ADMIN" ? setAdminPosting(false) : setRecruiterWorkspaceView("MY_DRIVES"))}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Publish drive
            </button>
          </div>
        </form>
      )}

      {/* Drives table (recruiter: own company; admin: every drive) */}
      {(user.role !== "RECRUITER" || recruiterWorkspaceView === "MY_DRIVES") &&
        (() => {
          const matchedReg =
            user.role === "RECRUITER"
              ? registrations.find(
                  (r: RegistrationRequestRecord) =>
                    r.email.toLowerCase() === user.email.toLowerCase() &&
                    r.role === "RECRUITER",
                )
              : undefined;
          const myCompanyName = (
            matchedReg?.recruiterProfileDetails?.companyName ||
            matchedReg?.orgOrDept?.split("(")[0] ||
            newCompany ||
            ""
          ).trim();
          const baseJobs: JobDriveItem[] =
            user.role === "RECRUITER" && !recruiterShowAllDrives
              ? jobs.filter(
                  (j: JobDriveItem) =>
                    j.postedByEmail?.toLowerCase() === user.email.toLowerCase() ||
                    (myCompanyName &&
                      j.companyName.toLowerCase().includes(myCompanyName.toLowerCase())),
                )
              : jobs;
          const isClosed = (job: JobDriveItem) => {
            if (!job.applicationDeadline) return false;
            const d = new Date(job.applicationDeadline);
            if (Number.isNaN(d.getTime())) return false;
            d.setHours(23, 59, 59, 999);
            return d.getTime() < Date.now();
          };
          const q = opportunitySearchQuery.trim().toLowerCase();
          const rows = baseJobs.filter((job) => {
            if (opportunityTrackFilter === "OPEN" && isClosed(job)) return false;
            if (opportunityTrackFilter === "CLOSED" && !isClosed(job)) return false;
            if (!q) return true;
            return `${job.title} ${job.companyName} ${job.jobCode} ${job.location}`.toLowerCase().includes(q);
          });
          const levelLabel: Record<string, string> = {
            FOUNDATION: "Foundation",
            DIPLOMA: "Diploma",
            BSC: "BSc",
            BS: "BS",
          };
          const modeLabel: Record<string, string> = { HYBRID: "hybrid", ONSITE: "on-site", REMOTE: "remote" };
          const fmtDate = (v?: string) => {
            if (!v) return "Open";
            const d = new Date(v);
            return Number.isNaN(d.getTime())
              ? v
              : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
          };
          const applicantCount = (job: JobDriveItem) =>
            applications.filter((a: JobApplicationRecord) => a.jobId === job.id).length;

          const isAdmin = user.role === "ADMIN";
          const domainLabel: Record<string, string> = {
            DATA_SCIENCE: "Data science",
            SOFTWARE_DEVELOPMENT: "Software development",
          };
          return (
            <>
            {isAdmin && ctx.adminCommandAlert && (
              <div
                className={`alert ${ctx.adminCommandAlert.type === "OK" ? "alert-success" : "alert-danger"}`}
                role="status"
              >
                <span className="grow">{ctx.adminCommandAlert.text}</span>
                <button type="button" className="link-btn" onClick={() => ctx.setAdminCommandAlert(null)}>
                  Dismiss
                </button>
              </div>
            )}
            <section className="card">
              <div className="toolbar">
                <div className="input-icon">
                  <Search />
                  <input
                    className="input"
                    placeholder="Search drives"
                    aria-label="Search drives"
                    value={opportunitySearchQuery}
                    onChange={(e) => setOpportunitySearchQuery(e.target.value)}
                  />
                </div>
                <div className="row gap-sm">
                  {(
                    [
                      ["ALL", "All"],
                      ["OPEN", "Open"],
                      ["CLOSED", "Closed"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={opportunityTrackFilter === key}
                      className={`chip${opportunityTrackFilter === key ? " on" : ""}`}
                      onClick={() => setOpportunityTrackFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(user.role === "RECRUITER" || isAdmin) && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm ml-auto"
                    onClick={() =>
                      isAdmin ? setAdminPosting(true) : setRecruiterWorkspaceView("POST_DRIVE")
                    }
                  >
                    <Plus />
                    New drive
                  </button>
                )}
              </div>
              {rows.length === 0 ? (
                <div className="empty">
                  <Briefcase />
                  <h3>{baseJobs.length === 0 ? "No drives yet" : "No drives match"}</h3>
                  <p className="text-[12.5px]">
                    {baseJobs.length === 0
                      ? user.role === "RECRUITER"
                        ? "Post a drive and eligible students can start applying."
                        : "Drives posted by recruiters will show up here."
                      : "Try a different search or filter."}
                  </p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Drive</th>
                        <th>Type</th>
                        <th>Eligibility</th>
                        <th className="right">Applicants</th>
                        <th>Deadline</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((job) => (
                        <tr key={job.id}>
                          <td>
                            <div className="cell-main">{job.title.replace(/\s+—\s+/g, " · ")}</div>
                            <div className="cell-sub">
                              {user.role !== "RECRUITER" ? `${job.companyName} · ` : ""}
                              {job.location}
                              {job.workMode ? `, ${modeLabel[job.workMode]}` : ""}
                            </div>
                          </td>
                          <td>
                            {job.roleType === "FULL_TIME" ? "Full-time" : "Internship"}
                            <div className="cell-sub">
                              {job.compensation}
                              {job.openingsCount ? ` · ${job.openingsCount} openings` : ""}
                            </div>
                          </td>
                          <td>
                            CGPA {job.minCgpa.toFixed(1)}+
                            {job.maxBacklogs === 0 ? ", no backlogs" : `, up to ${job.maxBacklogs} backlogs`}
                            <div className="cell-sub">
                              {job.allowedLevels.map((l) => levelLabel[l] ?? l).join(", ")}
                              {job.requireExaminerReady ? " · viva required" : ""}
                            </div>
                          </td>
                          <td className="right num strong">{applicantCount(job)}</td>
                          <td className="num">{fmtDate(job.applicationDeadline)}</td>
                          <td>
                            <span className={isClosed(job) ? "badge" : "badge badge-success"}>
                              {isClosed(job) ? "Closed" : "Open"}
                            </span>
                          </td>
                          <td>
                            <div className="table-actions">
                              {user.role === "RECRUITER" && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setActiveTab("CANDIDATES")}
                                >
                                  Candidates
                                </button>
                              )}
                              {confirmDeleteId === job.id ? (
                                <>
                                  <span className="text-[12.5px] muted">Remove?</span>
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() => {
                                      setConfirmDeleteId(null);
                                      ctx.handleAdminDeleteJob(job);
                                    }}
                                  >
                                    Remove
                                  </button>
                                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDeleteId(null)}>
                                    Keep
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => setActiveJdModalJob(job)}
                                  >
                                    Details
                                  </button>
                                  {isAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        onClick={() => ctx.handleAdminStartEditJob(job)}
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-ghost btn-sm text-danger"
                                        onClick={() => setConfirmDeleteId(job.id)}
                                      >
                                        Remove
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeJdModalJob && (
                <div
                  className="modal-backdrop open"
                  role="presentation"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setActiveJdModalJob(null);
                  }}
                >
                  <div className="modal max-w-3xl" role="dialog" aria-modal="true" aria-labelledby="jd-title">
                    <div className="modal-head">
                      <div>
                        <h2 id="jd-title">{activeJdModalJob.title.replace(/\s+—\s+/g, " · ")}</h2>
                        <p>
                          {activeJdModalJob.companyName} · {activeJdModalJob.location} ·{" "}
                          {activeJdModalJob.compensation}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Close"
                        onClick={() => setActiveJdModalJob(null)}
                      >
                        <X />
                      </button>
                    </div>
                    <div className="modal-body stack">
                      <dl className="kv" style={{ gridTemplateColumns: "130px 1fr" }}>
                        <dt>Drive code</dt>
                        <dd className="mono">{activeJdModalJob.jobCode}</dd>
                        <dt>Type</dt>
                        <dd>{activeJdModalJob.roleType === "FULL_TIME" ? "Full-time" : "Internship"}</dd>
                        <dt>Openings</dt>
                        <dd>{activeJdModalJob.openingsCount || "Not stated"}</dd>
                        <dt>Deadline</dt>
                        <dd>{fmtDate(activeJdModalJob.applicationDeadline)}</dd>
                        <dt>Minimum CGPA</dt>
                        <dd>{activeJdModalJob.minCgpa.toFixed(2)}</dd>
                        <dt>Levels</dt>
                        <dd>{activeJdModalJob.allowedLevels.map((l: string) => levelLabel[l] ?? l).join(", ")}</dd>
                        {activeJdModalJob.selectionRounds && (
                          <>
                            <dt>Selection rounds</dt>
                            <dd>{activeJdModalJob.selectionRounds}</dd>
                          </>
                        )}
                      </dl>
                      <p className="text-[13px]">{activeJdModalJob.description}</p>
                      {activeJdModalJob.jdText && (
                        <div>
                          <div className="section-title">Job description</div>
                          <p className="text-[13px] whitespace-pre-wrap">{activeJdModalJob.jdText}</p>
                        </div>
                      )}
                      {activeJdModalJob.jdPdfDataUrl && (
                        <a
                          className="btn btn-secondary btn-sm self-start"
                          href={activeJdModalJob.jdPdfDataUrl}
                          download={activeJdModalJob.jdPdfName || `${activeJdModalJob.jobCode}_JD.pdf`}
                        >
                          <Download />
                          Download the PDF
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {isAdmin && ctx.editingJobId && (
                <div
                  className="modal-backdrop open"
                  role="presentation"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) ctx.setEditingJobId(null);
                  }}
                >
                  <form
                    className="modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="edit-drive-title"
                    onSubmit={(e) => {
                      e.preventDefault();
                      ctx.handleAdminSaveEditJob(ctx.editingJobId);
                    }}
                  >
                    <div className="modal-head">
                      <div>
                        <h2 id="edit-drive-title">Edit drive</h2>
                        <p>Changes apply to the recruiter's drive straight away.</p>
                      </div>
                      <button type="button" className="icon-btn" aria-label="Close" onClick={() => ctx.setEditingJobId(null)}>
                        <X />
                      </button>
                    </div>
                    <div className="modal-body">
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="ed-co">Company</label>
                          <input id="ed-co" className="input" required value={ctx.editJobDraft.companyName} onChange={(e) => ctx.setEditJobDraft({ ...ctx.editJobDraft, companyName: e.target.value })} />
                        </div>
                        <div className="field">
                          <label htmlFor="ed-title">Role</label>
                          <input id="ed-title" className="input" required value={ctx.editJobDraft.title} onChange={(e) => ctx.setEditJobDraft({ ...ctx.editJobDraft, title: e.target.value })} />
                        </div>
                        <div className="field">
                          <label htmlFor="ed-domain">Domain</label>
                          <select id="ed-domain" className="select" value={ctx.editJobDraft.domain} onChange={(e) => ctx.setEditJobDraft({ ...ctx.editJobDraft, domain: e.target.value })}>
                            {Object.entries(domainLabel).map(([v, l]) => (
                              <option key={v} value={v}>
                                {l}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="ed-type">Type</label>
                          <select id="ed-type" className="select" value={ctx.editJobDraft.roleType} onChange={(e) => ctx.setEditJobDraft({ ...ctx.editJobDraft, roleType: e.target.value })}>
                            <option value="INTERNSHIP">Internship</option>
                            <option value="FULL_TIME">Full-time</option>
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="ed-pay">Pay</label>
                          <input id="ed-pay" className="input" value={ctx.editJobDraft.compensation} onChange={(e) => ctx.setEditJobDraft({ ...ctx.editJobDraft, compensation: e.target.value })} />
                        </div>
                        <div className="field">
                          <label htmlFor="ed-cgpa">Minimum CGPA</label>
                          <input id="ed-cgpa" className="input num" type="number" step="0.1" min="0" max="10" value={ctx.editJobDraft.minCgpa} onChange={(e) => ctx.setEditJobDraft({ ...ctx.editJobDraft, minCgpa: e.target.value })} />
                        </div>
                      </div>
                    </div>
                    <div className="modal-foot">
                      <button type="button" className="btn btn-secondary" onClick={() => ctx.setEditingJobId(null)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn btn-primary">
                        Save changes
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </section>
            </>
          );
        })()}

      {user.role === "RECRUITER"
          ? null
          : (() => {
              const matchedReg =
                user.role === "RECRUITER"
                  ? registrations.find(
                      (r: RegistrationRequestRecord) =>
                        r.email.toLowerCase() === user.email.toLowerCase() &&
                        r.role === "RECRUITER",
                    )
                  : undefined;
              const myCompanyName = (
                matchedReg?.recruiterProfileDetails?.companyName ||
                matchedReg?.orgOrDept?.split("(")[0] ||
                newCompany ||
                ""
              ).trim();
              const myCompanyJobIds = new Set(
                jobs
                  .filter(
                    (j: JobDriveItem) =>
                      j.postedByEmail?.toLowerCase() ===
                        user.email.toLowerCase() ||
                      (myCompanyName &&
                        j.companyName
                          .toLowerCase()
                          .includes(myCompanyName.toLowerCase())),
                  )
                  .map((j: JobDriveItem) => j.id),
              );
              const visibleApplications =
                user.role === "RECRUITER" && !recruiterShowAllDrives
                  ? applications.filter((a: JobApplicationRecord) =>
                      myCompanyJobIds.has(a.jobId),
                    )
                  : applications;

              return (
                <section className="card">
                  <div className="card-head">
                    <div>
                      <h2>
                        Applications <span className="count">{visibleApplications.length}</span>
                      </h2>
                      <p>Every application across all drives. Open a candidate to see their profile.</p>
                    </div>
                  </div>
                  {visibleApplications.length === 0 ? (
                    <div className="empty">
                      <p className="text-[12.5px]">No applications yet.</p>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Candidate</th>
                            <th>Drive</th>
                            <th>Resume</th>
                            <th>Stage</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleApplications.map((app: JobApplicationRecord) => (
                            <tr key={app.id}>
                              <td>
                                <button
                                  type="button"
                                  className="link-btn cell-main"
                                  onClick={() => handleOpenRecruiterCandidateDossier(app.studentRoll, app.studentName)}
                                >
                                  {app.studentName}
                                </button>
                                <div className="cell-sub mono">
                                  {app.studentRoll} · CGPA {app.studentCgpa}
                                </div>
                              </td>
                              <td>
                                {app.jobTitle}
                                <div className="cell-sub">{app.companyName}</div>
                              </td>
                              <td>{app.resumeTitle}</td>
                              <td>
                                <select
                                  className="select h-8 w-auto"
                                  aria-label={`Stage for ${app.studentName}`}
                                  value={app.status}
                                  onChange={(e) => handleUpdateApplicationStatus(app.id, e.target.value as AppStatusOption)}
                                >
                                  <option value="APPLIED">Applied</option>
                                  <option value="SHORTLISTED">Shortlisted</option>
                                  <option value="INTERVIEW_SCHEDULED">Interview</option>
                                  <option value="OFFERED" disabled>
                                    Offered
                                  </option>
                                  <option value="OFFER_ACCEPTED" disabled>
                                    Accepted
                                  </option>
                                  <option value="REJECTED">Rejected</option>
                                  <option value="WITHDRAWN" disabled>
                                    Withdrawn
                                  </option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })()}
    </div>
  );
}
