import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Download,
  MapPin,
  Search,
  Send,
  XCircle,
} from "lucide-react";
import type {
  JobApplicationRecord,
  JobDriveItem,
  ResumeItem,
} from "../types/portal";
import type { EligibilityResult } from "../utils/eligibilityEngine";

type Props = {
  jobs: JobDriveItem[];
  applications: JobApplicationRecord[];
  resumes: ResumeItem[];
  selectedResumeId: string;
  onSelectResume: (id: string) => void;
  evaluate: (job: JobDriveItem) => EligibilityResult;
  onApply: (job: JobDriveItem) => void;
  alert: { type: "OK" | "ERR"; text: string } | null;
};

const WORK_MODE: Record<string, string> = {
  HYBRID: "Hybrid",
  ONSITE: "On-site",
  REMOTE: "Remote",
};

/** Strip the BRULE tag for display; the tag stays in the data and audit log. */
const plainReason = (r: string) => r.replace(/^BRULE-\d+:\s*/, "");

function initials(name: string) {
  const words = name.replace(/[^A-Za-z\s]/g, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, 2)).toUpperCase();
}

function formatDate(value?: string) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function isClosed(value?: string) {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  d.setHours(23, 59, 59, 999);
  return d.getTime() < Date.now();
}

function cleanTitle(title: string) {
  return title.replace(/\s+—\s+/g, " · ");
}

