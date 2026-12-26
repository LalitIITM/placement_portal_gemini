import { useEffect, useState } from "react";
import { Briefcase, Building2, CheckCircle2, Clock, FileCheck2, Users } from "lucide-react";
import type {
  JobApplicationRecord,
  JobDriveItem,
  OfferLetterRecord,
  RecruiterOnboardingDetails,
  RegistrationRequestRecord,
} from "../types/portal";

const EMPTY: RecruiterOnboardingDetails = {
  mobileNumber: "",
  companyName: "",
  companyType: "PRODUCT",
  companySize: "",
  foundedYear: "",
  companyWebsite: "",
  companyLinkedinUrl: "",
  cinOrGstNumber: "",
  headquartersLocation: "",
  hiringLocations: "",
  workMode: "HYBRID",
  companyOverview: "",
  designation: "",
  linkedinUrl: "",
  hiringMode: "BOTH",
  targetRoles: "",
  expectedHeadcount: "",
  compensationRange: "",
  policyAccepted: false,
};

const COMPANY_TYPES: Array<[RecruiterOnboardingDetails["companyType"], string]> = [
  ["PRODUCT", "Product company"],
  ["MNC_ENTERPRISE", "Large enterprise"],
  ["STARTUP", "Startup"],
  ["CONSULTING_ANALYTICS", "Consulting or analytics"],
  ["RESEARCH_PSU", "Research or public sector"],
];

