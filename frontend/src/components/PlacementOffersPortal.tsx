import { useState } from "react";
import { AlertTriangle, CalendarCheck, CalendarPlus, CheckCircle2, FilePlus2, Info, X } from "lucide-react";
import type {
  InterviewRoundOption,
  InterviewScheduleRecord,
  InterviewStatusOption,
  JobApplicationRecord,
  JobDriveItem,
  OfferLetterRecord,
  OfferStatusOption,
  RegistrationRequestRecord,
} from "../types/portal";

const ROUND: Record<InterviewRoundOption, string> = {
  TECHNICAL_1: "Technical",
  TECHNICAL_2: "Second technical",
  MANAGERIAL: "Managerial",
  HR_FINAL: "HR",
};

const IV_STATUS: Record<InterviewStatusOption, [string, string]> = {
  SCHEDULED: ["Awaiting student", "badge badge-warning"],
  CONFIRMED: ["Confirmed", "badge badge-info"],
  PASSED: ["Passed", "badge badge-success"],
  FAILED: ["Not selected", "badge badge-danger"],
};

const OFFER_STATUS: Record<OfferStatusOption, [string, string]> = {
  ISSUED: ["Awaiting reply", "badge badge-warning"],
  ACCEPTED: ["Accepted", "badge badge-success"],
  DECLINED: ["Declined", "badge"],
};