export default function StudentJobs({
  jobs,
  applications,
  resumes,
  selectedResumeId,
  onSelectResume,
  evaluate,
  onApply,
  alert,
}: Props) {
  const [query, setQuery] = useState("");
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const appliedByJob = useMemo(() => {
    const map = new Map<string, JobApplicationRecord>();
    applications.forEach((a) => map.set(a.jobId, a));
    return map;
  }, [applications]);

  const rows = useMemo(
    () => jobs.map((job) => ({ job, elig: evaluate(job), applied: appliedByJob.get(job.id) })),
    [jobs, evaluate, appliedByJob],
  );

  const visible = rows.filter(({ job, elig, applied }) => {
    if (onlyEligible && !elig.eligible && !applied) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${job.title} ${job.companyName} ${job.location} ${job.requiredSkillTags.join(" ")}`
      .toLowerCase()
      .includes(q);
  });

  const selected =
    visible.find((r) => r.job.id === selectedId) || visible[0] || null;

  const statusBadge = (r: (typeof rows)[number]) => {
    if (r.applied) return <span className="badge badge-info">Applied</span>;
    if (isClosed(r.job.applicationDeadline)) return <span className="badge">Closed</span>;
    if (r.elig.eligible) return <span className="badge badge-success">You can apply</span>;
    return <span className="badge badge-warning">Not yet</span>;
  };

  return (
    <div className="stack">
      {alert && (
        <div className={`alert ${alert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
          {alert.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
          <span>{plainReason(alert.text)}</span>
        </div>
      )}

      <div className="grid-main">
        <section className="card">
          <div className="toolbar">
            <div className="input-icon">
              <Search />
              <input
                className="input"
                placeholder="Search role, company or skill"
                aria-label="Search jobs"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <label className="check ml-auto text-[12.5px]">
              <input
                type="checkbox"
                checked={onlyEligible}
                onChange={(e) => setOnlyEligible(e.target.checked)}
              />
              Only jobs I can apply to
            </label>
          </div>

          {visible.length === 0 ? (
            <div className="empty">
              <Briefcase />
              <h3>{jobs.length === 0 ? "No drives for your track yet" : "No jobs match"}</h3>
              <p className="text-[12.5px]">
                {jobs.length === 0
                  ? "New drives in your domain and track will show up here."
                  : "Try a different search or clear the filter."}
              </p>
            </div>
          ) : (
            <div role="listbox" aria-label="Jobs">
              {visible.map((r) => (
                <article
                  key={r.job.id}
                  role="option"
                  aria-selected={selected?.job.id === r.job.id}
                  tabIndex={0}
                  className={`job list-row cursor-pointer${selected?.job.id === r.job.id ? " selected" : ""}`}
                  style={{ display: "grid" }}
                  onClick={() => setSelectedId(r.job.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(r.job.id);
                    }
                  }}
                >
                  <span className="logo-tile">{initials(r.job.companyName)}</span>
                  <div className="min-w-0">
                    <div className="row gap-sm flex-wrap">
                      <span className="job-title">{cleanTitle(r.job.title)}</span>
                      {statusBadge(r)}
                    </div>
                    <div className="text-[12.5px]">{r.job.companyName}</div>
                    <div className="job-meta">
                      <span>
                        <Briefcase />
                        {r.job.roleType === "FULL_TIME" ? "Full-time" : "Internship"}
                      </span>
                      <span>
                        <MapPin />
                        {r.job.location}
                        {r.job.workMode ? ` · ${WORK_MODE[r.job.workMode]}` : ""}
                      </span>
                      {r.job.applicationDeadline && (
                        <span>
                          <Calendar />
                          {isClosed(r.job.applicationDeadline) ? "Closed" : "Closes"}{" "}
                          {formatDate(r.job.applicationDeadline)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="job-side">
                    <span className="ctc">{r.job.compensation}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {selected && (
          <aside className="card self-start sticky top-20">
            <div className="detail-head">
              <span className="logo-tile">{initials(selected.job.companyName)}</span>
              <div className="grow min-w-0">
                <h2>{cleanTitle(selected.job.title)}</h2>
                <div className="text-[12.5px] muted">
                  {selected.job.companyName} · {selected.job.location}
                </div>
              </div>
            </div>

            <div className="card-body stack-sm">
              <div className="grid grid-cols-2 gap-[10px]">
                <div>
                  <div className="upper">Pay</div>
                  <div className="strong">{selected.job.compensation}</div>
                </div>
                <div>
                  <div className="upper">Openings</div>
                  <div className="strong">{selected.job.openingsCount ?? "Not stated"}</div>
                </div>
                <div>
                  <div className="upper">Work mode</div>
                  <div className="strong">
                    {selected.job.workMode ? WORK_MODE[selected.job.workMode] : "Not stated"}
                  </div>
                </div>
                <div>
                  <div className="upper">Deadline</div>
                  <div className="strong">
                    {selected.job.applicationDeadline
                      ? formatDate(selected.job.applicationDeadline)
                      : "Open"}
                  </div>
                </div>
              </div>

              <hr className="divider" />
              <div className="section-title">Eligibility</div>
              <ul className="stack-sm text-[12.5px] list-none p-0 m-0">
                {selected.elig.checks.map((c) => (
                  <li key={c.label} className="row">
                    {c.ok ? (
                      <CheckCircle2 className="text-success shrink-0" />
                    ) : (
                      <XCircle className="text-danger shrink-0" />
                    )}
                    <span>{c.label}</span>
                    {c.yours && <span className="muted ml-auto">You: {c.yours}</span>}
                  </li>
                ))}
              </ul>

              {selected.job.selectionRounds && (
                <>
                  <hr className="divider" />
                  <div className="section-title">Selection rounds</div>
                  <ol className="text-[12.5px] m-0 pl-[18px] grid gap-1">
                    {selected.job.selectionRounds
                      .split(/\n|,|→|->|;/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((round) => (
                        <li key={round}>{round}</li>
                      ))}
                  </ol>
                </>
              )}

              <hr className="divider" />
              <div className="section-title">About the role</div>
              <p className="text-[12.5px]">{selected.job.description}</p>
              {selected.job.requiredSkillTags.length > 0 && (
                <div className="row flex-wrap gap-sm mt-2">
                  {selected.job.requiredSkillTags.map((t) => (
                    <span key={t} className="tag">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {selected.job.jdText && (
                <details className="text-[12.5px] mt-2">
                  <summary className="cursor-pointer font-semibold text-maroon-700">
                    Full job description
                  </summary>
                  <p className="mt-2 whitespace-pre-line">{selected.job.jdText}</p>
                </details>
              )}
              {selected.job.jdPdfDataUrl && (
                <a
                  className="text-[12.5px] mt-2 row gap-sm font-semibold"
                  href={selected.job.jdPdfDataUrl}
                  download={selected.job.jdPdfName || `${selected.job.jobCode}_JD.pdf`}
                >
                  <Download />
                  Job description (PDF)
                </a>
              )}
            </div>

            <div className="card-foot flex-col items-stretch gap-2">
              {selected.applied ? (
                <div className="text-[12.5px] muted text-center">
                  You applied with {selected.applied.resumeTitle}.
                </div>
              ) : selected.elig.eligible && !isClosed(selected.job.applicationDeadline) ? (
                <>
                  {resumes.length > 1 && (
                    <select
                      className="select"
                      aria-label="Resume to send"
                      value={selectedResumeId || resumes[0]?.id}
                      onChange={(e) => onSelectResume(e.target.value)}
                    >
                      {resumes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => onApply(selected.job)}>
                    <Send />
                    Apply
                  </button>
                </>
              ) : (
                <p className="text-[12.5px] muted text-center">
                  {isClosed(selected.job.applicationDeadline)
                    ? "Applications for this drive have closed."
                    : `${selected.elig.reasons.length === 1 ? "One requirement" : `${selected.elig.reasons.length} requirements`} left before you can apply.`}
                </p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