function initials(name: string) {
  const words = name.replace(/[^A-Za-z\s]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function RecruiterCompanyPortal({ ctx }: { ctx: any }) {
  const { user, registrations, setRegistrations, appendAudit } = ctx;
  const jobs: JobDriveItem[] = ctx.jobs || [];
  const applications: JobApplicationRecord[] = ctx.applications || [];
  const offers: OfferLetterRecord[] = ctx.offers || [];

  const reg: RegistrationRequestRecord | undefined = registrations.find(
    (r: RegistrationRequestRecord) =>
      r.email.toLowerCase() === user.email.toLowerCase() && r.role === "RECRUITER",
  );
  const saved: RecruiterOnboardingDetails = { ...EMPTY, ...(reg?.recruiterProfileDetails || {}) };

  const [draft, setDraft] = useState<RecruiterOnboardingDetails>(saved);
  const [notice, setNotice] = useState<string | null>(null);
  const savedKey = JSON.stringify(saved);
  useEffect(() => {
    setDraft(JSON.parse(savedKey));
  }, [savedKey]);

  const dirty = JSON.stringify(draft) !== savedKey;
  const set = <K extends keyof RecruiterOnboardingDetails>(key: K, value: RecruiterOnboardingDetails[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setNotice(null);
  };

  const companyKey = (draft.companyName || saved.companyName).trim().toLowerCase();
  const myJobs = jobs.filter(
    (j) =>
      j.postedByEmail?.toLowerCase() === user.email.toLowerCase() ||
      (companyKey && j.companyName.toLowerCase().includes(companyKey)),
  );
  const myJobIds = new Set(myJobs.map((j) => j.id));
  const myApps = applications.filter((a) => myJobIds.has(a.jobId));
  const myAppIds = new Set(myApps.map((a) => a.id));
  const myOffers = offers.filter((o) => myAppIds.has(o.applicationId));
  const openDrives = myJobs.filter((j) => {
    if (!j.applicationDeadline) return true;
    const d = new Date(j.applicationDeadline);
    return Number.isNaN(d.getTime()) || d.getTime() >= Date.now() - 86400000;
  }).length;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setRegistrations((prev: RegistrationRequestRecord[]) =>
      prev.map((r) =>
        r.email.toLowerCase() === user.email.toLowerCase() && r.role === "RECRUITER"
          ? {
              ...r,
              orgOrDept: `${draft.companyName} • HQ: ${draft.headquartersLocation} • Hiring: ${draft.hiringLocations} (${draft.workMode}) • ${draft.designation}`,
              recruiterProfileDetails: { ...draft },
            }
          : r,
      ),
    );
    appendAudit(
      user.email,
      "RECRUITER",
      "RECRUITER_COMPANY_PROFILE_UPDATED",
      `${draft.companyName} (${draft.hiringLocations})`,
      "SUCCESS",
    );
    setNotice("Company profile saved.");
  };

  const approved = reg?.status === "APPROVED";
  const profileFilled = Boolean(reg?.recruiterProfileDetails?.companyOverview);

  return (
    <form onSubmit={save} className="stack">
      {approved ? (
        !profileFilled && (
          <div className="alert alert-info">
            <Building2 />
            <div>Add your company details so students can see them.</div>
          </div>
        )
      ) : (
        <div className="alert alert-warning">
          <Clock />
          <div>The placement office is still reviewing your account.</div>
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid-main">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Company details</h2>
            </div>
            <div className="card-body">
              <div className="row mb-4 gap-4">
                <span className="logo-tile w-16 h-16 text-[20px]">{initials(draft.companyName || user.name || "")}</span>
                <div>
                  <div className="strong">{draft.companyName || "Your company"}</div>
                  <div className="hint">Students see this on every drive you post.</div>
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="co-name">Company name</label>
                  <input id="co-name" className="input" required value={draft.companyName} onChange={(e) => set("companyName", e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="co-type">Type of company</label>
                  <select
                    id="co-type"
                    className="select"
                    value={draft.companyType}
                    onChange={(e) => set("companyType", e.target.value as RecruiterOnboardingDetails["companyType"])}
                  >
                    {COMPANY_TYPES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="co-web">Website</label>
                  <input id="co-web" className="input" type="url" value={draft.companyWebsite} onChange={(e) => set("companyWebsite", e.target.value)} placeholder="https://" />
                </div>
                <div className="field">
                  <label htmlFor="co-size">Company size</label>
                  <input id="co-size" className="input" value={draft.companySize} onChange={(e) => set("companySize", e.target.value)} placeholder="201 to 1,000" />
                </div>
                <div className="field">
                  <label htmlFor="co-hq">Headquarters</label>
                  <input id="co-hq" className="input" value={draft.headquartersLocation} onChange={(e) => set("headquartersLocation", e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="co-loc">Offices hiring</label>
                  <input id="co-loc" className="input" value={draft.hiringLocations} onChange={(e) => set("hiringLocations", e.target.value)} placeholder="Chennai, Bengaluru" />
                </div>
                <div className="field full">
                  <label htmlFor="co-about">About the company</label>
                  <textarea id="co-about" className="input textarea" value={draft.companyOverview} onChange={(e) => set("companyOverview", e.target.value)} />
                  <span className="hint">Two or three sentences. Shown at the top of each drive.</span>
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2>Hiring plan</h2>
                <p>Helps the placement office schedule your drives and examiners.</p>
              </div>
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="field">
                  <span className="label">Hiring for</span>
                  <div className="segmented self-start">
                    {(
                      [
                        ["INTERNSHIP", "Internships"],
                        ["FULL_TIME", "Full-time"],
                        ["BOTH", "Both"],
                      ] as const
                    ).map(([v, l]) => (
                      <button key={v} type="button" className={draft.hiringMode === v ? "on" : ""} onClick={() => set("hiringMode", v)}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="co-mode">Work mode</label>
                  <select
                    id="co-mode"
                    className="select"
                    value={draft.workMode}
                    onChange={(e) => set("workMode", e.target.value as RecruiterOnboardingDetails["workMode"])}
                  >
                    <option value="HYBRID">Hybrid</option>
                    <option value="ONSITE">On-site</option>
                    <option value="REMOTE">Remote</option>
                    <option value="FLEXIBLE">Flexible</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="co-roles">Roles you hire for</label>
                  <input id="co-roles" className="input" value={draft.targetRoles} onChange={(e) => set("targetRoles", e.target.value)} placeholder="Data analyst, backend developer" />
                </div>
                <div className="field">
                  <label htmlFor="co-heads">Expected hires this season</label>
                  <input id="co-heads" className="input num" value={draft.expectedHeadcount} onChange={(e) => set("expectedHeadcount", e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="co-ctc">Typical pay</label>
                  <input id="co-ctc" className="input" value={draft.compensationRange} onChange={(e) => set("compensationRange", e.target.value)} placeholder="₹8 to 12 LPA" />
                </div>
              </div>
            </div>
            <div className="card-foot justify-end">
              <button type="button" className="btn btn-secondary" disabled={!dirty} onClick={() => setDraft(saved)}>
                Discard changes
              </button>
              <button type="submit" className="btn btn-primary" disabled={!dirty}>
                Save changes
              </button>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Primary contact</h2>
            </div>
            <div className="card-body">
              <div className="row mb-4">
                <span className="avatar">{initials(user.name || user.email)}</span>
                <div className="min-w-0">
                  <div className="strong">{user.name}</div>
                  <input
                    className="input h-8 mt-1"
                    aria-label="Your role"
                    value={draft.designation}
                    onChange={(e) => set("designation", e.target.value)}
                    placeholder="Your role, e.g. Talent acquisition lead"
                  />
                </div>
              </div>
              <dl className="kv" style={{ gridTemplateColumns: "60px 1fr" }}>
                <dt>Email</dt>
                <dd className="break-all">{user.email}</dd>
                <dt>Phone</dt>
                <dd>
                  <input
                    className="input h-8"
                    aria-label="Phone"
                    type="tel"
                    value={draft.mobileNumber}
                    onChange={(e) => set("mobileNumber", e.target.value)}
                  />
                </dd>
              </dl>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>This season</h2>
            </div>
            <ul className="list">
              <li className="list-row">
                <span className="icon-tile">
                  <Briefcase />
                </span>
                <div className="grow">
                  <div className="list-title">
                    {myJobs.length} drive{myJobs.length === 1 ? "" : "s"}
                  </div>
                  <div className="list-sub">
                    {openDrives} open, {myJobs.length - openDrives} closed
                  </div>
                </div>
              </li>
              <li className="list-row">
                <span className="icon-tile">
                  <Users />
                </span>
                <div className="grow">
                  <div className="list-title">
                    {myApps.length} applicant{myApps.length === 1 ? "" : "s"}
                  </div>
                  <div className="list-sub">
                    {myApps.filter((a) => a.status === "SHORTLISTED").length} shortlisted
                  </div>
                </div>
              </li>
              <li className="list-row">
                <span className="icon-tile">
                  <FileCheck2 />
                </span>
                <div className="grow">
                  <div className="list-title">
                    {myOffers.length} offer{myOffers.length === 1 ? "" : "s"} sent
                  </div>
                  <div className="list-sub">
                    {myOffers.filter((o) => o.status === "ACCEPTED").length} accepted
                  </div>
                </div>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </form>
  );
}
