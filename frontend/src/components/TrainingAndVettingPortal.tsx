import QuestionBankExplorerCard from "./QuestionBankExplorerCard";
import { apiFetch } from "../services/apiClient";
import { useMemo, useState } from "react";
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  EyeOff,
  PlayCircle,
  Plus,
  Shuffle,
  Sparkles,
  Square,
  Upload,
  UserCheck,
  ArrowLeft,
  ArrowRight,
  Flag,
  Layers,
  Timer,
  Download,
  Search,
} from "lucide-react";
import ExaminerViva from "./ExaminerViva";
import type { QuizDomainOption, QuizTrackOption } from "../types/portal";
import { ACTIVITY_CATALOG } from "../App";

const plainTitle = (value: string) => value.replace(/\s+—\s+/g, " · ");
const humanize = (value: unknown) => {
  const t = String(value ?? "").trim();
  if (!t) return "—";
  const words = t.replace(/^BS_/, "").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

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
  const [marksLevel, setMarksLevel] = useState(0);
  const [slotView, setSlotView] = useState("ALLOTTED");
  const [showQbImport, setShowQbImport] = useState(false);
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

            const requestedPool = examinerSlots.filter((ps: any) => ps.status === "REQUESTED");
            const openPool = examinerSlots.filter((ps: any) => String(ps.status || "OPEN").toUpperCase() === "OPEN");
            const fmtSlotDay = (v: string) => {
              const d = new Date(`${v}T00:00:00`);
              return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
            };
            const addPoolSlot = async () => {
                        if (
                          !exPoolInstructor ||
                          !exPoolDate ||
                          !exPoolTime.trim()
                        ) {
                          setExPoolAlert({
                            type: "ERR",
                            text: "Choose an examiner, a date and a time.",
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
                            text: "Slot added.",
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
                      };
            return (
              <div className="stack">
                {slotUploadAlert && (
                  <div className={`alert ${slotUploadAlert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
                    <span className="grow">{slotUploadAlert.text}</span>
                    <button type="button" className="link-btn" onClick={() => setSlotUploadAlert(null)}>
                      Dismiss
                    </button>
                  </div>
                )}
                {exPoolAlert && (
                  <div className={`alert ${exPoolAlert.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
                    <span className="grow">{exPoolAlert.text}</span>
                    <button type="button" className="link-btn" onClick={() => setExPoolAlert(null)}>
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="grid-4">
                  <div className="card stat">
                    <div className="stat-label">Slot requests</div>
                    <div className="stat-value">{requestedPool.length}</div>
                    {requestedPool.length > 0 && <div className="stat-meta">Waiting for you to confirm</div>}
                  </div>
                  <div className="card stat">
                    <div className="stat-label">Upcoming vivas</div>
                    <div className="stat-value">{pendingSlots}</div>
                  </div>
                  <div className="card stat">
                    <div className="stat-label">Completed</div>
                    <div className="stat-value">{completedSlots}</div>
                  </div>
                  <div className="card stat">
                    <div className="stat-label">Placement ready</div>
                    <div className="stat-value">{readySlots}</div>
                  </div>
                </div>

                {requestedPool.length > 0 && (
                  <section className="card card-accent">
                    <div className="card-head">
                      <div>
                        <h2>Slot requests</h2>
                        <p>Confirm one slot per student. Students only see a confirmed slot.</p>
                      </div>
                    </div>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Requested slot</th>
                            <th>Examiner</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {requestedPool.map((ps: any) => (
                            <tr key={ps.id}>
                              <td>
                                <div className="cell-main">{ps.requestedByName}</div>
                                <div className="cell-sub">{ps.requestedByEmail}</div>
                              </td>
                              <td className="num">
                                {fmtSlotDay(ps.date)}
                                <div className="cell-sub">{ps.slotTime}</div>
                              </td>
                              <td>{ps.instructor}</td>
                              <td>
                                <div className="table-actions">
                                  <button type="button" className="btn btn-primary btn-sm" onClick={() => handleCoordinatorAllotFromPool(ps)}>
                                    Confirm
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                <div className="row-between">
                  <div className="segmented">
                    {(
                      [
                        ["ALLOTTED", "Allotted vivas"],
                        ["AVAILABILITY", "Examiner availability"],
                        ["ADD", "Add slots"],
                        ...(user.role === "PLACEMENT_COORDINATOR" ? [["EXAMINERS", "Examiners"]] : []),
                      ] as Array<[string, string]>
                    ).map(([k, l]) => (
                      <button key={k} type="button" className={slotView === k ? "on" : ""} onClick={() => setSlotView(k)}>
                        {l}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadExaminerVivaReportCsv}>
                    <Download />
                    Export viva results
                  </button>
                </div>

                {slotView === "ADD" && (
                  <div className="grid-main">
                    <form className="card" onSubmit={handleAddSingleSlot}>
                      <div className="card-head">
                        <div>
                          <h2>Allot one slot</h2>
                          <p>Book a student straight in with an examiner.</p>
                        </div>
                      </div>
                      <div className="card-body">
                        <div className="form-grid">
                          {approvedStudents.length > 0 && (
                            <div className="field full">
                              <label htmlFor="ms-pick">Student</label>
                              <select
                                id="ms-pick"
                                className="select"
                                value={manualSlotEmail}
                                onChange={(e: any) => {
                                  const chosen = approvedStudents.find((s: any) => s.email === e.target.value);
                                  setManualSlotEmail(e.target.value);
                                  setManualSlotName(chosen ? chosen.fullName : "");
                                }}
                              >
                                <option value="">Choose a student</option>
                                {approvedStudents.map((st: any) => (
                                  <option key={st.email} value={st.email}>
                                    {st.fullName} · {st.email}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          {approvedStudents.length === 0 && (
                            <>
                              <div className="field">
                                <label htmlFor="ms-email">Student email</label>
                                <input id="ms-email" className="input" type="email" value={manualSlotEmail} onChange={(e: any) => setManualSlotEmail(e.target.value)} />
                              </div>
                              <div className="field">
                                <label htmlFor="ms-name">Student name</label>
                                <input id="ms-name" className="input" value={manualSlotName} onChange={(e: any) => setManualSlotName(e.target.value)} />
                              </div>
                            </>
                          )}
                          <div className="field">
                            <label htmlFor="ms-date">Date</label>
                            <input id="ms-date" className="input" type="date" value={manualSlotDate} onChange={(e: any) => setManualSlotDate(e.target.value)} />
                          </div>
                          <div className="field">
                            <label htmlFor="ms-time">Time</label>
                            <input id="ms-time" className="input" value={manualSlotTime} onChange={(e: any) => setManualSlotTime(e.target.value)} placeholder="11:00 to 11:30 AM" />
                          </div>
                          <div className="field full">
                            <label htmlFor="ms-ex">Examiner</label>
                            <select id="ms-ex" className="select" value={manualSlotInstructor} onChange={(e: any) => setManualSlotInstructor(e.target.value)}>
                              <option value="">Choose an examiner</option>
                              {approvedExaminers.map((ex: any) => (
                                <option key={ex.email} value={ex.fullName}>
                                  {ex.fullName}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                      <div className="card-foot justify-end">
                        <button type="submit" className="btn btn-primary">
                          Allot slot
                        </button>
                      </div>
                    </form>

                    <div className="stack">
                      <section className="card">
                        <div className="card-head">
                          <h2>Import availability</h2>
                        </div>
                        <div className="card-body stack-sm">
                          <p className="text-[13px] muted">Columns: examiner, date, slot time, domain. Students then pick from these slots.</p>
                          <label className="btn btn-secondary cursor-pointer self-start">
                            <Upload />
                            Upload CSV or Excel
                            <input type="file" accept=".csv,.xlsx,.xls,.tsv" onChange={handleSpreadsheetSlotFileUpload} className="hidden" />
                          </label>
                          <button type="button" className="link-btn self-start" onClick={handleDownloadSampleSlotsCsv}>
                            Download the template
                          </button>
                        </div>
                      </section>
                      <form className="card" onSubmit={handlePasteSlotRowsSubmit}>
                        <div className="card-head">
                          <h2>Or paste rows</h2>
                        </div>
                        <div className="card-body">
                          <textarea
                            aria-label="Rows copied from a spreadsheet"
                            className="input textarea mono text-[12px]"
                            rows={4}
                            value={slotPasteText}
                            onChange={(e: any) => setSlotPasteText(e.target.value)}
                            placeholder={"Examiner,Date,Slot time,Domain\nShyam,2027-01-05,10:00 AM - 10:30 AM,Data Science"}
                          />
                        </div>
                        <div className="card-foot justify-end">
                          <button type="submit" className="btn btn-secondary btn-sm">
                            Import rows
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {user.role === "PLACEMENT_COORDINATOR" && slotView === "EXAMINERS" && (
                  <section className="card card-body stack">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-maroon-700" />
                          Approved examiners
                        </h3>
                        <p className="text-[11px] text-muted mt-1">
                          Expertise, domain and weekly capacity for each approved examiner.
                        </p>
                      </div>
                      <span className="badge plain">{coordinatorExaminers.length} approved</span>
                    </div>

                    <input
                      type="text"
                      value={coordinatorExaminerSearch}
                      onChange={(e) =>
                        setCoordinatorExaminerSearch(e.target.value)
                      }
                      placeholder="Search examiner, organisation or domain"
                      aria-label="Search examiners"
                      className="input md:w-[28rem]"
                    />

                    <div className="overflow-x-auto">
                      <table className="table">
                        <thead>
                          <tr>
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
                                    className="btn btn-secondary btn-sm"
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

                {slotView === "AVAILABILITY" && (
                  <section className="card">
                    <div className="card-head">
                      <div>
                        <h2>Examiner availability</h2>
                        <p>Open slots are visible to eligible students, who each pick one.</p>
                      </div>
                      {openPool.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={handleClearExaminerPool}
                          disabled={isClearingPool}
                        >
                          {isClearingPool ? "Clearing..." : `Clear ${openPool.length} open slot${openPool.length === 1 ? "" : "s"}`}
                        </button>
                      )}
                    </div>
                    <div className="toolbar">
                      <select className="select w-auto" aria-label="Examiner" value={exPoolInstructor} onChange={(e: any) => setExPoolInstructor(e.target.value)}>
                        <option value="">Choose an examiner</option>
                        {approvedExaminers.map((ex: any) => (
                          <option key={ex.email} value={ex.fullName}>
                            {ex.fullName}
                          </option>
                        ))}
                      </select>
                      <input className="input w-auto" type="date" aria-label="Date" value={exPoolDate} onChange={(e: any) => setExPoolDate(e.target.value)} />
                      <input className="input w-auto" aria-label="Time" placeholder="3:00 to 3:30 PM" value={exPoolTime} onChange={(e: any) => setExPoolTime(e.target.value)} />
                      <button type="button" className="btn btn-primary btn-sm" onClick={addPoolSlot}>
                        <Plus />
                        Add slot
                      </button>
                    </div>
                    {examinerSlots.length === 0 ? (
                      <div className="empty">
                        <p className="text-[12.5px]">No availability yet. Add slots here or import them under Add slots.</p>
                      </div>
                    ) : (
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>When</th>
                              <th>Examiner</th>
                              <th>Picked by</th>
                              <th>Status</th>
                              <th />
                            </tr>
                          </thead>
                          <tbody>
                            {examinerSlots.map((ps: any) => (
                              <tr key={ps.id}>
                                <td className="num">
                                  {fmtSlotDay(ps.date)}
                                  <div className="cell-sub">{ps.slotTime}</div>
                                </td>
                                <td>{ps.instructor}</td>
                                <td>{ps.requestedByName || <span className="muted">Nobody yet</span>}</td>
                                <td>
                                  {ps.status === "OPEN" ? (
                                    <span className="badge">Open</span>
                                  ) : ps.status === "REQUESTED" ? (
                                    <span className="badge badge-warning">Requested</span>
                                  ) : (
                                    <span className="badge badge-success">Allotted</span>
                                  )}
                                </td>
                                <td>
                                  {ps.status === "REQUESTED" && (
                                    <div className="table-actions">
                                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleCoordinatorAllotFromPool(ps)}>
                                        Confirm
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {slotView === "ALLOTTED" && (
                  <section className="card">
                    <div className="toolbar">
                      <div className="row gap-sm">
                        {(
                          [
                            ["ALL", "All"],
                            ["SCHEDULED", "Upcoming"],
                            ["COMPLETED", "Completed"],
                          ] as const
                        ).map(([k, l]) => (
                          <button key={k} type="button" className={`chip${slotProgressFilter === k ? " on" : ""}`} onClick={() => setSlotProgressFilter(k)}>
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>
                    {filteredSlots.length === 0 ? (
                      <div className="empty">
                        <p className="text-[12.5px]">
                          {totalSlots === 0 ? "No vivas allotted yet. Confirm a slot request or allot one under Add slots." : "Nothing in this filter."}
                        </p>
                      </div>
                    ) : (
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Student</th>
                              <th>When</th>
                              <th>Examiner</th>
                              <th>Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredSlots.map((slot: any) => (
                              <tr key={slot.id}>
                                <td>
                                  <div className="cell-main">{slot.studentName}</div>
                                  <div className="cell-sub">{slot.studentEmail}</div>
                                </td>
                                <td className="num">
                                  {fmtSlotDay(slot.date)}
                                  <div className="cell-sub">{slot.slotTime}</div>
                                </td>
                                <td>{slot.instructor}</td>
                                <td className="max-w-xs">
                                  {slot.status === "COMPLETED" ? (
                                    <>
                                      <span className={slot.isPlacementReady ? "badge badge-success" : "badge badge-warning"}>
                                        {slot.isPlacementReady ? "Placement ready" : "Needs another viva"}
                                      </span>
                                      {slot.instructorFeedback && <div className="cell-sub mt-1">{slot.instructorFeedback}</div>}
                                    </>
                                  ) : (
                                    <span className="muted text-[13px]">Not held yet</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}
              </div>
            );
          })()}

        {isCoordOrAdmin && !ctx.questionBanksOnly && coordTab === "EVIDENCE" && (() => {
          const pendingSubs = activitySubmissions.filter((s: any) => s.reviewStatus === "PENDING_COORDINATOR");
          const STATUS: Record<string, [string, string]> = {
            APPROVED: ["Approved", "badge badge-success"],
            PENDING_COORDINATOR: ["To review", "badge badge-warning"],
            REJECTED: ["Rejected", "badge badge-danger"],
          };
          return (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Activity evidence to review</h2>
                  <p>Students need 25 points for internships or 50 for placements before booking a viva. Points last a year.</p>
                </div>
                {pendingSubs.length > 0 && <span className="badge badge-warning plain">{pendingSubs.length} to review</span>}
              </div>
              {activitySubmissions.length === 0 ? (
                <div className="empty">
                  <UserCheck />
                  <h3>Nothing to review</h3>
                  <p className="text-[12.5px]">Certificates and screenshots students upload show up here.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Activity</th>
                        <th>Evidence</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {activitySubmissions.map((sub: any) => {
                        const act = ACTIVITY_CATALOG.find((a) => a.id === sub.activityId);
                        const [label, cls] = STATUS[sub.reviewStatus] ?? [sub.reviewStatus, "badge"];
                        return (
                          <tr key={sub.id}>
                            <td>
                              <div className="cell-main">{sub.studentName}</div>
                              <div className="cell-sub">{sub.studentEmail}</div>
                            </td>
                            <td>
                              {act?.title || sub.activityId}
                              <div className="cell-sub">{act?.points || 0} points</div>
                            </td>
                            <td>
                              {sub.proofUrl ? (
                                <button type="button" className="link-btn" onClick={() => setPreviewSubmission(sub)}>
                                  {sub.evidenceFileName || "View evidence"}
                                </button>
                              ) : (
                                <span>{sub.evidenceFileName}</span>
                              )}
                              <div className="cell-sub">Completed {sub.completedDate}</div>
                            </td>
                            <td>
                              <span className={cls}>{label}</span>
                            </td>
                            <td>
                              {sub.reviewStatus === "PENDING_COORDINATOR" && (
                                <div className="table-actions">
                                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleCoordinatorReviewActivity(sub.id, "REJECTED")}>
                                    Reject
                                  </button>
                                  <button type="button" className="btn btn-success btn-sm" onClick={() => handleCoordinatorReviewActivity(sub.id, "APPROVED")}>
                                    Approve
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
              )}
            </section>
          );
        })()}

        {isCoordOrAdmin &&
          !ctx.questionBanksOnly &&
          coordTab === "MARKS" &&
          (() => {
            const prog = computeTrainingAndActivityProgress();
            const roll = (coordTargetRoll || "").trim().toUpperCase();
            const matchedReg = (registrations || []).find(
              (r: any) => r.role === "STUDENT" && String(r.email || "").toUpperCase().startsWith(`${roll}@`),
            );
            const stages = (trainingStages as any[]).filter((st) => marksLevel === 0 || st.level === marksLevel);
            return (
              <div className="grid-main">
                <section className="card">
                  <div className="card-head">
                    <div>
                      <h2>Level marks</h2>
                      <p>Level 1 needs 80%, Level 2 needs 60%. Each stage allows two attempts.</p>
                    </div>
                  </div>
                  <div className="card-body stack">
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="marks-roll">Student roll number</label>
                        <input
                          id="marks-roll"
                          className="input mono"
                          value={coordTargetRoll || ""}
                          onChange={(e: any) => setCoordTargetRoll(e.target.value.toUpperCase())}
                          placeholder="22F3001234"
                        />
                        {matchedReg && (
                          <span className="hint row gap-sm">
                            {matchedReg.fullName}
                            <button type="button" className="link-btn" onClick={() => void handleOpenCoordinatorDossier(matchedReg)}>
                              Full profile
                            </button>
                          </span>
                        )}
                      </div>
                      <div className="field">
                        <span className="label">Show</span>
                        <div className="segmented self-start">
                          {[0, 1, 2, 3].map((lv) => (
                            <button key={lv} type="button" className={marksLevel === lv ? "on" : ""} onClick={() => setMarksLevel(lv)}>
                              {lv === 0 ? "All" : `Level ${lv}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {matchedReg && (
                      <div className="grid-3">
                        <div>
                          <div className="stat-label">Level 1</div>
                          <div className="strong">
                            {prog.l1Pct.toFixed(0)}% <span className="muted text-[12.5px]">{prog.l1Passed ? "passed" : "below 80%"}</span>
                          </div>
                        </div>
                        <div>
                          <div className="stat-label">Level 2</div>
                          <div className="strong">
                            {prog.l2Pct.toFixed(0)}% <span className="muted text-[12.5px]">{prog.l2Passed ? "passed" : "below 60%"}</span>
                          </div>
                        </div>
                        <div>
                          <div className="stat-label">Viva</div>
                          <div className="strong">
                            {prog.eligibleForOneOnOne ? "Can book" : `${prog.earnedPointsForTrack} of ${prog.requiredTotalPoints} points`}
                          </div>
                        </div>
                      </div>
                    )}

                    {coordFeedback && (
                      <div className={`alert ${coordFeedback.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
                        <span>{String(coordFeedback.text).replace(/^BRULE-\d+:?\s*/, "")}</span>
                      </div>
                    )}

                    {!matchedReg ? (
                      <div className="empty">
                        <p className="text-[12.5px]">Enter a roll number to see and edit that student's marks.</p>
                      </div>
                    ) : (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Stage</th>
                            <th className="right">Needed</th>
                            <th>Attempts</th>
                            <th>Score</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {stages.map((st: any) => {
                            const cleared =
                              st.evaluationType === "MARKS"
                                ? st.obtainedMarks >= st.minRequired
                                : st.evaluationType === "AI_MOCK"
                                  ? st.statusText === "Hire"
                                  : prog.oneOnOneCleared;
                            return (
                              <tr key={st.id}>
                                <td>
                                  <div className="cell-main">{st.title}</div>
                                  <div className="cell-sub">Level {st.level}</div>
                                </td>
                                <td className="right num">
                                  {st.evaluationType === "MARKS" ? `${st.minRequired} of ${st.maxMarks}` : st.evaluationType === "AI_MOCK" ? "Hire" : "Examiner"}
                                </td>
                                <td className="num">
                                  {st.attemptsUsed} of {st.maxAttempts}
                                </td>
                                <td>
                                  {st.evaluationType === "MARKS" ? (
                                    <input
                                      key={`${roll}-${st.id}-${st.obtainedMarks}-${st.attemptsUsed}`}
                                      type="number"
                                      min={0}
                                      max={st.maxMarks}
                                      defaultValue={st.obtainedMarks}
                                      id={`coord-input-${st.id}`}
                                      aria-label={`Marks for ${st.title}`}
                                      className="input num h-8 w-20"
                                    />
                                  ) : (
                                    <span className={cleared ? "badge badge-success" : "badge"}>
                                      {st.evaluationType === "AI_MOCK" ? st.statusText || "Not done" : cleared ? "Passed" : "Not yet"}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <div className="table-actions">
                                    {st.evaluationType === "MARKS" && (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          onClick={() => {
                                            const el = document.getElementById(`coord-input-${st.id}`) as HTMLInputElement | null;
                                            if (el) handleCoordinatorUpdateStageScore(st.id, el.value, false);
                                          }}
                                        >
                                          Save
                                        </button>
                                        {st.attemptsUsed < st.maxAttempts && st.attemptsUsed > 0 && (
                                          <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            title="Save these marks as the second attempt"
                                            onClick={() => {
                                              const el = document.getElementById(`coord-input-${st.id}`) as HTMLInputElement | null;
                                              if (el) handleCoordinatorUpdateStageScore(st.id, el.value, true);
                                            }}
                                          >
                                            As 2nd attempt
                                          </button>
                                        )}
                                      </>
                                    )}
                                    {st.evaluationType === "AI_MOCK" && (
                                      <div className="segmented">
                                        <button type="button" className={st.statusText === "Hire" ? "on" : ""} onClick={() => handleCoordinatorUpdateStageScore(st.id, "Hire", false)}>
                                          Hire
                                        </button>
                                        <button type="button" className={st.statusText === "No-Hire" ? "on" : ""} onClick={() => handleCoordinatorUpdateStageScore(st.id, "No-Hire", false)}>
                                          No hire
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>

                <section className="card self-start">
                  <div className="card-head">
                    <h2>Upload a batch</h2>
                  </div>
                  <div className="card-body stack-sm">
                    <p className="text-[13px] muted">Upload marks for many students at once from the LMS export.</p>
                    <input
                      ref={coordCsvInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleBatchTrainingCsvUpload}
                      className="hidden"
                      id="coord-batch-csv-upload"
                    />
                    <label htmlFor="coord-batch-csv-upload" className="btn btn-primary cursor-pointer self-start">
                      <Upload />
                      Upload CSV
                    </label>
                    <button type="button" className="link-btn self-start" onClick={handleDownloadSampleTrainingCsv}>
                      Download the template
                    </button>
                  </div>
                  <div className="card-foot">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadFullTrainingReportCsv}>
                      Export everyone's progress
                    </button>
                  </div>
                </section>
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
              <div className="stack">
                <div className="row-between">
                  <p className="text-[13px] muted">
                    Four quiz pools, one for each domain and track. Pick a pool to add or import questions into it.
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowQbImport((v: boolean) => !v)}>
                    <Upload />
                    {showQbImport ? "Hide import" : "Import questions"}
                  </button>
                </div>

                {/* 4 Data Bank Pool Counters */}
                <div className="grid-4">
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
                        aria-pressed={isSelected}
                        className={`card stat text-left transition ${isSelected ? "border-maroon-700 ring-1 ring-maroon-700" : "hover:border-line-strong"}`}
                      >
                        <div className="stat-label">{plainTitle(b.title)}</div>
                        <div className="stat-value">{count}</div>
                        <div className="stat-meta">questions</div>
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
                  <div className={showQbImport ? "lg:col-span-7 card card-body stack-sm text-xs" : "hidden"}>
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-ink">
                        Import questions
                      </h3>
                      <button type="button" className="link-btn text-[12.5px]" onClick={handleDownloadSampleQuestionCsv}>
                        Download the template
                      </button>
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
                      <p className="hint">
                        The sheet has to be shared so anyone with the link can view it.
                      </p>
                    </form>
                  </div>

                  {/* Right 5 Cols: Single Question Manual Entry */}
                  <div className={`${showQbImport ? "lg:col-span-5" : "lg:col-span-12"} card card-body stack-sm text-xs`}>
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
                  title="All questions"
                  subtitle="Search, edit or delete any question in the four pools."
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
          <section className="card">
            <div className="toolbar">
              <div className="input-icon">
                <Search />
                <input
                  className="input"
                  value={coordinatorStudentSearch}
                  onChange={(e) => setCoordinatorStudentSearch(e.target.value)}
                  placeholder="Search name, email or roll number"
                  aria-label="Search students"
                />
              </div>
              <span className="badge plain ml-auto">
                {coordinatorStudents.length} student{coordinatorStudents.length === 1 ? "" : "s"}
              </span>
            </div>
            {coordinatorStudents.length === 0 ? (
              <div className="empty">
                <p className="text-[12.5px]">No students match.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Programme</th>
                      <th>Viva</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {coordinatorStudents.map((reg: any) => {
                      const roll = String(reg.email || "").split("@")[0].trim().toUpperCase();
                      const ev = (evaluations || []).find((e: any) => String(e.studentRoll || "").trim().toUpperCase() === roll);
                      const slot = effectiveOneOnOneSlots.find(
                        (sl: any) => String(sl.studentEmail || "").toLowerCase() === String(reg.email || "").toLowerCase(),
                      );
                      return (
                        <tr key={reg.id}>
                          <td>
                            <div className="cell-main">{reg.fullName || "Name not given"}</div>
                            <div className="cell-sub mono">{roll}</div>
                          </td>
                          <td>
                            {reg.orgOrDept || "BS programme"}
                            {reg.status !== "APPROVED" && <div className="cell-sub">Account not active</div>}
                          </td>
                          <td>
                            {ev ? (
                              <span className={ev.isPlacementReady ? "badge badge-success" : "badge badge-warning"}>
                                {ev.isPlacementReady ? "Placement ready" : "Needs another viva"}
                              </span>
                            ) : slot ? (
                              <span className="text-[13px]">Booked for {slot.date}</span>
                            ) : (
                              <span className="muted text-[13px]">Not booked</span>
                            )}
                          </td>
                          <td>
                            <div className="table-actions">
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleOpenCoordinatorDossier(reg)}>
                                Full profile
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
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
            const progCheck = computeTrainingAndActivityProgress();
            const myEmailLower = user.email.trim().toLowerCase();
            const myRequestedPoolSlot = examinerSlots.find(
              (s: any) => (s.requestedByEmail || "").toLowerCase() === myEmailLower,
            );
            const slotKey = (x: any) =>
              `${String(x.instructor || "").trim().toLowerCase()}::${String(x.date || "").trim()}::${String(x.slotTime || "").trim().toLowerCase()}`;
            const takenSlotKeys = new Set(
              effectiveOneOnOneSlots.filter((os: any) => os.status === "SCHEDULED" || os.status === "COMPLETED").map(slotKey),
            );
            const openPoolSlots = examinerSlots.filter(
              (s: any) => s.status === "OPEN" && !s.requestedByEmail && !takenSlotKeys.has(slotKey(s)),
            );
            const fmtDay = (v: string) => {
              const d = new Date(`${v}T00:00:00`);
              return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
            };
            return (
              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Your viva</h2>
                    <p>A one-on-one session with an examiner, after Level 2 and your activity points.</p>
                  </div>
                  {latestSlot && (
                    <span className={latestSlot.status === "COMPLETED" ? "badge badge-success" : "badge badge-info"}>
                      {latestSlot.status === "COMPLETED" ? "Done" : "Booked"}
                    </span>
                  )}
                </div>
                {latestSlot ? (
                  <div className="card-body">
                    <div className="kv">
                      <span>Date</span>
                      <strong>{fmtDay(latestSlot.date)}</strong>
                      <span>Time</span>
                      <strong>{latestSlot.slotTime}</strong>
                      <span>Examiner</span>
                      <strong>{latestSlot.instructor}</strong>
                    </div>
                  </div>
                ) : myRequestedPoolSlot ? (
                  <div className="card-body stack-sm">
                    <div className="alert alert-warning">
                      You picked {fmtDay(myRequestedPoolSlot.date)}, {myRequestedPoolSlot.slotTime} with {myRequestedPoolSlot.instructor}. The coordinator still has to confirm it.
                    </div>
                  </div>
                ) : !progCheck.eligibleForOneOnOne ? (
                  <div className="empty">
                    <p className="text-[12.5px]">Pass Level 1 and Level 2 and earn your activity points to book a slot.</p>
                  </div>
                ) : openPoolSlots.length === 0 ? (
                  <div className="empty">
                    <p className="text-[12.5px]">No open slots right now. Check back later.</p>
                  </div>
                ) : (
                  <>
                    {studentSlotAlert && (
                      <div className="card-body">
                        <div className="alert alert-danger">{studentSlotAlert}</div>
                      </div>
                    )}
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>When</th>
                            <th>Examiner</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {openPoolSlots.map((slot: any) => (
                            <tr key={slot.id}>
                              <td className="num">
                                {fmtDay(slot.date)}
                                <div className="cell-sub">{slot.slotTime}</div>
                              </td>
                              <td>{slot.instructor}</td>
                              <td>
                                <div className="table-actions">
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={bookingSlotId !== null}
                                    onClick={() => handleStudentPickSingleSlot(slot.id)}
                                  >
                                    {bookingSlotId === slot.id ? "Booking..." : "Pick this slot"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="card-foot">
                      <span className="muted text-[12.5px]">You can pick one slot.</span>
                    </div>
                  </>
                )}
              </section>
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
                {studentTab === "POINTS" && (() => {
                  const dev = studentTargetDomain === "DATA_SCIENCE" ? "Data science" : "Development";
                  const tables: Array<[string, string, number, number, number]> = [
                    ["TABLE_1", "Common", prog.table1Points, 15, 10],
                    ["TABLE_2", `${dev} internship`, prog.table2Points, 25, 15],
                    ...(studentApplyingTrack === "FULL_TIME"
                      ? ([["TABLE_3", `${dev} placement`, prog.table3Points, 40, 25]] as Array<[string, string, number, number, number]>)
                      : []),
                  ];
                  const activeStudentRoll = resolveActiveStudentRoll();
                  const subFor = (id: string) =>
                    activitySubmissions.find(
                      (s: any) =>
                        s.activityId === id &&
                        String(s.studentEmail || "").split("@")[0].trim().toUpperCase() === activeStudentRoll,
                    );
                  return (
                    <div className="stack">
                      <div className="grid-4">
                        <div className="card stat">
                          <div className="stat-label">Points earned</div>
                          <div className="stat-value">
                            {prog.earnedPointsForTrack}
                            <small> / {prog.requiredTotalPoints}</small>
                          </div>
                          <div className="stat-meta">Points stay valid for a year</div>
                        </div>
                        {tables.map(([k, label, got, max, min]) => (
                          <div className="card stat" key={k}>
                            <div className="stat-label">{label}</div>
                            <div className="stat-value">
                              {got}
                              <small> / {max}</small>
                            </div>
                            <div className={`progress${got >= min ? "" : " gold"}`}>
                              <span style={{ width: `${Math.min(100, (got / max) * 100)}%` }} />
                            </div>
                            <div className="stat-meta">At least {min} needed</div>
                          </div>
                        ))}
                      </div>

                      {activityAlert && <div className="alert alert-warning" role="status">{activityAlert}</div>}

                      <form className="card" onSubmit={handleLogActivityPoint}>
                        <div className="card-head">
                          <div>
                            <h2>Submit proof</h2>
                            <p>Share the certificate or screenshot from your IITM Google Drive so anyone with the link can view it.</p>
                          </div>
                        </div>
                        <div className="card-body">
                          <div className="form-grid">
                            <div className="field full">
                              <label htmlFor="act-pick">Activity</label>
                              <select id="act-pick" className="select" value={selectedActivityToLog} onChange={(e: any) => setSelectedActivityToLog(e.target.value)}>
                                {relevantActivities.map((act) => (
                                  <option key={act.id} value={act.id}>
                                    {plainTitle(act.title)} (+{act.points})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="field">
                              <label htmlFor="act-url">Drive link</label>
                              <input id="act-url" className="input" type="url" required value={activityProofUrl} onChange={(e: any) => setActivityProofUrl(e.target.value)} placeholder="https://drive.google.com/..." />
                            </div>
                            <div className="field">
                              <label htmlFor="act-date">Completed on</label>
                              <input id="act-date" className="input" type="date" required value={activityCompletedDate} onChange={(e: any) => setActivityCompletedDate(e.target.value)} />
                            </div>
                          </div>
                        </div>
                        <div className="card-foot justify-end">
                          <button type="submit" className="btn btn-primary">
                            Submit for review
                          </button>
                        </div>
                      </form>

                      {tables.map(([k, label]) => {
                        const acts = relevantActivities.filter((a) => a.table === k);
                        if (acts.length === 0) return null;
                        return (
                          <section className="card" key={k}>
                            <div className="card-head">
                              <h2>{label} activities</h2>
                            </div>
                            <div className="table-wrap">
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>Activity</th>
                                    <th className="right">Points</th>
                                    <th>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {acts.map((act) => {
                                    const sub = subFor(act.id);
                                    return (
                                      <tr key={act.id}>
                                        <td>
                                          <div className="cell-main">{plainTitle(act.title)}</div>
                                          <div className="cell-sub">{act.description}</div>
                                        </td>
                                        <td className="right num">+{act.points}</td>
                                        <td className="nowrap">
                                          {!sub ? (
                                            <span className="muted text-[13px]">Not submitted</span>
                                          ) : sub.reviewStatus === "APPROVED" ? (
                                            <span className="badge badge-success">Approved</span>
                                          ) : sub.reviewStatus === "PENDING_COORDINATOR" ? (
                                            <span className="badge badge-warning">In review</span>
                                          ) : (
                                            <span className="badge badge-danger">Rejected, submit again</span>
                                          )}
                                          {sub?.proofUrl && (
                                            <button type="button" className="link-btn block mt-1 text-[12.5px]" onClick={() => setPreviewSubmission(sub)}>
                                              View proof
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  );
                })()}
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

        {user.role === "EXAMINER" && (
          <ExaminerViva
            slots={effectiveOneOnOneSlots.filter((sl: any) => {
              const inst = String(sl.instructor || "").toLowerCase();
              const instEmail = String(sl.instructorEmail || "").toLowerCase();
              const uName = String(user.name || "").toLowerCase();
              const uEmail = String(user.email || "").toLowerCase();
              const uPrefix = uEmail.split("@")[0];
              return (
                (instEmail && instEmail === uEmail) ||
                (uName && inst && (inst.includes(uName) || uName.includes(inst))) ||
                (uPrefix && inst.includes(uPrefix))
              );
            })}
            evaluations={evaluations}
            registrations={registrations}
            selectedSlotId={selectedSlotIdForEval}
            onSelectSlot={(slot) => {
              setSelectedSlotIdForEval(slot.id);
              if (slot.studentEmail) setCoordTargetRoll(slot.studentEmail.split("@")[0].trim().toUpperCase());
              setExaminerNotes("");
            }}
            skillsets={evalSkillsets}
            setSkillsets={setEvalSkillsets}
            progRating={progRating}
            setProgRating={setProgRating}
            dsRating={dsRating}
            setDsRating={setDsRating}
            commRating={commRating}
            setCommRating={setCommRating}
            isReady={isPlacementReady}
            setIsReady={setIsPlacementReady}
            exceptional={performingExceptionallyGood}
            setExceptional={setPerformingExceptionallyGood}
            remedial={remedialTasksText}
            setRemedial={setRemedialTasksText}
            notes={examinerNotes}
            setNotes={setExaminerNotes}
            banner={evalBanner}
            onSubmit={handleSaveExaminerEvaluation}
          />
        )}

        {/* Final Stage: Examiner Interview Evaluation */}
        {user.role === "STUDENT" && studentTab === "VIVA" && !isQuizActive && (() => {
          const activeRoll = String(resolveActiveStudentRoll() || user.email.split("@")[0]).trim().toUpperCase();
          const myEmailLower = user.email.trim().toLowerCase();
          const mine = evaluations.filter(
            (ev: any) =>
              String(ev.studentRoll || "").trim().toUpperCase() === activeRoll ||
              String(ev.studentEmail || "").trim().toLowerCase() === myEmailLower,
          );
          return (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Viva results</h2>
                  <p>Your examiner rates each skill out of 5 and decides if you are placement ready.</p>
                </div>
              </div>
              {mine.length === 0 ? (
                <div className="empty">
                  <p className="text-[12.5px]">No results yet. They show up here after your viva.</p>
                </div>
              ) : (
                <div className="card-body stack">
                  {mine.map((ev: any) => (
                    <div key={ev.id} className="stack-sm">
                      <div className="row-between">
                        <div className="row gap-sm">
                          <span className={ev.isPlacementReady ? "badge badge-success" : "badge badge-warning"}>
                            {ev.isPlacementReady ? "Placement ready" : "Needs another viva"}
                          </span>
                          {ev.performingExceptionallyGood && <span className="badge badge-gold">Exceptional</span>}
                        </div>
                        <span className="muted text-[12.5px]">{ev.evaluatedAt}</span>
                      </div>
                      <div className="kv">
                        <span>Programming</span>
                        <strong>{ev.programmingRating} / 5</strong>
                        <span>Data science</span>
                        <strong>{ev.dataScienceRating} / 5</strong>
                        <span>Communication</span>
                        <strong>{ev.communicationRating} / 5</strong>
                        {ev.skillsets?.length > 0 && (
                          <>
                            <span>Skills seen</span>
                            <strong>{ev.skillsets.join(", ")}</strong>
                          </>
                        )}
                      </div>
                      {ev.notes && <p className="text-[13.5px]">{ev.notes}</p>}
                      {!ev.isPlacementReady && ev.remedialTasks?.length > 0 && (
                        <div className="alert alert-warning">
                          <div>
                            <strong>Before your next viva</strong>
                            <ul className="list-disc list-inside mt-1">
                              {ev.remedialTasks.map((t: any, k: number) => (
                                <li key={k}>{t}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })()}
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
                                  {(coordinatorDossier.data?.approval_status ||
                                    coordinatorDossier.reg.status) === "APPROVED"
                                    ? "Active"
                                    : "Not active"}
                                </span>
                              </div>
                              <p className="text-xs text-muted mt-1">
                                {coordinatorDossier.reg.email}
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
                                    title: "Academics",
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
                                              {humanize(d.program)} ·{" "}
                                              {humanize(d.current_level)}
                                            </div>
                                          </div>
                                          <div className="p-2.5 rounded-lg bg-surface-2 border border-line">
                                            <div className="text-[10px] text-muted">
                                              Standing
                                            </div>
                                            <div className="text-xs font-semibold text-ink mt-0.5">
                                              {humanize(d.academic_standing)}
                                              {d.active_backlogs ? `, ${d.active_backlogs} backlogs` : ""}
                                            </div>
                                          </div>
                                        </div>

                                        {studentEvals.length > 0 && (
                                          <div className="pt-2 border-t border-line">
                                            <div className="text-[11px] font-semibold text-maroon-700 mb-1.5">
                                              Viva results ({studentEvals.length})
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
                                    title: `Resumes (${resumes.length})`,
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
                                    title: "Personal details",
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
                                              Personal email:{" "}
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
                                              {humanize(p.category || "GENERAL")}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Degree:{" "}
                                            </span>
                                            <span className="text-ink">
                                              {humanize(d.degree_type)}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-muted">
                                              Preferred roles:{" "}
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
                                    title: `Projects (${projects.length})`,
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
                                    title: `Work experience (${experiences.length})`,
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
                                    title: `Viva results (${studentEvals.length})`,
                                    content: (
                                      <div className="space-y-2.5">
                                        {studentEvals.length === 0 ? (
                                          <p className="text-muted">
                                            No viva yet.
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
                                        <h3 className="font-semibold text-ink text-[14px]">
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
      </div>
    </>
  );
}
