import { useState } from "react";
import StudentDossierRecords from "./StudentDossierRecords";
import {
  AlertTriangle,
  BookOpen,
  Circle,
  CheckCircle2,
  Eye,
  FileCheck2,
  FileText,
  FolderGit2,
  Link2,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";
import { INDIAN_STATES } from "../data/seedCatalog";
import type {
  CategoryOption,
  DegreeTypeOption,
  ProgramLevelOption,
  ResumeItem,
  WorkDomainOption,
} from "../types/portal";

const LEVEL_LABEL: Record<string, string> = {
  FOUNDATION: "Foundation",
  DIPLOMA: "Diploma",
  BSC: "BSc",
  BS: "BS",
};
const TRACK_LABEL: Record<string, string> = {
  INTERNSHIP: "Internships",
  FULL_TIME: "Full-time roles",
  BOTH: "Internships and full-time roles",
};
const DOMAIN_LABEL: Record<string, string> = {
  DATA_SCIENCE: "Data science",
  SOFTWARE_DEVELOPMENT: "Software development",
};

type Tab = "ACADEMIC" | "RESUMES" | "PERSONAL" | "LINKS" | "PROJECTS";

function initialsOf(name: string) {
  const words = name.replace(/[^A-Za-z\s]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function IdentityPortal({ ctx }: { ctx: any }) {
  const {
    activeBacklogs,
    category,
    cgpaInput,
    currentCtc,
    degreeType,
    fullName,
    gender,
    githubUsername,
    handleAddResume,
    handleDeleteResume,
    handleSaveHandles,
    handleSaveRegistration,
    handleUploadMarksheet,
    handlesSavedBanner,
    isWorkingProf,
    kaggleUsername,
    linkedinId,
    marksheet,
    marksheetAlert,
    marksheetDriveUrl,
    mobileNumber,
    newResumeDriveUrl,
    newResumeTitle,
    newTarget,
    personalEmail,
    presentCompany,
    programLevel,
    regAlert,
    resolveStudentRegMeta,
    resumes,
    setActiveBacklogs,
    setCategory,
    setCgpaInput,
    setCurrentCtc,
    setDegreeType,
    setDriveDocPreview,
    setFullName,
    setGender,
    setGithubUsername,
    setHandlesSavedBanner,
    setIsWorkingProf,
    setKaggleUsername,
    setLinkedinId,
    setMarksheetDriveUrl,
    setMobileNumber,
    setNewResumeDriveUrl,
    setNewResumeTitle,
    setNewTarget,
    setPersonalEmail,
    setPresentCompany,
    setProgramLevel,
    setStateName,
    setWorkDomain,
    setWorkLocation,
    setYearsExp,
    stateName,
    studentApplyingTrack,
    studentTargetDomain,
    user,
    vaultAlert,
    workDomain,
    workLocation,
    yearsExp,
  } = ctx;

  const [tab, setTab] = useState<Tab>("ACADEMIC");
  const [showResumeForm, setShowResumeForm] = useState(false);
  const isStudent = user.role === "STUDENT";

  const meta = resolveStudentRegMeta(user.email);
  const effLevel: string = meta?.details.programLevel || programLevel;
  const effTrack: string = meta?.details.applyingTrack || studentApplyingTrack;
  const effDomain: string = meta?.details.targetDomain || studentTargetDomain;
  const roll = user.email.split("@")[0].toUpperCase();
  const verified = (meta?.reg.status || "APPROVED") === "APPROVED";

  const strength = [
    { label: "Academic record", ok: Boolean(cgpaInput) },
    { label: "Grade card linked", ok: Boolean(marksheet) },
    { label: "At least one resume", ok: resumes.length > 0 },
    { label: "Contact details", ok: Boolean(personalEmail && mobileNumber) },
    { label: "LinkedIn profile", ok: Boolean(linkedinId) },
    { label: "GitHub profile", ok: Boolean(githubUsername) },
    { label: "Kaggle profile", ok: Boolean(kaggleUsername) },
  ];
  const strengthPct = Math.round(
    (strength.filter((s) => s.ok).length / strength.length) * 100,
  );

  const tabs: Array<{ key: Tab; label: string; icon: typeof BookOpen; count?: string }> = [
    { key: "ACADEMIC", label: "Academic record", icon: BookOpen },
    { key: "RESUMES", label: "Resumes", icon: FileText, count: `${resumes.length}/3` },
    { key: "PERSONAL", label: "Personal details", icon: UserRound },
    { key: "LINKS", label: "Links", icon: Link2 },
    { key: "PROJECTS", label: "Projects and experience", icon: FolderGit2 },
  ];

  const regAlertBox = regAlert && (
    <div className={`alert ${regAlert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
      {regAlert.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
      <span>{regAlert.text}</span>
    </div>
  );

  return (
    <div className="grid-side">
      {/* Left: identity */}
      <div className="stack">
        <section className="card">
          <div className="card-body text-center">
            <span className="avatar avatar-lg mx-auto">{initialsOf(fullName || user.name)}</span>
            <h2 className="mt-3">{fullName || user.name}</h2>
            <p className="text-[12.5px] muted break-all">{user.email}</p>
            <div className="row mt-3 justify-center">
              <span className={verified ? "badge badge-success" : "badge badge-warning"}>
                {verified ? "Verified" : "Awaiting approval"}
              </span>
              <span className="badge badge-gold plain">{LEVEL_LABEL[effLevel] ?? effLevel}</span>
            </div>
          </div>
          <hr className="divider m-0" />
          <div className="card-body">
            <dl className="kv" style={{ gridTemplateColumns: "100px 1fr" }}>
              <dt>Roll number</dt>
              <dd className="mono">{roll}</dd>
              <dt>Level</dt>
              <dd>
                {LEVEL_LABEL[effLevel] ?? effLevel}
                {degreeType === "DUAL_DEGREE" ? ", dual degree" : ""}
              </dd>
              <dt>Domain</dt>
              <dd>{DOMAIN_LABEL[effDomain] ?? effDomain}</dd>
              <dt>Looking for</dt>
              <dd>{TRACK_LABEL[effTrack] ?? effTrack}</dd>
            </dl>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Profile strength</h2>
            <span className="strong text-maroon-700">{strengthPct}%</span>
          </div>
          <div className="card-body">
            <div className="progress">
              <span style={{ width: `${strengthPct}%` }} />
            </div>
            <ul className="stack-sm text-[12.5px] list-none p-0 mt-4 mb-0">
              {strength.map((s) => (
                <li key={s.label} className={`row${s.ok ? "" : " muted"}`}>
                  {s.ok ? <CheckCircle2 className="text-success" /> : <Circle />}
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Right: details */}
      <div className="stack min-w-0">
        <div className="tabs" role="tablist">
          {tabs.map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`tab${tab === key ? " active" : ""}`}
              onClick={() => setTab(key)}
            >
              <Icon />
              {label}
              {count && <span className="count">{count}</span>}
            </button>
          ))}
        </div>

        {tab === "ACADEMIC" && (
          <>
            <div className="grid-3">
              <div className="card stat">
                <div className="stat-label">CGPA</div>
                <div className="stat-value">{cgpaInput || "–"}</div>
                <div className="stat-meta">Out of 10</div>
              </div>
              <div className="card stat">
                <div className="stat-label">Active backlogs</div>
                <div className="stat-value">{activeBacklogs}</div>
                <div className="stat-meta">{activeBacklogs === 0 ? "None" : "Some drives may be closed to you"}</div>
              </div>
              <div className="card stat">
                <div className="stat-label">Level</div>
                <div className="stat-value text-[22px]">{LEVEL_LABEL[programLevel] ?? programLevel}</div>
                <div className="stat-meta">{degreeType === "DUAL_DEGREE" ? "Dual degree" : "Standalone"}</div>
              </div>
            </div>

            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Academic details</h2>
                  <p>Recruiters check these against your grade card.</p>
                </div>
              </div>
              <form onSubmit={handleSaveRegistration} className="card-body stack">
                {regAlertBox}
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="pf-cgpa">CGPA</label>
                    <input
                      id="pf-cgpa"
                      className="input num"
                      type="number"
                      step="0.01"
                      min="0"
                      max="10"
                      value={cgpaInput}
                      onChange={(e) => setCgpaInput(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="pf-backlogs">Active backlogs</label>
                    <input
                      id="pf-backlogs"
                      className="input num"
                      type="number"
                      min="0"
                      max="10"
                      value={activeBacklogs}
                      onChange={(e) => setActiveBacklogs(Number(e.target.value))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="pf-level">Current level</label>
                    <select
                      id="pf-level"
                      className="select"
                      value={programLevel}
                      onChange={(e) => setProgramLevel(e.target.value as ProgramLevelOption)}
                    >
                      <option value="FOUNDATION">Foundation</option>
                      <option value="DIPLOMA">Diploma</option>
                      <option value="BSC">BSc</option>
                      <option value="BS">BS</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="pf-degree">Degree type</label>
                    <select
                      id="pf-degree"
                      className="select"
                      value={degreeType}
                      onChange={(e) => setDegreeType(e.target.value as DegreeTypeOption)}
                    >
                      <option value="STANDALONE">Standalone</option>
                      <option value="DUAL_DEGREE">Dual degree</option>
                    </select>
                  </div>
                </div>
                <div className="row justify-end">
                  <button type="submit" className="btn btn-primary">Save</button>
                </div>
              </form>
            </section>

            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Grade card</h2>
                  <p>A Google Drive link to your BS portal grade card, shared so anyone with the link can view it.</p>
                </div>
              </div>
              <div className="card-body stack">
                {marksheet && (
                  <div className="row p-3 border border-line rounded-lg">
                    <FileCheck2 className="text-success" />
                    <div className="grow min-w-0">
                      <div className="strong text-[13px] truncate">{marksheet.fileName}</div>
                      <div className="text-[11.5px] muted">
                        CGPA {marksheet.cgpa} · added {marksheet.uploadedAt}
                      </div>
                    </div>
                    {marksheet.driveUrl && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setDriveDocPreview({
                            title: marksheet.fileName,
                            subtitle: `Grade card · CGPA ${marksheet.cgpa}`,
                            url: marksheet.driveUrl,
                          })
                        }
                      >
                        <Eye />
                        View
                      </button>
                    )}
                  </div>
                )}
                {marksheetAlert && (
                  <div className="alert alert-warning">
                    <AlertTriangle />
                    <span>{marksheetAlert}</span>
                  </div>
                )}
                {isStudent && (
                  <form onSubmit={handleUploadMarksheet} className="row">
                    <input
                      className="input grow"
                      type="url"
                      required
                      aria-label="Grade card Drive link"
                      value={marksheetDriveUrl}
                      onChange={(e) => setMarksheetDriveUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/..."
                    />
                    <button type="submit" className="btn btn-secondary">
                      {marksheet ? "Replace" : "Save link"}
                    </button>
                  </form>
                )}
              </div>
            </section>
          </>
        )}

        {tab === "RESUMES" && (
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Your resumes</h2>
                <p>Keep up to three and pick one each time you apply.</p>
              </div>
              {isStudent && resumes.length < 3 && !showResumeForm && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowResumeForm(true)}>
                  <Plus />
                  Add resume
                </button>
              )}
            </div>
            {resumes.length === 0 && !showResumeForm ? (
              <div className="empty">
                <FileText />
                <h3>No resumes yet</h3>
                <p className="text-[12.5px]">You need at least one to apply to a drive.</p>
              </div>
            ) : (
              <ul className="list">
                {resumes.map((res: ResumeItem) => (
                  <li key={res.id} className="list-row">
                    <div className="icon-tile">
                      <FileText />
                    </div>
                    <div className="grow">
                      <div className="list-title">{res.title}</div>
                      <div className="list-sub">
                        {res.targetRole} · updated {res.updatedAt}
                      </div>
                    </div>
                    {res.isPrimary && <span className="badge badge-gold plain">Default</span>}
                    {res.driveUrl && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`View ${res.title}`}
                        onClick={() =>
                          setDriveDocPreview({
                            title: res.title,
                            subtitle: res.targetRole,
                            url: res.driveUrl,
                          })
                        }
                      >
                        <Eye />
                      </button>
                    )}
                    {isStudent && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Remove ${res.title}`}
                        title="Remove"
                        onClick={() => handleDeleteResume(res.id, res.title)}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {vaultAlert && (
              <div className="card-body pt-0">
                <div className="alert alert-warning">
                  <AlertTriangle />
                  <span>{vaultAlert}</span>
                </div>
              </div>
            )}
            {isStudent && showResumeForm && (
              <form
                onSubmit={(e) => {
                  handleAddResume(e);
                  setShowResumeForm(false);
                }}
                className="card-body stack border-t border-line"
              >
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="rs-role">Role it's written for</label>
                    <input
                      id="rs-role"
                      className="input"
                      value={newTarget}
                      onChange={(e) => setNewTarget(e.target.value)}
                      placeholder="Data scientist"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="rs-title">Name (optional)</label>
                    <input
                      id="rs-title"
                      className="input"
                      value={newResumeTitle}
                      onChange={(e) => setNewResumeTitle(e.target.value)}
                      placeholder="Data science resume"
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="rs-url">Google Drive link</label>
                    <input
                      id="rs-url"
                      className="input"
                      type="url"
                      required
                      value={newResumeDriveUrl}
                      onChange={(e) => setNewResumeDriveUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/..."
                    />
                    <span className="hint">Share the PDF so anyone with the link can view it.</span>
                  </div>
                </div>
                <div className="row justify-end">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowResumeForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">Add resume</button>
                </div>
              </form>
            )}
          </section>
        )}

        {tab === "PERSONAL" && (
          <section className="card">
            <div className="card-head">
              <h2>Personal details</h2>
            </div>
            <form onSubmit={handleSaveRegistration} className="card-body stack">
              {regAlertBox}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="pf-name">Full name</label>
                  <input id="pf-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="pf-email">Institute email</label>
                  <input id="pf-email" className="input" value={user.email} readOnly disabled />
                </div>
                <div className="field">
                  <label htmlFor="pf-personal">Personal email</label>
                  <input
                    id="pf-personal"
                    className="input"
                    type="email"
                    value={personalEmail}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                    placeholder="name@gmail.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-mobile">Mobile number</label>
                  <input
                    id="pf-mobile"
                    className="input"
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-gender">Gender</label>
                  <select id="pf-gender" className="select" value={gender} onChange={(e) => setGender(e.target.value)}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pf-state">State</label>
                  <select id="pf-state" className="select" value={stateName} onChange={(e) => setStateName(e.target.value)}>
                    {INDIAN_STATES.map((st: string) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pf-category">Category</label>
                  <select
                    id="pf-category"
                    className="select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CategoryOption)}
                  >
                    <option value="GENERAL">General</option>
                    <option value="GENERAL_EWS">General-EWS</option>
                    <option value="OBC">OBC</option>
                    <option value="OBC_NCL">OBC-NCL</option>
                    <option value="SC_ST">SC/ST</option>
                  </select>
                </div>
                <div className="field">
                  <span className="label">Working professional</span>
                  <div className="segmented self-start">
                    <button type="button" className={isWorkingProf ? "on" : ""} onClick={() => setIsWorkingProf(true)}>
                      Yes
                    </button>
                    <button type="button" className={!isWorkingProf ? "on" : ""} onClick={() => setIsWorkingProf(false)}>
                      No
                    </button>
                  </div>
                </div>
                {isWorkingProf && (
                  <>
                    <div className="field">
                      <label htmlFor="pf-company">Current company</label>
                      <input
                        id="pf-company"
                        className="input"
                        value={presentCompany}
                        onChange={(e) => setPresentCompany(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="pf-location">Work location</label>
                      <input
                        id="pf-location"
                        className="input"
                        value={workLocation}
                        onChange={(e) => setWorkLocation(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="pf-years">Years of experience</label>
                      <input
                        id="pf-years"
                        className="input num"
                        type="number"
                        step="0.5"
                        min="0"
                        max="40"
                        value={yearsExp}
                        onChange={(e) => setYearsExp(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="pf-ctc">Current CTC (LPA)</label>
                      <input
                        id="pf-ctc"
                        className="input num"
                        type="number"
                        step="0.1"
                        min="0"
                        max="500"
                        value={currentCtc}
                        onChange={(e) => setCurrentCtc(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="pf-workdomain">Work domain</label>
                      <select
                        id="pf-workdomain"
                        className="select"
                        value={workDomain}
                        onChange={(e) => setWorkDomain(e.target.value as WorkDomainOption)}
                      >
                        <option value="DATA_SCIENCE">Data science</option>
                        <option value="SOFTWARE_DEVELOPMENT">Software development</option>
                        <option value="OTHERS">Other</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
              <div className="row justify-end">
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </section>
        )}

        {tab === "LINKS" && (
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Links</h2>
                <p>Usernames only. Recruiters see them on your profile.</p>
              </div>
            </div>
            <form onSubmit={handleSaveHandles} className="card-body stack">
              {handlesSavedBanner && (
                <div className="alert alert-success" role="status">
                  <CheckCircle2 />
                  <span>{handlesSavedBanner}</span>
                </div>
              )}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="pf-linkedin">LinkedIn</label>
                  <input
                    id="pf-linkedin"
                    className="input"
                    value={linkedinId}
                    onChange={(e) => {
                      setLinkedinId(e.target.value);
                      setHandlesSavedBanner(null);
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-github">GitHub</label>
                  <input
                    id="pf-github"
                    className="input"
                    value={githubUsername}
                    onChange={(e) => {
                      setGithubUsername(e.target.value);
                      setHandlesSavedBanner(null);
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-kaggle">Kaggle</label>
                  <input
                    id="pf-kaggle"
                    className="input"
                    value={kaggleUsername}
                    onChange={(e) => {
                      setKaggleUsername(e.target.value);
                      setHandlesSavedBanner(null);
                    }}
                  />
                </div>
              </div>
              <div className="row justify-end">
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </section>
        )}

        {tab === "PROJECTS" && isStudent && <StudentDossierRecords />}
      </div>
    </div>
  );
}
