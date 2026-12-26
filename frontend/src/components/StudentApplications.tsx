import { useState } from "react";
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  ExternalLink,
  Gift,
  Send,
  Video,
} from "lucide-react";
import type {
  ActiveTab,
  AppStatusOption,
  InterviewScheduleRecord,
  JobApplicationRecord,
  OfferLetterRecord,
} from "../types/portal";

type Props = {
  applications: JobApplicationRecord[];
  interviews: InterviewScheduleRecord[];
  offers: OfferLetterRecord[];
  onRespondToOffer: (offerId: string, decision: "ACCEPTED" | "DECLINED") => void;
  alert: { type: "OK" | "ERR"; text: string } | null;
  onNavigate: (tab: ActiveTab) => void;
};

const STATUS: Record<AppStatusOption, { label: string; cls: string }> = {
  APPLIED: { label: "Applied", cls: "badge" },
  SHORTLISTED: { label: "Shortlisted", cls: "badge badge-brand" },
  INTERVIEW_SCHEDULED: { label: "Interview scheduled", cls: "badge badge-info" },
  OFFERED: { label: "Offer received", cls: "badge badge-success" },
  OFFER_ACCEPTED: { label: "Offer accepted", cls: "badge badge-success" },
  REJECTED: { label: "Not selected", cls: "badge badge-danger" },
  WITHDRAWN: { label: "Withdrawn", cls: "badge" },
};

const STAGES = ["Applied", "Shortlisted", "Interview", "Offer", "Accepted"];
const STAGE_INDEX: Record<AppStatusOption, number> = {
  APPLIED: 0,
  SHORTLISTED: 1,
  INTERVIEW_SCHEDULED: 2,
  OFFERED: 3,
  OFFER_ACCEPTED: 4,
  REJECTED: -1,
  WITHDRAWN: -1,
};

const ROUND: Record<string, string> = {
  TECHNICAL_1: "Technical interview",
  TECHNICAL_2: "Second technical interview",
  MANAGERIAL: "Manager interview",
  HR_FINAL: "HR interview",
};

const plain = (text: string) => text.replace(/^BRULE-\d+[^:]*:\s*/, "");

function initials(name: string) {
  const words = name.replace(/[^A-Za-z\s]/g, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, 2)).toUpperCase();
}