function fmtDay(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}
function fmtTime(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
function fmtDate(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
function inDays(n: number, hour?: number) {
  const d = new Date(Date.now() + n * 86400000);
  if (hour !== undefined) {
    d.setHours(hour, 0, 0, 0);
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - off).toISOString().slice(0, 16);
  }
  return d.toISOString().slice(0, 10);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function PlacementOffersPortal({ ctx }: { ctx: any }) {
  const {
    user,
    registrations,
    newCompany,
    jobs,
    applications,
    interviews,
    offers,
    placementAlert,
    setPlacementAlert,
    handleUpdateInterviewStatus,
    handleIssueOfferLetter,
    ofrAppId,
    setOfrAppId,
    ofrCtcLpa,
    setOfrCtcLpa,
    ofrJoiningDate,
    setOfrJoiningDate,
    ofrExpiresAt,
    setOfrExpiresAt,
    handleScheduleInterview,
    ivAppId,
    setIvAppId,
    ivRoundType,
    setIvRoundType,
    ivDateTime,
    setIvDateTime,
    ivMode,
    setIvMode,
    ivPanelist,
    setIvPanelist,
    ivMeetingLink,
    setIvMeetingLink,
  } = ctx;

  const [tab, setTab] = useState<"IV" | "OF">("IV");
  const [dialog, setDialog] = useState<null | "IV" | "OF">(null);
  const isRecruiter = user.role === "RECRUITER";

  const reg: RegistrationRequestRecord | undefined = isRecruiter
    ? registrations.find(
        (r: RegistrationRequestRecord) =>
          r.email.toLowerCase() === user.email.toLowerCase() && r.role === "RECRUITER",
      )
    : undefined;
  const company = (
    reg?.recruiterProfileDetails?.companyName ||
    reg?.orgOrDept?.split("•")[0]?.split("(")[0] ||
    newCompany ||
    ""
  )
    .trim()
    .toLowerCase();
  const myJobIds = new Set(
    (isRecruiter
      ? jobs.filter(
          (j: JobDriveItem) =>
            j.postedByEmail?.toLowerCase() === user.email.toLowerCase() ||
            (company && j.companyName.toLowerCase().includes(company)),
        )
      : jobs
    ).map((j: JobDriveItem) => j.id),
  );
  const apps: JobApplicationRecord[] = isRecruiter
    ? applications.filter((a: JobApplicationRecord) => myJobIds.has(a.jobId))
    : applications;
  const appIds = new Set(apps.map((a) => a.id));
  const ivs: InterviewScheduleRecord[] = isRecruiter
    ? interviews.filter(
        (iv: InterviewScheduleRecord) =>
          appIds.has(iv.applicationId) || (company && iv.companyName.toLowerCase().includes(company)),
      )
    : interviews;
  const ofs: OfferLetterRecord[] = isRecruiter
    ? offers.filter(
        (o: OfferLetterRecord) =>
          appIds.has(o.applicationId) || (company && o.companyName.toLowerCase().includes(company)),
      )
    : offers;

  const schedulable = apps.filter((a) => a.status === "APPLIED" || a.status === "SHORTLISTED" || a.status === "INTERVIEW_SCHEDULED");
  const offerable = apps.filter(
    (a) => a.status === "SHORTLISTED" || a.status === "INTERVIEW_SCHEDULED",
  );

  const weekAhead = Date.now() + 7 * 86400000;
  const thisWeek = ivs.filter((iv) => {
    const t = new Date(iv.scheduledAt).getTime();
    return t >= Date.now() - 86400000 && t <= weekAhead;
  }).length;
  const awaitingStudents = ivs.filter((iv) => iv.status === "SCHEDULED").length;
  const offersOut = ofs.filter((o) => o.status === "ISSUED");
  const nextReply = offersOut.map((o) => o.expiresAt).sort()[0];

  const openSchedule = () => {
    setPlacementAlert(null);
    setIvAppId(schedulable[0]?.id || "");
    setIvDateTime(inDays(2, 11));
    setIvMeetingLink("");
    setIvPanelist("");
    setDialog("IV");
  };
  const openOffer = () => {
    setPlacementAlert(null);
    setOfrAppId(offerable[0]?.id || "");
    setOfrCtcLpa("");
    setOfrJoiningDate(inDays(60));
    setOfrExpiresAt(inDays(10));
    setDialog("OF");
  };

  const appLabel = (a: JobApplicationRecord) => `${a.studentName} · ${a.jobTitle}`;

  return (
    <div className="stack">
      {isRecruiter && (
        <div className="row gap-sm justify-end -mt-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={openSchedule}
            disabled={schedulable.length === 0}
            title={schedulable.length === 0 ? "No candidates to interview yet" : undefined}
          >
            <CalendarPlus />
            Schedule interview
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openOffer}
            disabled={offerable.length === 0}
            title={offerable.length === 0 ? "Shortlist a candidate before sending an offer" : undefined}
          >
            <FilePlus2 />
            Send offer
          </button>
        </div>
      )}

      {placementAlert && !dialog && (
        <div className={`alert ${placementAlert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
          {placementAlert.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
          <span>{placementAlert.text.replace(/^BRULE-\d+:\s*/, "")}</span>
        </div>
      )}

      <div className="grid-4">
        <div className="card stat">
          <div className="stat-label">Interviews this week</div>
          <div className="stat-value">{thisWeek}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Waiting on students</div>
          <div className="stat-value">{awaitingStudents}</div>
          {awaitingStudents > 0 && <div className="stat-meta">Slot not yet confirmed</div>}
        </div>
        <div className="card stat">
          <div className="stat-label">Offers out</div>
          <div className="stat-value">{offersOut.length}</div>
          {nextReply && <div className="stat-meta">Next reply due {fmtDate(nextReply)}</div>}
        </div>
        <div className="card stat">
          <div className="stat-label">Offers accepted</div>
          <div className="stat-value">{ofs.filter((o) => o.status === "ACCEPTED").length}</div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "IV"} className={`tab${tab === "IV" ? " active" : ""}`} onClick={() => setTab("IV")}>
          Interviews <span className="count">{ivs.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "OF"} className={`tab${tab === "OF" ? " active" : ""}`} onClick={() => setTab("OF")}>
          Offers <span className="count">{ofs.length}</span>
        </button>
      </div>

      {tab === "IV" && (
        <section className="card">
          {ivs.length === 0 ? (
            <div className="empty">
              <CalendarCheck />
              <h3>No interviews yet</h3>
              <p className="text-[12.5px]">
                {isRecruiter
                  ? apps.length === 0
                    ? "Once students apply to your drives you can schedule interviews here."
                    : "Schedule an interview for a candidate from your drives."
                  : "Interviews scheduled by recruiters show up here."}
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    {!isRecruiter && <th>Company</th>}
                    <th>Drive</th>
                    <th>Round</th>
                    <th>When</th>
                    <th>Panel</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {ivs.map((iv) => {
                    const [label, cls] = IV_STATUS[iv.status] ?? [iv.status, "badge"];
                    return (
                      <tr key={iv.id}>
                        <td>
                          <div className="cell-main">{iv.studentName}</div>
                          <div className="cell-sub mono">{iv.studentRoll}</div>
                        </td>
                        {!isRecruiter && <td>{iv.companyName}</td>}
                        <td>{iv.jobTitle}</td>
                        <td>
                          {ROUND[iv.roundType] ?? iv.roundType}
                          <div className="cell-sub">{iv.mode === "IN_PERSON" ? "In person" : "Online"}</div>
                        </td>
                        <td className="num">
                          {fmtDay(iv.scheduledAt)}
                          <div className="cell-sub">{fmtTime(iv.scheduledAt)}</div>
                        </td>
                        <td>{iv.panelistName || "Not set"}</td>
                        <td>
                          <span className={cls}>{label}</span>
                        </td>
                        <td>
                          {isRecruiter && (
                            <div className="table-actions">
                              {iv.status === "SCHEDULED" && (
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleUpdateInterviewStatus(iv.id, "CONFIRMED")}>
                                  Mark confirmed
                                </button>
                              )}
                              {iv.status === "CONFIRMED" && (
                                <>
                                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleUpdateInterviewStatus(iv.id, "PASSED")}>
                                    Passed
                                  </button>
                                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleUpdateInterviewStatus(iv.id, "FAILED")}>
                                    Not selected
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "OF" && (
        <>
          <section className="card">
            {ofs.length === 0 ? (
              <div className="empty">
                <FilePlus2 />
                <h3>No offers yet</h3>
                <p className="text-[12.5px]">
                  {isRecruiter
                    ? "Send an offer once a candidate is shortlisted or has passed an interview."
                    : "Offers sent by recruiters show up here."}
                </p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      {!isRecruiter && <th>Company</th>}
                      <th>Role</th>
                      <th>Pay</th>
                      <th>Joining</th>
                      <th>Reply by</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ofs.map((o) => {
                      const [label, cls] = OFFER_STATUS[o.status] ?? [o.status, "badge"];
                      return (
                        <tr key={o.id}>
                          <td>
                            <div className="cell-main">{o.studentName}</div>
                            <div className="cell-sub mono">{o.studentRoll}</div>
                          </td>
                          {!isRecruiter && <td>{o.companyName}</td>}
                          <td>
                            {o.roleTitle}
                            <div className="cell-sub">{o.roleType === "FULL_TIME" ? "Full-time" : "Internship"}</div>
                          </td>
                          <td className="num">₹ {o.ctcLpa} LPA</td>
                          <td className="num">{fmtDate(o.joiningDate)}</td>
                          <td className="num">{fmtDate(o.expiresAt)}</td>
                          <td>
                            <span className={cls}>{label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="text-[13px] muted row gap-sm">
            <Info className="w-3.5 h-3.5 shrink-0" />A student can accept only one full-time offer. Once they accept one, their other full-time offers are declined.
          </p>
        </>
      )}

      {dialog && (
        <div
          className="modal-backdrop open"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialog(null);
          }}
        >
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="placement-dialog-title"
            onSubmit={(e) => {
              const ok = dialog === "IV" ? handleScheduleInterview(e) : handleIssueOfferLetter(e);
              if (ok) {
                setDialog(null);
                setTab(dialog);
              }
            }}
          >
            <div className="modal-head">
              <div>
                <h2 id="placement-dialog-title">{dialog === "IV" ? "Schedule an interview" : "Send an offer"}</h2>
                <p>
                  {dialog === "IV"
                    ? "The student is asked to confirm the slot."
                    : "The student can accept or decline until the reply date."}
                </p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setDialog(null)}>
                <X />
              </button>
            </div>
            <div className="modal-body stack">
              {placementAlert?.type === "ERR" && (
                <div className="alert alert-danger" role="alert">
                  <AlertTriangle />
                  <span>{placementAlert.text.replace(/^BRULE-\d+:\s*/, "")}</span>
                </div>
              )}
              {dialog === "IV" ? (
                <div className="form-grid">
                  <div className="field full">
                    <label htmlFor="iv-app">Candidate</label>
                    <select id="iv-app" className="select" value={ivAppId} onChange={(e) => setIvAppId(e.target.value)}>
                      {schedulable.map((a) => (
                        <option key={a.id} value={a.id}>
                          {appLabel(a)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="iv-round">Round</label>
                    <select id="iv-round" className="select" value={ivRoundType} onChange={(e) => setIvRoundType(e.target.value as InterviewRoundOption)}>
                      {(Object.keys(ROUND) as InterviewRoundOption[]).map((k) => (
                        <option key={k} value={k}>
                          {ROUND[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="iv-when">Date and time</label>
                    <input id="iv-when" className="input" type="datetime-local" required value={ivDateTime} onChange={(e) => setIvDateTime(e.target.value)} />
                  </div>
                  <div className="field">
                    <span className="label">Where</span>
                    <div className="segmented self-start">
                      <button type="button" className={ivMode === "ONLINE_MEET" ? "on" : ""} onClick={() => setIvMode("ONLINE_MEET")}>
                        Online
                      </button>
                      <button type="button" className={ivMode === "IN_PERSON" ? "on" : ""} onClick={() => setIvMode("IN_PERSON")}>
                        In person
                      </button>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="iv-panel">Interviewer</label>
                    <input id="iv-panel" className="input" value={ivPanelist} onChange={(e) => setIvPanelist(e.target.value)} placeholder="R. Krishnan" />
                  </div>
                  <div className="field full">
                    <label htmlFor="iv-link">{ivMode === "IN_PERSON" ? "Address" : "Meeting link"}</label>
                    <input
                      id="iv-link"
                      className="input"
                      value={ivMeetingLink}
                      onChange={(e) => setIvMeetingLink(e.target.value)}
                      placeholder={ivMode === "IN_PERSON" ? "Office address" : "https://meet.google.com/..."}
                    />
                  </div>
                </div>
              ) : (
                <div className="form-grid">
                  <div className="field full">
                    <label htmlFor="of-app">Candidate</label>
                    <select id="of-app" className="select" value={ofrAppId} onChange={(e) => setOfrAppId(e.target.value)}>
                      {offerable.map((a) => (
                        <option key={a.id} value={a.id}>
                          {appLabel(a)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="of-ctc">Yearly pay (lakhs)</label>
                    <input id="of-ctc" className="input num" inputMode="decimal" required value={ofrCtcLpa} onChange={(e) => setOfrCtcLpa(e.target.value)} placeholder="9.5" />
                  </div>
                  <div className="field">
                    <label htmlFor="of-join">Joining date</label>
                    <input id="of-join" className="input" type="date" required value={ofrJoiningDate} onChange={(e) => setOfrJoiningDate(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="of-exp">Reply by</label>
                    <input id="of-exp" className="input" type="date" required value={ofrExpiresAt} onChange={(e) => setOfrExpiresAt(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {dialog === "IV" ? "Schedule" : "Send offer"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
