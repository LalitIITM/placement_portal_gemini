import { useState, type ReactNode } from "react";
import { BadgeCheck, ExternalLink, Star, X } from "lucide-react";
import { toGoogleDriveEmbedUrl } from "../utils/validation";
import { formatDate, formatPay, humanize } from "../utils/statusLabels";

type Props = {
  name: string;
  email?: string;
  role?: string;
  status?: string;
  loading?: boolean;
  error?: string | null;
  // The dossier endpoint returns fewer fields for some roles, so every field is optional.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  student?: any | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  registration?: any | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  evaluations?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  jobs?: any[];
  actions?: ReactNode;
  onClose: () => void;
};

const safeUrl = (value: unknown) =>
  typeof value === "string" && /^https?:\/\//i.test(value) ? value : "";

/** Label and value pairs. Empty values are left out. */
function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  const filled = rows.filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false);
  if (filled.length === 0) return <p className="muted text-[13px]">No details added yet.</p>;
  return (
    <dl className="kv">
      {filled.map(([label, value]) => (
        <div key={label} className="contents">
          <dt>{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Links({ items }: { items: Array<[string, unknown]> }) {
  const links = items.map(([label, url]) => [label, safeUrl(url)]).filter(([, url]) => url);
  if (links.length === 0) return null;
  return (
    <div className="row wrap mt-4">
      {links.map(([label, url]) => (
        <a key={label} className="btn btn-secondary btn-sm" href={url} target="_blank" rel="noreferrer">
          {label}
          <ExternalLink />
        </a>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <h3>{title}</h3>
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function ProfileDialog({
  name,
  email,
  role,
  status,
  loading,
  error,
  student: d,
  registration: reg,
  evaluations = [],
  jobs = [],
  actions,
  onClose,
}: Props) {
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
  const p = d?.profile || {};
  const rec = reg?.recruiterProfileDetails;
  const exa = reg?.examinerProfileDetails;
  const mail = String(email || d?.email || "").trim().toLowerCase();
  const roll = String(d?.roll_number || mail.split("@")[0] || "").trim().toLowerCase();

  const results = d
    ? evaluations.filter(
        (ev) =>
          (d.student_id && ev.studentId === d.student_id) ||
          (mail && String(ev.studentEmail || "").trim().toLowerCase() === mail) ||
          (roll && String(ev.studentRoll || "").trim().toLowerCase() === roll),
      )
    : [];
  const conducted = exa
    ? evaluations.filter((ev) => String(ev.examinerEmail || "").toLowerCase() === mail)
    : [];
  const drives = rec
    ? jobs.filter((j) => String(j.postedByEmail || j.recruiterEmail || "").toLowerCase() === mail)
    : [];

  const docButtons = (title: string, url: unknown) => {
    const link = safeUrl(url);
    if (!link) return null;
    const shown = preview?.url === link;
    return (
      <div className="row gap-sm">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setPreview(shown ? null : { title, url: link })}
        >
          {shown ? "Hide preview" : "Preview"}
        </button>
        <a className="btn btn-ghost btn-sm" href={link} target="_blank" rel="noreferrer">
          Open
          <ExternalLink />
        </a>
      </div>
    );
  };

  return (
    <div className="modal-backdrop open z-[110]" role="dialog" aria-modal="true" aria-label={`${name}, profile`}>
      <div className="modal modal-xl">
        <div className="modal-head sticky top-0 z-10 bg-white">
          <div className="min-w-0">
            <div className="row wrap gap-sm">
              <h2>{name}</h2>
              {role && <span className="badge plain">{humanize(role)}</span>}
              {status && status !== "APPROVED" && (
                <span className="badge badge-warning">
                  {status === "PENDING" ? "Waiting for approval" : humanize(status)}
                </span>
              )}
            </div>
            {email && <p className="break-all">{email}</p>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose} data-close>
            <X />
          </button>
        </div>

        <div className="modal-body stack bg-surface-2">
          {loading && <p className="muted text-[13px]">Loading the profile...</p>}
          {error && <div className="alert alert-danger">{error}</div>}

          {preview && (
            <section className="card overflow-hidden">
              <div className="card-head">
                <h3 className="truncate">{preview.title}</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>
                  Hide preview
                </button>
              </div>
              <iframe
                src={toGoogleDriveEmbedUrl(preview.url)}
                title={preview.title}
                className="w-full h-[460px] bg-white"
              />
            </section>
          )}

          {d && (
            <>
              <Section title="Academics">
                <Facts
                  rows={[
                    ["Roll number", d.roll_number && <span className="mono">{String(d.roll_number).toUpperCase()}</span>],
                    ["CGPA", d.cgpa && `${d.cgpa} / 10`],
                    ["Programme", humanize(d.program)],
                    ["Level", humanize(d.current_level)],
                    ["Degree", humanize(d.degree_type)],
                    ["Standing", humanize(d.academic_standing)],
                    ["Backlogs", d.active_backlogs === undefined ? "" : d.active_backlogs ? String(d.active_backlogs) : "None"],
                    ["Looking for", humanize(d.applying_track)],
                    ["Domain", humanize(d.target_domain)],
                  ]}
                />
                {"marksheet_drive_url" in p && (
                  <div className="row-between wrap mt-4">
                    <span className="text-[13px] muted">
                      {p.marksheet_drive_url
                        ? "Grade card"
                        : p.marksheet_file_name
                          ? `Grade card: ${p.marksheet_file_name}, no link saved`
                          : "Grade card not added"}
                    </span>
                    {docButtons("Grade card", p.marksheet_drive_url)}
                  </div>
                )}
              </Section>

              {evaluations.length > 0 && (
                <Section title="Viva results">
                  {results.length === 0 ? (
                    <p className="muted text-[13px]">No viva yet.</p>
                  ) : (
                    <div className="stack">
                      {results.map((ev) => (
                        <div key={ev.id} className="stack-sm">
                          <div className="row-between wrap">
                            <div className="row gap-sm wrap">
                              <span className={ev.isPlacementReady ? "badge badge-success" : "badge badge-warning"}>
                                {ev.isPlacementReady ? "Placement ready" : "Needs another viva"}
                              </span>
                              {ev.performingExceptionallyGood && (
                                <span className="badge plain">
                                  <Star className="text-[#8f6a0a]" /> Exceptional
                                </span>
                              )}
                            </div>
                            <span className="muted text-[12.5px]">{formatDate(ev.evaluatedAt)}</span>
                          </div>
                          <Facts
                            rows={[
                              ["Programming", ev.programmingRating && `${ev.programmingRating} / 5`],
                              ["Data science", ev.dataScienceRating && `${ev.dataScienceRating} / 5`],
                              ["Communication", ev.communicationRating && `${ev.communicationRating} / 5`],
                              ["Skills seen", (ev.skillsets || []).join(", ")],
                              ["Remarks", ev.notes],
                              ["To do next", !ev.isPlacementReady && (ev.remedialTasks || []).join("; ")],
                              ["Examiner", ev.examinerName || ev.examinerEmail],
                            ]}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              )}

              <Section title="Resumes">
                {(d.resumes || []).length === 0 ? (
                  <p className="muted text-[13px]">No resumes added.</p>
                ) : (
                  <ul className="list -m-[18px]">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {d.resumes.map((r: any) => (
                      <li key={r.id || r.file_name} className="list-row wrap">
                        <div className="grow">
                          <div className="list-title row gap-sm wrap">
                            {r.label || r.file_name || "Resume"}
                            {r.is_default && <span className="badge plain">Default</span>}
                          </div>
                          {r.file_name && r.file_name !== r.label && <div className="list-sub">{r.file_name}</div>}
                        </div>
                        {docButtons(r.label || r.file_name || "Resume", r.drive_url)}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section title="About">
                {p.headline && <p className="strong">{p.headline}</p>}
                {p.bio && <p className="mt-1 mb-4 text-[13.5px] text-ink-2">{p.bio}</p>}
                <Facts
                  rows={[
                    ["Personal email", p.personal_email],
                    ["Mobile", p.phone],
                    ["Location", [p.city, p.state].filter(Boolean).join(", ")],
                    ["Category", humanize(p.category)],
                    ["Preferred roles", p.preferred_roles],
                    ["Preferred places", p.preferred_locations],
                    [
                      "Current job",
                      p.is_working_professional &&
                        [
                          p.present_company,
                          humanize(p.work_domain),
                          p.years_of_experience && plural(Number(p.years_of_experience), "year"),
                          p.work_location,
                          p.current_ctc_lpa && `₹${p.current_ctc_lpa} LPA`,
                        ]
                          .filter(Boolean)
                          .join(", "),
                    ],
                    [
                      "Skills",
                      (d.skills || []).length > 0 && (
                        <span className="row wrap gap-sm">
                          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                          {d.skills.map((s: any) => (
                            <span key={s.id || s.skill_name} className="tag gap-1">
                              {s.skill_name}
                              {s.is_verified && <BadgeCheck className="text-success" aria-label="verified" />}
                            </span>
                          ))}
                        </span>
                      ),
                    ],
                  ]}
                />
                <Links
                  items={[
                    ["GitHub", p.github_url],
                    ["LinkedIn", p.linkedin_url],
                    ["Kaggle", p.kaggle_url],
                    ["Portfolio", p.portfolio_url],
                  ]}
                />
              </Section>

              {(d.projects || []).length > 0 && (
                <Section title="Projects">
                  <div className="stack">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {d.projects.map((pr: any) => (
                      <div key={pr.id}>
                        <div className="strong">{pr.title}</div>
                        {pr.description && <p className="text-[13.5px] whitespace-pre-wrap">{pr.description}</p>}
                        {pr.tech_stack && <p className="muted text-[12.5px] mt-1">{pr.tech_stack}</p>}
                        <Links items={[["Code", pr.repo_url], ["Live", pr.live_url]]} />
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {(d.experiences || []).length > 0 && (
                <Section title="Work experience">
                  <div className="stack">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {d.experiences.map((ex: any) => (
                      <div key={ex.id}>
                        <div className="strong">
                          {ex.role_title}, {ex.organization}
                        </div>
                        <p className="muted text-[12.5px]">
                          {[
                            humanize(ex.experience_type),
                            formatDate(ex.start_date),
                            ex.is_current ? "current" : formatDate(ex.end_date),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {ex.description && <p className="mt-1 text-[13.5px] whitespace-pre-wrap">{ex.description}</p>}
                      </div>
                    ))}
                  </div>
                </Section>
              )}
            </>
          )}

          {!d && rec && (
            <>
              <Section title="Company">
                {rec.companyOverview && <p className="mb-4 text-[13.5px]">{rec.companyOverview}</p>}
                <Facts
                  rows={[
                    ["Company", rec.companyName],
                    ["Type", humanize(rec.companyType)],
                    ["Size", rec.companySize],
                    ["Founded", rec.foundedYear],
                    ["Head office", rec.headquartersLocation],
                    ["CIN or GST", rec.cinOrGstNumber],
                    ["Contact's role", rec.designation],
                    ["Mobile", rec.mobileNumber],
                  ]}
                />
                <Links
                  items={[
                    ["Website", rec.companyWebsite],
                    ["Company LinkedIn", rec.companyLinkedinUrl],
                    ["Recruiter LinkedIn", rec.linkedinUrl],
                  ]}
                />
              </Section>
              <Section title="Hiring plan">
                <Facts
                  rows={[
                    ["Hiring for", rec.hiringMode === "BOTH" ? "Internships and full-time" : humanize(rec.hiringMode)],
                    ["Roles", rec.targetRoles],
                    ["Headcount", rec.expectedHeadcount],
                    ["Pay", formatPay(rec.compensationRange)],
                    ["Work mode", humanize(rec.workMode)],
                    ["Locations", rec.hiringLocations],
                    ["Drives posted", drives.map((j) => j.title).join(", ")],
                  ]}
                />
              </Section>
            </>
          )}

          {!d && exa && (
            <Section title="Examiner details">
              <Facts
                rows={[
                  ["Category", humanize(exa.category)],
                  ["Organisation", exa.organization || reg?.orgOrDept],
                  ["Designation", exa.designation],
                  ["Mobile", exa.mobileNumber],
                  ["Experience", exa.yearsExperience && `${exa.yearsExperience} years`],
                  ["Domain", exa.evaluationDomain === "BOTH" ? "Data science and software development" : humanize(exa.evaluationDomain)],
                  ["Specialisations", exa.specializations],
                  ["Vivas per week", exa.weeklyVivaCapacity],
                  ["Preferred time", exa.preferredTimeWindow],
                  ["Conflict of interest", exa.coiAccepted ? "Declaration accepted" : "Declaration not accepted"],
                  ["Vivas held", conducted.length || ""],
                ]}
              />
              <Links
                items={[
                  ["LinkedIn", exa.linkedinUrl],
                  ["Portfolio", exa.portfolioOrScholarUrl],
                  ["CV", exa.cvDriveUrl],
                ]}
              />
            </Section>
          )}

          {!d && !rec && !exa && reg && !loading && !error && (
            <Section title="Account">
              <Facts
                rows={[
                  ["Department", reg.orgOrDept],
                  ["Registered", reg.submittedAt],
                  ["Approved by", reg.reviewedBy],
                ]}
              />
            </Section>
          )}
        </div>
        {actions && <div className="modal-foot">{actions}</div>}
      </div>
    </div>
  );
}
