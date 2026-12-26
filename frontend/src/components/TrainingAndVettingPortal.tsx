import QuestionBankExplorerCard from "./QuestionBankExplorerCard";
import { apiFetch } from "../services/apiClient";
import { useMemo, useState } from "react";
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Database,
  EyeOff,
  PlayCircle,
  Plus,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Upload,
  UserCheck,
  ArrowLeft,
  ArrowRight,
  Flag,
  Layers,
  Timer,
} from "lucide-react";
import type { QuizDomainOption, QuizTrackOption } from "../types/portal";
import { ACTIVITY_CATALOG } from "../App";

const plainTitle = (value: string) => value.replace(/\s+—\s+/g, " · ");

export default function TrainingAndVettingPortal({ ctx }: { ctx: any }) {
  const [inlineDocPreview, setInlineDocPreview] = useState<{
    title: string;
    url: string;
  } | null>(null);
  const [coordinatorDossier, setCoordinatorDossier] = useState<{
    loading: boolean;
    error: string | null;
    reg: any;
    data: any | null;
  } | null>(null);
  const [coordinatorStudentSearch, setCoordinatorStudentSearch] = useState("");
  const [coordTab, setCoordTab] = useState<string>("EVIDENCE");
  const [quizIdx, setQuizIdx] = useState(0);
  const [studentTab, setStudentTab] = useState<"LEVELS" | "POINTS" | "QUIZ" | "VIVA">("LEVELS");
  const [quizFlags, setQuizFlags] = useState<Record<string, boolean>>({});
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [coordinatorExaminerSearch, setCoordinatorExaminerSearch] =
    useState("");
  const [coordinatorExaminerProfile, setCoordinatorExaminerProfile] = useState<
    any | null
  >(null);
  const toDriveEmbedUrl = (rawUrl: string) => {
    const m = rawUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
    if (m && m[1]) return `https://drive.google.com/file/d/${m[1]}/preview`;
    const mOpen = rawUrl.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
    if (mOpen && mOpen[1])
      return `https://drive.google.com/file/d/${mOpen[1]}/preview`;
    return rawUrl;
  };
  const handleOpenCoordinatorDossier = async (reg: any) => {
    setInlineDocPreview(null);
    setCoordinatorDossier({
      loading: true,
      error: null,
      reg,
      data: null,
    });

    try {
      const response = await apiFetch(
        `/api/v1/students/admin/${encodeURIComponent(reg.id)}/dossier?email=${encodeURIComponent(reg.email)}`,
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body.detail || `Unable to load Student Dossier (${response.status})`,
        );
      }

      const data = await response.json();

      setCoordinatorDossier({
        loading: false,
        error: null,
        reg,
        data,
      });
    } catch (error) {
      setCoordinatorDossier({
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to retrieve Student Dossier.",
        reg,
        data: null,
      });
    }
  };
  const {
    activePoolSize,
    activeTrack,
    examinerSlots = [],
    setExaminerSlots,
    registrations = [],
    activityAlert,
    activityCompletedDate,
    activityProofUrl,
    activitySubmissions,
    badges,
    bulkImporting,
    bulkQDomain,
    bulkQMode,
    bulkQStatus,
    bulkQTrack,
    bulkSheetUrl,
    commRating,
    computeTrainingAndActivityProgress,
    coordCsvInputRef,
    coordFeedback,
    coordTargetRoll,
    drawnQuestions,
    dsRating,
    evalBanner,
    evalSkillsets,
    evaluations,
    examinerNotes,
    examinerSlotScope,
    formatTimer,
    handleAddQuestionToBank,
    handleCreateQuestionDirect,
    handleUpdateQuestionInBank,
    handleDeleteQuestionFromBank,
    handleDownloadQuestionBankCsv,
    handleAddSingleSlot,
    handleAttemptTrainingStage,
    handleBatchTrainingCsvUpload,
    handleCoordinatorReviewActivity,
    handleCoordinatorUpdateStageScore,
    handleDownloadSampleQuestionCsv,
    handleDownloadSampleSlotsCsv,
    handleDownloadSampleTrainingCsv,
    handleDownloadFullTrainingReportCsv,
    handleDownloadExaminerVivaReportCsv,
    handleLogActivityPoint,
    handlePasteSlotRowsSubmit,
    handleQuestionBankFileUpload,
    handleQuestionBankSheetUrlImport,
    handleSaveExaminerEvaluation,
    handleSimulateOneOnOneSignoff,
    handleSpreadsheetSlotFileUpload,
    handleStartRandomQuiz,
    handleSubmitQuiz,
    isPlacementReady,
    isQuizActive,
    manualSlotDate,
    manualSlotEmail,
    manualSlotInstructor,
    manualSlotName,
    manualSlotTime,
    marksheet,
    oneOnOneSlots,
    setOneOnOneSlots,
    performingExceptionallyGood,
    progRating,
    qbBanner,
    qbCorrectIdx,
    qbDomain,
    qbOpt0,
    qbOpt1,
    qbOpt2,
    qbOpt3,
    qbPrompt,
    qbTrack,
    questionBank,
    quizAnswers,
    quizBanner,
    remedialTasksText,
    resolveActiveStudentRoll,
    resumes,
    secondsLeft,
    selectedActivityToLog,
    selectedSlotIdForEval,
    setActiveTrackId,
    setActivityCompletedDate,
    setActivityProofUrl,
    setBulkQDomain,
    setBulkQMode,
    setBulkQStatus,
    setBulkQTrack,
    setBulkSheetUrl,
    setCommRating,
    setCoordTargetRoll,
    setDrawnQuestions,
    setDsRating,
    setEvalSkillsets,
    setExaminerNotes,
    setExaminerSlotScope,
    setIsPlacementReady,
    setManualSlotDate,
    setManualSlotEmail,
    setManualSlotInstructor,
    setManualSlotName,
    setManualSlotTime,
    setPerformingExceptionallyGood,
    setPreviewSubmission,
    setProgRating,
    setQbCorrectIdx,
    setQbDomain,
    setQbOpt0,
    setQbOpt1,
    setQbOpt2,
    setQbOpt3,
    setQbPrompt,
    setQbTrack,
    setQuizAnswers,
    setQuizBanner,
    setRemedialTasksText,
    setSelectedActivityToLog,
    setSelectedSlotIdForEval,
    setSlotPasteText,
    setSlotProgressFilter,
    setSlotUploadAlert,
    slotPasteText,
    slotProgressFilter,
    slotUploadAlert,
    studentApplyingTrack,
    studentTargetDomain,
    toggleModuleComplete,
    tracks,
    trainingStages,
    user,
  } = ctx;

  const coordinatorStudents = useMemo(() => {
    const query = coordinatorStudentSearch.trim().toLowerCase();

    return (registrations || [])
      .filter((reg: any) => reg.role === "STUDENT")
      .filter((reg: any) => {
        if (!query) return true;

        return [reg.fullName, reg.email, reg.id, reg.orgOrDept].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(query),
        );
      });
  }, [registrations, coordinatorStudentSearch]);

  const effectiveOneOnOneSlots = useMemo(() => {
    return oneOnOneSlots.map((slot: any) => {
      const sRoll = String(slot.studentEmail || "")
        .split("@")[0]
        .trim()
        .toUpperCase();

      const studentSlots = oneOnOneSlots.filter(
        (s: any) =>
          String(s.studentEmail || "")
            .split("@")[0]
            .trim()
            .toUpperCase() === sRoll,
      );

      const matchedEval =
        evaluations.find((ev: any) => ev.slotId === slot.id) ||
        (studentSlots.length === 1
          ? evaluations.find(
              (ev: any) =>
                !ev.slotId &&
                String(ev.studentRoll || "")
                  .trim()
                  .toUpperCase() === sRoll,
            )
          : undefined);

      if (!matchedEval) return slot;

      return {
        ...slot,
        status: "COMPLETED",
        isPlacementReady: matchedEval.isPlacementReady,
        instructorFeedback:
          matchedEval.notes ||
          slot.instructorFeedback ||
          (matchedEval.isPlacementReady
            ? "Cleared 1-on-1 Viva — Placement Ready."
            : "Completed 1-on-1 Viva — Remedial tasks assigned."),
      };
    });
  }, [oneOnOneSlots, evaluations]);

  const [exPoolInstructor, setExPoolInstructor] = useState("");
  const [exPoolDate, setExPoolDate] = useState("");
  const [exPoolTime, setExPoolTime] = useState("");
  const [exPoolAlert, setExPoolAlert] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);
  const [studentSlotAlert, setStudentSlotAlert] = useState<string | null>(null);
  const [bookingSlotId, setBookingSlotId] = useState<string | null>(null);
  const [isClearingPool, setIsClearingPool] = useState(false);
  const handleClearExaminerPool = async () => {
    if (isClearingPool) return;

    const confirmed = window.confirm(
      "Delete all OPEN examiner availability slots?\n\n" +
        "REQUESTED, ALLOTTED and COMPLETED appointments will be preserved.",
    );

    if (!confirmed) return;

    setIsClearingPool(true);
    setExPoolAlert(null);

    try {
      const response = await apiFetch(
        "/api/v1/portal-state/examiner-slots/open",
        { method: "DELETE" },
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data?.detail || `Could not clear pool (HTTP ${response.status}).`,
        );
      }

      // Remove only OPEN entries from the local pool.
      setExaminerSlots((prev: any[]) =>
        prev.filter(
          (slot: any) => String(slot.status || "OPEN").toUpperCase() !== "OPEN",
        ),
      );

      setExPoolAlert({
        type: "OK",
        text: `${data.deleted_count ?? 0} OPEN availability slots deleted. Existing appointments were preserved.`,
      });
    } catch (error) {
      setExPoolAlert({
        type: "ERR",
        text:
          error instanceof Error
            ? error.message
            : "Unable to clear examiner availability.",
      });
    } finally {
      setIsClearingPool(false);
    }
  };
  const approvedExaminers = registrations.filter(
    (r: any) => r.role === "EXAMINER" && r.status === "APPROVED",
  );
  const approvedStudents = registrations.filter(
    (r: any) => r.role === "STUDENT" && r.status === "APPROVED",
  );
  const coordinatorExaminers = approvedExaminers.filter((reg: any) => {
    const query = coordinatorExaminerSearch.trim().toLowerCase();
    if (!query) return true;

    const profile = reg.examinerProfileDetails || {};
    return [
      reg.fullName,
      reg.email,
      reg.id,
      reg.orgOrDept,
      profile.category,
      profile.organization,
      profile.designation,
      profile.evaluationDomain,
      profile.specializations,
      profile.preferredTimeWindow,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(query),
    );
  });

  const handleStudentPickSingleSlot = async (slotId: string) => {
    if (bookingSlotId) return;

    const myEmail = user.email.trim().toLowerCase();

    const alreadyPicked = examinerSlots.find(
      (s: any) =>
        (s.requestedByEmail || "").toLowerCase() === myEmail &&
        (s.status === "REQUESTED" || s.status === "ALLOTTED"),
    );

    if (alreadyPicked) return;

    setBookingSlotId(slotId);
    setStudentSlotAlert(null);

    try {
      const res = await apiFetch(
        `/api/v1/portal-state/examiner-slots/${encodeURIComponent(slotId)}/book`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setStudentSlotAlert(
          data?.detail ||
            `Booking failed (HTTP ${res.status}). Please try again.`,
        );

        if (res.status === 409) {
          const syncRes = await apiFetch(
            `/api/v1/portal-state/bootstrap?student_roll=${encodeURIComponent(myEmail.split("@")[0].toUpperCase())}`,
          );

          if (syncRes.ok) {
            const syncJson = await syncRes.json();
            if (Array.isArray(syncJson?.snapshot?.examinerSlots)) {
              setExaminerSlots(syncJson.snapshot.examinerSlots);
            }
          }
        }

        return;
      }

      if (data?.status !== "booked" || !data?.slot?.id) {
        setStudentSlotAlert(
          "The server response could not confirm your booking. Please refresh and check your booking status.",
        );
        return;
      }

      if (Array.isArray(data?.examinerSlots)) {
        const updatedSlots = data.examinerSlots.map((s: any) =>
          s.id === data.slot.id ? { ...s, ...data.slot } : s,
        );

        setExaminerSlots(updatedSlots);
      } else {
        setExaminerSlots((prev: any[]) =>
          prev.map((s: any) =>
            s.id === data.slot.id ? { ...s, ...data.slot } : s,
          ),
        );
      }

      setStudentSlotAlert("Your slot request has been submitted successfully.");
    } catch {
      setStudentSlotAlert(
        "Unable to contact the server. Your booking has not been confirmed. Please try again.",
      );
    } finally {
      setBookingSlotId(null);
    }
  };

  const handleCoordinatorAllotFromPool = async (poolSlot: any) => {
    if (!poolSlot?.requestedByEmail || !poolSlot?.id) return;

    try {
      const res = await apiFetch(
        `/api/v1/portal-state/examiner-slots/${encodeURIComponent(poolSlot.id)}/approve`,
        { method: "POST" },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setExPoolAlert({
          type: "ERR",
          text: data?.detail || `Could not approve slot (HTTP ${res.status}).`,
        });
        return;
      }

      const approvedSlot = data?.slot;

      if (!approvedSlot?.id) {
        setExPoolAlert({
          type: "ERR",
          text: "Approval response did not include the approved slot.",
        });
        return;
      }

      setExaminerSlots((prev: any[]) =>
        prev.map((s: any) =>
          s.id === approvedSlot.id ? { ...s, ...approvedSlot } : s,
        ),
      );

      setOneOnOneSlots((prev: any[]) => {
        const normalizedSlot = {
          id: approvedSlot.id,
          studentEmail: approvedSlot.requestedByEmail,
          studentName:
            approvedSlot.requestedByName ||
            approvedSlot.requestedByEmail.split("@")[0].toUpperCase(),
          date: approvedSlot.date,
          slotTime: approvedSlot.slotTime,
          instructor: approvedSlot.instructor,
          instructorEmail: approvedSlot.instructorEmail,
          status: "ALLOTTED",
        };

        const existingIndex = prev.findIndex(
          (s: any) => s.id === approvedSlot.id,
        );

        if (existingIndex >= 0) {
          return prev.map((s: any, index: number) =>
            index === existingIndex ? { ...s, ...normalizedSlot } : s,
          );
        }

        return [...prev, normalizedSlot];
      });

      setExPoolAlert({
        type: "OK",
        text: `Allotted ${approvedSlot.date} (${approvedSlot.slotTime}) with ${approvedSlot.instructor} to ${approvedSlot.requestedByName || approvedSlot.requestedByEmail}.`,
      });
    } catch {
      setExPoolAlert({
        type: "ERR",
        text: "Unable to contact the server. The slot was not approved.",
      });
    }
  };

  const isCoordOrAdmin =
    user.role === "PLACEMENT_COORDINATOR" || user.role === "ADMIN";
  const pendingEvidenceCount = (activitySubmissions || []).filter(
    (sub: any) => sub.reviewStatus === "PENDING_COORDINATOR",
  ).length;
  const coordTabs: Array<{ key: string; label: string; count?: number }> = [
    { key: "EVIDENCE", label: "Evidence", count: pendingEvidenceCount },
    { key: "MARKS", label: "Level marks" },
    { key: "SLOTS", label: "Viva slots", count: effectiveOneOnOneSlots.length },
    { key: "STUDENTS", label: "Students and results" },
  ];
  const coordTabsBar = (
    <div className="tabs" role="tablist">
      {coordTabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={coordTab === tab.key}
          className={`tab${coordTab === tab.key ? " active" : ""}`}
          onClick={() => setCoordTab(tab.key)}
        >
          {tab.label}
          {tab.count ? <span className="count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );

  if (isCoordOrAdmin && (ctx.questionBanksOnly || coordTab !== "STUDENTS")) {
    return (
      <div className="space-y-6">
        {!ctx.questionBanksOnly && coordTabsBar}
        {isCoordOrAdmin &&
          !ctx.questionBanksOnly &&
          coordTab === "SLOTS" &&
          (() => {
            const totalSlots = effectiveOneOnOneSlots.length;
            const completedSlots = effectiveOneOnOneSlots.filter(
              (s: any) => s.status === "COMPLETED",
            ).length;
            const pendingSlots = totalSlots - completedSlots;
            const readySlots = effectiveOneOnOneSlots.filter(
              (s: any) => s.status === "COMPLETED" && s.isPlacementReady,
            ).length;
            const filteredSlots = effectiveOneOnOneSlots.filter((s: any) =>
              slotProgressFilter === "ALL"
                ? true
                : slotProgressFilter === "SCHEDULED"
                  ? ["ALLOTTED", "SCHEDULED"].includes(s.status)
                  : s.status === "COMPLETED",
            );

            return (
              <div className="bg-white border border-maroon-100 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-maroon-700">
                      Training coordinator • one-on-one viva and mentoring
                      operations
                    </span>
                    <h2 className="text-lg font-bold text-ink mt-0.5">
                      Viva slots and progress
                    </h2>
                    <p className="text-xs text-muted mt-0.5">
                      Upload the examiners' availability sheet (
                      <code className="text-maroon-700">
                        Instructor, date, slot time, domain
                      </code>
                      ) so eligible students can each pick one slot before you confirm the allotment.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadExaminerVivaReportCsv}
                      className="px-3 py-2 rounded-xl bg-success hover:bg-[#17643f] border border-success text-xs font-semibold text-white"
                    >
                      Download 1-on-1 Evaluation Report (.CSV)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSampleSlotsCsv}
                      className="px-3 py-2 rounded-xl bg-[#efecea] hover:bg-line-strong border border-line-strong text-xs font-semibold text-ink"
                    >
                      Download examiner slots CSV template
                    </button>
                    <label className="px-4 py-2 rounded-xl bg-maroon-700 hover:bg-maroon-800 text-xs font-semibold text-white cursor-pointer">
                      Upload Examiner Slots (.xlsx, .xls, .csv)
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls,.tsv"
                        onChange={handleSpreadsheetSlotFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {slotUploadAlert && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      slotUploadAlert.type === "OK"
                        ? "bg-success-bg border-[#bfe0cd] text-success"
                        : "bg-danger-bg border-[#f2c4bf] text-danger"
                    }`}
                  >
                    <span>{slotUploadAlert.text}</span>
                    <button
                      type="button"
                      onClick={() => setSlotUploadAlert(null)}
                      className="text-[11px] underline opacity-80 hover:opacity-100"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Live 1-on-1 Progress Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-surface-2 border border-line">
                    <span className="text-[11px] text-muted block">
                      Total one-on-one slots
                    </span>
                    <span className="text-xl font-bold text-ink mt-0.5 block">
                      {totalSlots}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-surface-2 border border-line">
                    <span className="text-[11px] text-muted block">
                      Scheduled / upcoming
                    </span>
                    <span className="text-xl font-bold text-warning mt-0.5 block">
                      {pendingSlots}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-surface-2 border border-line">
                    <span className="text-[11px] text-muted block">
                      Completed one-on-ones
                    </span>
                    <span className="text-xl font-bold text-success mt-0.5 block">
                      {completedSlots}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-surface-2 border border-line">
                    <span className="text-[11px] text-muted block">
                      Placement ready sign-offs
                    </span>
                    <span className="text-xl font-bold text-info mt-0.5 block">
                      {readySlots}
                    </span>
                  </div>
                </div>

                {/* Quick Paste or Single Slot Add */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                  <form
                    onSubmit={handlePasteSlotRowsSubmit}
                    className="p-4 rounded-xl bg-surface-2 border border-line space-y-2.5"
                  >
                    <div className="font-semibold text-ink">
                      Paste rows directly from Excel / Google Sheets
                    </div>
                    <textarea
                      rows={3}
                      value={slotPasteText}
                      onChange={(e: any) => setSlotPasteText(e.target.value)}
                      placeholder={
                        "Instructor,Date,Slot Time,Domain\nLalit,2026-11-28,10:00 AM - 10:30 AM IST,Data Science\nLalit,2026-11-28,11:00 AM - 11:30 AM IST,Data Science"
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink font-mono text-[11px]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold"
                    >
                      Import pasted rows
                    </button>
                  </form>

                  <form
                    onSubmit={handleAddSingleSlot}
                    className="p-4 rounded-xl bg-surface-2 border border-line space-y-2.5"
                  >
                    <div className="font-semibold text-ink">
                      Quick Single-Slot assignment
                    </div>
                    {approvedStudents.length > 0 && (
                      <select
                        value=""
                        onChange={(e: any) => {
                          const chosen = approvedStudents.find(
                            (s: any) => s.email === e.target.value,
                          );
                          if (chosen) {
                            setManualSlotEmail(chosen.email);
                            setManualSlotName(chosen.fullName);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                      >
                        <option value="">
                          Quick-fill approved student (optional)...
                        </option>
                        {approvedStudents.map((st: any) => (
                          <option key={st.email} value={st.email}>
                            {st.fullName} ({st.email})
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="email"
                        placeholder="Student Email"
                        value={manualSlotEmail}
                        onChange={(e: any) =>
                          setManualSlotEmail(e.target.value)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                      />
                      <input
                        type="text"
                        placeholder="Student Name"
                        value={manualSlotName}
                        onChange={(e: any) => setManualSlotName(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                      />
                      <input
                        type="date"
                        value={manualSlotDate}
                        onChange={(e: any) => setManualSlotDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                      />
                      <input
                        type="text"
                        placeholder="Slot Time (e.g. 11:00 AM - 11:30 AM)"
                        value={manualSlotTime}
                        onChange={(e: any) => setManualSlotTime(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                      />
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={
                          approvedExaminers.some(
                            (ex: any) => ex.fullName === manualSlotInstructor,
                          )
                            ? manualSlotInstructor
                            : manualSlotInstructor
                              ? "__CUSTOM__"
                              : ""
                        }
                        onChange={(e: any) => {
                          if (e.target.value === "__CUSTOM__") {
                            setManualSlotInstructor("");
                          } else {
                            setManualSlotInstructor(e.target.value);
                          }
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                      >
                        <option value="">Select approved examiner...</option>
                        {approvedExaminers.map((ex: any) => (
                          <option key={ex.email} value={ex.fullName}>
                            {ex.fullName} ({ex.email})
                          </option>
                        ))}
                        <option value="__CUSTOM__">
                          Other / external examiner...
                        </option>
                      </select>
                      {!approvedExaminers.some(
                        (ex: any) => ex.fullName === manualSlotInstructor,
                      ) && (
                        <input
                          type="text"
                          placeholder="Examiner Name"
                          value={manualSlotInstructor}
                          onChange={(e: any) =>
                            setManualSlotInstructor(e.target.value)
                          }
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                        />
                      )}
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold shrink-0"
                      >
                        Allot slot
                      </button>
                    </div>
                  </form>
                </div>

                {user.role === "PLACEMENT_COORDINATOR" && (
                  <section className="p-4 rounded-xl bg-surface-2 border border-maroon-100 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-maroon-700" />
                          Approved examiners
                        </h3>
                        <p className="text-[11px] text-muted mt-1">
                          Check each examiner's expertise, domains, contact details and viva capacity before you create slots by hand.
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-maroon-50 border border-maroon-100 text-maroon-700 text-xs font-semibold">
                        {coordinatorExaminers.length} Approved Examiners
                      </span>
                    </div>

                    <input
                      type="text"
                      value={coordinatorExaminerSearch}
                      onChange={(e) =>
                        setCoordinatorExaminerSearch(e.target.value)
                      }
                      placeholder="Search examiner, organization, domain or specialization..."
                      className="w-full md:w-[28rem] px-3 py-2 rounded-lg bg-white border border-line-strong text-sm text-ink placeholder:text-faint"
                    />

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
                            <th className="py-2.5 pr-3">Examiner</th>
                            <th className="py-2.5 pr-3">
                              Organization / designation
                            </th>
                            <th className="py-2.5 pr-3">Evaluation domain</th>
                            <th className="py-2.5 pr-3">Viva capacity</th>
                            <th className="py-2.5 text-right">Profile</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line text-xs">
                          {coordinatorExaminers.map((reg: any) => {
                            const profile = reg.examinerProfileDetails || {};
                            return (
                              <tr
                                key={reg.id}
                                className="hover:bg-white"
                              >
                                <td className="py-3 pr-3">
                                  <div className="font-semibold text-ink">
                                    {reg.fullName || "Name unavailable"}
                                  </div>
                                  <div className="text-[11px] text-muted mt-0.5">
                                    {reg.email}
                                  </div>
                                  <div className="text-[10px] text-success mt-1">
                                    APPROVED
                                  </div>
                                </td>
                                <td className="py-3 pr-3 text-ink-2">
                                  <div>
                                    {profile.organization ||
                                      reg.orgOrDept ||
                                      "Not provided"}
                                  </div>
                                  <div className="text-[11px] text-faint mt-0.5">
                                    {profile.designation ||
                                      "Designation not provided"}
                                  </div>
                                </td>
                                <td className="py-3 pr-3 text-ink-2">
                                  <div>
                                    {String(
                                      profile.evaluationDomain ||
                                        "Not specified",
                                    ).replace(/_/g, " ")}
                                  </div>
                                  <div className="text-[11px] text-faint mt-0.5">
                                    {profile.specializations ||
                                      "No specializations listed"}
                                  </div>
                                </td>
                                <td className="py-3 pr-3 text-ink-2">
                                  <div>
                                    {profile.weeklyVivaCapacity ??
                                      "Not specified"}{" "}
                                    / week
                                  </div>
                                  <div className="text-[11px] text-faint mt-0.5">
                                    {profile.preferredTimeWindow ||
                                      "Time preference not provided"}
                                  </div>
                                </td>
                                <td className="py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCoordinatorExaminerProfile(reg)
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-[11px] font-semibold"
                                  >
                                    View profile
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                          {coordinatorExaminers.length === 0 && (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-7 text-center text-faint"
                              >
                                No approved examiner profiles match this search.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {coordinatorExaminerProfile &&
                  user.role === "PLACEMENT_COORDINATOR" &&
                  (() => {
                    const reg = coordinatorExaminerProfile;
                    const profile = reg.examinerProfileDetails || {};
                    const safeUrl = (value: unknown) =>
                      typeof value === "string" && /^https?:\/\//i.test(value)
                        ? value
                        : null;
                    const profileLinks = [
                      {
                        label: "LinkedIn Profile",
                        url: safeUrl(profile.linkedinUrl),
                      },
                      {
                        label: "Portfolio / Scholar Profile",
                        url: safeUrl(profile.portfolioOrScholarUrl),
                      },
                      {
                        label: "CV / Resume",
                        url: safeUrl(profile.cvDriveUrl),
                      },
                    ].filter((item) => item.url);
                    const category = String(
                      profile.category || "Not provided",
                    ).replace(/_/g, " ");
                    const domain = String(
                      profile.evaluationDomain || "Not provided",
                    ).replace(/_/g, " ");

                    return (
                      <div className="fixed inset-0 z-[110] bg-black/80 flex items-center justify-center p-3 sm:p-6">
                        <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-surface-2 border border-line-strong rounded-2xl shadow-lg">
                          <div className="sticky top-0 z-10 bg-white border-b border-line p-4 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-ink">
                                {reg.fullName} 
                              </h3>
                              <p className="text-xs text-muted mt-1">
                                {reg.email} • User ID: {reg.id}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setCoordinatorExaminerProfile(null)
                              }
                              className="px-3 py-1.5 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink text-xs shrink-0"
                            >
                              Close ✕
                            </button>
                          </div>

                          <div className="p-5 space-y-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 rounded-full bg-success-bg border border-[#bfe0cd] text-success text-[11px] font-semibold">
                                APPROVED EXAMINER
                              </span>
                              <span className="px-2.5 py-1 rounded-full bg-maroon-50 border border-maroon-100 text-maroon-700 text-[11px] font-semibold">
                                {category}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              {[
                                [
                                  "Organization",
                                  profile.organization || reg.orgOrDept,
                                ],
                                ["Designation", profile.designation],
                                ["Mobile Number", profile.mobileNumber],
                                [
                                  "Years of Experience",
                                  profile.yearsExperience,
                                ],
                                ["Evaluation Domain", domain],
                                ["Specializations", profile.specializations],
                                [
                                  "Weekly Viva Capacity",
                                  profile.weeklyVivaCapacity,
                                ],
                                [
                                  "Preferred Time Window",
                                  profile.preferredTimeWindow,
                                ],
                                [
                                  "Conflict of Interest Declaration",
                                  profile.coiAccepted === true
                                    ? "Accepted"
                                    : profile.coiAccepted === false
                                      ? "Not accepted"
                                      : "Not recorded",
                                ],
                              ].map(([label, value]) => (
                                <div
                                  key={String(label)}
                                  className="p-3 rounded-lg bg-white border border-line"
                                >
                                  <div className="text-[10px] uppercase tracking-wider text-faint">
                                    {label}
                                  </div>
                                  <div className="text-ink mt-1 whitespace-pre-wrap">
                                    {value === null ||
                                    value === undefined ||
                                    value === ""
                                      ? "Not provided"
                                      : String(value)}
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="space-y-2">
                              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-maroon-700">
                                Links
                              </h4>
                              {profileLinks.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                  {profileLinks.map((item) => (
                                    <a
                                      key={item.label}
                                      href={item.url || undefined}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-3 py-2 rounded-lg bg-info-bg border border-[#c9daf3] text-info text-xs font-semibold hover:bg-info-bg"
                                    >
                                      {item.label} ↗
                                    </a>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-faint">
                                  No professional links supplied.
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                              <button
                                type="button"
                                onClick={() => {
                                  setManualSlotInstructor(reg.fullName || "");
                                  setExPoolInstructor(reg.fullName || "");
                                  setCoordinatorExaminerProfile(null);
                                }}
                                className="px-3.5 py-2 rounded-lg bg-success hover:bg-[#17643f] text-white text-xs font-semibold"
                              >
                                Use for manual slot
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setCoordinatorExaminerProfile(null)
                                }
                                className="px-3.5 py-2 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink text-xs font-semibold"
                              >
                                Close
                              </button>
                            </div>
                            <p className="text-[10px] text-faint">
                              Declared capacity and preferred time are
                              onboarding details, not live availability. Confirm
                              the examiner's current availability before
                              publishing a slot.
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {/* Examiner Availability Pool & Student Single-Slot Allotment */}
                <div className="p-4 rounded-xl bg-surface-2 border border-maroon-100 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-ink text-sm">
                        Examiner slots and allotment ({examinerSlots.length})
                      </h3>
                      <p className="text-[11px] text-muted">
                        Import examiner slots from the Google Form sheet or add them below. Eligible students pick one slot each, then you confirm the allotment here.
                      </p>
                    </div>
                    {examinerSlots.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearExaminerPool}
                        disabled={isClearingPool}
                        className="px-3 py-1.5 rounded-lg bg-danger-bg hover:bg-danger-bg text-danger border border-[#f2c4bf] font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isClearingPool
                          ? "Clearing..."
                          : `Clear Pool (${examinerSlots.filter((s: any) => String(s.status || "OPEN").toUpperCase() === "OPEN").length})`}
                      </button>
                    )}
                  </div>

                  {exPoolAlert && (
                    <div
                      className={`p-2.5 rounded-lg border flex items-center justify-between ${
                        exPoolAlert.type === "OK"
                          ? "bg-success-bg border-[#bfe0cd] text-success"
                          : "bg-danger-bg border-[#f2c4bf] text-danger"
                      }`}
                    >
                      <span>{exPoolAlert.text}</span>
                      <button
                        type="button"
                        onClick={() => setExPoolAlert(null)}
                        className="underline text-[11px]"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <select
                      value={exPoolInstructor}
                      onChange={(e: any) => setExPoolInstructor(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                    >
                      <option value="">Choose approved examiner...</option>
                      {approvedExaminers.map((ex: any) => (
                        <option key={ex.email} value={ex.fullName}>
                          {ex.fullName} ({ex.email})
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={exPoolDate}
                      onChange={(e: any) => setExPoolDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                    />
                    <input
                      type="text"
                      placeholder="Slot Time (e.g. 03:00 PM - 03:30 PM)"
                      value={exPoolTime}
                      onChange={(e: any) => setExPoolTime(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-line text-ink"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          !exPoolInstructor ||
                          !exPoolDate ||
                          !exPoolTime.trim()
                        ) {
                          setExPoolAlert({
                            type: "ERR",
                            text: "Select Examiner, Date, and Slot Time.",
                          });
                          return;
                        }

                        const exObj = approvedExaminers.find(
                          (ex: any) => ex.fullName === exPoolInstructor,
                        );

                        if (!exObj?.email) {
                          setExPoolAlert({
                            type: "ERR",
                            text: "The selected examiner does not have a valid registered email.",
                          });
                          return;
                        }

                        const slot = {
                          id: `AVAIL-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
                          instructorEmail: exObj.email.trim().toLowerCase(),
                          date: exPoolDate,
                          slotTime: exPoolTime.trim(),
                        };

                        try {
                          const response = await apiFetch(
                            "/api/v1/portal-state/examiner-slots/availability/bulk",
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ slots: [slot] }),
                            },
                          );

                          const data = await response.json().catch(() => ({}));

                          if (!response.ok) {
                            throw new Error(
                              typeof data.detail === "string"
                                ? data.detail
                                : `Could not create availability (HTTP ${response.status}).`,
                            );
                          }

                          if (
                            !Array.isArray(data.slots) ||
                            data.slots.length !== 1
                          ) {
                            throw new Error(
                              "The server response did not confirm the availability slot. Refresh before retrying.",
                            );
                          }

                          setExaminerSlots((prev: any[]) => [
                            ...prev,
                            data.slots[0],
                          ]);

                          setExPoolTime("");
                          setExPoolAlert({
                            type: "OK",
                            text: "Examiner availability saved successfully.",
                          });
                        } catch (error) {
                          setExPoolAlert({
                            type: "ERR",
                            text:
                              error instanceof Error
                                ? error.message
                                : "Unable to create examiner availability.",
                          });
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold"
                    >
                      + Add Examiner Slot
                    </button>
                  </div>

                  {examinerSlots.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      {examinerSlots.map((ps: any) => (
                        <div
                          key={ps.id}
                          className="p-3 rounded-xl bg-white border border-line flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-ink">
                              {ps.date} •{" "}
                              <span className="text-info">
                                {ps.slotTime}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted">
                              Examiner:{" "}
                              <span className="text-maroon-700">
                                {ps.instructor}
                              </span>
                              {ps.requestedByEmail && (
                                <>
                                  {" "}
                                  • Selected by:{" "}
                                  <span className="text-warning font-semibold">
                                    {ps.requestedByName} ({ps.requestedByEmail})
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          {ps.status === "OPEN" ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#efecea] text-ink-2 text-[10px] font-semibold">
                              OPEN FOR STUDENTS
                            </span>
                          ) : ps.status === "REQUESTED" ? (
                            <button
                              type="button"
                              onClick={() => handleCoordinatorAllotFromPool(ps)}
                              className="px-3 py-1.5 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold shrink-0"
                            >
                              Confirm and allot
                            </button>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-success-bg text-success border border-[#bfe0cd] text-[10px] font-semibold">
                              ALLOTTED ✓
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Entire 1-on-1 Progress Table */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">
                      Viva progress and examiner feedback (
                      {filteredSlots.length})
                    </h3>
                    <div className="flex gap-1.5 text-[11px]">
                      {(["ALL", "SCHEDULED", "COMPLETED"] as const).map(
                        (st: any) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setSlotProgressFilter(st)}
                            className={`px-2.5 py-1 rounded-lg font-semibold ${
                              slotProgressFilter === st
                                ? "bg-maroon-700 text-white"
                                : "bg-surface-2 border border-line text-muted"
                            }`}
                          >
                            {st}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-surface-2 border-b border-line text-[11px] uppercase text-muted">
                          <th className="py-2.5 px-3">Student</th>
                          <th className="py-2.5 px-3">Date and slot time</th>
                          <th className="py-2.5 px-3">Instructor</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">
                            Instructor feedback and verdict
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-surface-2">
                        {filteredSlots.map((slot: any) => (
                          <tr key={slot.id}>
                            <td className="py-2.5 px-3">
                              <span className="font-semibold text-ink block">
                                {slot.studentName}
                              </span>
                              <span className="text-[11px] font-mono text-muted">
                                {slot.studentEmail}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="text-ink block">
                                {slot.date}
                              </span>
                              <span className="text-[11px] text-info">
                                {slot.slotTime}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-maroon-700 font-medium">
                              {slot.instructor}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  slot.status === "COMPLETED"
                                    ? "bg-success-bg text-success"
                                    : "bg-warning-bg text-warning"
                                }`}
                              >
                                {slot.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 max-w-xs">
                              {slot.status === "COMPLETED" ? (
                                <div className="space-y-0.5">
                                  <span
                                    className={`text-[11px] font-semibold block ${
                                      slot.isPlacementReady
                                        ? "text-success"
                                        : "text-warning"
                                    }`}
                                  >
                                    {slot.isPlacementReady
                                      ? "Placement Ready ✓"
                                      : "Not Ready (Remedial)"}
                                  </span>
                                  <p className="text-[11px] text-ink-2">
                                    {slot.instructorFeedback}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[11px] text-faint">
                                  Awaiting one-on-one session
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

        {isCoordOrAdmin && !ctx.questionBanksOnly && coordTab === "EVIDENCE" && (
          <div className="bg-white border border-maroon-100 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-maroon-700" />
                  Activity evidence to review
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Check the certificates and screenshots students upload. Points stay valid for one year. A student needs 25 points for internships or 50 for placements before booking a viva.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-warning-bg text-warning border border-[#f1d9a8]">
                {
                  activitySubmissions.filter(
                    (s: any) => s.reviewStatus === "PENDING_COORDINATOR",
                  ).length
                }{" "}
                Pending verification
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                    <th className="py-2.5 pr-3">ID</th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">Activity & points</th>
                    <th className="py-2.5 px-3">Uploaded PDF / JPG evidence</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3">Coordinator action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {activitySubmissions.map((sub: any) => {
                    const act = ACTIVITY_CATALOG.find(
                      (a) => a.id === sub.activityId,
                    );
                    return (
                      <tr key={sub.id}>
                        <td className="py-3 pr-3 font-mono text-ink-2">
                          {sub.id}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-ink block">
                            {sub.studentName}
                          </span>
                          <span className="text-[11px] text-muted">
                            {sub.studentEmail}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-ink block">
                            {act?.title || sub.activityId}
                          </span>
                          <span className="text-success font-bold">
                            +{act?.points || 0} Points (
                            {act?.table.replace("_", " ")})
                          </span>
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          <span className="text-ink font-medium block">
                            {sub.evidenceFileName}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {sub.proofUrl && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewSubmission(sub)}
                                  className="px-2 py-0.5 rounded bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 font-semibold"
                                >
                                  Inline preview
                                </button>
                                <a
                                  href={sub.proofUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-muted hover:text-ink underline"
                                >
                                  Open in Drive
                                </a>
                              </>
                            )}
                            <span className="text-faint">
                              • {sub.completedDate}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              sub.reviewStatus === "APPROVED"
                                ? "bg-success-bg text-success"
                                : sub.reviewStatus === "PENDING_COORDINATOR"
                                  ? "bg-warning-bg text-warning"
                                  : "bg-danger-bg text-danger"
                            }`}
                          >
                            {sub.reviewStatus}
                          </span>
                        </td>
                        <td className="py-3 pl-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCoordinatorReviewActivity(
                                  sub.id,
                                  "APPROVED",
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-success hover:bg-[#17643f] text-white font-semibold"
                            >
                              Approve (+{act?.points || 0})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCoordinatorReviewActivity(
                                  sub.id,
                                  "REJECTED",
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-danger-bg hover:bg-danger-bg text-danger border border-[#f2c4bf] font-semibold"
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {isCoordOrAdmin &&
          !ctx.questionBanksOnly &&
          coordTab === "MARKS" &&
          (() => {
            const prog = computeTrainingAndActivityProgress();
            return (
              <div className="bg-white border border-line rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-ink flex items-center gap-2">
                      <Award className="w-5 h-5 text-success" />
                      Level marks
                    </h2>
                    <p className="text-xs text-muted mt-0.5">
                      Enter Level 1 (80% cutoff), Level 2 (60% cutoff) and Level 3 stage scores one at a time or from an LMS CSV file. Each stage allows two attempts, and saved marks appear on the student's dashboard.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadFullTrainingReportCsv}
                      className="px-3.5 py-1.5 rounded-lg bg-success hover:bg-[#17643f] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm"
                    >
                      Download Full Training Report (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSampleTrainingCsv}
                      className="px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-[#efecea] border border-line-strong text-xs font-semibold text-ink"
                    >
                      Download sample CSV
                    </button>
                    <input
                      ref={coordCsvInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleBatchTrainingCsvUpload}
                      className="hidden"
                      id="coord-batch-csv-upload"
                    />
                    <label
                      htmlFor="coord-batch-csv-upload"
                      className="px-3.5 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload LMS batch CSV
                    </label>
                  </div>
                </div>

                {/* Student Roll Selector & Live Level Cutoff Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-surface-2 border border-line p-4 rounded-xl text-xs">
                  <div>
                    <label className="block text-muted mb-1">
                      Active student roll no.
                    </label>
                    <input
                      type="text"
                      value={coordTargetRoll || ""}
                      onChange={(e: any) =>
                        setCoordTargetRoll(e.target.value.toUpperCase())
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-white border border-line-strong text-ink font-mono font-semibold"
                    />
                    {(() => {
                      const matchedReg = (registrations || []).find(
                        (r: any) =>
                          r.role === "STUDENT" &&
                          String(r.email || "")
                            .toUpperCase()
                            .startsWith(
                              `${(coordTargetRoll || "").trim().toUpperCase()}@`,
                            ),
                      );
                      if (!matchedReg) return null;
                      const d = matchedReg.studentProfileDetails;
                      return (
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[10px] text-maroon-700 bg-maroon-50 border border-maroon-100 rounded px-2 py-1">
                            {d
                              ? `${matchedReg.fullName} • ${d.programLevel} • Track: ${d.applyingTrack} • ${d.targetDomain} • CGPA ${d.cgpa || "N/A"}`
                              : `${matchedReg.fullName} • ${matchedReg.orgOrDept}`}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              void handleOpenCoordinatorDossier(matchedReg)
                            }
                            className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-[11px] font-semibold"
                          >
                            Full profile
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                  <div className="flex flex-col justify-center">
                    <span className="text-muted">
                      Level 1 Soft Skills (80% Cutoff)
                    </span>
                    <span
                      className={`font-bold mt-0.5 ${prog.l1Passed ? "text-success" : "text-warning"}`}
                    >
                      {prog.l1Obt}/{prog.l1Max} ({prog.l1Pct.toFixed(1)}%) •{" "}
                      {prog.l1Passed ? "PASSED" : "BELOW CUTOFF"}
                    </span>
                  </div>
                  <div className="flex flex-col justify-center">
                    <span className="text-muted">
                      Level 2 Focus Finder (60% Cutoff)
                    </span>
                    <span
                      className={`font-bold mt-0.5 ${prog.l2Passed ? "text-success" : "text-warning"}`}
                    >
                      {prog.l2Obt}/{prog.l2Max} ({prog.l2Pct.toFixed(1)}%) •{" "}
                      {prog.l2Passed ? "PASSED" : "BELOW CUTOFF"}
                    </span>
                  </div>
                  <div className="flex flex-col justify-center">
                    <span className="text-muted">
                      One-on-one examiner gate status
                    </span>
                    <span
                      className={`font-bold mt-0.5 ${prog.eligibleForOneOnOne ? "text-success" : "text-warning"}`}
                    >
                      {prog.eligibleForOneOnOne
                        ? "UNLOCKED FOR EXAMINER"
                        : `LOCKED (${prog.earnedPointsForTrack}/${prog.requiredTotalPoints} Activity Pts)`}
                    </span>
                  </div>
                </div>

                {coordFeedback && (
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      coordFeedback.type === "OK"
                        ? "bg-success-bg border-[#bfe0cd] text-success"
                        : "bg-danger-bg border-[#f2c4bf] text-danger"
                    }`}
                  >
                    {coordFeedback.text}
                  </div>
                )}

                {/* Stage-by-Stage Inline Score & Attempt Editor */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2.5 pr-3">Stage ID</th>
                        <th className="py-2.5 px-3">Level & activity</th>
                        <th className="py-2.5 px-3">Cutoff / max</th>
                        <th className="py-2.5 px-3">Attempts (max 2)</th>
                        <th className="py-2.5 px-3">Current score</th>
                        <th className="py-2.5 pl-3">Coordinator update</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {trainingStages.map((st: any) => {
                        const stageCleared =
                          st.evaluationType === "MARKS"
                            ? st.obtainedMarks >= st.minRequired
                            : st.evaluationType === "AI_MOCK"
                              ? st.statusText === "Hire"
                              : prog.oneOnOneCleared;

                        return (
                          <tr key={st.id}>
                            <td className="py-2.5 pr-3 font-mono text-maroon-700 font-semibold">
                              {st.id}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-semibold text-ink block">
                                Level {st.level} • {st.title}
                              </span>
                              <span className="text-[11px] text-muted">
                                {st.description}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-ink-2 font-mono">
                              {st.evaluationType === "MARKS"
                                ? `Min ${st.minRequired} / ${st.maxMarks}`
                                : st.evaluationType === "AI_MOCK"
                                  ? "Hire Required"
                                  : "Examiner Sign-Off"}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded font-mono font-semibold ${
                                  st.attemptsUsed >= st.maxAttempts
                                    ? "bg-warning-bg text-warning"
                                    : "bg-[#efecea] text-ink"
                                }`}
                              >
                                {st.attemptsUsed} / {st.maxAttempts}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`font-bold ${
                                  stageCleared
                                    ? "text-success"
                                    : "text-danger"
                                }`}
                              >
                                {st.evaluationType === "MARKS"
                                  ? `${st.obtainedMarks}/${st.maxMarks} (${stageCleared ? "PASS" : "FAIL"})`
                                  : st.statusText}
                              </span>
                            </td>
                            <td className="py-2.5 pl-3">
                              {st.evaluationType === "ONE_ON_ONE" ? (
                                <span className="text-[11px] text-faint italic">
                                  Examiner portal only
                                </span>
                              ) : st.evaluationType === "MARKS" ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    max={st.maxMarks}
                                    defaultValue={st.obtainedMarks}
                                    id={`coord-input-${st.id}`}
                                    className="w-16 px-2 py-1 rounded bg-surface-2 border border-line-strong text-ink font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const el = document.getElementById(
                                        `coord-input-${st.id}`,
                                      ) as HTMLInputElement | null;
                                      if (el)
                                        handleCoordinatorUpdateStageScore(
                                          st.id,
                                          el.value,
                                          false,
                                        );
                                    }}
                                    className="px-2 py-1 rounded bg-[#efecea] hover:bg-line-strong text-ink font-semibold"
                                    title="Save marks on current attempt"
                                  >
                                    Save
                                  </button>
                                  {st.attemptsUsed < st.maxAttempts && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const el = document.getElementById(
                                          `coord-input-${st.id}`,
                                        ) as HTMLInputElement | null;
                                        if (el)
                                          handleCoordinatorUpdateStageScore(
                                            st.id,
                                            el.value,
                                            true,
                                          );
                                      }}
                                      className="px-2 py-1 rounded bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 font-semibold"
                                      title="Record 2nd attempt marks"
                                    >
                                      +2nd Attempt
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCoordinatorUpdateStageScore(
                                        st.id,
                                        "Hire",
                                        false,
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] font-semibold"
                                  >
                                    Hire
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCoordinatorUpdateStageScore(
                                        st.id,
                                        "No-Hire",
                                        false,
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-danger-bg hover:bg-danger-bg text-danger border border-[#f2c4bf] font-semibold"
                                  >
                                    No-Hire
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

        {user.role === "EXAMINER" && (
          <div className="p-5 rounded-2xl bg-white border border-maroon-100 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-maroon-700">
                  Level 3 • Stage 3: one-on-one viva examiner console
                </span>
                <h2 className="text-lg font-bold text-ink mt-0.5">
                  Student record for the viva
                </h2>
                <p className="text-xs text-muted">
                  Pick a roll number to see the student's training levels, grade card and resumes before you record the viva result.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted font-medium">
                  Candidate roll:
                </label>
                <input
                  type="text"
                  value={coordTargetRoll || ""}
                  onChange={(e: any) =>
                    setCoordTargetRoll(e.target.value.toUpperCase())
                  }
                  placeholder="22F3001234"
                  className="w-36 px-3 py-1.5 rounded-lg bg-surface-2 border border-line-strong font-mono text-xs text-maroon-700 focus:outline-none focus:border-maroon-700"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-2 border border-line flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-ink">
                  Documents on File • Roll{" "}
                  <span className="font-mono text-maroon-700">
                    {resolveActiveStudentRoll()}
                  </span>
                </div>
                <div className="text-[11px] text-muted">
                  Open Google Drive links inline without leaving the viva
                  evaluation screen.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {marksheet ? (
                  <>
                    {marksheet.driveUrl && (
                      <a
                        href={marksheet.driveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-xs font-semibold"
                      >
                        Scorecard Drive link
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setInlineDocPreview(
                          inlineDocPreview?.url === marksheet.driveUrl
                            ? null
                            : {
                                title: `${resolveActiveStudentRoll()} — IITM BS Official Scorecard (CGPA ${marksheet.cgpa})`,
                                url: marksheet.driveUrl,
                              },
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-xs font-semibold"
                    >
                      {inlineDocPreview?.url === marksheet.driveUrl
                        ? "Hide Scorecard Preview"
                        : `Inline Preview Scorecard (CGPA ${marksheet.cgpa})`}
                    </button>
                  </>
                ) : (
                  <span className="px-3 py-1.5 rounded-lg bg-white text-faint border border-line text-xs">
                    No BS scorecard linked
                  </span>
                )}
                {resumes.length > 0 ? (
                  resumes.map((resItem: any, rIdx: any) => (
                    <div
                      key={resItem.id}
                      className="inline-flex items-center gap-1.5"
                    >
                      {resItem.driveUrl && (
                        <a
                          href={resItem.driveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-xs font-semibold"
                        >
                          Resume #{rIdx + 1} Drive ↗
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setInlineDocPreview(
                            inlineDocPreview?.url === resItem.driveUrl
                              ? null
                              : {
                                  title: `${resolveActiveStudentRoll()} — Resume #${rIdx + 1}: ${resItem.title} (${resItem.targetRole})`,
                                  url: resItem.driveUrl,
                                },
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-maroon-50 hover:bg-maroon-50 text-maroon-700 border border-maroon-100 text-xs font-semibold"
                      >
                        {inlineDocPreview?.url === resItem.driveUrl
                          ? `Hide Resume #${rIdx + 1}`
                          : `Inline Preview Resume #${rIdx + 1}`}
                      </button>
                    </div>
                  ))
                ) : (
                  <span className="px-3 py-1.5 rounded-lg bg-white text-faint border border-line text-xs">
                    No resumes linked
                  </span>
                )}
              </div>
            </div>

            {(marksheet?.driveUrl || resumes.length > 0) && (
              <div className="mt-3 pt-2.5 border-t border-line space-y-1 text-[11px]">
                {marksheet?.driveUrl && (
                  <div className="flex items-center gap-2">
                    <span className="text-muted shrink-0">
                      BS scorecard Drive URL:
                    </span>
                    <a
                      href={marksheet.driveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-info hover:text-info underline truncate font-mono"
                    >
                      {marksheet.driveUrl}
                    </a>
                  </div>
                )}
                {resumes.map((resItem: any, rIdx: any) =>
                  resItem.driveUrl ? (
                    <div
                      key={`url-${resItem.id}`}
                      className="flex items-center gap-2"
                    >
                      <span className="text-muted shrink-0">
                        Resume #{rIdx + 1} ({resItem.title}) URL:
                      </span>
                      <a
                        href={resItem.driveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-info hover:text-info underline truncate font-mono"
                      >
                        {resItem.driveUrl}
                      </a>
                    </div>
                  ) : null,
                )}
              </div>
            )}

            {inlineDocPreview && (
              <div className="mt-3 rounded-xl border border-maroon-100 bg-white overflow-hidden">
                <div className="px-3.5 py-2 bg-maroon-50 border-b border-maroon-100 flex items-center justify-between gap-2">
                  <span className="font-semibold text-maroon-700 text-xs truncate">
                    Inline Document Viewer: {inlineDocPreview.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={inlineDocPreview.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-0.5 rounded bg-info-bg text-info text-[11px] font-semibold"
                    >
                      Open in new tab
                    </a>
                    <button
                      type="button"
                      onClick={() => setInlineDocPreview(null)}
                      className="px-2 py-0.5 rounded bg-[#efecea] text-ink-2 text-[11px] font-semibold"
                    >
                      Close viewer ✕
                    </button>
                  </div>
                </div>
                <iframe
                  src={toDriveEmbedUrl(inlineDocPreview.url)}
                  title={inlineDocPreview.title}
                  className="w-full h-[460px] bg-white"
                  allow="autoplay"
                />
              </div>
            )}
          </div>
        )}

        {isCoordOrAdmin &&
          ctx.questionBanksOnly &&
          (() => {
            const bankBuckets: {
              code: string;
              title: string;
              domain: QuizDomainOption;
              track: QuizTrackOption;
            }[] = [
              {
                code: "DS-INT-101",
                title: "Data Science — Internship",
                domain: "DATA_SCIENCE",
                track: "INTERNSHIP",
              },
              {
                code: "DS-SDE-201",
                title: "Data Science — Full-Time Placement",
                domain: "DATA_SCIENCE",
                track: "SOFTWARE_DEVELOPMENT",
              },
              {
                code: "SD-INT-102",
                title: "Software Development — Internship",
                domain: "SOFTWARE_DEVELOPMENT",
                track: "INTERNSHIP",
              },
              {
                code: "SD-SDE-202",
                title: "Software Development — Full-Time Placement",
                domain: "SOFTWARE_DEVELOPMENT",
                track: "SOFTWARE_DEVELOPMENT",
              },
            ];

            return (
              <div className="bg-white border border-maroon-100 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <h2 className="text-base font-bold text-ink flex items-center gap-2">
                      <Database className="w-5 h-5 text-maroon-700" />
                      Quiz question pools
                    </h2>
                    <p className="text-xs text-muted mt-0.5">
                      Four quiz pools: Data Science and Software Development, each for internships and full-time roles. Import a CSV or Excel file, sync a Google Sheet, or add questions one at a time.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadSampleQuestionCsv}
                      className="px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-[#efecea] border border-line-strong text-xs font-semibold text-maroon-700 transition"
                    >
                      Download sample CSV template
                    </button>
                    <span className="text-xs px-2.5 py-1 rounded-lg bg-maroon-50 border border-maroon-100 text-maroon-700 font-semibold">
                      {questionBank.length} Total Qs
                    </span>
                  </div>
                </div>

                {/* 4 Data Bank Pool Counters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {bankBuckets.map((b: any) => {
                    const count = questionBank.filter(
                      (q: any) => q.domain === b.domain && q.track === b.track,
                    ).length;
                    const isSelected =
                      bulkQDomain === b.domain && bulkQTrack === b.track;
                    return (
                      <button
                        key={b.code}
                        type="button"
                        onClick={() => {
                          setBulkQDomain(b.domain);
                          setBulkQTrack(b.track);
                          setQbDomain(b.domain);
                          setQbTrack(b.track);
                        }}
                        className={`text-left p-3.5 rounded-xl border transition ${
                          isSelected
                            ? "bg-maroon-50 border-maroon-700 text-ink"
                            : "bg-surface-2 border-line text-ink-2 hover:border-line-strong"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono text-maroon-700">
                            {b.code}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white text-success font-bold">
                            {count} Qs
                          </span>
                        </div>
                        <div className="text-xs font-semibold mt-1.5">
                          {plainTitle(b.title)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {bulkQStatus && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                      bulkQStatus.type === "OK"
                        ? "bg-success-bg border-[#bfe0cd] text-success"
                        : "bg-danger-bg border-[#f2c4bf] text-danger"
                    }`}
                  >
                    <span>{bulkQStatus.text}</span>
                    <button
                      type="button"
                      onClick={() => setBulkQStatus(null)}
                      className="text-[11px] underline text-muted hover:text-ink shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {qbBanner && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                      qbBanner.type === "OK"
                        ? "bg-success-bg border-[#bfe0cd] text-success"
                        : "bg-danger-bg border-[#f2c4bf] text-danger"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{qbBanner.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left 7 Cols: Bulk Spreadsheet / CSV / Google Sheet Link Importer */}
                  <div className="lg:col-span-7 bg-surface-2 border border-line rounded-xl p-4 space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-ink">
                        Import questions
                      </h3>
                      <span className="text-[11px] text-muted">
                        Cols: Question, option A–D, correct answer
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-muted mb-1">
                          Target domain
                        </label>
                        <select
                          value={bulkQDomain}
                          onChange={(e: any) =>
                            setBulkQDomain(e.target.value as QuizDomainOption)
                          }
                          className="w-full bg-white border border-line-strong rounded-lg px-2.5 py-2 text-ink"
                        >
                          <option value="DATA_SCIENCE">Data Science</option>
                          <option value="SOFTWARE_DEVELOPMENT">
                            Software Development
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-muted mb-1">
                          Target track
                        </label>
                        <select
                          value={bulkQTrack}
                          onChange={(e: any) =>
                            setBulkQTrack(e.target.value as QuizTrackOption)
                          }
                          className="w-full bg-white border border-line-strong rounded-lg px-2.5 py-2 text-ink"
                        >
                          <option value="INTERNSHIP">Internship</option>
                          <option value="SOFTWARE_DEVELOPMENT">
                            Full-Time placement
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-muted mb-1">
                          Import mode
                        </label>
                        <select
                          value={bulkQMode}
                          onChange={(e: any) =>
                            setBulkQMode(e.target.value as "APPEND" | "REPLACE")
                          }
                          className="w-full bg-white border border-line-strong rounded-lg px-2.5 py-2 text-ink"
                        >
                          <option value="APPEND">
                            Append to selected bank
                          </option>
                          <option value="REPLACE">Replace selected bank</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-ink-2 font-medium">
                        1. Upload CSV or Excel Spreadsheet (.csv, .xlsx, .xls)
                      </label>
                      <input
                        type="file"
                        accept=".csv,.tsv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                        disabled={bulkImporting}
                        onChange={handleQuestionBankFileUpload}
                        className="w-full bg-white border border-dashed border-maroon-100 rounded-lg px-3 py-2 text-ink-2 file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-maroon-700 file:text-ink hover:file:bg-maroon-800 cursor-pointer"
                      />
                    </div>

                    <form
                      onSubmit={handleQuestionBankSheetUrlImport}
                      className="space-y-1.5"
                    >
                      <label className="block text-ink-2 font-medium">
                        2. Or paste Google Sheets / spreadsheet share link
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          value={bulkSheetUrl}
                          onChange={(e: any) => setBulkSheetUrl(e.target.value)}
                          placeholder="https://docs.google.com/spreadsheets/d/.../edit?usp=sharing"
                          className="flex-1 bg-white border border-line-strong rounded-lg px-3 py-2 text-ink"
                        />
                        <button
                          type="submit"
                          disabled={bulkImporting}
                          className="px-4 py-2 rounded-lg bg-success hover:bg-[#17643f] disabled:opacity-40 text-white font-semibold transition shrink-0"
                        >
                          {bulkImporting ? "Importing..." : "Sync Sheet Link"}
                        </button>
                      </div>
                      <p className="text-[11px] text-faint">
                        Supports Google Sheets share links (&ldquo;anyone with
                        the link can view&rdquo;) and direct .csv / .xlsx URLs.
                        Optional domain and track columns override target
                        dropdowns per row.
                      </p>
                    </form>
                  </div>

                  {/* Right 5 Cols: Single Question Manual Entry */}
                  <div className="lg:col-span-5 bg-surface-2 border border-line rounded-xl p-4 space-y-3 text-xs">
                    <h3 className="font-bold text-ink">
                      Add a question
                    </h3>
                    <form
                      onSubmit={handleAddQuestionToBank}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-muted mb-1">
                            Domain
                          </label>
                          <select
                            value={qbDomain}
                            onChange={(e: any) =>
                              setQbDomain(e.target.value as QuizDomainOption)
                            }
                            className="w-full bg-white border border-line-strong rounded-lg px-2.5 py-2 text-ink"
                          >
                            <option value="DATA_SCIENCE">Data Science</option>
                            <option value="SOFTWARE_DEVELOPMENT">
                              Software Development
                            </option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-muted mb-1">
                            Track
                          </label>
                          <select
                            value={qbTrack}
                            onChange={(e: any) =>
                              setQbTrack(e.target.value as QuizTrackOption)
                            }
                            className="w-full bg-white border border-line-strong rounded-lg px-2.5 py-2 text-ink"
                          >
                            <option value="INTERNSHIP">Internship</option>
                            <option value="SOFTWARE_DEVELOPMENT">
                              Full-Time placement
                            </option>
                          </select>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={qbPrompt}
                        onChange={(e: any) => setQbPrompt(e.target.value)}
                        placeholder="Question prompt..."
                        className="w-full bg-white border border-line-strong rounded-lg px-3 py-2 text-ink"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={qbOpt0}
                          onChange={(e: any) => setQbOpt0(e.target.value)}
                          placeholder="Option A"
                          className="bg-white border border-line-strong rounded-lg px-2.5 py-1.5 text-ink"
                        />
                        <input
                          type="text"
                          value={qbOpt1}
                          onChange={(e: any) => setQbOpt1(e.target.value)}
                          placeholder="Option B"
                          className="bg-white border border-line-strong rounded-lg px-2.5 py-1.5 text-ink"
                        />
                        <input
                          type="text"
                          value={qbOpt2}
                          onChange={(e: any) => setQbOpt2(e.target.value)}
                          placeholder="Option C"
                          className="bg-white border border-line-strong rounded-lg px-2.5 py-1.5 text-ink"
                        />
                        <input
                          type="text"
                          value={qbOpt3}
                          onChange={(e: any) => setQbOpt3(e.target.value)}
                          placeholder="Option D"
                          className="bg-white border border-line-strong rounded-lg px-2.5 py-1.5 text-ink"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-muted">
                            Correct answer:
                          </span>
                          <select
                            value={qbCorrectIdx}
                            onChange={(e: any) =>
                              setQbCorrectIdx(Number(e.target.value))
                            }
                            className="bg-white border border-line-strong rounded-lg px-2.5 py-1.5 text-ink"
                          >
                            <option value={0}>Option A</option>
                            <option value={1}>Option B</option>
                            <option value={2}>Option C</option>
                            <option value={3}>Option D</option>
                          </select>
                        </div>

                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold flex items-center gap-1 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add question
                        </button>
                      </div>
                    </form>
                  </div>
                </div>

                {/* Full Question Bank Viewer, Search, Inline Edit, Delete & CSV Download */}
                <QuestionBankExplorerCard
                  questionBank={questionBank}
                  onAddQuestion={handleCreateQuestionDirect}
                  onUpdateQuestion={handleUpdateQuestionInBank}
                  onDeleteQuestion={handleDeleteQuestionFromBank}
                  onDownloadCsv={handleDownloadQuestionBankCsv}
                  title="Full Question Bank Repository (View, Search, Edit, Delete & Download)"
                  subtitle="Browse every question across all 4 assessment pools, edit options/answers inline, delete outdated items, or download CSV."
                  showCreateButton={false}
                />
              </div>
            );
          })()}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-8">
        {isCoordOrAdmin && coordTabsBar}
        {user.role === "STUDENT" && !isQuizActive && (
          <div className="tabs" role="tablist">
            {([
              ["LEVELS", "Levels", Layers],
              ["POINTS", "Activity points", Award],
              ["QUIZ", "Assessments", Timer],
              ["VIVA", "Examiner viva", ClipboardCheck],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={studentTab === key}
                className={`tab${studentTab === key ? " active" : ""}`}
                onClick={() => setStudentTab(key)}
              >
                <Icon />
                {label}
                {key === "POINTS" && (
                  <span className="count">
                    {computeTrainingAndActivityProgress().earnedPointsForTrack}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {!ctx.questionBanksOnly && isCoordOrAdmin && (
          <section className="bg-white border border-maroon-100 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-ink flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-maroon-700" />
                  Students
                </h2>
                <p className="text-xs text-muted mt-1">
                  Search registered students and open their full profile.
                </p>
              </div>

              <span className="px-3 py-1 rounded-full bg-maroon-50 border border-maroon-100 text-maroon-700 text-xs font-semibold">
                {coordinatorStudents.length} Students
              </span>
            </div>

            <input
              type="text"
              value={coordinatorStudentSearch}
              onChange={(e) => setCoordinatorStudentSearch(e.target.value)}
              placeholder="Search by student name, email or user ID..."
              className="w-full md:w-96 px-3 py-2 rounded-lg bg-surface-2 border border-line-strong text-sm text-ink placeholder:text-faint"
            />

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                    <th className="py-3 pr-4">Student</th>
                    <th className="py-3 pr-4">Department / organization</th>
                    <th className="py-3 pr-4">Registration status</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-line text-xs">
                  {coordinatorStudents.map((reg: any) => (
                    <tr key={reg.id} className="hover:bg-surface-2">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-ink">
                          {reg.fullName || "Name unavailable"}
                        </div>
                        <div className="text-muted mt-1">{reg.email}</div>
                      </td>

                      <td className="py-3 pr-4 text-ink-2">
                        {reg.orgOrDept || "IITM BS Portal"}
                      </td>

                      <td className="py-3 pr-4">
                        <span
                          className={`px-2 py-1 rounded-md text-[10px] font-semibold ${
                            reg.status === "APPROVED"
                              ? "bg-success-bg text-success"
                              : "bg-warning-bg text-warning"
                          }`}
                        >
                          {reg.status || "UNKNOWN"}
                        </span>
                      </td>

                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleOpenCoordinatorDossier(reg)}
                          className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-[11px] font-semibold"
                        >
                          Full profile
                        </button>
                      </td>
                    </tr>
                  ))}

                  {coordinatorStudents.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-faint"
                      >
                        No student registrations found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {user.role === "STUDENT" &&
          studentTab === "VIVA" &&
          !isQuizActive &&
          (() => {
            const mySlots = effectiveOneOnOneSlots.filter(
              (s: any) =>
                s.studentEmail.toLowerCase() === user.email.toLowerCase() ||
                s.studentName.toLowerCase() === user.name.toLowerCase(),
            );
            const latestSlot = mySlots[0] || null;
            return (
              <div className="bg-white border border-maroon-100 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-5 h-5 text-maroon-700" />
                    <div>
                      <h3 className="text-sm font-bold text-ink">
                        Viva slot and feedback
                      </h3>
                      <p className="text-xs text-muted">
                        Set by the training coordinator and assessed live by your examiner.
                      </p>
                    </div>
                  </div>
                  {latestSlot &&
                    (() => {
                      const isDone = latestSlot.status === "COMPLETED";
                      return (
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                            isDone
                              ? "bg-success-bg text-success border-[#bfe0cd]"
                              : "bg-warning-bg text-warning border-[#f1d9a8]"
                          }`}
                        >
                          {isDone ? "1-on-1 Completed" : "Scheduled"}
                        </span>
                      );
                    })()}
                </div>

                {!latestSlot ? (
                  (() => {
                    const progCheck = computeTrainingAndActivityProgress();
                    const myEmailLower = user.email.trim().toLowerCase();
                    const myRequestedPoolSlot = examinerSlots.find(
                      (s: any) =>
                        (s.requestedByEmail || "").toLowerCase() ===
                        myEmailLower,
                    );
                    const takenSlotKeys = new Set(
                      effectiveOneOnOneSlots
                        .filter(
                          (os: any) =>
                            os.status === "SCHEDULED" ||
                            os.status === "COMPLETED",
                        )
                        .map(
                          (os: any) =>
                            `${String(os.instructor || "")
                              .trim()
                              .toLowerCase()}::${String(os.date || "").trim()}::${String(
                              os.slotTime || "",
                            )
                              .trim()
                              .toLowerCase()}`,
                        ),
                    );
                    const openPoolSlots = examinerSlots.filter((s: any) => {
                      if (s.status !== "OPEN" || Boolean(s.requestedByEmail))
                        return false;
                      const k = `${String(s.instructor || "")
                        .trim()
                        .toLowerCase()}::${String(s.date || "").trim()}::${String(
                        s.slotTime || "",
                      )
                        .trim()
                        .toLowerCase()}`;
                      return !takenSlotKeys.has(k);
                    });

                    return (
                      <div className="p-4 rounded-xl bg-surface-2 border border-line space-y-3 text-xs">
                        {myRequestedPoolSlot ? (
                          <div className="p-3 rounded-lg bg-maroon-50 border border-maroon-100 text-maroon-700 space-y-1">
                            <div className="font-semibold text-ink">
                              Preferred slot selected: Awaiting coordinator
                              allotment
                            </div>
                            <div>
                              Date:{" "}
                              <strong className="text-ink">
                                {myRequestedPoolSlot.date}
                              </strong>{" "}
                              • Time:{" "}
                              <strong className="text-info">
                                {myRequestedPoolSlot.slotTime}
                              </strong>{" "}
                              • Examiner:{" "}
                              <strong className="text-maroon-700">
                                {myRequestedPoolSlot.instructor}
                              </strong>
                            </div>
                            <div className="text-[11px] text-muted">
                              You may select only 1 slot. Once the training
                              coordinator confirms your allotment, it will
                              appear above as scheduled.
                            </div>
                          </div>
                        ) : !progCheck.eligibleForOneOnOne ? (
                          <div className="text-muted">
                            Complete Level 1, Level 2, and your required IIC
                            activity points to unlock one-on-one viva slot
                            selection.
                          </div>
                        ) : openPoolSlots.length === 0 ? (
                          <div className="text-muted">
                            No open examiner slots have been published by the
                            training coordinator yet. Check back once the
                            examiner availability sheet is uploaded.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {studentSlotAlert && (
                              <div className="p-2.5 rounded-lg bg-danger-bg border border-[#f2c4bf] text-danger text-xs font-medium">
                                {studentSlotAlert}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-success">
                                Level 3 unlocked: Pick your preferred one-on-one
                                Viva Slot (1 Choice Only)
                              </span>
                              <span className="text-[11px] text-muted">
                                {openPoolSlots.length} open slot(s) available
                              </span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {openPoolSlots.map((slot: any) => (
                                <div
                                  key={slot.id}
                                  className="p-3 rounded-xl bg-white border border-line flex items-center justify-between gap-3"
                                >
                                  <div>
                                    <div className="font-semibold text-ink">
                                      {slot.date} •{" "}
                                      <span className="text-info">
                                        {slot.slotTime}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-muted mt-0.5">
                                      Examiner:{" "}
                                      <span className="text-maroon-700 font-medium">
                                        {slot.instructor}
                                      </span>{" "}
                                      ({slot.domain})
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={bookingSlotId !== null}
                                    onClick={() =>
                                      handleStudentPickSingleSlot(slot.id)
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-success hover:bg-[#17643f] disabled:opacity-50 text-white font-semibold shrink-0"
                                  >
                                    {bookingSlotId === slot.id
                                      ? "Booking..."
                                      : "Pick Slot"}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-surface-2 border border-line">
                        <span className="text-[11px] text-muted block">
                          Scheduled date
                        </span>
                        <span className="font-semibold text-ink mt-0.5 block">
                          {latestSlot.date}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-2 border border-line">
                        <span className="text-[11px] text-muted block">
                          Slot time
                        </span>
                        <span className="font-semibold text-info mt-0.5 block">
                          {latestSlot.slotTime}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-2 border border-line">
                        <span className="text-[11px] text-muted block">
                          Assigned instructor
                        </span>
                        <span className="font-semibold text-maroon-700 mt-0.5 block">
                          {latestSlot.instructor}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-2 border border-line">
                        <span className="text-[11px] text-muted block">
                          Readiness Sign-Off
                        </span>
                        <span
                          className={`font-semibold mt-0.5 block ${
                            latestSlot.status === "COMPLETED"
                              ? latestSlot.isPlacementReady
                                ? "text-success"
                                : "text-warning"
                              : "text-muted"
                          }`}
                        >
                          {latestSlot.status === "COMPLETED"
                            ? latestSlot.isPlacementReady
                              ? "Placement Ready ✓"
                              : "Action Required (Remedial Tasks)"
                            : (() => {
                                const sRoll = String(
                                  latestSlot.studentEmail || "",
                                )
                                  .split("@")[0]
                                  .trim()
                                  .toUpperCase();
                                const ev = evaluations.find(
                                  (x: any) =>
                                    String(x.studentRoll || "")
                                      .trim()
                                      .toUpperCase() === sRoll,
                                );
                                return latestSlot.status === "COMPLETED" || ev
                                  ? (
                                      ev
                                        ? ev.isPlacementReady
                                        : latestSlot.isPlacementReady
                                    )
                                    ? "Placement Ready (Cleared)"
                                    : "Remedial Tasks Assigned"
                                  : "Awaiting 1-on-1 Completion";
                              })()}
                        </span>
                      </div>
                    </div>

                    {latestSlot.status === "COMPLETED" && (
                      <div className="p-4 rounded-xl bg-surface-2 border border-[#bfe0cd] space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-success">
                            Instructor Feedback ({latestSlot.instructor})
                          </span>
                          {latestSlot.completedAt && (
                            <span className="text-[11px] text-muted">
                              Completed: {latestSlot.completedAt}
                            </span>
                          )}
                        </div>
                        <p className="text-ink leading-relaxed">
                          {latestSlot.instructorFeedback}
                        </p>
                        {(latestSlot.programmingRating ||
                          latestSlot.dataScienceRating ||
                          latestSlot.communicationRating) && (
                          <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                            {latestSlot.programmingRating && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-line text-ink">
                                Programming:{" "}
                                <strong>
                                  {latestSlot.programmingRating}/5
                                </strong>
                              </span>
                            )}
                            {latestSlot.dataScienceRating && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-line text-ink">
                                Data Science:{" "}
                                <strong>
                                  {latestSlot.dataScienceRating}/5
                                </strong>
                              </span>
                            )}
                            {latestSlot.communicationRating && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-line text-ink">
                                Communication:{" "}
                                <strong>
                                  {latestSlot.communicationRating}/5
                                </strong>
                              </span>
                            )}
                          </div>
                        )}
                        {latestSlot.remedialTasks &&
                          latestSlot.remedialTasks.length > 0 &&
                          !latestSlot.isPlacementReady && (
                            <div className="p-3 rounded-lg bg-warning-bg border border-[#f1d9a8] text-warning">
                              <span className="font-semibold block mb-1">
                                Recommended next steps from instructor:
                              </span>
                              <ul className="list-disc list-inside space-y-0.5">
                                {latestSlot.remedialTasks.map(
                                  (task: any, idx: any) => (
                                    <li key={idx}>{task}</li>
                                  ),
                                )}
                              </ul>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

        {user.role === "STUDENT" &&
          !isQuizActive &&
          (studentTab === "LEVELS" || studentTab === "POINTS") &&
          (() => {
            const prog = computeTrainingAndActivityProgress();
            const relevantActivities = ACTIVITY_CATALOG.filter((a) => {
              if (a.table === "TABLE_1") return true;
              if (a.table === "TABLE_2")
                return a.domain === studentTargetDomain;
              if (a.table === "TABLE_3")
                return (
                  studentApplyingTrack === "FULL_TIME" &&
                  a.domain === studentTargetDomain
                );
              return false;
            });

            return (
              <div className="space-y-6">
                {studentTab === "LEVELS" && (() => {
                  const levelDefs = ([1, 2, 3] as const).map((lvl) => {
                    const stages = trainingStages.filter((st: any) => st.level === lvl);
                    const meta =
                      lvl === 1
                        ? { name: "Level 1 · Soft skills", cutoff: "Overall 80%, each stage 70%", passed: prog.l1Passed, pct: prog.l1Pct }
                        : lvl === 2
                          ? { name: "Level 2 · Focus finder", cutoff: "Overall 60%, each stage 70%", passed: prog.l2Passed, pct: prog.l2Pct }
                          : { name: "Level 3 · Hire tracking", cutoff: "Each stage 60%, plus activity points", passed: prog.overallPlacementReady, pct: prog.oneOnOneCleared ? 100 : prog.l3PreSessionPassed ? 66 : 0 };
                    const open = lvl === 1 || (lvl === 2 ? prog.l1Passed : prog.l1Passed && prog.l2Passed);
                    const state = meta.passed ? "done" : open ? "current" : "locked";
                    return { lvl, stages, meta, state };
                  });
                  const stageOk = (st: any) =>
                    st.evaluationType === "MARKS"
                      ? st.obtainedMarks >= st.minRequired
                      : st.evaluationType === "AI_MOCK"
                        ? st.statusText === "Hire"
                        : prog.oneOnOneCleared;
                  return (
                    <>
                      <div className="levels">
                        {levelDefs.map(({ lvl, meta, state }) => (
                          <div key={lvl} className={`level ${state}`}>
                            <div className="level-top">
                              <span className="strong">{meta.name}</span>
                              <span className={state === "done" ? "badge badge-success" : state === "current" ? "badge badge-brand" : "badge"}>
                                {state === "done" ? "Passed" : state === "current" ? "In progress" : "Locked"}
                              </span>
                            </div>
                            <div className="row-between text-[12.5px] muted">
                              <span>{Math.round(meta.pct)}%</span>
                              <span>{meta.cutoff}</span>
                            </div>
                            <div className={`progress progress-sm mt-2${state === "done" ? " success" : ""}`}>
                              <span style={{ width: `${Math.min(100, Math.max(0, meta.pct))}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>

                      {levelDefs.map(({ lvl, stages, meta, state }) => (
                        <section key={lvl} className="card">
                          <div className="card-head">
                            <div>
                              <h2>{meta.name}</h2>
                              <p>
                                {state === "locked"
                                  ? `Opens when you pass Level ${lvl - 1}.`
                                  : `${meta.cutoff}. Two tries per stage.`}
                              </p>
                            </div>
                            <span className={state === "done" ? "badge badge-success" : state === "current" ? "badge badge-brand" : "badge"}>
                              {state === "done" ? `${Math.round(meta.pct)}% overall` : state === "current" ? "In progress" : "Locked"}
                            </span>
                          </div>
                          <ul className="stage-list" style={state === "locked" ? { opacity: 0.65 } : undefined}>
                            {stages.map((st: any) => {
                              const ok = stageOk(st);
                              const triesLeft = st.maxAttempts - st.attemptsUsed;
                              return (
                                <li key={st.id} className="stage">
                                  <span className={`stage-dot${ok ? " ok" : state === "current" ? " now" : ""}`}>
                                    {ok ? <CheckCircle2 className="w-[13px] h-[13px]" /> : st.stageNum}
                                  </span>
                                  <div>
                                    <div className="strong">{st.title}</div>
                                    <div className="text-[12.5px] muted">{st.description}</div>
                                  </div>
                                  <div className="num text-[12.5px]">
                                    {st.evaluationType === "MARKS"
                                      ? ok
                                        ? `${st.obtainedMarks} / ${st.maxMarks} marks`
                                        : `Needs ${st.minRequired} / ${st.maxMarks}`
                                      : st.evaluationType === "AI_MOCK"
                                        ? st.statusText || "Hire verdict"
                                        : prog.oneOnOneCleared
                                          ? "Placement ready"
                                          : `${prog.earnedPointsForTrack} / ${prog.requiredTotalPoints} points`}
                                  </div>
                                  <div className="text-[12.5px] muted">
                                    {st.evaluationType === "ONE_ON_ONE"
                                      ? "Viva"
                                      : `${st.attemptsUsed} of ${st.maxAttempts} tries`}
                                  </div>
                                  {st.evaluationType === "ONE_ON_ONE" ? (
                                    prog.oneOnOneCleared ? (
                                      <span className="badge badge-success">Passed</span>
                                    ) : prog.eligibleForOneOnOne ? (
                                      <button type="button" className="btn btn-primary btn-sm" onClick={handleSimulateOneOnOneSignoff}>
                                        Book viva
                                      </button>
                                    ) : (
                                      <span className="badge">Locked</span>
                                    )
                                  ) : ok ? (
                                    <span className="badge badge-success">Passed</span>
                                  ) : state === "locked" ? (
                                    <span className="badge">Locked</span>
                                  ) : triesLeft > 0 ? (
                                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAttemptTrainingStage(st.id)}>
                                      {st.attemptsUsed === 0 ? "Start" : "Try again"}
                                    </button>
                                  ) : (
                                    <span className="badge badge-danger">No tries left</span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      ))}
                    </>
                  );
                })()}

                {/* Parallel IIC Activity Points Portal (1-Year Validity) */}
                {studentTab === "POINTS" && (
                <div className="bg-white border border-line rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-ink">
                        Activity points (valid for one year)
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        Table 1 (Common):{" "}
                        <strong className="text-ink">
                          {prog.table1Points}/15 pts
                        </strong>{" "}
                        (Min 10) • Table 2 (Internship{" "}
                        {studentTargetDomain === "DATA_SCIENCE" ? "DS" : "Dev"}
                        ):{" "}
                        <strong className="text-ink">
                          {prog.table2Points}/25 pts
                        </strong>{" "}
                        (Min 15)
                        {studentApplyingTrack === "FULL_TIME" && (
                          <>
                            {" "}
                            • Table 3 (Placement{" "}
                            {studentTargetDomain === "DATA_SCIENCE"
                              ? "DS"
                              : "Dev"}
                            ):{" "}
                            <strong className="text-ink">
                              {prog.table3Points}/40 pts
                            </strong>{" "}
                            (Min 25)
                          </>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-maroon-50 border border-maroon-100 text-maroon-700">
                        Total Earned: {prog.earnedPointsForTrack} /{" "}
                        {prog.requiredTotalPoints} Required Pts
                      </span>
                    </div>
                  </div>

                  {activityAlert && (
                    <div className="p-3 rounded-xl bg-warning-bg border border-[#f1d9a8] text-warning text-xs">
                      {activityAlert}
                    </div>
                  )}

                  {/* Submit Google Drive Evidence Link (PDF / JPG) for Training Coordinator Approval */}
                  <form
                    onSubmit={handleLogActivityPoint}
                    className="space-y-3 bg-surface-2 border border-line p-4 rounded-xl text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-maroon-700 bg-maroon-50 border border-maroon-100 px-3 py-2 rounded-lg">
                      <span>
                        <strong>Google Drive submission rule:</strong> Upload
                        your PDF certificate or JPG screenshot to your{" "}
                        <code className="text-ink">@ds.study.iitm.ac.in</code>{" "}
                        Google Drive, set sharing to{" "}
                        <strong>
                          &ldquo;Anyone with the link can view&rdquo;
                        </strong>
                        , and paste the Drive link below.
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-4">
                        <label className="block text-muted mb-1">
                          Select IIC Activity (Table 1 / 2 / 3)
                        </label>
                        <select
                          value={selectedActivityToLog}
                          onChange={(e: any) =>
                            setSelectedActivityToLog(e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
                        >
                          {relevantActivities.map((act) => (
                            <option key={act.id} value={act.id}>
                              [{act.table.replace("_", " ")} • +{act.points}{" "}
                              pts] {plainTitle(act.title)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-muted mb-1">
                          Google Drive Share Link (PDF / JPG)
                        </label>
                        <input
                          type="url"
                          required
                          value={activityProofUrl}
                          onChange={(e: any) =>
                            setActivityProofUrl(e.target.value)
                          }
                          placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-muted mb-1">
                          Completion date
                        </label>
                        <input
                          type="date"
                          required
                          value={activityCompletedDate}
                          onChange={(e: any) =>
                            setActivityCompletedDate(e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
                        />
                      </div>
                      <div className="md:col-span-2 flex items-end">
                        <button
                          type="submit"
                          className="w-full py-2 px-3 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold"
                        >
                          Submit Drive link
                        </button>
                      </div>
                    </div>
                  </form>

                  {/* Activity Checklist & Coordinator Verification Status Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                          <th className="py-2 pr-3">Table</th>
                          <th className="py-2 px-3">Topic & activity</th>
                          <th className="py-2 px-3">Points</th>
                          <th className="py-2 px-3">
                            Submitted PDF / JPG evidence
                          </th>
                          <th className="py-2 pl-3">Coordinator status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {relevantActivities.map((act) => {
                          const activeStudentRoll = resolveActiveStudentRoll();
                          const sub = activitySubmissions.find(
                            (s: any) =>
                              s.activityId === act.id &&
                              String(s.studentEmail || "")
                                .split("@")[0]
                                .trim()
                                .toUpperCase() === activeStudentRoll,
                          );
                          return (
                            <tr key={act.id}>
                              <td className="py-2.5 pr-3 font-mono text-[11px] text-maroon-700">
                                {act.table.replace("_", " ")}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-semibold text-ink block">
                                  {plainTitle(act.title)}
                                </span>
                                <span className="text-[11px] text-muted">
                                  {act.description}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-bold text-success">
                                +{act.points} pts
                              </td>
                              <td className="py-2.5 px-3 text-[11px]">
                                {sub ? (
                                  <div className="space-y-1">
                                    <span className="text-maroon-700 font-medium block">
                                      {sub.evidenceFileName}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      {sub.proofUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewSubmission(sub)
                                          }
                                          className="text-maroon-700 hover:underline font-semibold"
                                        >
                                          Preview Drive file
                                        </button>
                                      )}
                                      <span className="text-faint">
                                        • {sub.completedDate}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-faint">
                                    {act.platformHint}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 pl-3">
                                {sub ? (
                                  sub.reviewStatus === "APPROVED" ? (
                                    <span className="px-2 py-0.5 rounded-full bg-success-bg text-success font-semibold">
                                      Approved (+{act.points} pts)
                                    </span>
                                  ) : sub.reviewStatus ===
                                    "PENDING_COORDINATOR" ? (
                                    <span className="px-2 py-0.5 rounded-full bg-warning-bg text-warning font-semibold">
                                      Awaiting coordinator
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-danger-bg text-danger font-semibold">
                                      Rejected: Re-upload
                                    </span>
                                  )
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-[#efecea] text-muted">
                                    Not submitted
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                )}
              </div>
            );
          })()}
        {user.role === "STUDENT" && (studentTab === "QUIZ" || isQuizActive) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Domain & Track Selector + Question Bank Builder + Verified Badges */}
            <div className={isQuizActive ? "hidden" : "lg:col-span-5 space-y-6"}>
              <div className="bg-white border border-line rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-maroon-700" />
                    <h2 className="font-semibold text-ink">
                      Domain quizzes
                    </h2>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-surface-2 border border-line text-muted">
                    15 Random qs • 30m
                  </span>
                </div>

                <div className="space-y-3">
                  {(user.role === "STUDENT"
                    ? tracks.filter(
                        (t: any) =>
                          t.domain === studentTargetDomain &&
                          (studentApplyingTrack === "FULL_TIME" ||
                            t.track === "INTERNSHIP"),
                      )
                    : tracks
                  ).map((t: any) => {
                    const poolCount = questionBank.filter(
                      (q: any) => q.domain === t.domain && q.track === t.track,
                    ).length;
                    const earned = badges.some(
                      (b: any) => b.courseCode === t.code,
                    );
                    return (
                      <button
                        key={t.id}
                        disabled={isQuizActive}
                        onClick={() => {
                          setActiveTrackId(t.id);
                          setDrawnQuestions([]);
                          setQuizAnswers({});
                          setQuizBanner(null);
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition disabled:opacity-50 ${
                          t.id === activeTrack.id
                            ? "bg-maroon-50 border-maroon-100"
                            : "bg-surface-2 border-line hover:border-line-strong"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono text-maroon-700">
                            {t.code}
                          </span>
                          {earned ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-success-bg text-success font-semibold">
                              VERIFIED BADGE
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted">
                              Attempts: {t.attemptsUsed}/{t.maxAttempts}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-ink mt-1">
                          {plainTitle(t.title)}
                        </p>
                        <p className="text-xs text-muted mt-1">
                          Bank Pool:{" "}
                          <span className="text-ink">
                            {poolCount} questions
                          </span>{" "}
                          • Draws 15 randomly
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Earned Skill Verification Badges */}
              <div className="bg-white border border-line rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Award className="w-5 h-5 text-success" />
                  <h2 className="font-semibold text-ink">
                    Verified skills
                  </h2>
                </div>

                {badges.length === 0 ? (
                  <p className="text-xs text-muted bg-surface-2 border border-line rounded-xl p-4">
                    Score ≥ 75% on any 15-question randomized assessment to mint
                    a verified IITM skill badge.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {badges.map((b: any) => (
                      <div
                        key={b.code}
                        className="p-4 rounded-xl bg-success-bg border border-[#bfe0cd]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-success flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            {b.skillName}
                          </span>
                          <span className="text-xs font-semibold text-ink">
                            {b.scorePct}%
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-success mt-1.5">
                          {b.code}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Active Track Modules & Random 15-Question Assessment Runner */}
            <div className={isQuizActive ? "lg:col-span-12 space-y-6" : "lg:col-span-7 space-y-6"}>
              <div className="bg-white border border-line rounded-2xl p-6">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="text-xs font-mono text-maroon-700">
                      {activeTrack.code}
                    </span>
                    <h2 className="text-lg font-bold text-ink">
                      {plainTitle(activeTrack.title)}
                    </h2>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-surface-2 border border-line text-ink-2">
                    Active Bank: {activePoolSize} Qs (Draws{" "}
                    {Math.min(15, activePoolSize)}/Attempt)
                  </span>
                </div>

                {!isQuizActive && (
                  <>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted mt-4 mb-2.5">
                      Learning modules
                    </h3>
                    <div className="space-y-2">
                      {activeTrack.modules.map((m: any) => (
                        <div
                          key={m.id}
                          onClick={() =>
                            toggleModuleComplete(activeTrack.id, m.id)
                          }
                          className="p-3 rounded-xl bg-surface-2 border border-line hover:border-line-strong flex items-start gap-3 cursor-pointer transition"
                        >
                          {m.completed ? (
                            <CheckSquare className="w-4 h-4 text-success shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-faint shrink-0 mt-0.5" />
                          )}
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-xs font-semibold ${
                                  m.completed
                                    ? "text-success"
                                    : "text-ink"
                                }`}
                              >
                                {plainTitle(m.title)}
                              </span>
                              <span className="text-[11px] text-faint">
                                {m.durationMinutes} min
                              </span>
                            </div>
                            <p className="text-xs text-muted mt-0.5">
                              {m.summary}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-line my-6" />
                  </>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <PlayCircle className="w-4 h-4 text-maroon-700" />
                    Quiz: 15 questions, pass mark{" "}
                    {activeTrack.passThresholdPct}%
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                        activeTrack.attemptsUsed >= activeTrack.maxAttempts
                          ? "bg-danger-bg text-danger border-[#f2c4bf]"
                          : "bg-surface-2 text-ink-2 border-line"
                      }`}
                    >
                      Attempts: {activeTrack.attemptsUsed} /{" "}
                      {activeTrack.maxAttempts}
                    </span>
                  </div>
                </div>

                <div className="mb-4 p-3 rounded-xl bg-surface-2 border border-line text-xs text-ink-2 flex items-start gap-2.5">
                  <EyeOff className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-warning">
                      15 questions, 30 minutes.
                    </span>{" "}
                    Questions are drawn at random from a pool of{" "}
                    {activePoolSize} and marked as soon as you submit.
                    Switching tabs during the quiz fails the attempt.
                  </div>
                </div>

                {quizBanner && (
                  <div
                    className={`mb-4 p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
                      quizBanner.type === "PASS"
                        ? "bg-success-bg border-[#bfe0cd] text-success"
                        : quizBanner.type === "BLOCKED"
                          ? "bg-danger-bg border-[#f2c4bf] text-danger"
                          : "bg-warning-bg border-[#f1d9a8] text-warning"
                    }`}
                  >
                    {quizBanner.type === "PASS" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{quizBanner.text}</span>
                  </div>
                )}

                {!isQuizActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizIdx(0);
                      setQuizFlags({});
                      setConfirmSubmit(false);
                      handleStartRandomQuiz();
                    }}
                    disabled={
                      activeTrack.attemptsUsed >= activeTrack.maxAttempts
                    }
                    className="btn btn-primary btn-lg btn-block"
                  >
                    <Shuffle />
                    {activeTrack.attemptsUsed >= activeTrack.maxAttempts
                      ? `No tries left (${activeTrack.attemptsUsed} of ${activeTrack.maxAttempts} used)`
                      : `Start the quiz (try ${activeTrack.attemptsUsed + 1} of ${activeTrack.maxAttempts})`}
                  </button>
                ) : (
                  (() => {
                    const total = drawnQuestions.length;
                    const idx = Math.min(quizIdx, Math.max(0, total - 1));
                    const q: any = drawnQuestions[idx];
                    const answeredCount = drawnQuestions.filter(
                      (dq: any) => quizAnswers[dq.id] !== undefined,
                    ).length;
                    const flaggedCount = drawnQuestions.filter(
                      (dq: any) => quizFlags[dq.id],
                    ).length;
                    if (!q) return null;
                    return (
                      <form
                        onSubmit={(e) => {
                          setConfirmSubmit(false);
                          handleSubmitQuiz(e);
                        }}
                        className="quiz-layout"
                      >
                        <section className="card">
                          <div className="card-head">
                            <span className="upper">
                              Question {idx + 1} of {total}
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-pressed={Boolean(quizFlags[q.id])}
                              onClick={() =>
                                setQuizFlags((prev) => ({
                                  ...prev,
                                  [q.id]: !prev[q.id],
                                }))
                              }
                            >
                              <Flag />
                              {quizFlags[q.id] ? "Flagged" : "Flag for review"}
                            </button>
                          </div>
                          <div className="card-body">
                            <p className="quiz-prompt">{q.prompt}</p>
                            <div className="stack-sm mt-6" role="radiogroup">
                              {q.options.map((opt: any, optIdx: number) => (
                                <button
                                  key={optIdx}
                                  type="button"
                                  role="radio"
                                  aria-checked={quizAnswers[q.id] === optIdx}
                                  className={`option text-left${
                                    quizAnswers[q.id] === optIdx ? " picked" : ""
                                  }`}
                                  onClick={() =>
                                    setQuizAnswers((prev: any) => ({
                                      ...prev,
                                      [q.id]: optIdx,
                                    }))
                                  }
                                >
                                  <span className="option-key">
                                    {String.fromCharCode(65 + optIdx)}
                                  </span>
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="card-foot justify-between">
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={idx === 0}
                              onClick={() => setQuizIdx(idx - 1)}
                            >
                              <ArrowLeft />
                              Previous
                            </button>
                            {idx < total - 1 ? (
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => setQuizIdx(idx + 1)}
                              >
                                Next
                                <ArrowRight />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => setConfirmSubmit(true)}
                              >
                                Review and submit
                              </button>
                            )}
                          </div>
                        </section>

                        <aside className="stack">
                          <section className="card">
                            <div className="card-head">
                              <h3>Questions</h3>
                              <span className="text-[12.5px] muted num">
                                {answeredCount} answered
                              </span>
                            </div>
                            <div className="card-body">
                              <div className="qnav">
                                {drawnQuestions.map((dq: any, i: number) => {
                                  const cls =
                                    i === idx
                                      ? "current"
                                      : quizFlags[dq.id]
                                        ? "flagged"
                                        : quizAnswers[dq.id] !== undefined
                                          ? "answered"
                                          : "";
                                  return (
                                    <button
                                      key={dq.id}
                                      type="button"
                                      className={cls}
                                      aria-label={`Question ${i + 1}`}
                                      aria-current={i === idx ? "step" : undefined}
                                      onClick={() => setQuizIdx(i)}
                                    >
                                      {i + 1}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="legend mt-4 flex-wrap">
                                <span>
                                  <i style={{ background: "var(--maroon-700)" }} />
                                  Answered
                                </span>
                                <span>
                                  <i
                                    style={{
                                      background: "var(--gold-100)",
                                      border: "1px solid #ecd08a",
                                    }}
                                  />
                                  Flagged
                                </span>
                                <span>
                                  <i
                                    style={{
                                      background: "#fff",
                                      border: "1px solid var(--border-strong)",
                                    }}
                                  />
                                  Not answered
                                </span>
                              </div>
                            </div>
                          </section>

                          <div
                            className={`quiz-timer${secondsLeft <= 120 ? " low" : ""}`}
                            role="timer"
                            aria-live="off"
                          >
                            <Clock />
                            {formatTimer(secondsLeft)} left
                          </div>

                          {confirmSubmit ? (
                            <div className="card card-body stack-sm">
                              <h3>Submit the quiz?</h3>
                              <p className="text-[12.5px] muted">
                                You have answered {answeredCount} of {total}
                                {flaggedCount > 0 ? ` and flagged ${flaggedCount}` : ""}.
                                Unanswered questions count as wrong, and
                                submitting uses one of your tries.
                              </p>
                              <div className="row gap-2">
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setConfirmSubmit(false)}
                                >
                                  Keep working
                                </button>
                                <button type="submit" className="btn btn-primary btn-sm">
                                  Submit
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-block"
                              onClick={() => setConfirmSubmit(true)}
                            >
                              Submit quiz
                            </button>
                          )}

                          <div className="alert alert-warning">
                            <EyeOff />
                            <div>
                              Leaving this tab or window ends the attempt and
                              counts as a failed try.
                            </div>
                          </div>
                        </aside>
                      </form>
                    );
                  })()
                )}
              </div>
            </div>
          </div>
        )}

        {/* Final Stage: Examiner Interview Evaluation */}
        <div className={user.role === "STUDENT" && (studentTab !== "VIVA" || isQuizActive) ? "hidden" : "bg-white border border-line rounded-2xl p-6"}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-5 h-5 text-maroon-700" />
              <div>
                <h2 className="font-semibold text-ink">
                  {user.role === "EXAMINER"
                    ? "Viva evaluation"
                    : "Viva evaluation"}
                </h2>
                <p className="text-xs text-muted">
                  Examiners rate each skill from 1 to 5, record a readiness verdict and set follow-up tasks.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6">
              {user.role !== "EXAMINER" ? (
                <div className="p-4 rounded-xl bg-surface-2 border border-line text-xs text-ink-2 space-y-2">
                  <p className="font-semibold text-maroon-700">
                    {user.role === "STUDENT"
                      ? "Only your examiner can fill in this form"
                      : "Only approved examiners can submit viva scores"}
                  </p>
                  <p className="text-muted">
                    {user.role === "STUDENT"
                      ? "This evaluation rubric is restricted to the IITM Examiner panel. Once your 1-on-1 readiness interview is completed and marked 'Placement Ready', your scorecard and job applications will unlock automatically."
                      : "Live 1-on-1 competency scoring and Placement Ready sign-offs can only be submitted by an approved IITM Examiner. Completed verdicts sync automatically to the ledger on the right."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="mb-4 p-4 rounded-xl bg-surface-2 border border-maroon-100 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-maroon-700 block">
                          Scheduled one-on-one viva slots (synced from training
                          Coordinator)
                        </span>
                        <span className="text-[11px] text-muted">
                          Select a scheduled student slot below to conduct &amp;
                          publish feedback directly to their dashboard
                        </span>
                      </div>
                      {user.role !== "EXAMINER" && (
                        <div className="flex gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setExaminerSlotScope("MINE")}
                            className={`px-2.5 py-1 rounded-lg font-semibold ${
                              examinerSlotScope === "MINE"
                                ? "bg-maroon-700 text-white"
                                : "bg-white text-muted"
                            }`}
                          >
                            My slots
                          </button>
                          <button
                            type="button"
                            onClick={() => setExaminerSlotScope("ALL")}
                            className={`px-2.5 py-1 rounded-lg font-semibold ${
                              examinerSlotScope === "ALL"
                                ? "bg-maroon-700 text-white"
                                : "bg-white text-muted"
                            }`}
                          >
                            All Slots ({effectiveOneOnOneSlots.length})
                          </button>
                        </div>
                      )}
                    </div>

                    {(() => {
                      const visibleSlots = effectiveOneOnOneSlots.filter(
                        (s: any) => {
                          if (
                            user.role !== "EXAMINER" &&
                            examinerSlotScope === "ALL"
                          )
                            return true;
                          const inst = String(s.instructor || "").toLowerCase();
                          const uName = String(user.name || "").toLowerCase();
                          const uPrefix = String(user.email || "")
                            .split("@")[0]
                            .toLowerCase();
                          return (
                            (uName &&
                              (inst.includes(uName) || uName.includes(inst))) ||
                            (uPrefix && inst.includes(uPrefix))
                          );
                        },
                      );
                      const listToRender = visibleSlots;
                      return listToRender.length === 0 ? (
                        <p className="text-muted text-[11px]">
                          No one-on-one slots scheduled yet.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                          {listToRender.map((slot: any) => {
                            const isSelected =
                              selectedSlotIdForEval === slot.id;
                            return (
                              <div
                                key={slot.id}
                                className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                                  isSelected
                                    ? "bg-maroon-50 border-maroon-100"
                                    : "bg-white border-line"
                                }`}
                              >
                                <div>
                                  <span className="font-semibold text-ink">
                                    {slot.studentName}
                                  </span>{" "}
                                  <span className="text-[11px] font-mono text-muted">
                                    ({slot.studentEmail})
                                  </span>
                                  <div className="text-[11px] text-ink-2 mt-0.5">
                                    {slot.date} •{" "}
                                    <span className="text-info">
                                      {slot.slotTime}
                                    </span>{" "}
                                    • Instructor:{" "}
                                    <span className="text-maroon-700">
                                      {slot.instructor}
                                    </span>
                                  </div>
                                  {(() => {
                                    const candReg = (registrations || []).find(
                                      (r: any) =>
                                        r.role === "STUDENT" &&
                                        String(r.email || "").toLowerCase() ===
                                          String(
                                            slot.studentEmail || "",
                                          ).toLowerCase(),
                                    );
                                    if (!candReg) return null;
                                    const det = candReg.studentProfileDetails;
                                    return (
                                      <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                                        <span className="px-1.5 py-0.5 rounded bg-maroon-50 text-maroon-700 border border-maroon-100">
                                          {det
                                            ? `${det.programLevel} • Track: ${det.applyingTrack} • ${det.targetDomain} • CGPA ${det.cgpa || "N/A"}`
                                            : candReg.orgOrDept}
                                        </span>
                                      </div>
                                    );
                                  })()}
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      slot.status === "COMPLETED"
                                        ? "bg-success-bg text-success"
                                        : "bg-warning-bg text-warning"
                                    }`}
                                  >
                                    {slot.status}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSlotIdForEval(slot.id);
                                      if (slot.studentEmail) {
                                        setCoordTargetRoll(
                                          slot.studentEmail
                                            .split("@")[0]
                                            .trim()
                                            .toUpperCase(),
                                        );
                                      }
                                      setExaminerNotes("");
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-[11px] font-semibold"
                                  >
                                    {isSelected
                                      ? "Evaluating ✓"
                                      : slot.status === "COMPLETED"
                                        ? "Re-Evaluate"
                                        : "Conduct 1-on-1"}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  <form
                    onSubmit={handleSaveExaminerEvaluation}
                    className="space-y-3.5 text-xs"
                  >
                    {evalBanner && (
                      <div
                        className={`p-3 rounded-lg border flex items-start gap-2 ${
                          evalBanner.type === "OK"
                            ? "bg-success-bg border-[#bfe0cd] text-success"
                            : "bg-danger-bg border-[#f2c4bf] text-danger"
                        }`}
                      >
                        {evalBanner.type === "OK" ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{evalBanner.text}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-muted mb-1">
                        Skillsets of Student (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={evalSkillsets}
                        onChange={(e: any) => setEvalSkillsets(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-muted mb-1">
                          Technical Skills in Programming (1–5)
                        </label>
                        <select
                          value={progRating}
                          onChange={(e: any) =>
                            setProgRating(Number(e.target.value))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-muted mb-1">
                          Technical Skills in Data Science (1–5)
                        </label>
                        <select
                          value={dsRating}
                          onChange={(e: any) =>
                            setDsRating(Number(e.target.value))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-muted mb-1">
                          Communication Skills (1–5)
                        </label>
                        <select
                          value={commRating}
                          onChange={(e: any) =>
                            setCommRating(Number(e.target.value))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-surface-2 border border-line flex items-center justify-between">
                        <span className="text-ink-2 font-medium">
                          Readiness for placement
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setIsPlacementReady(true)}
                            className={`px-2.5 py-1 rounded font-semibold ${
                              isPlacementReady
                                ? "bg-success text-white"
                                : "bg-white text-muted"
                            }`}
                          >
                            Ready
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsPlacementReady(false)}
                            className={`px-2.5 py-1 rounded font-semibold ${
                              !isPlacementReady
                                ? "bg-gold-400 text-white"
                                : "bg-white text-muted"
                            }`}
                          >
                            Not ready
                          </button>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-surface-2 border border-line flex items-center justify-between">
                        <span className="text-ink-2 font-medium flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-warning" />
                          Performing exceptionally good
                        </span>
                        <input
                          type="checkbox"
                          checked={performingExceptionallyGood}
                          onChange={(e: any) =>
                            setPerformingExceptionallyGood(e.target.checked)
                          }
                          className="accent-maroon-700 w-4 h-4"
                        />
                      </div>
                    </div>

                    {!isPlacementReady && (
                      <div>
                        <label className="block text-warning font-semibold mb-1">
                          Mandatory remedial tasks for student (one task per
                          line)
                        </label>
                        <textarea
                          rows={3}
                          value={remedialTasksText}
                          onChange={(e: any) =>
                            setRemedialTasksText(e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-[#f1d9a8] text-ink"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-muted mb-1">
                        Examiner remarks
                      </label>
                      <input
                        type="text"
                        value={examinerNotes}
                        onChange={(e: any) => setExaminerNotes(e.target.value)}
                        placeholder="Optional interview summary..."
                        className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold transition"
                    >
                      Record final examiner interview evaluation
                    </button>
                  </form>
                </>
              )}
            </div>

            <div className="lg:col-span-6 space-y-3">
              {(() => {
                const activeRoll = String(
                  resolveActiveStudentRoll() || user.email.split("@")[0],
                )
                  .trim()
                  .toUpperCase();
                const myEmailLower = user.email.trim().toLowerCase();
                const seenRolls = new Set<string>();
                const uniqueEvaluations = evaluations.filter((ev: any) => {
                  const r = String(ev.studentRoll || "")
                    .trim()
                    .toUpperCase();
                  if (!r) return true;
                  if (seenRolls.has(r)) return false;
                  seenRolls.add(r);
                  return true;
                });
                const visibleEvaluations =
                  user.role === "STUDENT"
                    ? uniqueEvaluations.filter(
                        (ev: any) =>
                          String(ev.studentRoll || "")
                            .trim()
                            .toUpperCase() === activeRoll ||
                          String(ev.studentEmail || "")
                            .trim()
                            .toLowerCase() === myEmailLower,
                      )
                    : user.role === "EXAMINER"
                      ? uniqueEvaluations.filter(
                          (ev: any) =>
                            String(ev.examinerEmail || "")
                              .trim()
                              .toLowerCase() === myEmailLower,
                        )
                      : uniqueEvaluations;

                return (
                  <>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {user.role === "STUDENT"
                        ? `Your viva evaluations (${visibleEvaluations.length})`
                        : user.role === "EXAMINER"
                          ? `Your viva evaluations (${visibleEvaluations.length})`
                          : `Viva evaluations (${visibleEvaluations.length})`}
                    </h3>

                    {visibleEvaluations.length === 0 ? (
                      <div className="p-4 rounded-xl bg-surface-2 border border-line text-xs text-muted">
                        {user.role === "STUDENT"
                          ? "No 1-on-1 Viva evaluations recorded for your account yet."
                          : "No final-stage examiner interview evaluations recorded yet."}
                      </div>
                    ) : (
                      visibleEvaluations.map((ev: any) => (
                        <div
                          key={ev.id}
                          className="p-4 rounded-xl bg-surface-2 border border-line space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-line">
                            <div>
                              <div className="font-bold text-ink text-xs">
                                {(() => {
                                  const cleanRoll = String(ev.studentRoll || "")
                                    .trim()
                                    .toUpperCase();
                                  const matchedSlot = oneOnOneSlots.find(
                                    (s: any) =>
                                      String(s.studentEmail || "")
                                        .split("@")[0]
                                        .trim()
                                        .toUpperCase() === cleanRoll,
                                  );
                                  return matchedSlot
                                    ? `${matchedSlot.studentName} • ${cleanRoll} (${matchedSlot.studentEmail})`
                                    : cleanRoll || "Candidate";
                                })()}
                              </div>
                              {ev.examinerEmail && (
                                <div className="text-[11px] text-muted">
                                  Evaluated by:{" "}
                                  <span className="text-maroon-700 font-mono">
                                    {ev.examinerEmail}
                                  </span>
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] text-faint">
                              {ev.evaluatedAt}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full font-semibold ${
                                  ev.isPlacementReady
                                    ? "bg-success-bg text-success"
                                    : "bg-warning-bg text-warning"
                                }`}
                              >
                                {ev.isPlacementReady
                                  ? "PLACEMENT READY"
                                  : "NOT READY"}
                              </span>
                              {ev.performingExceptionallyGood && (
                                <span className="px-2 py-0.5 rounded-full bg-maroon-50 text-maroon-700 font-semibold flex items-center gap-1">
                                  <Star className="w-3 h-3" />
                                  EXCEPTIONALLY GOOD
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-1">
                            <div className="p-2 rounded-lg bg-white border border-line">
                              <span className="text-faint block text-[11px]">
                                Programming
                              </span>
                              <span className="font-bold text-ink">
                                {ev.programmingRating} / 5
                              </span>
                            </div>
                            <div className="p-2 rounded-lg bg-white border border-line">
                              <span className="text-faint block text-[11px]">
                                Data Science
                              </span>
                              <span className="font-bold text-ink">
                                {ev.dataScienceRating} / 5
                              </span>
                            </div>
                            <div className="p-2 rounded-lg bg-white border border-line">
                              <span className="text-faint block text-[11px]">
                                Communication
                              </span>
                              <span className="font-bold text-ink">
                                {ev.communicationRating} / 5
                              </span>
                            </div>
                          </div>

                          <div>
                            <span className="text-faint">
                              Observed Skillsets:{" "}
                            </span>
                            <span className="text-ink">
                              {ev.skillsets.join(", ")}
                            </span>
                          </div>
                          {ev.notes && (
                            <div className="text-ink-2 bg-white px-2.5 py-1.5 rounded-lg border border-line">
                              <span className="text-muted font-semibold">
                                Examiner Remarks:{" "}
                              </span>
                              {ev.notes}
                            </div>
                          )}

                          {!ev.isPlacementReady &&
                            ev.remedialTasks.length > 0 && (
                              <div className="p-3 rounded-lg bg-warning-bg border border-[#f1d9a8]">
                                <p className="font-semibold text-warning mb-1">
                                  Assigned tasks before placement readiness:
                                </p>
                                <ul className="list-disc list-inside text-warning space-y-0.5">
                                  {ev.remedialTasks.map((t: any, i: any) => (
                                    <li key={i}>{t}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                        </div>
                      ))
                    )}
                    {coordinatorDossier && (
                      <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-3 sm:p-6">
                        <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-surface-2 border border-line-strong rounded-2xl shadow-lg">
                          <div className="sticky top-0 z-10 bg-white border-b border-line p-4 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-base font-bold text-ink">
                                  {coordinatorDossier.reg.fullName} 
                                </h2>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    (coordinatorDossier.data?.approval_status ||
                                      coordinatorDossier.reg.status) ===
                                    "APPROVED"
                                      ? "bg-success-bg text-success"
                                      : "bg-warning-bg text-warning"
                                  }`}
                                >
                                  {coordinatorDossier.data?.approval_status ||
                                    coordinatorDossier.reg.status ||
                                    "UNKNOWN"}
                                </span>
                              </div>
                              <p className="text-xs text-muted mt-1">
                                {coordinatorDossier.reg.email} • ID:{" "}
                                {coordinatorDossier.data?.user_id ||
                                  coordinatorDossier.reg.id}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineDocPreview(null);
                                setCoordinatorDossier(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink text-xs shrink-0"
                            >
                              Close ✕
                            </button>
                          </div>

                          <div className="p-5 space-y-4">
                            {coordinatorDossier.loading && (
                              <p className="text-sm text-muted">
                                Loading canonical student dossier...
                              </p>
                            )}

                            {coordinatorDossier.error && (
                              <div className="p-3 rounded-lg bg-danger-bg border border-[#f2c4bf] text-danger text-xs">
                                {coordinatorDossier.error}
                              </div>
                            )}

                            {coordinatorDossier.data &&
                              (() => {
                                const d = coordinatorDossier.data;
                                const p = d.profile || {};
                                const resumes = Array.isArray(d.resumes)
                                  ? d.resumes
                                  : [];
                                const projects = Array.isArray(d.projects)
                                  ? d.projects
                                  : [];
                                const experiences = Array.isArray(d.experiences)
                                  ? d.experiences
                                  : [];
                                const studentEmail = String(d.email || "")
                                  .trim()
                                  .toLowerCase();
                                const rollNumber = String(
                                  d.roll_number ||
                                    studentEmail.split("@")[0] ||
                                    "",
                                )
                                  .trim()
                                  .toLowerCase();
                                const studentName = String(d.full_name || "")
                                  .trim()
                                  .toLowerCase();
                                const studentEvals = (evaluations || []).filter(
                                  (ev: any) => {
                                    const evalEmail = String(
                                      ev.studentEmail || "",
                                    )
                                      .trim()
                                      .toLowerCase();
                                    const evalIdentityText =
                                      `${ev.studentRoll || ""} ${ev.studentEmail || ""}`
                                        .trim()
                                        .toLowerCase();
                                    return (
                                      (!!d.student_id &&
                                        ev.studentId === d.student_id) ||
                                      (!!studentEmail &&
                                        evalEmail === studentEmail) ||
                                      (!!rollNumber &&
                                        evalIdentityText.includes(
                                          rollNumber,
                                        )) ||
                                      (!!studentName &&
                                        evalIdentityText.includes(studentName))
                                    );
                                  },
                                );

                                const sections = [
                                  {
                                    title: "1. Academic Scorecard & Standing",
                                    content: (
                                      <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <h4 className="text-[11px] font-semibold text-maroon-700">
                                            Grade card
                                          </h4>
                                          {p.marksheet_drive_url ||
                                          p.marksheet_file_name ? (
                                            <div className="flex flex-wrap items-center gap-2">
                                              {p.marksheet_drive_url && (
                                                <a
                                                  href={p.marksheet_drive_url}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  className="px-2.5 py-1 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] font-semibold text-[11px]"
                                                >
                                                  Open scorecard Drive link
                                                </a>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const targetUrl =
                                                    p.marksheet_drive_url ||
                                                    `https://drive.iitm.ac.in/scorecards/${encodeURIComponent(
                                                      p.marksheet_file_name,
                                                    )}`;
                                                  setInlineDocPreview(
                                                    inlineDocPreview?.url ===
                                                      targetUrl
                                                      ? null
                                                      : {
                                                          title: `${d.full_name} — Official BS Scorecard`,
                                                          url: targetUrl,
                                                        },
                                                  );
                                                }}
                                                className="px-3 py-1 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] font-semibold text-[11px]"
                                              >
                                                {inlineDocPreview?.title ===
                                                `${d.full_name} — Official BS Scorecard`
                                                  ? "Hide Inline Preview"
                                                  : "Inline Preview Scorecard"}
                                              </button>
                                            </div>
                                          ) : (
                                            <span className="text-[11px] text-warning">
                                              No BS scorecard Drive link saved
                                              yet
                                            </span>
                                          )}
                                        </div>

                                        {p.marksheet_drive_url && (
                                          <div className="px-3 py-2 rounded-lg bg-surface-2 border border-line text-[11px]">
                                            <span className="text-muted">
                                              Scorecard Drive URL:{" "}
                                            </span>
                                            <a
                                              href={p.marksheet_drive_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="text-info hover:underline break-all font-mono"
                                            >
                                              {p.marksheet_drive_url}
                                            </a>
                                          </div>
                                        )}

                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                          <div className="p-2.5 rounded-lg bg-surface-2 border border-line">
                                            <div className="text-[10px] text-muted">
                                              CGPA
                                            </div>
                                            <div className="text-base font-bold text-success mt-0.5">
                                              {d.cgpa ?? "—"} / 10.0
                                            </div>
                                          </div>
                                          <div className="p-2.5 rounded-lg bg-surface-2 border border-line">
                                            <div className="text-[10px] text-muted">
                                              Roll number
                                            </div>
                                            <div className="text-sm font-semibold text-ink mt-0.5 font-mono">
                                              {d.roll_number || "—"}
                                            </div>
                                          </div>
                                          <div className="p-2.5 rounded-lg bg-surface-2 border border-line">
                                            <div className="text-[10px] text-muted">
                                              Program and level
                                            </div>
                                            <div className="text-xs font-semibold text-maroon-700 mt-0.5">
                                              {d.program || "—"} •{" "}
                                              {d.current_level || "—"}
                                            </div>
                                          </div>
                                          <div className="p-2.5 rounded-lg bg-surface-2 border border-line">
                                            <div className="text-[10px] text-muted">
                                              Standing / backlogs
                                            </div>
                                            <div className="text-xs font-semibold text-ink mt-0.5">
                                              {d.academic_standing || "—"} (
                                              {d.active_backlogs ?? "—"}{" "}
                                              backlogs)
                                            </div>
                                          </div>
                                        </div>

                                        {studentEvals.length > 0 && (
                                          <div className="pt-2 border-t border-line">
                                            <div className="text-[11px] font-semibold text-maroon-700 mb-1.5">
                                              Examiner assessment and viva
                                              Scorecards ({studentEvals.length})
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                              {studentEvals.map(
                                                (ev: any, index: number) => (
                                                  <div
                                                    key={ev.id || index}
                                                    className="p-2.5 rounded-lg bg-surface-2 border border-line flex items-center justify-between gap-2"
                                                  >
                                                    <div>
                                                      <div className="font-semibold text-ink">
                                                        {ev.domain ||
                                                          "Technical Assessment"}
                                                      </div>
                                                      <div className="text-[10px] text-muted">
                                                        Examiner:{" "}
                                                        {ev.examinerName ||
                                                          ev.examinerEmail ||
                                                          "Panel"}
                                                      </div>
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded bg-success-bg text-success font-bold">
                                                      {ev.score ??
                                                        ev.vivaScore ??
                                                        "Cleared"}
                                                    </span>
                                                  </div>
                                                ),
                                              )}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    ),
                                  },
                                  {
                                    title: `2. Uploaded Resumes (${resumes.length} Active)`,
                                    content: (
                                      <div className="space-y-2.5">
                                        {resumes.length === 0 ? (
                                          <p className="text-muted">
                                            Student has not uploaded any resumes
                                            yet.
                                          </p>
                                        ) : (
                                          resumes.map((resume: any) => (
                                            <div
                                              key={resume.id}
                                              className="p-3 rounded-lg bg-surface-2 border border-line flex flex-wrap items-center justify-between gap-2"
                                            >
                                              <div>
                                                <div className="font-semibold text-ink flex flex-wrap items-center gap-2">
                                                  <span>
                                                    {resume.label ||
                                                      resume.file_name ||
                                                      "Resume"}
                                                  </span>
                                                  {resume.is_default && (
                                                    <span className="px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 text-[10px] font-semibold">
                                                      DEFAULT RESUME
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="text-[11px] text-muted mt-0.5">
                                                  File:{" "}
                                                  {resume.file_name || "—"} •{" "}
                                                  {resume.file_size_label ||
                                                    (resume.file_size_bytes
                                                      ? `${Math.max(1, Math.round(resume.file_size_bytes / 1024))} KB`
                                                      : "Size unavailable")}
                                                </div>
                                              </div>
                                              <div className="flex flex-wrap items-center gap-2">
                                                {resume.drive_url && (
                                                  <a
                                                    href={resume.drive_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="px-2.5 py-1.5 rounded-lg bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] font-semibold text-[11px]"
                                                  >
                                                    Open Drive link
                                                  </a>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const targetUrl =
                                                      resume.drive_url ||
                                                      `https://drive.iitm.ac.in/resumes/${encodeURIComponent(
                                                        resume.file_name ||
                                                          resume.label ||
                                                          "resume",
                                                      )}`;
                                                    setInlineDocPreview(
                                                      inlineDocPreview?.url ===
                                                        targetUrl
                                                        ? null
                                                        : {
                                                            title: `${d.full_name} — ${resume.label || resume.file_name || "Resume"}`,
                                                            url: targetUrl,
                                                          },
                                                    );
                                                  }}
                                                  className="px-3 py-1.5 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white font-semibold text-[11px]"
                                                >
                                                  {inlineDocPreview?.title ===
                                                  `${d.full_name} — ${resume.label || resume.file_name || "Resume"}`
                                                    ? "Hide Inline Preview"
                                                    : "Inline Preview"}
                                                </button>
                                              </div>
                                              {resume.drive_url && (
                                                <div className="w-full pt-2 mt-1 border-t border-line text-[11px]">
                                                  <span className="text-muted">
                                                    Drive URL:{" "}
                                                  </span>
                                                  <a
                                                    href={resume.drive_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-info hover:underline break-all font-mono"
                                                  >
                                                    {resume.drive_url}
                                                  </a>
                                                </div>
                                              )}
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    ),
                                  },
                                  {
                                    title:
                                      "3. Personal Details, Skills & Portfolio Links",
                                    content: (
                                      <div className="space-y-3">
                                        {p.headline && (
                                          <div className="text-ink font-semibold">
                                            {p.headline}
                                          </div>
                                        )}
                                        {p.bio && (
                                          <p className="text-muted leading-relaxed">
                                            {p.bio}
                                          </p>
                                        )}
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                                          <div>
                                            <span className="text-muted">
                                              Personal Email:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {p.personal_email || "—"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Mobile:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {p.phone || "—"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Location:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {[p.city, p.state]
                                                .filter(Boolean)
                                                .join(", ") || "—"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Category:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {p.category || "GENERAL"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Degree Type:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {d.degree_type || "—"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Preferred Roles:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {p.preferred_roles || "—"}
                                            </span>
                                          </div>
                                        </div>
                                        {p.is_working_professional && (
                                          <div className="p-2.5 rounded-lg bg-warning-bg border border-[#f1d9a8] text-[11px] text-warning">
                                            Working Professional:{" "}
                                            {p.present_company || "—"} (
                                            {p.work_domain || "—"}) •{" "}
                                            {p.years_of_experience ?? "—"} yrs •{" "}
                                            {p.work_location || "—"} • Current
                                            CTC: {p.current_ctc_lpa ?? "—"} LPA
                                          </div>
                                        )}
                                        <div className="flex flex-wrap gap-2 pt-1">
                                          {p.github_url && (
                                            <a
                                              href={p.github_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="px-2.5 py-1 rounded bg-[#efecea] hover:bg-line-strong text-ink text-[11px] font-semibold"
                                            >
                                              GitHub
                                            </a>
                                          )}
                                          {p.linkedin_url && (
                                            <a
                                              href={p.linkedin_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="px-2.5 py-1 rounded bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                                            >
                                              LinkedIn
                                            </a>
                                          )}
                                          {p.kaggle_url && (
                                            <a
                                              href={p.kaggle_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="px-2.5 py-1 rounded bg-info-bg hover:bg-info-bg text-info border border-[#c9daf3] text-[11px] font-semibold"
                                            >
                                              Kaggle
                                            </a>
                                          )}
                                          {p.portfolio_url && (
                                            <a
                                              href={p.portfolio_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="px-2.5 py-1 rounded bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                                            >
                                              Portfolio
                                            </a>
                                          )}
                                        </div>
                                        {Array.isArray(d.skills) &&
                                          d.skills.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5 pt-1">
                                              {d.skills.map((skill: any) => (
                                                <span
                                                  key={
                                                    skill.id || skill.skill_name
                                                  }
                                                  className={`px-2.5 py-0.5 rounded-full text-[11px] border ${
                                                    skill.is_verified
                                                      ? "bg-success-bg border-[#bfe0cd] text-success"
                                                      : "bg-surface-2 border-line-strong text-ink-2"
                                                  }`}
                                                >
                                                  {skill.skill_name} (
                                                  {skill.proficiency})
                                                  {skill.is_verified
                                                    ? " ✓"
                                                    : ""}
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                      </div>
                                    ),
                                  },
                                  {
                                    title: `4. Projects (${projects.length})`,
                                    content: (
                                      <div className="space-y-2">
                                        {projects.length === 0 ? (
                                          <p className="text-muted">
                                            No projects have been added by this
                                            student.
                                          </p>
                                        ) : (
                                          projects.map((project: any) => (
                                            <div
                                              key={project.id}
                                              className="p-3 rounded-lg bg-surface-2 border border-line space-y-1.5"
                                            >
                                              <h5 className="text-sm font-semibold text-ink">
                                                {project.title}
                                              </h5>
                                              {project.description && (
                                                <p className="text-xs text-ink-2 whitespace-pre-wrap">
                                                  {project.description}
                                                </p>
                                              )}
                                              {project.tech_stack && (
                                                <p className="text-[11px] text-maroon-700">
                                                  Technologies:{" "}
                                                  {project.tech_stack}
                                                </p>
                                              )}
                                              {(project.start_date ||
                                                project.end_date) && (
                                                <p className="text-[11px] text-muted">
                                                  {project.start_date ||
                                                    "Start date unavailable"}{" "}
                                                  –{" "}
                                                  {project.end_date ||
                                                    "Present / not specified"}
                                                </p>
                                              )}
                                              <div className="flex flex-wrap gap-3 text-[11px]">
                                                {project.repo_url && (
                                                  <a
                                                    href={project.repo_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-info hover:underline"
                                                  >
                                                    Repository
                                                  </a>
                                                )}
                                                {project.live_url && (
                                                  <a
                                                    href={project.live_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-success hover:underline"
                                                  >
                                                    Live project
                                                  </a>
                                                )}
                                              </div>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    ),
                                  },
                                  {
                                    title: `5. Work Experience (${experiences.length})`,
                                    content: (
                                      <div className="space-y-2">
                                        {experiences.length === 0 ? (
                                          <p className="text-muted">
                                            No work experience has been added by
                                            this student.
                                          </p>
                                        ) : (
                                          experiences.map((experience: any) => (
                                            <div
                                              key={experience.id}
                                              className="p-3 rounded-lg bg-surface-2 border border-line space-y-1.5"
                                            >
                                              <h5 className="text-sm font-semibold text-ink">
                                                {experience.role_title}
                                              </h5>
                                              <p className="text-xs text-success">
                                                {experience.organization}
                                              </p>
                                              <p className="text-[11px] text-muted">
                                                {experience.experience_type} •{" "}
                                                {experience.start_date ||
                                                  "Start date unavailable"}{" "}
                                                –{" "}
                                                {experience.is_current
                                                  ? "Present"
                                                  : experience.end_date ||
                                                    "End date unavailable"}
                                              </p>
                                              {experience.description && (
                                                <p className="text-xs text-ink-2 whitespace-pre-wrap">
                                                  {experience.description}
                                                </p>
                                              )}
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    ),
                                  },
                                  {
                                    title: `6. 1-on-1 Viva & Examiner Evaluation Outcomes (${studentEvals.length})`,
                                    content: (
                                      <div className="space-y-2.5">
                                        <div className="text-[11px] text-maroon-700">
                                          Stage 3 vetting record
                                        </div>
                                        {studentEvals.length === 0 ? (
                                          <p className="text-muted">
                                            No one-on-one examiner viva evaluations
                                            recorded for this candidate yet.
                                          </p>
                                        ) : (
                                          studentEvals.map(
                                            (ev: any, index: number) => (
                                              <div
                                                key={ev.id || index}
                                                className="p-3 rounded-lg bg-surface-2 border border-line space-y-2.5"
                                              >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                  <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${ev.isPlacementReady ? "bg-success-bg text-success" : "bg-warning-bg text-warning"}`}
                                                    >
                                                      {ev.isPlacementReady
                                                        ? "PLACEMENT READY"
                                                        : "NOT READY"}
                                                    </span>
                                                    {ev.performingExceptionallyGood && (
                                                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-maroon-50 text-maroon-700 font-semibold">
                                                        EXCEPTIONALLY GOOD
                                                      </span>
                                                    )}
                                                  </div>
                                                  <span className="text-[11px] text-muted">
                                                    {ev.evaluatedAt ||
                                                      "Evaluation date unavailable"}
                                                  </span>
                                                </div>
                                                <div className="grid grid-cols-3 gap-2 text-[11px]">
                                                  <div className="p-2 rounded bg-white border border-line">
                                                    <span className="text-muted block">
                                                      Programming
                                                    </span>
                                                    <span className="font-bold text-ink">
                                                      {ev.programmingRating ??
                                                        "—"}{" "}
                                                      / 5
                                                    </span>
                                                  </div>
                                                  <div className="p-2 rounded bg-white border border-line">
                                                    <span className="text-muted block">
                                                      Data Science
                                                    </span>
                                                    <span className="font-bold text-ink">
                                                      {ev.dataScienceRating ??
                                                        "—"}{" "}
                                                      / 5
                                                    </span>
                                                  </div>
                                                  <div className="p-2 rounded bg-white border border-line">
                                                    <span className="text-muted block">
                                                      Communication
                                                    </span>
                                                    <span className="font-bold text-ink">
                                                      {ev.communicationRating ??
                                                        "—"}{" "}
                                                      / 5
                                                    </span>
                                                  </div>
                                                </div>
                                                <div className="text-[11px]">
                                                  <span className="text-muted">
                                                    Observed Skillsets:{" "}
                                                  </span>
                                                  <span className="text-ink">
                                                    {Array.isArray(ev.skillsets)
                                                      ? ev.skillsets.join(", ")
                                                      : ev.skillsets || "—"}
                                                  </span>
                                                </div>
                                                {ev.notes && (
                                                  <div className="text-[11px] text-ink-2">
                                                    <span className="text-muted">
                                                      Examiner Remarks:{" "}
                                                    </span>
                                                    {ev.notes}
                                                  </div>
                                                )}
                                                {(ev.examinerEmail ||
                                                  ev.examinerName) && (
                                                  <div className="text-[10px] text-faint font-mono">
                                                    Examiner:{" "}
                                                    {ev.examinerName ||
                                                      ev.examinerEmail}
                                                  </div>
                                                )}
                                                {!ev.isPlacementReady &&
                                                  Array.isArray(
                                                    ev.remedialTasks,
                                                  ) &&
                                                  ev.remedialTasks.length >
                                                    0 && (
                                                    <div className="p-2.5 rounded-lg bg-warning-bg border border-[#f1d9a8]">
                                                      <p className="font-semibold text-warning mb-1">
                                                        Assigned tasks before
                                                        placement readiness:
                                                      </p>
                                                      <ul className="list-disc list-inside text-warning space-y-0.5">
                                                        {ev.remedialTasks.map(
                                                          (
                                                            task: string,
                                                            taskIndex: number,
                                                          ) => (
                                                            <li key={taskIndex}>
                                                              {task}
                                                            </li>
                                                          ),
                                                        )}
                                                      </ul>
                                                    </div>
                                                  )}
                                              </div>
                                            ),
                                          )
                                        )}
                                      </div>
                                    ),
                                  },
                                ];

                                return (
                                  <div className="space-y-3 text-xs text-ink-2">
                                    {sections.map((section) => (
                                      <section
                                        key={section.title}
                                        className="bg-white border border-line rounded-xl p-4 space-y-3"
                                      >
                                        <h3 className="font-bold text-ink uppercase tracking-wider text-[11px]">
                                          {section.title}
                                        </h3>
                                        {section.content}
                                      </section>
                                    ))}

                                    {inlineDocPreview && (
                                      <div className="rounded-xl border border-maroon-100 bg-white overflow-hidden">
                                        <div className="px-3.5 py-2 bg-maroon-50 border-b border-maroon-100 flex items-center justify-between gap-2">
                                          <span className="font-semibold text-maroon-700 text-[11px] truncate">
                                            Inline Document Viewer:{" "}
                                            {inlineDocPreview.title}
                                          </span>
                                          <div className="flex items-center gap-2 shrink-0">
                                            <a
                                              href={inlineDocPreview.url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="px-2 py-1 rounded bg-info-bg text-info text-[10px] font-semibold"
                                            >
                                              Pop out
                                            </a>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setInlineDocPreview(null)
                                              }
                                              className="px-2 py-1 rounded bg-[#efecea] text-ink-2 text-[10px] font-semibold"
                                            >
                                              Close viewer ✕
                                            </button>
                                          </div>
                                        </div>
                                        <iframe
                                          src={toDriveEmbedUrl(
                                            inlineDocPreview.url,
                                          )}
                                          title={inlineDocPreview.title}
                                          className="w-full h-[460px] bg-white"
                                          allow="autoplay"
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
