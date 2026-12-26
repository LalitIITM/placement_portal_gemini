import {
  ArrowRight,
  Award,
  Briefcase,
  CalendarClock,
  Circle,
  FileText,
  GraduationCap,
  Send,
  Video,
} from "lucide-react";
import type {
  ActiveTab,
  AppStatusOption,
  InterviewScheduleRecord,
  JobApplicationRecord,
  JobDriveItem,
  OfferLetterRecord,
} from "../types/portal";

export type TrainingSnapshot = {
  l1Pct: number;
  l1Passed: boolean;
  l2Pct: number;
  l2Passed: boolean;
  l3PreSessionPassed: boolean;
  earnedPointsForTrack: number;
  requiredTotalPoints: number;
  meetsTableMinimums: boolean;
  eligibleForOneOnOne: boolean;
  oneOnOneCleared: boolean;
  overallPlacementReady: boolean;
};

type Props = {
  name: string;
  training: TrainingSnapshot;
  quizPassed: boolean;
  eligibleJobs: JobDriveItem[];
  matchingJobs: JobDriveItem[];
  applications: JobApplicationRecord[];
  interviews: InterviewScheduleRecord[];
  offers: OfferLetterRecord[];
  resumeCount: number;
  hasGradeCard: boolean;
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

function shortDate(value: string | undefined) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function dateTime(value: string) {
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

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function StudentOverview({
  name,
  training: t,
  quizPassed,
  eligibleJobs,
  matchingJobs,
  applications,
  interviews,
  offers,
  resumeCount,
  hasGradeCard,
  onNavigate,
}: Props) {
  const firstName = name.trim().split(/\s+/)[0] || "there";
  const now = Date.now();
  const upcomingInterviews = interviews
    .filter((iv) => new Date(iv.scheduledAt).getTime() >= now)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const openOffers = offers.filter((o) => o.status === "ISSUED");
  const appliedJobIds = new Set(applications.map((a) => a.jobId));
  const deadlines = eligibleJobs
    .filter(
      (j) =>
        !appliedJobIds.has(j.id) &&
        j.applicationDeadline &&
        new Date(j.applicationDeadline).getTime() >= now,
    )
    .sort((a, b) => (a.applicationDeadline || "").localeCompare(b.applicationDeadline || ""))
    .slice(0, 3);

  const steps = [
    t.l1Passed,
    t.l2Passed,
    t.l3PreSessionPassed,
    t.meetsTableMinimums,
    quizPassed,
    t.oneOnOneCleared,
  ];
  const readinessPct = Math.round((steps.filter(Boolean).length / steps.length) * 100);
  const pointsLeft = Math.max(0, t.requiredTotalPoints - t.earnedPointsForTrack);

  const summary = (() => {
    const parts: string[] = [];
    if (upcomingInterviews.length) {
      parts.push(
        `You have ${upcomingInterviews.length === 1 ? "one interview" : `${upcomingInterviews.length} interviews`} coming up`,
      );
    }
    if (openOffers.length) {
      parts.push(
        `${openOffers.length === 1 ? "an offer" : `${openOffers.length} offers`} waiting for your answer`,
      );
    }
    if (!t.overallPlacementReady) {
      parts.push(
        t.eligibleForOneOnOne
          ? "your viva is the next step"
          : "a few training steps left before your viva",
      );
    }
    if (parts.length === 0) return "You're placement ready. Keep an eye on new drives.";
    const sentence = parts.join(", ");
    return sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";
  })();

  const todos: Array<{ title: string; sub: string; tab: ActiveTab }> = [];
  openOffers.forEach((o) =>
    todos.push({
      title: `Reply to the ${o.companyName} offer`,
      sub: `${o.roleTitle} · answer by ${shortDate(o.expiresAt)}`,
      tab: "APPLICATIONS",
    }),
  );
  if (pointsLeft > 0) {
    todos.push({
      title: `Earn ${pointsLeft} more activity ${pointsLeft === 1 ? "point" : "points"}`,
      sub: `You need ${t.requiredTotalPoints} to book the viva`,
      tab: "TRAINING",
    });
  }
  if (!quizPassed) {
    todos.push({
      title: "Pass your domain quiz",
      sub: "15 questions, pass mark 75%",
      tab: "TRAINING",
    });
  }
  if (resumeCount === 0) {
    todos.push({ title: "Add a resume", sub: "You can keep up to three", tab: "IDENTITY" });
  }
  if (!hasGradeCard) {
    todos.push({
      title: "Link your grade card",
      sub: "Recruiters check it before shortlisting",
      tab: "IDENTITY",
    });
  }

  const levels = [
    {
      name: "Level 1",
      sub: "Soft skills",
      pct: t.l1Pct,
      state: t.l1Passed ? "done" : "current",
    },
    {
      name: "Level 2",
      sub: "Focus finder",
      pct: t.l2Pct,
      state: t.l2Passed ? "done" : t.l1Passed ? "current" : "locked",
    },
    {
      name: "Level 3",
      sub: "Hire tracking",
      pct: t.oneOnOneCleared ? 100 : t.l3PreSessionPassed ? 66 : 0,
      state: t.oneOnOneCleared
        ? "done"
        : t.l1Passed && t.l2Passed
          ? "current"
          : "locked",
    },
  ] as const;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>
            {greeting()}, {firstName}
          </h1>
          <p>{summary}</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate("TRAINING")}>
            <GraduationCap />
            Continue training
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate("RECRUITMENT")}>
            <Briefcase />
            Browse jobs
          </button>
        </div>
      </div>

      <div className="grid-4">
        <div className="card stat">
          <div className="stat-label">
            <Briefcase />
            Jobs you can apply to
          </div>
          <div className="stat-value">{eligibleJobs.length}</div>
          <div className="stat-meta">
            {matchingJobs.length} open in your domain and track
          </div>
        </div>
        <div className="card stat">
          <div className="stat-label">
            <Send />
            Applications
          </div>
          <div className="stat-value">{applications.length}</div>
          <div className="stat-meta">
            {upcomingInterviews.length} interview{upcomingInterviews.length === 1 ? "" : "s"},{" "}
            {openOffers.length} offer{openOffers.length === 1 ? "" : "s"} to answer
          </div>
        </div>
        <div className="card stat">
          <div className="stat-label">
            <Award />
            Activity points
          </div>
          <div className="stat-value">
            {t.earnedPointsForTrack} <small>/ {t.requiredTotalPoints}</small>
          </div>
          <div className="stat-meta">
            {pointsLeft > 0 ? `${pointsLeft} more to clear the requirement` : "Requirement met"}
          </div>
        </div>
        <div className="card stat">
          <div className="stat-label">
            <FileText />
            Resumes
          </div>
          <div className="stat-value">
            {resumeCount} <small>/ 3</small>
          </div>
          <div className="stat-meta">
            {resumeCount < 3 ? `Room for ${3 - resumeCount} more` : "All three slots used"}
          </div>
        </div>
      </div>

      <div className="grid-main">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Placement readiness</h2>
                <p>Finish all three levels, your activity points and the domain quiz to unlock the viva.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("TRAINING")}>
                View details <ArrowRight />
              </button>
            </div>
            <div className="card-body">
              <div className="row items-center" style={{ gap: 24 }}>
                <div
                  className="ring-chart"
                  style={{ ["--p" as string]: readinessPct }}
                  role="img"
                  aria-label={`${readinessPct}% ready`}
                >
                  <span className="ring-chart-value">{readinessPct}%</span>
                </div>
                <div className="levels flex-1">
                  {levels.map((lv) => (
                    <div key={lv.name} className={`level ${lv.state}`}>
                      <div className="level-top">
                        <span className="strong">{lv.name}</span>
                        <span
                          className={
                            lv.state === "done"
                              ? "badge badge-success"
                              : lv.state === "current"
                                ? "badge badge-brand"
                                : "badge"
                          }
                        >
                          {lv.state === "done" ? "Passed" : lv.state === "current" ? "In progress" : "Locked"}
                        </span>
                      </div>
                      <div className="text-[12.5px] muted">
                        {lv.sub} · {Math.round(lv.pct)}%
                      </div>
                      <div className={`progress progress-sm mt-2${lv.state === "done" ? " success" : ""}`}>
                        <span style={{ width: `${Math.min(100, Math.max(0, lv.pct))}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2>Your applications</h2>
                <p>Latest status from each recruiter.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("APPLICATIONS")}>
                All applications <ArrowRight />
              </button>
            </div>
            {applications.length === 0 ? (
              <div className="empty">
                <Send />
                <h3>No applications yet</h3>
                <p className="text-[12.5px]">Drives you qualify for are listed under Jobs.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Role</th>
                      <th>Type</th>
                      <th>Applied</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...applications]
                      .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt))
                      .slice(0, 5)
                      .map((app) => (
                        <tr key={app.id}>
                          <td>
                            <div className="cell-main">{app.jobTitle}</div>
                            <div className="cell-sub">{app.companyName}</div>
                          </td>
                          <td>{app.roleType === "FULL_TIME" ? "Full-time" : "Internship"}</td>
                          <td className="num">{shortDate(app.appliedAt)}</td>
                          <td>
                            <span className={STATUS[app.status].cls}>{STATUS[app.status].label}</span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Coming up</h2>
            </div>
            {upcomingInterviews.length === 0 && deadlines.length === 0 ? (
              <div className="empty">
                <CalendarClock />
                <p className="text-[12.5px]">No interviews or deadlines coming up.</p>
              </div>
            ) : (
              <ul className="list">
                {upcomingInterviews.slice(0, 3).map((iv) => (
                  <li key={iv.id} className="list-row">
                    <div className="icon-tile">
                      <Video />
                    </div>
                    <div className="grow">
                      <div className="list-title">Interview, {iv.companyName}</div>
                      <div className="list-sub">
                        {dateTime(iv.scheduledAt)} · {iv.mode === "ONLINE_MEET" ? "Online" : "In person"}
                      </div>
                    </div>
                  </li>
                ))}
                {deadlines.map((j) => (
                  <li key={j.id} className="list-row">
                    <div className="icon-tile blue">
                      <CalendarClock />
                    </div>
                    <div className="grow">
                      <div className="list-title">Application deadline, {j.companyName}</div>
                      <div className="list-sub">
                        {j.title} · {shortDate(j.applicationDeadline)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>To do</h2>
              {todos.length > 0 && (
                <span className="badge badge-warning plain">{todos.length} open</span>
              )}
            </div>
            {todos.length === 0 ? (
              <div className="empty">
                <p className="text-[12.5px]">Nothing to do right now.</p>
              </div>
            ) : (
              <ul className="list">
                {todos.map((todo) => (
                  <li key={todo.title} className="list-row">
                    <Circle className="text-faint" />
                    <button type="button" className="grow text-left" onClick={() => onNavigate(todo.tab)}>
                      <div className="list-title">{todo.title}</div>
                      <div className="list-sub">{todo.sub}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
