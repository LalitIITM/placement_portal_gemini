import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  FileText,
  Send,
  XCircle,
} from "lucide-react";
import { normalizeStudentRoll } from "../utils/validation";
import type {
  AppStatusOption,
  InterviewScheduleRecord,
  JobApplicationRecord,
  JobDriveItem,
  JobRoleTypeOption,
  OfferLetterRecord,
  QuizDomainOption,
  RegistrationRequestRecord,
  ResumeItem,
} from "../types/portal";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function RecruitmentPortal({ ctx }: { ctx: any }) {
  const {
    activeBacklogs,
    activeJdModalJob,
    applications,
    cgpaInput,
    evaluateEligibilityForDrive,
    fullName,
    getActiveStudentBadges,
    getActiveStudentEvaluation,
    handleApplyToDrive,
    handleCreateNewDrive,
    handleJdPdfUpload,
    handleOpenRecruiterCandidateDossier,
    handleUpdateApplicationStatus,
    interviews,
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
    offers,
    opportunityDomainFilter,
    opportunitySearchQuery,
    opportunityTrackFilter,
    programLevel,
    recruiterShowAllDrives,
    recruiterWorkspaceView,
    registrations,
    resolveActiveStudentRoll,
    resumes,
    selectedResumeIdForApply,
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
    setOpportunityDomainFilter,
    setOpportunitySearchQuery,
    setOpportunityTrackFilter,
    setRecruiterWorkspaceView,
    setSelectedResumeIdForApply,
    studentApplyingTrack,
    studentTargetDomain,
    user,
  } = ctx;

  return (
    <div className="space-y-8">
      {/* Live Student Eligibility Context Strip (Student View Only) */}
      {user.role === "STUDENT" && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500 block">Candidate</span>
              <span className="font-semibold text-white">
                {fullName} ({user.name})
              </span>
            </div>
            <div className="h-7 w-px bg-slate-800" />
            <div>
              <span className="text-slate-500 block">CGPA / Backlogs</span>
              <span className="font-semibold text-white">
                {parseFloat(cgpaInput || "0").toFixed(2)} / {activeBacklogs}{" "}
                Backlogs
              </span>
            </div>
            <div className="h-7 w-px bg-slate-800" />
            <div>
              <span className="text-slate-500 block">Program Level</span>
              <span className="font-semibold text-indigo-300">
                {programLevel}
              </span>
            </div>
            <div className="h-7 w-px bg-slate-800" />
            <div>
              <span className="text-slate-500 block">Examiner Readiness</span>
              <span
                className={`font-semibold ${
                  getActiveStudentEvaluation()?.isPlacementReady
                    ? "text-emerald-400"
                    : "text-amber-400"
                }`}
              >
                {getActiveStudentEvaluation()?.isPlacementReady
                  ? "READY (Verified)"
                  : "Pending Viva Sign-off"}
              </span>
            </div>
            <div className="h-7 w-px bg-slate-800" />
            <div>
              <span className="text-slate-500 block">Verified Quiz Badges</span>
              <span className="font-semibold text-emerald-300">
                {getActiveStudentBadges().length} Earned
              </span>
            </div>
          </div>

          {user.role === "STUDENT" && resumes.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Apply with Resume:</span>
              <select
                value={selectedResumeIdForApply}
                onChange={(e) => setSelectedResumeIdForApply(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                {resumes.map((r: ResumeItem) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.targetRole})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {jobAlert && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            jobAlert.type === "OK"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          <div className="flex items-start gap-2">
            {jobAlert.type === "OK" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{jobAlert.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setJobAlert(null)}
            className="px-2 py-0.5 rounded bg-slate-900/70 hover:bg-slate-800 text-slate-300 text-[11px] shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Clean Recruiter Workspace Navigation Bar (Prevents Cluttered Stacked Screens) */}
      {user.role === "RECRUITER" &&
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
          const scopedJobIds = new Set(
            (recruiterShowAllDrives ? jobs : myCompanyJobs).map(
              (j: JobDriveItem) => j.id,
            ),
          );
          const scopedAppsCount = applications.filter(
            (a: JobApplicationRecord) => scopedJobIds.has(a.jobId),
          ).length;

          return (
            <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setRecruiterWorkspaceView("MY_DRIVES")}
                  className={`px-3.5 py-2 rounded-xl font-semibold transition ${
                    recruiterWorkspaceView === "MY_DRIVES"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                  }`}
                >
                  My Posted Drives ({scopedJobsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setRecruiterWorkspaceView("POST_DRIVE")}
                  className={`px-3.5 py-2 rounded-xl font-semibold transition ${
                    recruiterWorkspaceView === "POST_DRIVE"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-950 border border-slate-800 text-emerald-300 hover:bg-slate-800"
                  }`}
                >
                  + Post New Drive
                </button>
                <button
                  type="button"
                  onClick={() => setRecruiterWorkspaceView("ATS_PIPELINE")}
                  className={`px-3.5 py-2 rounded-xl font-semibold transition ${
                    recruiterWorkspaceView === "ATS_PIPELINE"
                      ? "bg-cyan-600 text-white"
                      : "bg-slate-950 border border-slate-800 text-cyan-300 hover:bg-slate-800"
                  }`}
                >
                  Candidate ATS Pipeline ({scopedAppsCount})
                </button>
              </div>
            </div>
          );
        })()}

      {/* Recruiter / Admin Job Drive Publisher */}
      {(user.role === "ADMIN" ||
        (user.role === "RECRUITER" &&
          recruiterWorkspaceView === "POST_DRIVE")) && (
        <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-indigo-400" />
              <h2 className="font-semibold text-white">
                Recruiter Portal — Publish New Placement / Internship Drive
              </h2>
            </div>
            {user.role === "RECRUITER" && (
              <button
                type="button"
                onClick={() => {
                  const matched = registrations.find(
                    (r: RegistrationRequestRecord) =>
                      r.email.toLowerCase() === user.email.toLowerCase() &&
                      r.role === "RECRUITER",
                  );
                  if (matched?.recruiterProfileDetails) {
                    setNewCompany(matched.recruiterProfileDetails.companyName);
                    setNewLocation(
                      `${matched.recruiterProfileDetails.hiringLocations} (${matched.recruiterProfileDetails.workMode})`,
                    );
                    setNewCompensation(
                      matched.recruiterProfileDetails.compensationRange,
                    );
                  } else if (matched?.orgOrDept) {
                    setNewCompany(matched.orgOrDept.split("(")[0].trim());
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-[11px] font-semibold text-indigo-200"
              >
                Auto-Fill My Company &amp; Locations
              </button>
            )}
          </div>
          <form
            onSubmit={handleCreateNewDrive}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
          >
            <div>
              <label className="block text-slate-400 mb-1">Drive Code</label>
              <input
                type="text"
                value={newJobCode}
                onChange={(e) => setNewJobCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Company Name</label>
              <input
                type="text"
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">Role Title</label>
              <input
                type="text"
                value={newJobTitle}
                onChange={(e) => setNewJobTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Role Type</label>
              <select
                value={newRoleType}
                onChange={(e) =>
                  setNewRoleType(e.target.value as JobRoleTypeOption)
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                <option value="INTERNSHIP">Internship</option>
                <option value="FULL_TIME">Full-Time</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Target Domain <span className="text-rose-400">*</span>
              </label>
              <select
                required
                value={newJobDomain}
                onChange={(e) =>
                  setNewJobDomain(e.target.value as QuizDomainOption | "")
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                <option value="">Select Domain (Required)...</option>
                <option value="DATA_SCIENCE">Data Science</option>
                <option value="SOFTWARE_DEVELOPMENT">
                  Software Development
                </option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Compensation / Stipend
              </label>
              <input
                type="text"
                value={newCompensation}
                onChange={(e) => setNewCompensation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Min CGPA Cutoff
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={newMinCgpa}
                onChange={(e) => setNewMinCgpa(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Work Mode</label>
              <select
                value={newWorkMode}
                onChange={(e) =>
                  setNewWorkMode(
                    e.target.value as "HYBRID" | "ONSITE" | "REMOTE",
                  )
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                <option value="HYBRID">Hybrid</option>
                <option value="ONSITE">On-Site</option>
                <option value="REMOTE">Remote</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Location(s)</label>
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="Bengaluru / Chennai / Remote"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                No. of Openings
              </label>
              <input
                type="number"
                min="1"
                value={newOpeningsCount}
                onChange={(e) => setNewOpeningsCount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Application Deadline
              </label>
              <input
                type="date"
                value={newApplicationDeadline}
                onChange={(e) => setNewApplicationDeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Max Active Backlogs
              </label>
              <input
                type="number"
                min="0"
                max="10"
                value={newMaxBacklogs}
                onChange={(e) => setNewMaxBacklogs(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">
                Required Skillsets (comma-separated)
              </label>
              <input
                type="text"
                value={newRequiredSkillsInput}
                onChange={(e) => setNewRequiredSkillsInput(e.target.value)}
                placeholder="Python, SQL, Machine Learning, React"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Selection Rounds
              </label>
              <input
                type="text"
                value={newSelectionRounds}
                onChange={(e) => setNewSelectionRounds(e.target.value)}
                placeholder="OA → Tech Round → HR"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </div>

            {/* Dual-Mode Job Description: Plain Text OR PDF Upload */}
            <div className="sm:col-span-4 grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-800/80">
              <div className="lg:col-span-8">
                <label className="block text-slate-300 font-semibold mb-1">
                  Job Description (JD) — Paste Plain Text
                </label>
                <textarea
                  rows={4}
                  value={newJdText}
                  onChange={(e) => setNewJdText(e.target.value)}
                  placeholder="Paste complete role responsibilities, required qualifications, stipend/CTC breakdown, and bond/duration details..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 leading-relaxed"
                />
              </div>
              <div className="lg:col-span-4 flex flex-col justify-between p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="space-y-1.5">
                  <span className="block text-slate-300 font-semibold">
                    Or Upload Official JD PDF
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Attach a PDF brochure/JD (max 2.5 MB). Students and Admins
                    can view &amp; download it directly inside Opportunities.
                  </p>
                </div>
                <div className="space-y-2 pt-3">
                  <label className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 font-semibold text-center cursor-pointer block">
                    {newJdPdfName ? "Replace JD PDF" : "Upload JD PDF (.pdf)"}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handleJdPdfUpload}
                      className="hidden"
                    />
                  </label>
                  {newJdPdfName && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
                      <span className="truncate">{newJdPdfName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setNewJdPdfName("");
                          setNewJdPdfDataUrl("");
                        }}
                        className="text-rose-300 hover:text-rose-200 font-semibold shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="sm:col-span-3 flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="req-examiner-ready"
                checked={newRequireReady}
                onChange={(e) => setNewRequireReady(e.target.checked)}
                className="accent-indigo-500 w-4 h-4"
              />
              <label htmlFor="req-examiner-ready" className="text-slate-300">
                Require Examiner Ready Sign-off (Recommended for IITM BS
                Placement Drives)
              </label>
            </div>
            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
              >
                Publish Opportunity &amp; JD
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Opportunities Segregated by Internship & Full-Time Employment (FTE) */}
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

          const baseJobs =
            user.role === "STUDENT"
              ? jobs.filter(
                  (j: JobDriveItem) =>
                    j.domain === studentTargetDomain &&
                    (studentApplyingTrack === "FULL_TIME" ||
                      j.roleType === "INTERNSHIP"),
                )
              : user.role === "RECRUITER" && !recruiterShowAllDrives
                ? jobs.filter(
                    (j: JobDriveItem) =>
                      j.postedByEmail?.toLowerCase() ===
                        user.email.toLowerCase() ||
                      (myCompanyName &&
                        j.companyName
                          .toLowerCase()
                          .includes(myCompanyName.toLowerCase())),
                  )
                : jobs;

          const effectiveTrackFilter =
            user.role === "STUDENT"
              ? studentApplyingTrack === "FULL_TIME"
                ? "ALL"
                : "INTERNSHIP"
              : opportunityTrackFilter;
          const effectiveDomainFilter =
            user.role === "STUDENT"
              ? studentTargetDomain
              : opportunityDomainFilter;

          const q = opportunitySearchQuery.trim().toLowerCase();
          const matchingJobs = baseJobs.filter((job: JobDriveItem) => {
            if (
              effectiveTrackFilter !== "ALL" &&
              job.roleType !== effectiveTrackFilter
            )
              return false;
            if (
              effectiveDomainFilter !== "ALL" &&
              job.domain !== effectiveDomainFilter
            )
              return false;
            if (!q) return true;
            return (
              job.title.toLowerCase().includes(q) ||
              job.companyName.toLowerCase().includes(q) ||
              job.jobCode.toLowerCase().includes(q) ||
              job.location.toLowerCase().includes(q) ||
              (job.jdText || "").toLowerCase().includes(q) ||
              job.requiredSkillTags.some((t: string) =>
                t.toLowerCase().includes(q),
              )
            );
          });
          const internshipJobs = matchingJobs.filter(
            (j: JobDriveItem) => j.roleType === "INTERNSHIP",
          );
          const fteJobs = matchingJobs.filter(
            (j: JobDriveItem) => j.roleType === "FULL_TIME",
          );

          const renderOpportunityCard = (job: JobDriveItem) => {
            const elig = evaluateEligibilityForDrive(job);
            const activeRollForCard = normalizeStudentRoll(
              resolveActiveStudentRoll() || user.email,
            );
            const existingApp = applications.find(
              (a: JobApplicationRecord) =>
                a.jobId === job.id &&
                normalizeStudentRoll(a.studentRoll) === activeRollForCard,
            );

            return (
              <div
                key={job.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-indigo-400">
                          {job.jobCode}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                          {job.roleType === "INTERNSHIP"
                            ? "INTERNSHIP"
                            : "FULL-TIME"}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white mt-1">
                        {job.companyName} — {job.title}
                      </h3>
                    </div>
                    <span className="text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg shrink-0">
                      {job.compensation}
                    </span>
                  </div>

                  <p className="text-xs text-slate-400">{job.description}</p>

                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                      Domain:{" "}
                      {job.domain === "DATA_SCIENCE"
                        ? "Data Science"
                        : "Software Dev"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                      Min CGPA: {job.minCgpa.toFixed(2)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                      {job.location}
                      {job.workMode ? ` (${job.workMode})` : ""}
                    </span>
                    {job.openingsCount && (
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-cyan-300">
                        {job.openingsCount} Openings
                      </span>
                    )}
                    {job.applicationDeadline && (
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300">
                        Deadline: {job.applicationDeadline}
                      </span>
                    )}
                    {job.requireExaminerReady && (
                      <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                        Examiner Viva Ready Required
                      </span>
                    )}
                  </div>

                  {job.requiredSkillTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {job.requiredSkillTags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveJdModalJob(job)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-indigo-300 flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      View Full JD{" "}
                      {job.jdPdfName ? "(PDF + Details)" : "(Text + Details)"}
                    </button>
                    {job.jdPdfDataUrl && (
                      <a
                        href={job.jdPdfDataUrl}
                        download={job.jdPdfName || `${job.jobCode}_JD.pdf`}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300"
                      >
                        Download JD PDF
                      </a>
                    )}
                  </div>

                  {user.role === "STUDENT" ? (
                    /* Real-Time Rule Evaluation Box (Student View Only) */
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        elig.eligible
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      {elig.eligible ? (
                        <div className="flex items-center gap-2 font-semibold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Eligible (All BRULE-21 to BRULE-25 Checks Passed)
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <XCircle className="w-4 h-4 shrink-0" />
                            <span>Not Eligible — Rule Guard Triggered:</span>
                          </div>
                          <ul className="list-disc list-inside text-[11px] space-y-0.5 text-rose-200/90">
                            {elig.reasons.map((r: string, i: number) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Employer / Admin Drive Pipeline Summary */
                    <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-xs flex items-center justify-between gap-2">
                      <span className="text-slate-400">
                        Drive Status:{" "}
                        <strong className="text-emerald-300">
                          Active &amp; Open to Verified IITM BS Talent
                        </strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold">
                        {
                          applications.filter(
                            (a: JobApplicationRecord) => a.jobId === job.id,
                          ).length
                        }{" "}
                        Applicants
                      </span>
                    </div>
                  )}
                </div>

                {user.role === "STUDENT" && (
                  <div className="pt-2">
                    {existingApp ? (
                      <div className="w-full py-2.5 px-4 rounded-xl bg-slate-950 border border-indigo-500/40 text-indigo-300 text-xs font-semibold flex items-center justify-between">
                        <span>Applied ({existingApp.id})</span>
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200">
                          {existingApp.status}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!elig.eligible}
                        onClick={() => elig.eligible && handleApplyToDrive(job)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${
                          elig.eligible
                            ? "bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                            : "bg-slate-800/70 border border-slate-700 text-slate-500 cursor-not-allowed"
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        {elig.eligible
                          ? "1-Click Apply with Selected Resume"
                          : "Locked — Requires Examiner 1-on-1 'Placement Ready' Sign-Off"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          };

          return (
            <div className="space-y-6">
              {/* Segregated Track Filter Header (Internships vs Full-Time FTE) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                {user.role === "STUDENT" ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 font-semibold">
                      Registered Cohort:{" "}
                      {studentTargetDomain === "DATA_SCIENCE"
                        ? "Data Science"
                        : "Software Development"}{" "}
                      •{" "}
                      {studentApplyingTrack === "BOTH"
                        ? "Combined Internship + Full-Time Plan"
                        : studentApplyingTrack === "INTERNSHIP"
                          ? "Internship Plan"
                          : "Full-Time Placement Plan"}
                    </span>
                    <span className="text-slate-400">
                      Showing {baseJobs.length} matching{" "}
                      {studentApplyingTrack === "INTERNSHIP"
                        ? "Internship"
                        : "Full-Time Registration • Internship + Full-Time Applications"}{" "}
                      drive(s)
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setOpportunityTrackFilter("ALL")}
                      className={`px-3.5 py-1.5 rounded-xl font-semibold transition ${
                        opportunityTrackFilter === "ALL"
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                      }`}
                    >
                      All Opportunities ({baseJobs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpportunityTrackFilter("INTERNSHIP")}
                      className={`px-3.5 py-1.5 rounded-xl font-semibold transition ${
                        opportunityTrackFilter === "INTERNSHIP"
                          ? "bg-cyan-600 text-white"
                          : "bg-slate-950 border border-slate-800 text-cyan-300 hover:bg-slate-800"
                      }`}
                    >
                      Internships (
                      {
                        baseJobs.filter(
                          (j: JobDriveItem) => j.roleType === "INTERNSHIP",
                        ).length
                      }
                      )
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpportunityTrackFilter("FULL_TIME")}
                      className={`px-3.5 py-1.5 rounded-xl font-semibold transition ${
                        opportunityTrackFilter === "FULL_TIME"
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-950 border border-slate-800 text-emerald-300 hover:bg-slate-800"
                      }`}
                    >
                      Full-Time Employment / FTE (
                      {
                        baseJobs.filter(
                          (j: JobDriveItem) => j.roleType === "FULL_TIME",
                        ).length
                      }
                      )
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {user.role !== "STUDENT" && (
                    <select
                      value={opportunityDomainFilter}
                      onChange={(e) =>
                        setOpportunityDomainFilter(
                          e.target.value as "ALL" | QuizDomainOption,
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200"
                    >
                      <option value="ALL">All Domains</option>
                      <option value="DATA_SCIENCE">Data Science</option>
                      <option value="SOFTWARE_DEVELOPMENT">
                        Software Development
                      </option>
                    </select>
                  )}
                  <input
                    type="text"
                    value={opportunitySearchQuery}
                    onChange={(e) => setOpportunitySearchQuery(e.target.value)}
                    placeholder="Search company, role, skill..."
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 w-52"
                  />
                </div>
              </div>

              {/* Section A: Internship Opportunities */}
              {(effectiveTrackFilter === "ALL" ||
                effectiveTrackFilter === "INTERNSHIP") && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-2">
                      <Briefcase className="w-4 h-4" />
                      Internship Opportunities ({internshipJobs.length})
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      6-Month &amp; Summer Industry Internships
                    </span>
                  </div>
                  {internshipJobs.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
                      No Internship opportunities match the current filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {internshipJobs.map(renderOpportunityCard)}
                    </div>
                  )}
                </div>
              )}

              {/* Section B: Full-Time Employment (FTE) Opportunities */}
              {(effectiveTrackFilter === "ALL" ||
                effectiveTrackFilter === "FULL_TIME") && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-2">
                      <Building2 className="w-4 h-4" />
                      Full-Time Employment (FTE) Opportunities ({fteJobs.length}
                      )
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Graduate Full-Time Roles (BSc / BS)
                    </span>
                  </div>
                  {fteJobs.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
                      No Full-Time Employment (FTE) opportunities match the
                      current filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {fteJobs.map(renderOpportunityCard)}
                    </div>
                  )}
                </div>
              )}

              {/* Full Job Description (Plain Text + Embedded PDF Viewer) Modal */}
              {activeJdModalJob && (
                <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-indigo-400">
                            {activeJdModalJob.jobCode}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              activeJdModalJob.roleType === "INTERNSHIP"
                                ? "bg-cyan-500/20 text-cyan-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {activeJdModalJob.roleType === "INTERNSHIP"
                              ? "INTERNSHIP"
                              : "FULL-TIME (FTE)"}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-white mt-1">
                          {activeJdModalJob.companyName} —{" "}
                          {activeJdModalJob.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {activeJdModalJob.location}{" "}
                          {activeJdModalJob.workMode
                            ? `• ${activeJdModalJob.workMode}`
                            : ""}{" "}
                          • {activeJdModalJob.compensation}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveJdModalJob(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                      >
                        Close ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">
                          Min CGPA
                        </span>
                        <span className="font-bold text-white">
                          {activeJdModalJob.minCgpa.toFixed(2)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">
                          Openings
                        </span>
                        <span className="font-bold text-cyan-300">
                          {activeJdModalJob.openingsCount || "Multiple"}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">
                          Deadline
                        </span>
                        <span className="font-bold text-amber-300">
                          {activeJdModalJob.applicationDeadline || "Rolling"}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">
                          Allowed Levels
                        </span>
                        <span className="font-bold text-slate-200">
                          {activeJdModalJob.allowedLevels.join(", ")}
                        </span>
                      </div>
                    </div>

                    {activeJdModalJob.selectionRounds && (
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                        <span className="text-slate-400 font-semibold">
                          Selection Process:{" "}
                        </span>
                        <span className="text-slate-200">
                          {activeJdModalJob.selectionRounds}
                        </span>
                      </div>
                    )}

                    {activeJdModalJob.jdText && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300 block">
                          Detailed Job Description
                        </span>
                        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {activeJdModalJob.jdText}
                        </div>
                      </div>
                    )}

                    {activeJdModalJob.jdPdfDataUrl && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                            Attached JD Document (
                            {activeJdModalJob.jdPdfName || "JD.pdf"})
                          </span>
                          <a
                            href={activeJdModalJob.jdPdfDataUrl}
                            download={
                              activeJdModalJob.jdPdfName ||
                              `${activeJdModalJob.jobCode}_JD.pdf`
                            }
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                          >
                            Download PDF
                          </a>
                        </div>
                        <iframe
                          src={activeJdModalJob.jdPdfDataUrl}
                          title="Job Description PDF Preview"
                          className="w-full h-96 rounded-xl border border-slate-800 bg-white"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* Student "My Applications" Live Tracker OR Recruiter/Admin ATS Pipeline */}
      {user.role === "STUDENT"
        ? (() => {
            const activeStudentRollForApps = normalizeStudentRoll(
              resolveActiveStudentRoll() || user.email,
            );
            const myApps = applications.filter(
              (a: JobApplicationRecord) =>
                normalizeStudentRoll(a.studentRoll) ===
                  activeStudentRollForApps ||
                a.studentRoll.toLowerCase() === user.name.toLowerCase(),
            );
            const shortlistedCount = myApps.filter(
              (a: JobApplicationRecord) => a.status === "SHORTLISTED",
            ).length;
            const interviewCount = myApps.filter(
              (a: JobApplicationRecord) =>
                a.status === "INTERVIEW_SCHEDULED" ||
                interviews.some(
                  (iv: InterviewScheduleRecord) => iv.applicationId === a.id,
                ),
            ).length;
            const offeredCount = myApps.filter(
              (a: JobApplicationRecord) =>
                a.status === "OFFERED" ||
                offers.some((o: OfferLetterRecord) => o.applicationId === a.id),
            ).length;

            const stageRank = (
              status: AppStatusOption,
              hasInterview: boolean,
              hasOffer: boolean,
            ) => {
              if (hasOffer || status === "OFFERED") return 4;
              if (hasInterview || status === "INTERVIEW_SCHEDULED") return 3;
              if (status === "SHORTLISTED") return 2;
              if (status === "APPLIED") return 1;
              return 0;
            };

            return (
              <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                      My Applications &amp; Live Recruitment Tracker (
                      {myApps.length})
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Track every submitted Internship &amp; FTE application,
                      the exact resume used, and real-time recruiter
                      shortlisting, interview rounds, and offer updates.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-semibold">
                      Applied: {myApps.length}
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-semibold">
                      Shortlisted: {shortlistedCount}
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold">
                      Interviews: {interviewCount}
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                      Offers: {offeredCount}
                    </span>
                  </div>
                </div>

                {myApps.length === 0 ? (
                  <div className="p-5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                    You have not applied to any Internship or Full-Time (FTE)
                    opportunities yet. Select your preferred resume at the top
                    and click{" "}
                    <strong className="text-slate-200">1-Click Apply</strong> on
                    any eligible opportunity above.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {myApps.map((app: JobApplicationRecord) => {
                      const matchedJob = jobs.find(
                        (j: JobDriveItem) => j.id === app.jobId,
                      );
                      const appInterviews = interviews.filter(
                        (iv: InterviewScheduleRecord) =>
                          iv.applicationId === app.id,
                      );
                      const appOffer = offers.find(
                        (o: OfferLetterRecord) => o.applicationId === app.id,
                      );
                      const currentRank = stageRank(
                        app.status,
                        appInterviews.length > 0,
                        Boolean(appOffer),
                      );
                      const isRejected = app.status === "REJECTED";
                      const isWithdrawn = app.status === "WITHDRAWN";

                      const steps = [
                        { num: 1, label: "Applied" },
                        { num: 2, label: "Shortlisted" },
                        { num: 3, label: "Interview" },
                        { num: 4, label: "Offer" },
                      ];

                      return (
                        <div
                          key={app.id}
                          className="p-4 rounded-2xl bg-slate-950 border border-slate-800 hover:border-indigo-500/40 transition space-y-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-mono text-indigo-400">
                                  {app.id} • {app.jobCode}
                                </span>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                    app.roleType === "INTERNSHIP"
                                      ? "bg-cyan-500/20 text-cyan-300"
                                      : "bg-emerald-500/20 text-emerald-300"
                                  }`}
                                >
                                  {app.roleType === "INTERNSHIP"
                                    ? "INTERNSHIP"
                                    : "FULL-TIME (FTE)"}
                                </span>
                              </div>
                              <h3 className="text-sm font-bold text-white mt-1">
                                {app.companyName} — {app.jobTitle}
                              </h3>
                            </div>

                            <span
                              className={`text-[11px] px-2.5 py-1 rounded-full font-semibold shrink-0 ${
                                app.status === "OFFERED" || appOffer
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                  : app.status === "INTERVIEW_SCHEDULED" ||
                                      appInterviews.length > 0
                                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                    : app.status === "SHORTLISTED"
                                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                                      : isRejected
                                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                                        : isWithdrawn
                                          ? "bg-slate-800 text-slate-400 border border-slate-700"
                                          : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                              }`}
                            >
                              {appOffer
                                ? "OFFER EXTENDED"
                                : app.status.replace("_", " ")}
                            </span>
                          </div>

                          {/* Resume Used & Submission Metadata */}
                          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800/90 text-[11px]">
                            <div className="flex items-center gap-1.5 text-slate-300">
                              <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                              <span>Resume Used:</span>
                              <strong className="text-indigo-200">
                                {app.resumeTitle}
                              </strong>
                            </div>
                            <span className="text-slate-400">
                              Submitted: {app.appliedAt}
                            </span>
                          </div>

                          {/* 4-Stage Visual Pipeline Stepper */}
                          {isRejected || isWithdrawn ? (
                            <div
                              className={`p-2.5 rounded-xl border text-xs font-medium ${
                                isRejected
                                  ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                                  : "bg-slate-900 border-slate-700 text-slate-400"
                              }`}
                            >
                              {isRejected
                                ? "Application closed by recruiter after evaluation."
                                : "Application withdrawn by candidate."}
                            </div>
                          ) : (
                            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                              {steps.map((st) => {
                                const reached = currentRank >= st.num;
                                return (
                                  <div
                                    key={st.num}
                                    className={`p-2 rounded-lg border text-center transition ${
                                      reached
                                        ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-200"
                                        : "bg-slate-900/60 border-slate-800 text-slate-500"
                                    }`}
                                  >
                                    <span className="block text-[10px] font-bold">
                                      {reached ? "✓" : `0${st.num}`}
                                    </span>
                                    <span className="text-[11px] font-semibold">
                                      {st.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Live Scheduled Interview Round Details (Synced from Recruiter/Admin Scheduler) */}
                          {appInterviews.length > 0 && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5 text-xs">
                              <div className="font-semibold text-amber-300 flex items-center justify-between">
                                <span>
                                  Scheduled Interview Round (
                                  {appInterviews.length})
                                </span>
                                <span className="text-[10px] uppercase">
                                  {appInterviews[0].status}
                                </span>
                              </div>
                              {appInterviews.map(
                                (iv: InterviewScheduleRecord) => (
                                  <div
                                    key={iv.id}
                                    className="text-[11px] text-slate-200 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-500/20"
                                  >
                                    <span>
                                      <strong>Round {iv.roundNumber}</strong> (
                                      {iv.roundType.replace("_", " ")}) •{" "}
                                      {iv.scheduledAt} • Panel:{" "}
                                      {iv.panelistName}
                                    </span>
                                    {iv.meetingLink && (
                                      <a
                                        href={iv.meetingLink}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-semibold hover:bg-amber-500/30"
                                      >
                                        Join Link ↗
                                      </a>
                                    )}
                                  </div>
                                ),
                              )}
                            </div>
                          )}

                          {/* Live Offer Letter Callout */}
                          {appOffer && (
                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-bold text-emerald-300 block">
                                  Offer Issued ({appOffer.offerCode}) — ₹
                                  {appOffer.ctcLpa} LPA
                                </span>
                                <span className="text-[11px] text-slate-300">
                                  Joining: {appOffer.joiningDate} • Expires:{" "}
                                  {appOffer.expiresAt}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveTab("PLACEMENT")}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                              >
                                Review Offer →
                              </button>
                            </div>
                          )}

                          {/* Card Footer Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-[11px]">
                            {matchedJob ? (
                              <button
                                type="button"
                                onClick={() => setActiveJdModalJob(matchedJob)}
                                className="text-indigo-300 hover:text-indigo-200 font-semibold"
                              >
                                View Job Description (JD)
                              </button>
                            ) : (
                              <span className="text-slate-500">
                                Drive ID: {app.jobId}
                              </span>
                            )}
                            {app.status === "APPLIED" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateApplicationStatus(
                                    app.id,
                                    "WITHDRAWN",
                                  )
                                }
                                className="text-rose-300 hover:text-rose-200 font-semibold"
                              >
                                Withdraw Application
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()
        : user.role === "RECRUITER" && recruiterWorkspaceView !== "ATS_PIPELINE"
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
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-semibold text-white">
                        {user.role === "RECRUITER" && !recruiterShowAllDrives
                          ? `My Company Candidate ATS Pipeline (${visibleApplications.length})`
                          : `Applications & Recruiter ATS Pipeline (${visibleApplications.length})`}
                      </h2>
                      <p className="text-xs text-slate-400">
                        Shortlist candidates, schedule interviews, extend
                        offers, or trigger BRULE-21 placement lock.
                      </p>
                    </div>
                  </div>

                  {visibleApplications.length === 0 ? (
                    <p className="text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-xl p-4">
                      {user.role === "RECRUITER" && !recruiterShowAllDrives
                        ? "No candidates have applied to your company's posted drives yet. Toggle 'Show All Portal Drives' above to inspect cross-portal demo applications."
                        : "No applications submitted yet. Apply to an eligible drive above to populate the ATS pipeline."}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                            <th className="py-2.5 pr-3">App ID</th>
                            <th className="py-2.5 px-3">Drive & Company</th>
                            <th className="py-2.5 px-3">Candidate & Resume</th>
                            <th className="py-2.5 px-3">Stage</th>
                            <th className="py-2.5 pl-3">Recruiter Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {visibleApplications.map(
                            (app: JobApplicationRecord) => (
                              <tr key={app.id}>
                                <td className="py-3 pr-3 font-mono text-slate-300">
                                  {app.id}
                                </td>
                                <td className="py-3 px-3">
                                  <span className="font-semibold text-white block">
                                    {app.companyName}
                                  </span>
                                  <span className="text-slate-400">
                                    {app.jobTitle}
                                  </span>
                                </td>
                                <td className="py-3 px-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenRecruiterCandidateDossier(
                                        app.studentRoll,
                                        app.studentName,
                                      )
                                    }
                                    className="text-left group"
                                  >
                                    <span className="text-indigo-300 group-hover:text-indigo-200 underline decoration-indigo-400/60 font-semibold block">
                                      {app.studentName} ({app.studentRoll}) •
                                      CGPA {app.studentCgpa}
                                    </span>
                                    <span className="text-slate-400 text-[11px] block">
                                      Applied Resume:{" "}
                                      <span className="text-slate-200">
                                        {app.resumeTitle}
                                      </span>
                                    </span>
                                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-[10px] font-semibold">
                                      View Scorecard, Drive Links &amp; Inline
                                      Resume ↗
                                    </span>
                                  </button>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-semibold">
                                    {app.status}
                                  </span>
                                </td>
                                <td className="py-3 pl-3">
                                  <select
                                    value={app.status}
                                    onChange={(e) =>
                                      handleUpdateApplicationStatus(
                                        app.id,
                                        e.target.value as AppStatusOption,
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                                  >
                                    <option value="APPLIED">APPLIED</option>
                                    <option value="SHORTLISTED">
                                      SHORTLISTED
                                    </option>
                                    <option value="INTERVIEW_SCHEDULED">
                                      INTERVIEW_SCHEDULED
                                    </option>
                                    <option value="OFFERED" disabled>
                                      OFFERED
                                    </option>
                                    <option value="OFFER_ACCEPTED" disabled>
                                      OFFER_ACCEPTED
                                    </option>
                                    <option value="REJECTED">REJECTED</option>
                                  </select>
                                </td>
                              </tr>
                            ),
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}
    </div>
  );
}