function when(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function day(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function StudentApplications({
  applications,
  interviews,
  offers,
  onRespondToOffer,
  alert,
  onNavigate,
}: Props) {
  const [tab, setTab] = useState<"APPS" | "INTERVIEWS" | "OFFERS">("APPS");
  const [confirming, setConfirming] = useState<{ id: string; decision: "ACCEPTED" | "DECLINED" } | null>(null);

  const upcoming = [...interviews].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const openOffers = offers.filter((o) => o.status === "ISSUED");

  const nextInterviewFor = (app: JobApplicationRecord) =>
    upcoming.find(
      (iv) =>
        (iv.applicationId === app.id ||
          (iv.companyName === app.companyName && iv.jobTitle === app.jobTitle)) &&
        new Date(iv.scheduledAt).getTime() >= Date.now(),
    );

  return (
    <div className="stack">
      {alert && (
        <div className={`alert ${alert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
          {alert.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
          <span>{plain(alert.text)}</span>
        </div>
      )}

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "APPS"} className={`tab${tab === "APPS" ? " active" : ""}`} onClick={() => setTab("APPS")}>
          Applications <span className="count">{applications.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "INTERVIEWS"} className={`tab${tab === "INTERVIEWS" ? " active" : ""}`} onClick={() => setTab("INTERVIEWS")}>
          Interviews <span className="count">{interviews.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "OFFERS"} className={`tab${tab === "OFFERS" ? " active" : ""}`} onClick={() => setTab("OFFERS")}>
          Offers <span className="count">{offers.length}</span>
          {openOffers.length > 0 && <span className="sr-only"> ({openOffers.length} waiting for a reply)</span>}
        </button>
      </div>

      {tab === "APPS" &&
        (applications.length === 0 ? (
          <section className="card">
            <div className="empty">
              <Send />
              <h3>No applications yet</h3>
              <p className="text-[12.5px]">Apply to a drive from the Jobs page and it will show up here.</p>
              <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => onNavigate("RECRUITMENT")}>
                Browse jobs
              </button>
            </div>
          </section>
        ) : (
          [...applications]
            .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt))
            .map((app) => {
              const stage = STAGE_INDEX[app.status];
              const closed = stage < 0;
              const iv = nextInterviewFor(app);
              return (
                <section key={app.id} className="card">
                  <div className="card-body">
                    <div className="row-between mb-4 gap-3">
                      <div className="row min-w-0">
                        <span className="logo-tile">{initials(app.companyName)}</span>
                        <div className="min-w-0">
                          <h2 className="truncate">{app.jobTitle}</h2>
                          <div className="text-[12.5px] muted">
                            {app.companyName} · {app.roleType === "FULL_TIME" ? "Full-time" : "Internship"} · {app.resumeTitle}
                          </div>
                        </div>
                      </div>
                      <span className={STATUS[app.status].cls}>{STATUS[app.status].label}</span>
                    </div>
                    {closed ? (
                      <p className="text-[12.5px] muted">
                        {app.status === "REJECTED"
                          ? "The recruiter has closed this application."
                          : "You withdrew this application."}
                      </p>
                    ) : (
                      <div className="steps overflow-x-auto">
                        {STAGES.map((label, i) => (
                          <div key={label} className="contents">
                            <div className={`step${i < stage ? " done" : i === stage ? " now" : ""}`}>
                              <span className="step-dot">{i < stage ? <Check className="w-3 h-3" /> : i + 1}</span>
                              {label}
                            </div>
                            {i < STAGES.length - 1 && <div className={`step-line${i < stage ? " done" : ""}`} />}
                          </div>
                        ))}
                      </div>
                    )}
                    {iv && (
                      <div className="alert alert-brand mt-4">
                        <CalendarCheck />
                        <div>
                          <span className="strong">
                            {ROUND[iv.roundType] ?? "Interview"} on {when(iv.scheduledAt)}.
                          </span>{" "}
                          Details are in the Interviews tab.
                        </div>
                      </div>
                    )}
                    {app.status === "OFFERED" && (
                      <div className="alert alert-success mt-4">
                        <Gift />
                        <div>
                          You have an offer. <button type="button" className="link-btn" onClick={() => setTab("OFFERS")}>Reply in the Offers tab</button>.
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              );
            })
        ))}

      {tab === "INTERVIEWS" && (
        <section className="card">
          {upcoming.length === 0 ? (
            <div className="empty">
              <Video />
              <h3>No interviews yet</h3>
              <p className="text-[12.5px]">When a recruiter books an interview it will appear here.</p>
            </div>
          ) : (
            <ul className="list">
              {upcoming.map((iv) => {
                const past = new Date(iv.scheduledAt).getTime() < Date.now();
                return (
                  <li key={iv.id} className="list-row">
                    <div className={`icon-tile${past ? "" : " blue"}`}>
                      <Video />
                    </div>
                    <div className="grow">
                      <div className="list-title">
                        {ROUND[iv.roundType] ?? "Interview"}, {iv.companyName}
                      </div>
                      <div className="list-sub">
                        {iv.jobTitle} · {when(iv.scheduledAt)} · {iv.mode === "ONLINE_MEET" ? "Online" : "In person"}
                        {iv.panelistName ? ` · with ${iv.panelistName}` : ""}
                      </div>
                    </div>
                    {iv.status === "PASSED" && <span className="badge badge-success">Cleared</span>}
                    {iv.status === "FAILED" && <span className="badge badge-danger">Not cleared</span>}
                    {!past && iv.mode === "ONLINE_MEET" && iv.meetingLink && (
                      <a className="btn btn-secondary btn-sm" href={iv.meetingLink} target="_blank" rel="noreferrer">
                        Join
                        <ExternalLink />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {tab === "OFFERS" &&
        (offers.length === 0 ? (
          <section className="card">
            <div className="empty">
              <Gift />
              <h3>No offers yet</h3>
              <p className="text-[12.5px]">Offers from recruiters will appear here for you to accept or decline.</p>
            </div>
          </section>
        ) : (
          offers.map((o) => (
            <section key={o.id} className="card">
              <div className="card-body stack-sm">
                <div className="row-between gap-3">
                  <div className="row min-w-0">
                    <span className="logo-tile">{initials(o.companyName)}</span>
                    <div className="min-w-0">
                      <h2 className="truncate">{o.roleTitle}</h2>
                      <div className="text-[12.5px] muted">
                        {o.companyName} · {o.roleType === "FULL_TIME" ? "Full-time" : "Internship"}
                      </div>
                    </div>
                  </div>
                  <span
                    className={
                      o.status === "ACCEPTED" ? "badge badge-success" : o.status === "DECLINED" ? "badge" : "badge badge-warning"
                    }
                  >
                    {o.status === "ACCEPTED" ? "Accepted" : o.status === "DECLINED" ? "Declined" : "Waiting for you"}
                  </span>
                </div>
                <dl className="kv mt-2" style={{ gridTemplateColumns: "120px 1fr" }}>
                  <dt>Pay</dt>
                  <dd>₹ {o.ctcLpa} LPA</dd>
                  <dt>Joining date</dt>
                  <dd>{day(o.joiningDate)}</dd>
                  {o.status === "ISSUED" && (
                    <>
                      <dt>Reply by</dt>
                      <dd>{day(o.expiresAt)}</dd>
                    </>
                  )}
                </dl>
              </div>
              {o.status === "ISSUED" && (
                <div className="card-foot justify-end gap-2 flex-wrap">
                  {confirming?.id === o.id ? (
                    <>
                      <span className="text-[12.5px] muted mr-auto">
                        {confirming.decision === "DECLINED"
                          ? "Decline this offer? You can't undo this."
                          : o.roleType === "FULL_TIME"
                            ? "Accepting closes your other full-time offers. You can't undo this."
                            : "Accept this offer? You can't undo this."}
                      </span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          onRespondToOffer(o.id, confirming.decision);
                          setConfirming(null);
                        }}
                      >
                        {confirming.decision === "DECLINED" ? "Yes, decline" : "Yes, accept"}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming({ id: o.id, decision: "DECLINED" })}>
                        Decline
                      </button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setConfirming({ id: o.id, decision: "ACCEPTED" })}>
                        Accept offer
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
          ))
        ))}
    </div>
  );
}
