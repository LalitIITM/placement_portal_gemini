import {
  AlertTriangle,
  Award,
  BadgeCheck,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Video,
} from "lucide-react";
import type {
  InterviewScheduleRecord,
  InterviewRoundOption,
  JobApplicationRecord,
  JobDriveItem,
  OfferLetterRecord,
  RegistrationRequestRecord,
} from "../types/portal";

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
    handleRespondToOffer,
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

          const matchedRecReg =
            user.role === "RECRUITER"
              ? registrations.find(
                  (r: RegistrationRequestRecord) => r.email.toLowerCase() === user.email.toLowerCase() && r.role === "RECRUITER"
                )
              : undefined;
          const myRecCompany = (
            matchedRecReg?.recruiterProfileDetails?.companyName ||
            matchedRecReg?.orgOrDept?.split("•")[0]?.split("(")[0] ||
            newCompany ||
            ""
          ).trim();
          const myRecCompanyLower = myRecCompany.toLowerCase();
          const scopedJobsForPlacement =
            user.role === "RECRUITER"
              ? jobs.filter(
                  (j: JobDriveItem) =>
                    j.postedByEmail?.toLowerCase() === user.email.toLowerCase() ||
                    (myRecCompanyLower && j.companyName.toLowerCase().includes(myRecCompanyLower))
                )
              : jobs;
          const scopedJobIdsForPlacement = new Set(scopedJobsForPlacement.map((j: JobDriveItem) => j.id));
          const scopedAppsForPlacement =
            user.role === "RECRUITER"
              ? applications.filter((a: JobApplicationRecord) => scopedJobIdsForPlacement.has(a.jobId))
              : applications;
          const scopedOffersForPlacement =
            user.role === "RECRUITER"
              ? offers.filter((o: OfferLetterRecord) => myRecCompanyLower && o.companyName.toLowerCase().includes(myRecCompanyLower))
              : offers;
          const scopedInterviewsForPlacement =
            user.role === "RECRUITER"
              ? interviews.filter((iv: InterviewScheduleRecord) => myRecCompanyLower && iv.companyName.toLowerCase().includes(myRecCompanyLower))
              : interviews;
          const acceptedOffers = scopedOffersForPlacement.filter((o: OfferLetterRecord) => o.status === "ACCEPTED");
          const ftOffers = scopedOffersForPlacement.filter((o: OfferLetterRecord) => o.roleType === "FULL_TIME");
          const avgCtc = ftOffers.length
            ? (ftOffers.reduce((acc: number, o: OfferLetterRecord) => acc + o.ctcLpa, 0) / ftOffers.length).toFixed(2)
            : user.role === "RECRUITER"
            ? "0.00"
            : "16.50";
          const maxCtc = ftOffers.length
            ? Math.max(...ftOffers.map((o: OfferLetterRecord) => o.ctcLpa)).toFixed(2)
            : user.role === "RECRUITER"
            ? "0.00"
            : "22.00";

          return (
            <div className="space-y-8">
              {placementAlert && (
                <div
                  className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    placementAlert.type === "OK"
                      ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-200"
                      : "bg-rose-950/60 border-rose-500/40 text-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {placementAlert.type === "OK" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span>{placementAlert.text}</span>
                  </div>
                  <button
                    onClick={() => setPlacementAlert(null)}
                    className="text-slate-400 hover:text-white text-[11px] underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Placement Cell Executive KPIs */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-indigo-400" />
                      {user.role === "RECRUITER" ? `${myRecCompany || "Company"} Hiring Funnel & Offer Telemetry` : "IITM BS Placement Analytics & Cohort Telemetry"}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Live conversion funnel across drives, interviews, issued offers, and BRULE-35 locked acceptances.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold">
                    2026-27 Placement Season
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[11px] text-slate-400">Active Drives</div>
                    <div className="text-xl font-bold text-white mt-1">{scopedJobsForPlacement.length}</div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[11px] text-slate-400">Applications</div>
                    <div className="text-xl font-bold text-sky-300 mt-1">{scopedAppsForPlacement.length}</div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[11px] text-slate-400">Interviews</div>
                    <div className="text-xl font-bold text-amber-300 mt-1">{scopedInterviewsForPlacement.length}</div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[11px] text-slate-400">Offers Issued</div>
                    <div className="text-xl font-bold text-purple-300 mt-1">{scopedOffersForPlacement.length}</div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[11px] text-slate-400">Offers Accepted</div>
                    <div className="text-xl font-bold text-emerald-400 mt-1">{acceptedOffers.length}</div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-[11px] text-slate-400">Avg / Max FT CTC</div>
                    <div className="text-base font-bold text-emerald-300 mt-1">
                      ₹{avgCtc} / ₹{maxCtc} LPA
                    </div>
                  </div>
                </div>
              </div>

              {/* Offer Letters Desk (BRULE-35 Single Full-Time Offer Lock) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <BadgeCheck className="w-4 h-4 text-emerald-400" />
                      Official Offer Letters ({scopedOffersForPlacement.length})
                    </h3>
                    <span className="text-[11px] text-slate-400">BRULE-35 Single FT Lock Active</span>
                  </div>

                  <div className="space-y-3">
                    {scopedOffersForPlacement.length === 0 ? (
                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs text-slate-400">
                        No formal offer letters issued yet{user.role === "RECRUITER" && myRecCompany ? ` for ${myRecCompany}` : ""}.
                      </div>
                    ) : (
                      scopedOffersForPlacement.map((ofr: OfferLetterRecord) => (
                      <div
                        key={ofr.id}
                        className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono text-indigo-300">{ofr.offerCode}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-semibold text-slate-300">
                              {ofr.roleType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ofr.status === "ACCEPTED"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : ofr.status === "DECLINED"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {ofr.status}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-white">
                            {ofr.companyName} — {ofr.roleTitle}
                          </div>
                          <div className="text-xs text-slate-400">
                            Candidate: <span className="text-slate-200">{ofr.studentName}</span> ({ofr.studentRoll}) ·{" "}
                            <span className="text-emerald-300 font-semibold">₹{ofr.ctcLpa.toFixed(2)} LPA</span> · Joins{" "}
                            {ofr.joiningDate} (Expires {ofr.expiresAt})
                          </div>
                          {ofr.remarks && (
                            <div className="text-[11px] text-slate-500 italic">{ofr.remarks}</div>
                          )}
                        </div>

                        {user?.role === "STUDENT" && ofr.status === "ISSUED" && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handleRespondToOffer(ofr.id, "ACCEPTED")}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                            >
                              Accept Offer
                            </button>
                            <button
                              onClick={() => handleRespondToOffer(ofr.id, "DECLINED")}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 text-xs font-semibold transition"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                    )}
                  </div>
                </div>

                {/* Recruiter / Admin Offer Issuance Form */}
                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-400" />
                    Issue Formal Offer Letter
                  </h3>
                  <form onSubmit={handleIssueOfferLetter} className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Target Application</label>
                      <select
                        value={ofrAppId}
                        onChange={(e) => setOfrAppId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                      >
                        {scopedAppsForPlacement.length === 0 ? (
                          <option value="">No applicants for {myRecCompany || "your company"} drives yet</option>
                        ) : (
                          scopedAppsForPlacement.map((app: JobApplicationRecord) => (
                            <option key={app.id} value={app.id}>
                              {app.studentName} — {app.companyName} ({app.jobTitle})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Annualized CTC (LPA)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={ofrCtcLpa}
                          onChange={(e) => setOfrCtcLpa(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Joining Date</label>
                        <input
                          type="date"
                          value={ofrJoiningDate}
                          onChange={(e) => setOfrJoiningDate(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Offer Response Deadline</label>
                      <input
                        type="date"
                        value={ofrExpiresAt}
                        onChange={(e) => setOfrExpiresAt(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={user?.role === "STUDENT" || scopedAppsForPlacement.length === 0}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold transition"
                    >
                      {user?.role === "STUDENT" ? "Switch to Recruiter / Admin to Issue Offers" : "Generate & Issue Offer Letter"}
                    </button>
                  </form>
                </div>
              </div>

              {/* Interview Schedule & BRULE-31 Conflict-Free Slot Engine */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-sky-400" />
                      Scheduled Interview Panels ({scopedInterviewsForPlacement.length})
                    </h3>
                    <span className="text-[11px] text-slate-400">BRULE-31 45-Min Conflict Guard</span>
                  </div>

                  <div className="space-y-3">
                    {scopedInterviewsForPlacement.length === 0 ? (
                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs text-slate-400">
                        No interview panels scheduled yet{user.role === "RECRUITER" && myRecCompany ? ` for ${myRecCompany}` : ""}.
                      </div>
                    ) : (
                      scopedInterviewsForPlacement.map((iv: InterviewScheduleRecord) => (
                      <div
                        key={iv.id}
                        className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono text-sky-300">{iv.id}</span>
                            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-semibold">
                              Round {iv.roundNumber} · {iv.roundType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                iv.status === "PASSED" || iv.status === "CONFIRMED"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : iv.status === "FAILED"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {iv.status}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-white">
                            {iv.companyName} — {iv.jobTitle}
                          </div>
                          <div className="text-xs text-slate-400">
                            Candidate: <span className="text-slate-200">{iv.studentName}</span> · Slot:{" "}
                            <span className="text-sky-300 font-medium">{iv.scheduledAt.replace("T", " ")} IST</span> · Panelist:{" "}
                            {iv.panelistName}
                          </div>
                          <div className="text-[11px] text-indigo-400 flex items-center gap-1.5">
                            <Video className="w-3.5 h-3.5" />
                            <span>{iv.meetingLink}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {user?.role === "STUDENT" && iv.status === "SCHEDULED" && (
                            <button
                              onClick={() => handleUpdateInterviewStatus(iv.id, "CONFIRMED")}
                              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
                            >
                              Confirm Slot
                            </button>
                          )}
                          {user?.role !== "STUDENT" && (iv.status === "SCHEDULED" || iv.status === "CONFIRMED") && (
                            <>
                              <button
                                onClick={() => handleUpdateInterviewStatus(iv.id, "PASSED")}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                              >
                                Pass Round
                              </button>
                              <button
                                onClick={() => handleUpdateInterviewStatus(iv.id, "FAILED")}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold transition"
                              >
                                Fail
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                    )}
                  </div>
                </div>

                {/* Recruiter / Admin Interview Slot Scheduler */}
                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-400" />
                    Schedule Interview Slot
                  </h3>
                  <form onSubmit={handleScheduleInterview} className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Candidate Application</label>
                      <select
                        value={ivAppId}
                        onChange={(e) => setIvAppId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                      >
                        {scopedAppsForPlacement.length === 0 ? (
                          <option value="">No applicants for {myRecCompany || "your company"} drives yet</option>
                        ) : (
                          scopedAppsForPlacement.map((app: JobApplicationRecord) => (
                            <option key={app.id} value={app.id}>
                              {app.studentName} — {app.companyName} ({app.jobTitle})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Interview Round</label>
                        <select
                          value={ivRoundType}
                          onChange={(e) => setIvRoundType(e.target.value as InterviewRoundOption)}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                        >
                          <option value="TECHNICAL_1">TECHNICAL_1</option>
                          <option value="TECHNICAL_2">TECHNICAL_2</option>
                          <option value="MANAGERIAL">MANAGERIAL</option>
                          <option value="HR_FINAL">HR_FINAL</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Mode</label>
                        <select
                          value={ivMode}
                          onChange={(e) => setIvMode(e.target.value as "ONLINE_MEET" | "IN_PERSON")}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                        >
                          <option value="ONLINE_MEET">ONLINE_MEET</option>
                          <option value="IN_PERSON">IN_PERSON</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Date & Time (IST)</label>
                      <input
                        type="datetime-local"
                        value={ivDateTime}
                        onChange={(e) => setIvDateTime(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Panelist Name & Title</label>
                      <input
                        type="text"
                        value={ivPanelist}
                        onChange={(e) => setIvPanelist(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Meeting Link / Campus Room</label>
                      <input
                        type="text"
                        value={ivMeetingLink}
                        onChange={(e) => setIvMeetingLink(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={user?.role === "STUDENT" || scopedAppsForPlacement.length === 0}
                      className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-semibold transition"
                    >
                      {user?.role === "STUDENT" ? "Switch to Recruiter / Admin to Schedule" : "Schedule Interview Slot"}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          );
}
