import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  FileText,
  GraduationCap,
  Plus,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import { INDIAN_STATES } from "../data/seedCatalog";
import type {
  CategoryOption,
  DegreeTypeOption,
  ProgramLevelOption,
  ResumeItem,
  WorkDomainOption,
} from "../types/portal";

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

  return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Complete Student Registration Dossier */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-indigo-400" />
                    <h2 className="font-semibold text-white">Student Registration Dossier</h2>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono">
                    Roll: {user.email.split("@")[0].toUpperCase()}
                  </span>
                </div>

                {(() => {
                  const meta = resolveStudentRegMeta(user.email);
                  const effLevel = meta?.details.programLevel || programLevel;
                  const effTrack = meta?.details.applyingTrack || studentApplyingTrack;
                  const effDomain = meta?.details.targetDomain || studentTargetDomain;
                  const isDeg = effLevel === "BSC" || effLevel === "BS";
                  const dsDip = isDeg || Boolean(meta?.details.hasDiplomaDataScience);
                  const progDip = isDeg || Boolean(meta?.details.hasDiplomaProgramming);
                  return (
                    <div className="mb-4 p-3.5 rounded-xl bg-indigo-950/35 border border-indigo-500/30 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-indigo-200 uppercase tracking-wider text-[11px]">
                          Verified Registration &amp; Track Eligibility
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold">
                          {meta?.reg.status || "VERIFIED"} • {meta?.reg.paymentStatus || "PAID"}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                          Program: <strong>{effLevel}</strong> ({degreeType.replace("_", " ")})
                        </span>
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-200">
                          Opted Track: <strong>{effTrack === "BOTH" ? "BOTH (Internship + Full-Time)" : effTrack}</strong>
                        </span>
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-200">
                          Domain: <strong>{effDomain === "DATA_SCIENCE" ? "Data Science" : "Software Development"}</strong>
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-200">
                          Diplomas: {dsDip ? "Data Science ✓" : "DS ✗"} • {progDip ? "Programming ✓" : "Prog ✗"}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {regAlert && (
                  <div
                    className={`mb-4 p-3 rounded-lg border text-xs flex items-center gap-2 ${
                      regAlert.type === "OK"
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    {regAlert.type === "OK" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{regAlert.text}</span>
                  </div>
                )}

                <form onSubmit={handleSaveRegistration} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Full Name</label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Student Email ID (IITM)</label>
                      <input
                        type="email"
                        value={user.email}
                        disabled
                        className="w-full px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800 text-slate-400 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Personal Email ID</label>
                      <input
                        type="email"
                        value={personalEmail}
                        onChange={(e) => setPersonalEmail(e.target.value)}
                        placeholder="personal@gmail.com"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Mobile Number</label>
                      <input
                        type="tel"
                        value={mobileNumber}
                        onChange={(e) => setMobileNumber(e.target.value)}
                        placeholder="+91 9876543210"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Current CGPA</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        value={cgpaInput}
                        onChange={(e) => setCgpaInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Program Level</label>
                      <select
                        value={programLevel}
                        onChange={(e) => setProgramLevel(e.target.value as ProgramLevelOption)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      >
                        <option value="FOUNDATION">Foundation</option>
                        <option value="DIPLOMA">Diploma</option>
                        <option value="BSC">BSc</option>
                        <option value="BS">BS</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Active Backlogs</label>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        value={activeBacklogs}
                        onChange={(e) => setActiveBacklogs(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Gender</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">State</label>
                      <select
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      >
                        {INDIAN_STATES.map((st: string) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Category</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as CategoryOption)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      >
                        <option value="GENERAL">General</option>
                    <option value="GENERAL_EWS">General-EWS</option>
                        <option value="OBC">OBC</option>
                        <option value="OBC_NCL">OBC-NCL</option>
                        <option value="SC_ST">SC/ST</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Degree Type</label>
                      <select
                        value={degreeType}
                        onChange={(e) => setDegreeType(e.target.value as DegreeTypeOption)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      >
                        <option value="STANDALONE">Standalone</option>
                        <option value="DUAL_DEGREE">Dual Degree</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-indigo-400" />
                        Working Professional?
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setIsWorkingProf(true)}
                          className={`px-3 py-1 rounded-lg font-semibold border transition ${
                            isWorkingProf
                              ? "bg-indigo-600 border-indigo-500 text-white"
                              : "bg-slate-900 border-slate-800 text-slate-400"
                          }`}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsWorkingProf(false)}
                          className={`px-3 py-1 rounded-lg font-semibold border transition ${
                            !isWorkingProf
                              ? "bg-indigo-600 border-indigo-500 text-white"
                              : "bg-slate-900 border-slate-800 text-slate-400"
                          }`}
                        >
                          No
                        </button>
                      </div>
                    </div>

                    {isWorkingProf && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
                        <div>
                          <label className="block text-slate-400 mb-1">Years of Experience</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="40"
                            value={yearsExp}
                            onChange={(e) => setYearsExp(e.target.value)}
                            placeholder="e.g., 2.5"
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Domain</label>
                          <select
                            value={workDomain}
                            onChange={(e) => setWorkDomain(e.target.value as WorkDomainOption)}
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                          >
                            <option value="DATA_SCIENCE">Data Science</option>
                            <option value="SOFTWARE_DEVELOPMENT">Software Development</option>
                            <option value="OTHERS">Others</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Present Company</label>
                          <input
                            type="text"
                            value={presentCompany}
                            onChange={(e) => setPresentCompany(e.target.value)}
                            placeholder="e.g., TCS / Fractal / Zoho"
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Work Location</label>
                          <input
                            type="text"
                            value={workLocation}
                            onChange={(e) => setWorkLocation(e.target.value)}
                            placeholder="e.g., Bengaluru / Chennai"
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Current CTC (LPA)</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="500"
                            value={currentCtc}
                            onChange={(e) => setCurrentCtc(e.target.value)}
                            placeholder="e.g., 12.5"
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition"
                  >
                    Save Student Registration Dossier
                  </button>
                </form>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <h2 className="font-semibold text-white mb-3">
                  LinkedIn, GitHub & Kaggle Handles
                </h2>
                {handlesSavedBanner && (
                  <div className="mb-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{handlesSavedBanner}</span>
                  </div>
                )}
                <form onSubmit={handleSaveHandles} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">LinkedIn User ID</label>
                      <input
                        type="text"
                        value={linkedinId}
                        onChange={(e) => {
                          setLinkedinId(e.target.value);
                          setHandlesSavedBanner(null);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">GitHub Username</label>
                      <input
                        type="text"
                        value={githubUsername}
                        onChange={(e) => {
                          setGithubUsername(e.target.value);
                          setHandlesSavedBanner(null);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Kaggle Username</label>
                      <input
                        type="text"
                        value={kaggleUsername}
                        onChange={(e) => {
                          setKaggleUsername(e.target.value);
                          setHandlesSavedBanner(null);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold transition"
                  >
                    Save Developer & LinkedIn Handles
                  </button>
                </form>
              </div>
            </div>

            {/* Right Column: BS Marksheet & Resume Vault */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-5 h-5 text-emerald-400" />
                    <h2 className="font-semibold text-white">IITM BS Official Scorecard (Google Drive)</h2>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full border ${
                      marksheet
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : "bg-slate-950 text-slate-400 border-slate-800"
                    }`}
                  >
                    {marksheet ? "Linked" : "Pending Drive Link"}
                  </span>
                </div>

                {marksheet && (
                  <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-emerald-200">{marksheet.fileName}</p>
                      <p className="text-slate-400 mt-0.5">
                        CGPA: <span className="text-white font-semibold">{marksheet.cgpa}</span> •{" "}
                        {marksheet.uploadedAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {marksheet.driveUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setDriveDocPreview({
                              title: marksheet.fileName,
                              subtitle: `IITM BS Portal Scorecard • CGPA ${marksheet.cgpa}`,
                              url: marksheet.driveUrl,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 font-semibold"
                        >
                          Inline Preview
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {marksheetAlert && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{marksheetAlert}</span>
                  </div>
                )}

                {user.role === "STUDENT" && (
                  <form onSubmit={handleUploadMarksheet} className="space-y-3">
                    <div>
                      <input
                        type="url"
                        required
                        value={marksheetDriveUrl}
                        onChange={(e) => setMarksheetDriveUrl(e.target.value)}
                        placeholder="Paste Google Drive link to BS Portal Scorecard PDF (Anyone with link can view)"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Save BS Scorecard Drive Link
                    </button>
                  </form>
                )}
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-indigo-400" />
                    <h2 className="font-semibold text-white">3-Resume Vault — Google Drive (BRULE-55)</h2>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      resumes.length >= 3
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-slate-950 text-slate-300 border-slate-800"
                    }`}
                  >
                    {resumes.length} / 3 Active
                  </span>
                </div>

                <div className="space-y-2.5 mb-5">
                  {resumes.map((res: ResumeItem) => (
                    <div
                      key={res.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-slate-100 truncate">{res.title}</p>
                          {res.isPrimary && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 shrink-0">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {res.targetRole} • {res.updatedAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {res.driveUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setDriveDocPreview({
                                title: res.title,
                                subtitle: `Target Role: ${res.targetRole}`,
                                url: res.driveUrl,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 text-xs font-semibold"
                          >
                            Inline Preview
                          </button>
                        )}
                        {user.role === "STUDENT" && (
                          <button
                            type="button"
                            onClick={() => handleDeleteResume(res.id, res.title)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                            title="Archive Resume"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {vaultAlert && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{vaultAlert}</span>
                  </div>
                )}

                {user.role === "STUDENT" && (
                  <form onSubmit={handleAddResume} className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newTarget}
                        onChange={(e) => setNewTarget(e.target.value)}
                        placeholder="Target Role (e.g., Data Scientist, SDE)"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
                      />
                      <input
                        type="text"
                        value={newResumeTitle}
                        onChange={(e) => setNewResumeTitle(e.target.value)}
                        placeholder="Resume Label (optional, e.g., DS_Resume.pdf)"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
                      />
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="url"
                        required
                        value={newResumeDriveUrl}
                        onChange={(e) => setNewResumeDriveUrl(e.target.value)}
                        placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        Add Drive Resume
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
  );
}
