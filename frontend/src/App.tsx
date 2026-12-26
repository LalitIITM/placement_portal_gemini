import {
  buildCsvContent,
  normalizeStudentRoll,
  normalizePhoneNumber,
  parseGoogleDriveLink,
} from "./utils/validation";
import { evaluateDriveEligibility } from "./utils/eligibilityEngine";
import * as XLSX from "xlsx";
import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ShieldCheck,
  FileText,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  Award,
  Bell,
  BookOpen,
  Database,
  Briefcase,
  Building2,
  Calendar,
  BarChart3,
  LayoutDashboard,
} from "lucide-react";
import {
  fromBackendRole,
  toBackendRole,
  type ActiveTab,
  type ActivitySubmission,
  type AppStatusOption,
  type AuditEntry,
  type AuthMode,
  type BankQuestionItem,
  type CategoryOption,
  type DegreeTypeOption,
  type ExaminerEvaluationRecord,
  type ExaminerOnboardingDetails,
  type HelpdeskTicketRecord,
  type InterviewRoundOption,
  type InterviewScheduleRecord,
  type InterviewStatusOption,
  type JobApplicationRecord,
  type JobDriveItem,
  type JobRoleTypeOption,
  type MarksheetRecord,
  type OfferLetterRecord,
  type OneOnOneSlotRecord,
  type ProgramLevelOption,
  type ProgramTypeOption,
  type QuizDomainOption,
  type QuizTrackOption,
  type RecruiterOnboardingDetails,
  type RegistrationApprovalStatus,
  type RegistrationRequestRecord,
  type ResumeItem,
  type Role,
  type SkillBadgeItem,
  type StudentOnboardingDraft,
  type StudentOnboardingStep,
  type StudentTrackOption,
  type TrainingStageScore,
  type TrainingTrack,
  type WorkDomainOption,
} from "./types/portal";
import {
  ACTIVITY_CATALOG,
  INITIAL_INTERVIEWS,
  INITIAL_JOBS,
  INITIAL_OFFERS,
  INITIAL_TRACKS,
  INITIAL_TRAINING_STAGES,
  QUESTIONS_PER_QUIZ,
  QUIZ_DURATION_SECONDS,
  buildInitialQuestionBank,
  dedupeEvaluationsByRoll,
  drawRandomQuestions,
  mergeSeededQuestionBank,
} from "./data/seedCatalog";
import {
  API_BASE_URL,
  JWT_STORAGE_KEY,
  apiFetch,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "./services/apiClient";

export { ACTIVITY_CATALOG };

const AdminGovernancePortal = lazy(
  () => import("./components/AdminGovernancePortal"),
);
const TrainingAndVettingPortal = lazy(
  () => import("./components/TrainingAndVettingPortal"),
);
const RecruiterCompanyPortal = lazy(
  () => import("./components/RecruiterCompanyPortal"),
);
const PlacementOffersPortal = lazy(
  () => import("./components/PlacementOffersPortal"),
);
const HelpdeskPortal = lazy(() => import("./components/HelpdeskPortal"));
const NotificationManagementPortal = lazy(
  () => import("./components/NotificationManagementPortal"),
);
const RecruitmentPortal = lazy(() => import("./components/RecruitmentPortal"));
const IdentityPortal = lazy(() => import("./components/IdentityPortal"));
const StudentDashboard = lazy(() => import("./components/StudentDashboard"));
const AuthOnboardingPortal = lazy(
  () => import("./components/AuthOnboardingPortal"),
);
import SharedModals from "./components/SharedModals";
import NotificationBell from "./components/NotificationBell";

const createPendingTrainingStages = (): TrainingStageScore[] =>
  INITIAL_TRAINING_STAGES.map((stage) => ({
    ...stage,
    obtainedMarks: 0,
    attemptsUsed: 0,
    statusText: "PENDING",
  }));

const isIitmStudentEmail = (email: string): boolean => {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";

  return domain === "study.iitm.ac.in" || domain.endsWith(".study.iitm.ac.in");
};

function normalizeStudentTrack(value: unknown): StudentTrackOption {
  const track = String(value ?? "")
    .trim()
    .toUpperCase();

  if (track === "FULL_TIME" || track === "FULL-TIME" || track === "BOTH") {
    return "FULL_TIME";
  }

  return "INTERNSHIP";
}

export default function App() {
  const [email, setEmail] = useState("22f3001234@ds.study.iitm.ac.in");
  const [selectedRole, setSelectedRole] = useState<Role>("STUDENT");
  const [user, setUser] = useState<{
    email: string;
    role: Role;
    name: string;
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [googleCredential, setGoogleCredential] = useState<string | null>(null);
  const [googleVerifiedEmail, setGoogleVerifiedEmail] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("SIGN_IN");
  const INITIAL_STUDENT_DRAFT: StudentOnboardingDraft = {
    fullName: "",
    rollNumber: "",
    program: "BS_DATA_SCIENCE",
    email: "",
    password: "",
    personalEmail: "",
    mobileNumber: "",
    cgpa: "",
    activeBacklogs: 0,
    programLevel: "DIPLOMA",
    hasDiplomaDataScience: false,
    hasDiplomaProgramming: false,
    applyingTrack: "INTERNSHIP",
    targetDomain: "DATA_SCIENCE",
    gender: "",
    stateName: "",
    category: "GENERAL",
    degreeType: "STANDALONE",
    isWorkingProf: false,
    yearsExp: "",
    workDomain: "DATA_SCIENCE",
    presentCompany: "",
    workLocation: "",
    currentCtc: "",
  };
  const [onboardingStep, setOnboardingStep] =
    useState<StudentOnboardingStep>("AUTH");
  const [studentDraft, setStudentDraft] = useState<StudentOnboardingDraft>(
    INITIAL_STUDENT_DRAFT,
  );
  const resetStudentDraft = () => setStudentDraft({ ...INITIAL_STUDENT_DRAFT });
  const [eligibilityVerdict, setEligibilityVerdict] = useState<{
    eligible: boolean;
    message: string;
  } | null>(null);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [password, setPassword] = useState("");
  const [regFullName, setRegFullName] = useState("");
  const [regOrgOrDept, setRegOrgOrDept] = useState("");
  const INITIAL_RECRUITER_DRAFT: RecruiterOnboardingDetails = {
    mobileNumber: "",
    companyName: "",
    companyType: "PRODUCT",
    companySize: "251–1,000 employees",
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
    expectedHeadcount: "1–5 hires",
    compensationRange: "",
    policyAccepted: false,
  };
  const INITIAL_EXAMINER_DRAFT: ExaminerOnboardingDetails = {
    mobileNumber: "",
    category: "INDUSTRY_MENTOR",
    organization: "",
    designation: "",
    yearsExperience: "",
    linkedinUrl: "",
    portfolioOrScholarUrl: "",
    evaluationDomain: "BOTH",
    specializations: "",
    weeklyVivaCapacity: 5,
    preferredTimeWindow: "Weekday Evenings (6 PM – 9 PM IST)",
    cvDriveUrl: "",
    coiAccepted: false,
  };
  const [recruiterDraft, setRecruiterDraft] =
    useState<RecruiterOnboardingDetails>(INITIAL_RECRUITER_DRAFT);
  const [examinerDraft, setExaminerDraft] = useState<ExaminerOnboardingDetails>(
    INITIAL_EXAMINER_DRAFT,
  );
  const resetNonStudentDrafts = () => {
    setRegFullName("");
    setRegOrgOrDept("");
    setEmail("");
    setPassword("");
    setRecruiterDraft({ ...INITIAL_RECRUITER_DRAFT });
    setExaminerDraft({ ...INITIAL_EXAMINER_DRAFT });
  };
  // Admin Executive Command Center CRUD & Export States
  const [adminDirectoryRoleFilter, setAdminDirectoryRoleFilter] = useState<
    "ALL" | Role
  >("ALL");
  const [adminDirectorySearch, setAdminDirectorySearch] = useState("");
  const [adminNewFullName, setAdminNewFullName] = useState("");
  const [adminNewEmail, setAdminNewEmail] = useState("");
  const [adminNewPassword, setAdminNewPassword] = useState("");
  const [adminNewRole, setAdminNewRole] =
    useState<Exclude<Role, "ADMIN">>("STUDENT");
  const [adminNewOrgOrDept, setAdminNewOrgOrDept] = useState("");
  const [adminNewStatus, setAdminNewStatus] = useState<
    "APPROVED" | "PENDING" | "REJECTED"
  >("APPROVED");
  const [editingRegId, setEditingRegId] = useState<string | null>(null);
  const [editRegDraft, setEditRegDraft] = useState<{
    fullName: string;
    email: string;
    role: Exclude<Role, "ADMIN">;
    orgOrDept: string;
    status: RegistrationApprovalStatus;
  }>({
    fullName: "",
    email: "",
    role: "STUDENT",
    orgOrDept: "",
    status: "APPROVED",
  });
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editJobDraft, setEditJobDraft] = useState<{
    companyName: string;
    title: string;
    domain: QuizDomainOption;
    roleType: "INTERNSHIP" | "FULL_TIME";
    compensation: string;
    minCgpa: string;
  }>({
    companyName: "",
    title: "",
    domain: "DATA_SCIENCE",
    roleType: "INTERNSHIP",
    compensation: "",
    minCgpa: "7.0",
  });
  const [adminCommandAlert, setAdminCommandAlert] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);

  const handleAdminDownloadRosterCsv = (roleFilter: "ALL" | Role) => {
    const filtered =
      roleFilter === "ALL"
        ? registrations
        : registrations.filter((r) => r.role === roleFilter);

    const headers = [
      "Reg_ID",
      "Full_Name",
      "Email",
      "Role",
      "Department_Or_Organization",
      "Approval_Status",
      "Payment_Status",
      "Submitted_At",
      "Reviewed_By",
      "Extra_Profile_Metadata",
    ];

    const rows = filtered.map((r) => {
      let extraMeta = "";
      if (r.role === "EXAMINER" && r.examinerProfileDetails) {
        const ep = r.examinerProfileDetails;
        extraMeta = `${ep.organization} | ${ep.designation} | ${ep.yearsExperience} yrs | Domain: ${ep.evaluationDomain} | Mobile: ${ep.mobileNumber} | LinkedIn: ${ep.linkedinUrl}`;
      } else if (r.role === "RECRUITER" && r.recruiterProfileDetails) {
        const rp = r.recruiterProfileDetails;
        extraMeta = `${rp.companyName} | ${rp.designation} | HQ: ${rp.headquartersLocation} | Hiring: ${rp.hiringLocations} | Comp: ${rp.compensationRange} | Mobile: ${rp.mobileNumber} | Web: ${rp.companyWebsite}`;
      }
      return [
        r.id,
        r.fullName,
        r.email,
        r.role,
        r.orgOrDept,
        r.status,
        r.paymentStatus || "NOT_REQUIRED",
        r.submittedAt || "2026-01-15",
        r.reviewedBy || "placement.admin@iitm.ac.in",
        extraMeta,
      ];
    });

    const csvContent = buildCsvContent(headers, rows);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const label =
      roleFilter === "ALL"
        ? "all_platform_stakeholders"
        : roleFilter.toLowerCase() + "s";
    link.href = url;
    link.setAttribute(
      "download",
      `iitm_placement_${label}_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    appendAudit(
      user?.email || "placement.admin@iitm.ac.in",
      "ADMIN",
      "ADMIN_CSV_DATA_EXPORT",
      `Exported ${filtered.length} ${roleFilter} record(s) to CSV`,
      "SUCCESS",
    );
    setAdminCommandAlert({
      type: "OK",
      text: `Downloaded ${filtered.length} ${roleFilter === "ALL" ? "Master Roster" : roleFilter} record(s) as CSV.`,
    });
  };

  const handleDownloadFullTrainingReportCsv = () => {
    const studentMap = new Map<
      string,
      { roll: string; fullName: string; email: string; status: string }
    >();
    registrations
      .filter((r) => r.role === "STUDENT")
      .forEach((r) => {
        const roll = (r.student_roll || "").trim().toUpperCase();
        if (roll) {
          studentMap.set(roll, {
            roll,
            fullName: r.fullName,
            email: r.email,
            status: r.status,
          });
        }
      });

    Object.keys(trainingStagesByRoll).forEach((r) => {
      const roll = r.trim().toUpperCase();
      if (roll && !studentMap.has(roll)) {
        studentMap.set(roll, {
          roll,
          fullName: `IITM Student (${roll})`,
          email: `${roll.toLowerCase()}@ds.study.iitm.ac.in`,
          status: "APPROVED",
        });
      }
    });

    evaluations.forEach((ev) => {
      const roll = String(ev.studentRoll || "")
        .trim()
        .toUpperCase();
      if (roll && !studentMap.has(roll)) {
        studentMap.set(roll, {
          roll,
          fullName: `IITM Student (${roll})`,
          email: `${roll.toLowerCase()}@ds.study.iitm.ac.in`,
          status: "APPROVED",
        });
      }
    });

    const activeRoll = resolveActiveStudentRoll();
    const allStagesMap: Record<string, TrainingStageScore[]> = {
      ...trainingStagesByRoll,
      [activeRoll]: trainingStages,
    };

    const headers = [
      "Roll_No",
      "Full_Name",
      "IITM_Email",
      "Account_Status",
      "Level_1_Marks",
      "Level_1_Max",
      "Level_1_Status",
      "Level_1_Stages",
      "Level_2_Marks",
      "Level_2_Max",
      "Level_2_Status",
      "Level_2_Stages",
      "Level_3_Tech_Test",
      "Level_3_AI_Mock",
      "Level_3_Viva_SignOff",
      "IIC_Approved_Points",
      "IIC_Pending_Count",
      "IIC_Activities",
      "Quiz_Badges_Count",
      "Quiz_Badges",
      "Viva_Slot",
      "Assigned_Examiner",
      "Prog_Rating",
      "DS_Rating",
      "Comm_Rating",
      "Placement_Ready_Verdict",
      "Examiner_Remarks",
    ];

    const rows = Array.from(studentMap.values()).map((st) => {
      const stages = allStagesMap[st.roll] || createPendingTrainingStages();
      const l1 = stages.filter((s) => s.level === 1);
      const l2 = stages.filter((s) => s.level === 2);
      const l1Obt = l1.reduce((acc, s) => acc + s.obtainedMarks, 0);
      const l1Max = l1.reduce((acc, s) => acc + s.maxMarks, 0) || 120;
      const l2Obt = l2.reduce((acc, s) => acc + s.obtainedMarks, 0);
      const l2Max = l2.reduce((acc, s) => acc + s.maxMarks, 0) || 80;
      const l3s1 = stages.find((s) => s.id === "L3-S1");
      const l3s2 = stages.find((s) => s.id === "L3-S2");
      const l3s3 = stages.find((s) => s.id === "L3-S3");

      const subs = activitySubmissions.filter(
        (sub) =>
          String(sub.studentEmail || "")
            .split("@")[0]
            .trim()
            .toUpperCase() === st.roll,
      );
      const approvedSubs = subs.filter((s) => s.reviewStatus === "APPROVED");
      const pendingSubs = subs.filter(
        (s) => s.reviewStatus === "PENDING_COORDINATOR",
      );
      const approvedPts = approvedSubs.reduce((acc, s) => {
        const cat = ACTIVITY_CATALOG.find((c) => c.id === s.activityId);
        return acc + (cat?.points || 0);
      }, 0);

      const studentBadges = badges.filter((b) => {
        const bRoll = normalizeStudentRoll(b.studentRoll || b.studentEmail);
        return !bRoll || bRoll === st.roll;
      });

      const ev = evaluations.find(
        (e) =>
          String(e.studentRoll || "")
            .trim()
            .toUpperCase() === st.roll,
      );
      const slot = oneOnOneSlots.find(
        (sl) =>
          String(sl.studentEmail || "")
            .split("@")[0]
            .trim()
            .toUpperCase() === st.roll,
      );

      return [
        st.roll,
        st.fullName,
        st.email,
        st.status,
        l1Obt,
        l1Max,
        l1Obt >= Math.round(l1Max * 0.8) ? "PASSED" : "IN_PROGRESS",
        l1.map((s) => `${s.id}:${s.obtainedMarks}/${s.maxMarks}`).join(" | "),
        l2Obt,
        l2Max,
        l2Obt >= Math.round(l2Max * 0.6) ? "PASSED" : "IN_PROGRESS",
        l2.map((s) => `${s.id}:${s.obtainedMarks}/${s.maxMarks}`).join(" | "),
        l3s1
          ? `${l3s1.obtainedMarks}/${l3s1.maxMarks} (${l3s1.statusText})`
          : "0/25",
        l3s2 ? l3s2.statusText : "Pending",
        ev?.isPlacementReady ? "Yes" : l3s3?.statusText || "Pending",
        approvedPts,
        pendingSubs.length,
        subs
          .map((s) => {
            const cat = ACTIVITY_CATALOG.find((c) => c.id === s.activityId);
            return `${cat?.title || s.activityId} [${s.reviewStatus}]`;
          })
          .join(" | "),
        studentBadges.length,
        studentBadges.map((b) => `${b.skillName} (${b.scorePct}%)`).join(" | "),
        slot ? `${slot.date} ${slot.slotTime}` : "Not Scheduled",
        ev?.examinerEmail || slot?.instructor || "Unassigned",
        ev ? `${ev.programmingRating}/5` : "-",
        ev ? `${ev.dataScienceRating}/5` : "-",
        ev ? `${ev.communicationRating}/5` : "-",
        ev
          ? ev.isPlacementReady
            ? "PLACEMENT_READY"
            : "REMEDIAL_ASSIGNED"
          : "PENDING_VIVA",
        ev?.notes || "",
      ];
    });

    const csvContent = buildCsvContent(headers, rows);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `iitm_full_student_training_report_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    appendAudit(
      user?.email || "admin@iitm.ac.in",
      user?.role || "ADMIN",
      "FULL_TRAINING_REPORT_EXPORT",
      `Downloaded consolidated training & readiness CSV for ${rows.length} student(s)`,
      "SUCCESS",
    );
    setAdminCommandAlert({
      type: "OK",
      text: `Downloaded full training & readiness report for ${rows.length} student(s).`,
    });
    setCoordFeedback({
      type: "OK",
      text: `Downloaded full training & readiness CSV report for ${rows.length} student(s).`,
    });
  };

  const handleDownloadExaminerVivaReportCsv = () => {
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const resolveStudentNameByRoll = (roll: string, fallbackName?: string) => {
      if (fallbackName && fallbackName.trim()) return fallbackName.trim();
      const norm = roll.trim().toUpperCase();
      const matched = registrations.find(
        (r) =>
          r.role === "STUDENT" &&
          (r.student_roll || "").trim().toUpperCase() === norm,
      );
      return matched?.fullName || `Student (${norm})`;
    };

    const resolveExaminerNameByEmail = (
      exEmail?: string,
      fallbackName?: string,
    ) => {
      if (fallbackName && fallbackName.trim()) return fallbackName.trim();
      if (!exEmail) return "Unassigned";
      const matched = registrations.find(
        (r) =>
          r.role === "EXAMINER" &&
          r.email.toLowerCase() === exEmail.toLowerCase(),
      );
      return matched?.fullName || exEmail;
    };

    const summaryHeaders = [
      "Examiner_Name",
      "Examiner_Email",
      "Organization_And_Domain",
      "Account_Status",
      "Total_1on1_Vivas_Done",
      "Placement_Ready_Count",
      "Not_Ready_Count",
      "Exceptionally_Good_Count",
      "Published_Slots_Count",
    ];

    const examinerEmails = Array.from(
      new Set(
        [
          ...registrations
            .filter((r) => r.role === "EXAMINER")
            .map((r) => r.email),
          ...evaluations.map((ev) => ev.examinerEmail),
          ...oneOnOneSlots.map((sl) => sl.instructorEmail),
        ]
          .filter(Boolean)
          .map((email) => String(email).trim().toLowerCase()),
      ),
    );

    const examinerRegsList = examinerEmails.map((email) => {
      const reg = registrations.find(
        (r) => r.role === "EXAMINER" && r.email.trim().toLowerCase() === email,
      );

      return {
        fullName: reg?.fullName || email,
        email,
        orgOrDept: reg?.orgOrDept || "",
        status: reg?.status || "NOT_IN_REGISTRATION_CACHE",
      };
    });
    const summaryRows = examinerRegsList.map((ex) => {
      const myEvals = evaluations.filter(
        (ev) =>
          (ev.examinerEmail &&
            ev.examinerEmail.toLowerCase() === ex.email.toLowerCase()) ||
          false,
      );
      const mySlots = oneOnOneSlots.filter(
        (sl) =>
          sl.instructor.toLowerCase() === ex.fullName.toLowerCase() ||
          sl.instructor
            .toLowerCase()
            .includes(ex.email.split("@")[0].toLowerCase()),
      );
      return [
        ex.fullName,
        ex.email,
        ex.orgOrDept,
        ex.status,
        myEvals.length,
        myEvals.filter((e) => e.isPlacementReady).length,
        myEvals.filter((e) => !e.isPlacementReady).length,
        myEvals.filter((e) => e.performingExceptionallyGood).length,
        mySlots.length,
      ]
        .map(escapeCsv)
        .join(",");
    });

    const detailHeaders = [
      "Evaluation_ID",
      "Slot_ID",
      "Student_Name",
      "Student_Roll",
      "Examiner_Name",
      "Examiner_Email",
      "Verdict",
      "Exceptionally_Good",
      "Programming_Rating",
      "Data_Science_Rating",
      "Communication_Rating",
      "Skillsets",
      "Remedial_Tasks",
      "Remarks",
      "Evaluated_At",
    ];

    const detailRows = evaluations.map((ev) => {
      const roll = String(ev.studentRoll || "")
        .trim()
        .toUpperCase();

      const relatedSlot = oneOnOneSlots.find((sl) => sl.id === ev.slotId);

      return [
        ev.id,
        ev.slotId || "",
        resolveStudentNameByRoll(roll, relatedSlot?.studentName),
        roll,
        resolveExaminerNameByEmail(ev.examinerEmail, relatedSlot?.instructor),
        ev.examinerEmail || "",
        ev.isPlacementReady ? "PLACEMENT_READY" : "NOT_READY",
        ev.performingExceptionallyGood ? "YES" : "NO",
        `${ev.programmingRating}/5`,
        `${ev.dataScienceRating}/5`,
        `${ev.communicationRating}/5`,
        (ev.skillsets || []).join(" | "),
        (ev.remedialTasks || []).join(" | "),
        ev.notes || "",
        ev.evaluatedAt || "",
      ]
        .map(escapeCsv)
        .join(",");
    });
    const sections = [
      "=== SECTION 1: EXAMINER 1-ON-1 WORKLOAD & OUTCOME SUMMARY ===",
      summaryHeaders.join(","),
      ...summaryRows,
      "",
      "=== SECTION 2: DETAILED 1-ON-1 VIVA EVALUATION RECORDS ===",
      detailHeaders.join(","),
      ...detailRows,
    ];

    const csvContent = "\uFEFF" + sections.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `iitm_examiner_1on1_viva_report_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setAdminCommandAlert({
      type: "OK",
      text: `Downloaded Examiner 1-on-1 Viva Report (${examinerRegsList.length} examiners, ${evaluations.length} evaluations).`,
    });
  };

  const handleDownloadRecruiterDrivesReportCsv = () => {
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const recHeaders = [
      "Recruiter_Reg_ID",
      "Recruiter_Name",
      "Corporate_Email",
      "Account_Status",
      "Company_Name",
      "Company_Type",
      "Headquarters",
      "Hiring_Locations",
      "Compensation_Range",
      "Drives_Posted_Count",
      "Total_Applicants_Received",
      "Offers_Rolled_Count",
    ];

    const recruiterRegsList = registrations.filter(
      (r) => r.role === "RECRUITER",
    );
    const recRows = recruiterRegsList.map((rec) => {
      const rp = rec.recruiterProfileDetails;
      const coName = (
        rp?.companyName ||
        rec.orgOrDept.split("•")[0] ||
        ""
      ).trim();
      const myDrives = jobs.filter(
        (j) =>
          (j.postedByEmail &&
            j.postedByEmail.toLowerCase() === rec.email.toLowerCase()) ||
          (coName &&
            j.companyName.toLowerCase().includes(coName.toLowerCase())),
      );
      const myDriveIds = new Set(myDrives.map((d) => d.id));
      const myApps = applications.filter((a) => myDriveIds.has(a.jobId));
      const myOffers = offers.filter(
        (o) =>
          coName && o.companyName.toLowerCase().includes(coName.toLowerCase()),
      );
      return [
        rec.id,
        rec.fullName,
        rec.email,
        rec.status,
        coName,
        rp?.companyType || "—",
        rp?.headquartersLocation || "—",
        rp?.hiringLocations || "—",
        rp?.compensationRange || "—",
        myDrives.length,
        myApps.length,
        myOffers.length,
      ]
        .map(escapeCsv)
        .join(",");
    });

    const driveHeaders = [
      "Drive_Code",
      "Company_Name",
      "Role_Title",
      "Domain",
      "Track",
      "Compensation",
      "Min_CGPA",
      "Applicants_Count",
      "Shortlisted_Count",
    ];

    const driveRows = jobs.map((j) => {
      const driveApps = applications.filter((a) => a.jobId === j.id);
      return [
        j.id,
        j.companyName,
        j.title,
        j.domain,
        j.roleType,
        j.compensation,
        j.minCgpa,
        driveApps.length,
        driveApps.filter(
          (a) => a.status === "SHORTLISTED" || a.status === "OFFERED",
        ).length,
      ]
        .map(escapeCsv)
        .join(",");
    });

    const sections = [
      "=== SECTION 1: RECRUITER ORGANIZATIONS & HIRING ACTIVITY ===",
      recHeaders.join(","),
      ...recRows,
      "",
      "=== SECTION 2: PUBLISHED PLACEMENT DRIVES & APPLICANT FUNNEL ===",
      driveHeaders.join(","),
      ...driveRows,
    ];

    const csvContent = "\uFEFF" + sections.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `iitm_recruiter_and_drives_report_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setAdminCommandAlert({
      type: "OK",
      text: `Downloaded Recruiter & Drives Report (${recruiterRegsList.length} recruiters, ${jobs.length} drives).`,
    });
  };

  const handleDownloadMasterAllDataCsv = () => {
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const resolveStudentName = (roll: string, fallback?: string) => {
      if (fallback && fallback.trim()) return fallback.trim();
      const norm = roll.trim().toUpperCase();
      const m = registrations.find(
        (r) =>
          r.role === "STUDENT" &&
          (r.student_roll || "").trim().toUpperCase() === norm,
      );
      return m?.fullName || `Student (${norm})`;
    };

    const activeRoll = resolveActiveStudentRoll();
    const allStagesMap: Record<string, TrainingStageScore[]> = {
      ...trainingStagesByRoll,
      [activeRoll]: trainingStages,
    };

    const lines: string[] = [];

    lines.push(
      "=== PART 1: ALL PLATFORM STAKEHOLDERS (STUDENTS, EXAMINERS, RECRUITERS, COORDINATORS) ===",
    );
    lines.push(
      [
        "Reg_ID",
        "Full_Name",
        "Email",
        "Role",
        "Org_Or_Track",
        "Status",
        "Submitted_At",
      ].join(","),
    );
    registrations.forEach((r) => {
      lines.push(
        [
          r.id,
          r.fullName,
          r.email,
          r.role,
          r.orgOrDept,
          r.status,
          r.submittedAt,
        ]
          .map(escapeCsv)
          .join(","),
      );
    });
    lines.push("");

    lines.push(
      "=== PART 2: STUDENT TRAINING & READINESS (L1-L3, IIC POINTS, VIVA VERDICT) ===",
    );
    lines.push(
      [
        "Roll_No",
        "Student_Name",
        "Email",
        "L1_Score",
        "L2_Score",
        "L3_Tech",
        "L3_Mock",
        "IIC_Approved_Pts",
        "Viva_Status",
      ].join(","),
    );
    registrations
      .filter((r) => r.role === "STUDENT")
      .forEach((st) => {
        const roll = (st.student_roll || "").trim().toUpperCase();
        const stages = allStagesMap[roll] || [];
        const l1Obt = stages
          .filter((s) => s.level === 1)
          .reduce((a, s) => a + s.obtainedMarks, 0);
        const l2Obt = stages
          .filter((s) => s.level === 2)
          .reduce((a, s) => a + s.obtainedMarks, 0);
        const l3s1 = stages.find((s) => s.id === "L3-S1");
        const l3s2 = stages.find((s) => s.id === "L3-S2");
        const ev = evaluations.find(
          (e) =>
            String(e.studentRoll || "")
              .trim()
              .toUpperCase() === roll,
        );
        const approvedPts = activitySubmissions
          .filter(
            (sub) =>
              String(sub.studentEmail || "")
                .split("@")[0]
                .trim()
                .toUpperCase() === roll && sub.reviewStatus === "APPROVED",
          )
          .reduce(
            (acc, sub) =>
              acc +
              (ACTIVITY_CATALOG.find((c) => c.id === sub.activityId)?.points ||
                0),
            0,
          );
        lines.push(
          [
            roll,
            st.fullName,
            st.email,
            `${l1Obt}/120`,
            `${l2Obt}/80`,
            l3s1 ? `${l3s1.obtainedMarks}/${l3s1.maxMarks}` : "0/25",
            l3s2?.statusText || "Pending",
            approvedPts,
            ev
              ? ev.isPlacementReady
                ? "PLACEMENT_READY"
                : "NOT_READY"
              : "PENDING_VIVA",
          ]
            .map(escapeCsv)
            .join(","),
        );
      });
    lines.push("");

    lines.push("=== PART 3A: EXAMINER 1-ON-1 VIVA SUMMARY (PER EXAMINER) ===");
    lines.push(
      [
        "Examiner_Name",
        "Examiner_Email",
        "Total_Vivas_Done",
        "Placement_Ready",
        "Not_Ready",
        "Exceptionally_Good",
      ].join(","),
    );
    registrations
      .filter((r) => r.role === "EXAMINER")
      .forEach((ex) => {
        const myEvals = evaluations.filter(
          (ev) =>
            (ev.examinerEmail &&
              ev.examinerEmail.toLowerCase() === ex.email.toLowerCase()) ||
            false,
        );
        lines.push(
          [
            ex.fullName,
            ex.email,
            myEvals.length,
            myEvals.filter((e) => e.isPlacementReady).length,
            myEvals.filter((e) => !e.isPlacementReady).length,
            myEvals.filter((e) => e.performingExceptionallyGood).length,
          ]
            .map(escapeCsv)
            .join(","),
        );
      });
    lines.push("");

    lines.push("=== PART 3B: EXAMINER 1-ON-1 VIVA DETAILED LOG ===");
    lines.push(
      [
        "Student_Name",
        "Student_Roll",
        "Examiner_Email",
        "Verdict",
        "Prog_Rating",
        "DS_Rating",
        "Comm_Rating",
        "Skillsets",
        "Remarks",
        "Evaluated_At",
      ].join(","),
    );
    evaluations.forEach((ev) => {
      const roll = String(ev.studentRoll || "")
        .trim()
        .toUpperCase();
      lines.push(
        [
          resolveStudentName(roll),
          roll,
          ev.examinerEmail || "",
          ev.isPlacementReady ? "PLACEMENT_READY" : "NOT_READY",
          `${ev.programmingRating}/5`,
          `${ev.dataScienceRating}/5`,
          `${ev.communicationRating}/5`,
          (ev.skillsets || []).join(" | "),
          ev.notes || "",
          ev.evaluatedAt || "",
        ]
          .map(escapeCsv)
          .join(","),
      );
    });
    lines.push("");

    lines.push("=== PART 4: RECRUITER DRIVES, APPLICATIONS & OFFERS ===");
    lines.push(
      [
        "Drive_Code",
        "Company",
        "Role_Title",
        "Domain",
        "Track",
        "Compensation",
        "Applicants",
        "Offers_Rolled",
      ].join(","),
    );
    jobs.forEach((j) => {
      const driveApps = applications.filter((a) => a.jobId === j.id);
      const driveOffers = offers.filter(
        (o) => o.companyName.toLowerCase() === j.companyName.toLowerCase(),
      );
      lines.push(
        [
          j.id,
          j.companyName,
          j.domain,
          j.roleType,
          j.compensation,
          driveApps.length,
          driveOffers.length,
        ]
          .map(escapeCsv)
          .join(","),
      );
    });

    const csvContent = "\uFEFF" + lines.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `iitm_COMPLETE_MASTER_PLATFORM_DATA_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setAdminCommandAlert({
      type: "OK",
      text: "Downloaded Complete Platform Master Data (.csv) covering Students, Training, Examiner 1-on-1s, and Recruiter Drives.",
    });
  };

  const isPersistedUuid = (val: string) =>
    val.includes("-") && val.length >= 32;

  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !adminNewFullName.trim() ||
      !adminNewEmail.trim() ||
      !adminNewPassword ||
      adminNewPassword.length < 12 ||
      (adminNewRole !== "STUDENT" && !adminNewOrgOrDept.trim())
    ) {
      setAdminCommandAlert({
        type: "ERR",
        text: "Full Name, Email, and Department/Organization are required to create a stakeholder record.",
      });
      return;
    }
    const cleanName = adminNewFullName.trim();
    const cleanEmail = adminNewEmail.trim().toLowerCase();
    const cleanOrg = adminNewOrgOrDept.trim();
    let finalId = `REG-${Math.floor(200 + Math.random() * 800)}`;

    if (authToken) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/admin/users`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            email: cleanEmail,
            full_name: cleanName,
            role: toBackendRole(adminNewRole),
            organization_or_dept: cleanOrg || null,
            approval_status: adminNewStatus,
            password: adminNewPassword,
          }),
        });
        if (!res.ok) {
          const err = await res
            .json()
            .catch(() => ({ detail: "Failed to persist stakeholder record." }));
          setAdminCommandAlert({
            type: "ERR",
            text: err.detail || "PostgreSQL create failed.",
          });
          return;
        }
        const saved = await res.json();
        if (saved?.user_id) {
          finalId = saved.user_id;
        }
      } catch {
        // Fallback to local state if backend unreachable
      }
    }

    const created: RegistrationRequestRecord = {
      id: finalId,
      fullName: cleanName,
      email: cleanEmail,
      role: adminNewRole,
      orgOrDept: cleanOrg,
      status: adminNewStatus,
      paymentStatus: adminNewRole === "STUDENT" ? "PAID" : "NOT_REQUIRED",
      submittedAt: new Date().toLocaleTimeString("en-IN", { hour12: false }),
      reviewedBy: user?.email || "placement.admin@iitm.ac.in",
    };
    setRegistrations((prev) => [created, ...prev]);
    appendAudit(
      user?.email || "placement.admin@iitm.ac.in",
      "ADMIN",
      "ADMIN_USER_CREATED",
      `${finalId} • ${created.fullName} (${created.role}) • Status: ${created.status}`,
      "SUCCESS",
    );
    setAdminNewFullName("");
    setAdminNewEmail("");
    setAdminNewPassword("");
    setAdminNewOrgOrDept("");
    setAdminCommandAlert({
      type: "OK",
      text: `Created ${created.role} account ${created.fullName} (${finalId}).`,
    });
  };

  const handleAdminStartEditUser = (reg: RegistrationRequestRecord) => {
    setEditingRegId(reg.id);
    setEditRegDraft({
      fullName: reg.fullName,
      email: reg.email,
      role: reg.role,
      orgOrDept: reg.orgOrDept,
      status: reg.status,
    });
  };

  const handleAdminSaveEditUser = async (regId: string) => {
    if (!editRegDraft.fullName.trim() || !editRegDraft.email.trim()) {
      setAdminCommandAlert({
        type: "ERR",
        text: "Name and Email cannot be empty.",
      });
      return;
    }
    const cleanName = editRegDraft.fullName.trim();
    const cleanEmail = editRegDraft.email.trim().toLowerCase();
    const cleanOrg = editRegDraft.orgOrDept.trim();

    if (authToken && isPersistedUuid(regId)) {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/admin/users/${encodeURIComponent(regId)}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              full_name: cleanName,
              email: cleanEmail,
              role: toBackendRole(editRegDraft.role),
              organization_or_dept: cleanOrg,
              approval_status: editRegDraft.status,
            }),
          },
        );
        if (!res.ok) {
          const err = await res
            .json()
            .catch(() => ({ detail: "Failed to update stakeholder record." }));
          setAdminCommandAlert({
            type: "ERR",
            text: err.detail || "PostgreSQL update failed.",
          });
          return;
        }
      } catch {
        // Fallback to local state if backend unreachable
      }
    }

    setRegistrations((prev) =>
      prev.map((r) =>
        r.id === regId
          ? {
              ...r,
              fullName: cleanName,
              email: cleanEmail,
              role: editRegDraft.role,
              orgOrDept: cleanOrg,
              status: editRegDraft.status,
              reviewedBy: user?.email || "placement.admin@iitm.ac.in",
            }
          : r,
      ),
    );
    appendAudit(
      user?.email || "placement.admin@iitm.ac.in",
      "ADMIN",
      "ADMIN_USER_UPDATED",
      `${regId} -> ${cleanName} (${editRegDraft.role} • ${editRegDraft.status})`,
      "SUCCESS",
    );
    setEditingRegId(null);
    setAdminCommandAlert({
      type: "OK",
      text: `Updated stakeholder record ${regId}.`,
    });
  };

  const handleAdminDeleteUser = async (reg: RegistrationRequestRecord) => {
    if (authToken && isPersistedUuid(reg.id)) {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/admin/users/${encodeURIComponent(reg.id)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${authToken}` },
          },
        );
        if (!res.ok) {
          const err = await res
            .json()
            .catch(() => ({ detail: "Failed to delete stakeholder record." }));
          setAdminCommandAlert({
            type: "ERR",
            text: err.detail || "PostgreSQL delete failed.",
          });
          return;
        }
      } catch {
        // Fallback to local state if backend unreachable
      }
    }

    setRegistrations((prev) => prev.filter((r) => r.id !== reg.id));
    appendAudit(
      user?.email || "placement.admin@iitm.ac.in",
      "ADMIN",
      "ADMIN_USER_DELETED",
      `Deleted ${reg.id} • ${reg.fullName} (${reg.role})`,
      "SUCCESS",
    );
    setAdminCommandAlert({
      type: "OK",
      text: `Deleted ${reg.role} record ${reg.fullName} (${reg.id}).`,
    });
  };

  const handleAdminStartEditJob = (job: JobDriveItem) => {
    setEditingJobId(job.id);
    setEditJobDraft({
      companyName: job.companyName,
      title: job.title,
      domain: job.domain,
      roleType: job.roleType,
      compensation: job.compensation,
      minCgpa: String(job.minCgpa),
    });
  };

  const handleAdminSaveEditJob = async (jobId: string) => {
    const cleanCompany = editJobDraft.companyName.trim();
    const cleanTitle = editJobDraft.title.trim();
    const cleanComp = editJobDraft.compensation.trim();
    const parsedCgpa = parseFloat(editJobDraft.minCgpa);

    if (authToken && isPersistedUuid(jobId)) {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/recruitment/jobs/${encodeURIComponent(jobId)}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              company_name: cleanCompany || undefined,
              title: cleanTitle || undefined,
              domain: editJobDraft.domain,
              role_type: editJobDraft.roleType,
              compensation_label: cleanComp || undefined,
              min_cgpa: Number.isFinite(parsedCgpa) ? parsedCgpa : undefined,
            }),
          },
        );
        if (!res.ok) {
          const err = await res
            .json()
            .catch(() => ({ detail: "Failed to update job drive." }));
          setAdminCommandAlert({
            type: "ERR",
            text: err.detail || "PostgreSQL drive update failed.",
          });
          return;
        }
      } catch {
        // Fallback to local state if backend unreachable
      }
    }

    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              companyName: cleanCompany || j.companyName,
              title: cleanTitle || j.title,
              domain: editJobDraft.domain,
              roleType: editJobDraft.roleType,
              compensation: cleanComp || j.compensation,
              minCgpa: Number.isFinite(parsedCgpa) ? parsedCgpa : j.minCgpa,
            }
          : j,
      ),
    );
    appendAudit(
      user?.email || "placement.admin@iitm.ac.in",
      "ADMIN",
      "ADMIN_DRIVE_UPDATED",
      `Updated drive ${jobId} (${cleanCompany} — ${cleanTitle})`,
      "SUCCESS",
    );
    setEditingJobId(null);
    setAdminCommandAlert({ type: "OK", text: `Updated job drive ${jobId}.` });
  };

  const handleAdminDeleteJob = async (job: JobDriveItem) => {
    if (authToken && isPersistedUuid(job.id)) {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/recruitment/jobs/${encodeURIComponent(job.id)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${authToken}` },
          },
        );
        if (!res.ok) {
          const err = await res
            .json()
            .catch(() => ({ detail: "Failed to delete job drive." }));
          setAdminCommandAlert({
            type: "ERR",
            text: err.detail || "PostgreSQL drive delete failed.",
          });
          return;
        }
      } catch {
        // Fallback to local state if backend unreachable
      }
    }

    setJobs((prev) => prev.filter((j) => j.id !== job.id));
    appendAudit(
      user?.email || "placement.admin@iitm.ac.in",
      "ADMIN",
      "ADMIN_DRIVE_DELETED",
      `Deleted drive ${job.jobCode} (${job.companyName} — ${job.title})`,
      "SUCCESS",
    );
    setAdminCommandAlert({
      type: "OK",
      text: `Removed job drive ${job.jobCode} (${job.companyName}).`,
    });
  };

  const [registrations, setRegistrations] = useState<
    RegistrationRequestRecord[]
  >([
    {
      id: "REG-102",
      fullName: "Shyam (Viva Examiner)",
      email: "shyam@ds.iitm.ac.in",
      role: "EXAMINER",
      orgOrDept: "Technical Viva & Assessment Panel",
      status: "APPROVED",
      submittedAt: "2026-11-11 11:00 IST",
      reviewedBy: "placement.admin@iitm.ac.in",
    },
    {
      id: "REG-103",
      fullName: "Ricoh India HR",
      email: "lalit@iit.in",
      role: "RECRUITER",
      orgOrDept: "Ricoh India • Talent Acquisition",
      status: "APPROVED",
      submittedAt: "2026-11-11 14:20 IST",
      reviewedBy: "placement.admin@iitm.ac.in",
    },
    {
      id: "REG-103B",
      fullName: "Lalit (Swiggy Talent Partner)",
      email: "lalit@iit.in",
      role: "RECRUITER",
      orgOrDept: "Swiggy • Campus & Lateral Hiring",
      status: "APPROVED",
      submittedAt: "2026-11-11 15:10 IST",
      reviewedBy: "placement.admin@iitm.ac.in",
    },
    {
      id: "REG-106",
      fullName: "Dr. Meera Nair (Placement Coordinator)",
      email: "coordinator@study.iitm.ac.in",
      role: "PLACEMENT_COORDINATOR",
      orgOrDept: "IITM BS Career Readiness & Training Cell",
      status: "APPROVED",
      submittedAt: "2026-11-11 16:00 IST",
      reviewedBy: "placement.admin@iitm.ac.in",
    },
    {
      id: "REG-105",
      fullName: "Rohan Deshmukh",
      email: "23f1004512@ds.study.iitm.ac.in",
      role: "STUDENT",
      orgOrDept: "BS Data Science • Roll 23F1004512",
      status: "PENDING",
      submittedAt: "2026-11-18 10:05 IST",
    },
  ]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("DASHBOARD");
  const [editingRecruiterProfile, setEditingRecruiterProfile] = useState(false);
  const [recruiterEditDraft, setRecruiterEditDraft] =
    useState<RecruiterOnboardingDetails | null>(null);

  // Increment 1: Complete Student Registration Dossier
  const [fullName, setFullName] = useState("");
  const [cgpaInput, setCgpaInput] = useState("");
  const [programLevel, setProgramLevel] = useState<ProgramLevelOption>("BSC");
  const [studentProgram, setStudentProgram] =
    useState<ProgramTypeOption>("BS_DATA_SCIENCE");
  const [activeBacklogs, setActiveBacklogs] = useState<number>(0);
  const [isPlaced, setIsPlaced] = useState<boolean>(false);
  const [gender, setGender] = useState("Male");
  const [mobileNumber, setMobileNumber] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [stateName, setStateName] = useState("Maharashtra");
  const [category, setCategory] = useState<CategoryOption>("GENERAL");
  const [degreeType, setDegreeType] = useState<DegreeTypeOption>("STANDALONE");
  const [studentTargetDomain, setStudentTargetDomain] =
    useState<QuizDomainOption>("DATA_SCIENCE");
  const [studentApplyingTrack, setStudentApplyingTrack] =
    useState<StudentTrackOption>("INTERNSHIP");
  const [trainingStages, setTrainingStages] = useState<TrainingStageScore[]>(
    createPendingTrainingStages(),
  );
  const [trainingStagesByRoll, setTrainingStagesByRoll] = useState<
    Record<string, TrainingStageScore[]>
  >({});
  const [activitySubmissions, setActivitySubmissions] = useState<
    ActivitySubmission[]
  >([]);
  const [selectedActivityToLog, setSelectedActivityToLog] =
    useState<string>("T22-KAG-1");
  const [activityProofUrl, setActivityProofUrl] = useState<string>("");
  const [activityEvidenceLabel, setActivityEvidenceLabel] =
    useState<string>("");
  const [activityCompletedDate, setActivityCompletedDate] =
    useState<string>("2026-11-15");
  const [activityAlert, setActivityAlert] = useState<string | null>(null);
  const [coordTargetRoll, setCoordTargetRoll] = useState<string | null>(null);
  const [coordFeedback, setCoordFeedback] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);
  const coordCsvInputRef = useRef<HTMLInputElement | null>(null);
  const [isWorkingProf, setIsWorkingProf] = useState<boolean>(false);
  const [yearsExp, setYearsExp] = useState("2.0");
  const [workDomain, setWorkDomain] =
    useState<WorkDomainOption>("DATA_SCIENCE");
  const [presentCompany, setPresentCompany] = useState("");
  const [workLocation, setWorkLocation] = useState("");
  const [currentCtc, setCurrentCtc] = useState("");
  const [regAlert, setRegAlert] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);

  // Increment 1: Developer Handles & BS Marksheet
  const [linkedinId, setLinkedinId] = useState("aarav-sharma-iitm");
  const [githubUsername, setGithubUsername] = useState("aarav-ds-iitm");
  const [kaggleUsername, setKaggleUsername] = useState("aaravml");
  const [handlesSavedBanner, setHandlesSavedBanner] = useState<string | null>(
    null,
  );

  const [marksheet, setMarksheet] = useState<MarksheetRecord | null>(null);
  const [marksheetDriveUrl, setMarksheetDriveUrl] = useState<string>("");
  const [marksheetAlert, setMarksheetAlert] = useState<string | null>(null);

  // Increment 1: Resume Vault (3 Google Drive Resume Links — isolated per student roll)
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [newResumeTitle, setNewResumeTitle] = useState("");
  const [newResumeDriveUrl, setNewResumeDriveUrl] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [vaultAlert, setVaultAlert] = useState<string | null>(null);
  const [previewSubmission, setPreviewSubmission] =
    useState<ActivitySubmission | null>(null);
  const [driveDocPreview, setDriveDocPreview] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);

  // Increment 2: Question Bank Database + Random 15-Question Quiz Engine
  const [questionBank, setQuestionBank] = useState<BankQuestionItem[]>(
    buildInitialQuestionBank,
  );
  const [tracks, setTracks] = useState<TrainingTrack[]>(INITIAL_TRACKS);
  const [activeTrackId, setActiveTrackId] = useState<string>(
    INITIAL_TRACKS[0].id,
  );
  const [drawnQuestions, setDrawnQuestions] = useState<BankQuestionItem[]>([]);
  const [isQuizActive, setIsQuizActive] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(QUIZ_DURATION_SECONDS);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizBanner, setQuizBanner] = useState<{
    type: "PASS" | "FAIL" | "BLOCKED";
    text: string;
  } | null>(null);
  const [badges, setBadges] = useState<SkillBadgeItem[]>([]);

  // Question Bank Builder State
  const [qbDomain, setQbDomain] = useState<QuizDomainOption>("DATA_SCIENCE");
  const [qbTrack, setQbTrack] = useState<QuizTrackOption>("INTERNSHIP");
  const [qbPrompt, setQbPrompt] = useState("");
  const [qbOpt0, setQbOpt0] = useState("");
  const [qbOpt1, setQbOpt1] = useState("");
  const [qbOpt2, setQbOpt2] = useState("");
  const [qbOpt3, setQbOpt3] = useState("");
  const [qbCorrectIdx, setQbCorrectIdx] = useState<number>(0);

  const [bulkQDomain, setBulkQDomain] =
    useState<QuizDomainOption>("DATA_SCIENCE");
  const [bulkQTrack, setBulkQTrack] = useState<QuizTrackOption>("INTERNSHIP");
  const [bulkQMode, setBulkQMode] = useState<"APPEND" | "REPLACE">("APPEND");
  const [bulkSheetUrl, setBulkSheetUrl] = useState<string>("");
  const [bulkQStatus, setBulkQStatus] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);
  const [bulkImporting, setBulkImporting] = useState<boolean>(false);

  const parseQuestionRows = (
    rows: string[][],
    defaultDomain: QuizDomainOption,
    defaultTrack: QuizTrackOption,
  ) => {
    const parsed: typeof questionBank = [];
    const errors: string[] = [];
    if (!rows.length) return { parsed, errors: ["Spreadsheet is empty."] };

    const firstRowLower = rows[0].map((c) =>
      String(c || "")
        .trim()
        .toLowerCase(),
    );
    const hasHeader =
      firstRowLower.some(
        (c) => c.includes("question") || c.includes("prompt"),
      ) &&
      firstRowLower.some(
        (c) =>
          c.includes("option") || c.includes("answer") || c.includes("correct"),
      );

    const colIdx = {
      prompt: -1,
      optA: -1,
      optB: -1,
      optC: -1,
      optD: -1,
      correct: -1,
      domain: -1,
      track: -1,
    };

    if (hasHeader) {
      firstRowLower.forEach((h, idx) => {
        if (
          colIdx.prompt === -1 &&
          (h.includes("question") || h.includes("prompt"))
        )
          colIdx.prompt = idx;
        else if (
          colIdx.optA === -1 &&
          (h === "a" ||
            h.includes("option a") ||
            h.includes("option_a") ||
            h.includes("opt1") ||
            h.includes("option 1"))
        )
          colIdx.optA = idx;
        else if (
          colIdx.optB === -1 &&
          (h === "b" ||
            h.includes("option b") ||
            h.includes("option_b") ||
            h.includes("opt2") ||
            h.includes("option 2"))
        )
          colIdx.optB = idx;
        else if (
          colIdx.optC === -1 &&
          (h === "c" ||
            h.includes("option c") ||
            h.includes("option_c") ||
            h.includes("opt3") ||
            h.includes("option 3"))
        )
          colIdx.optC = idx;
        else if (
          colIdx.optD === -1 &&
          (h === "d" ||
            h.includes("option d") ||
            h.includes("option_d") ||
            h.includes("opt4") ||
            h.includes("option 4"))
        )
          colIdx.optD = idx;
        else if (
          colIdx.correct === -1 &&
          (h.includes("correct") || h.includes("answer") || h === "ans")
        )
          colIdx.correct = idx;
        else if (colIdx.domain === -1 && h.includes("domain"))
          colIdx.domain = idx;
        else if (colIdx.track === -1 && h.includes("track")) colIdx.track = idx;
      });
    }

    const dataRows = hasHeader ? rows.slice(1) : rows;
    dataRows.forEach((rawRow, rIdx) => {
      const cells = rawRow.map((c) => String(c ?? "").trim());
      if (cells.every((c) => !c)) return;

      const pIdx = colIdx.prompt >= 0 ? colIdx.prompt : 0;
      const aIdx = colIdx.optA >= 0 ? colIdx.optA : 1;
      const bIdx = colIdx.optB >= 0 ? colIdx.optB : 2;
      const cIdx = colIdx.optC >= 0 ? colIdx.optC : 3;
      const dIdx = colIdx.optD >= 0 ? colIdx.optD : 4;
      const ansIdx = colIdx.correct >= 0 ? colIdx.correct : 5;

      const prompt = cells[pIdx] || "";
      const opts: [string, string, string, string] = [
        cells[aIdx] || "",
        cells[bIdx] || "",
        cells[cIdx] || "",
        cells[dIdx] || "",
      ];
      const rawAns = (cells[ansIdx] || "").trim();

      if (!prompt || opts.some((o) => !o) || !rawAns) {
        errors.push(
          `Row ${rIdx + (hasHeader ? 2 : 1)}: Missing question, one of the 4 options, or correct answer.`,
        );
        return;
      }

      let correctIndex = -1;
      const ansUpper = rawAns.toUpperCase();
      if (ansUpper === "A" || ansUpper === "OPTION A" || ansUpper === "1")
        correctIndex = 0;
      else if (ansUpper === "B" || ansUpper === "OPTION B" || ansUpper === "2")
        correctIndex = 1;
      else if (ansUpper === "C" || ansUpper === "OPTION C" || ansUpper === "3")
        correctIndex = 2;
      else if (ansUpper === "D" || ansUpper === "OPTION D" || ansUpper === "4")
        correctIndex = 3;
      else {
        const matchedOptIdx = opts.findIndex(
          (o) => o.toLowerCase() === rawAns.toLowerCase(),
        );
        if (matchedOptIdx >= 0) correctIndex = matchedOptIdx;
      }

      if (correctIndex < 0 || correctIndex > 3) {
        errors.push(
          `Row ${rIdx + (hasHeader ? 2 : 1)}: Invalid correct answer "${rawAns}" (use A/B/C/D, 1-4, or exact option text).`,
        );
        return;
      }

      let rowDomain: QuizDomainOption = defaultDomain;
      if (colIdx.domain >= 0 && cells[colIdx.domain]) {
        const dVal = cells[colIdx.domain].toUpperCase();
        if (dVal.includes("SOFTWARE") || dVal === "SD" || dVal === "SDE")
          rowDomain = "SOFTWARE_DEVELOPMENT";
        else if (dVal.includes("DATA") || dVal === "DS")
          rowDomain = "DATA_SCIENCE";
      }

      let rowTrack: QuizTrackOption = defaultTrack;
      if (colIdx.track >= 0 && cells[colIdx.track]) {
        const tVal = cells[colIdx.track].toUpperCase();
        if (
          tVal.includes("FULL") ||
          tVal.includes("SOFTWARE") ||
          tVal === "FT" ||
          tVal === "FTE" ||
          tVal === "PLACEMENT" ||
          tVal === "SDE"
        ) {
          rowTrack = "SOFTWARE_DEVELOPMENT";
        } else if (tVal.includes("INTERN")) {
          rowTrack = "INTERNSHIP";
        }
      }

      parsed.push({
        id: `QB-IMP-${Date.now()}-${rIdx}-${Math.random().toString(36).slice(2, 6)}`,
        domain: rowDomain,
        track: rowTrack,
        prompt,
        options: opts,
        correctIndex,
      });
    });

    return { parsed, errors };
  };

  const applyImportedQuestions = (
    parsed: typeof questionBank,
    errors: string[],
    sourceLabel: string,
  ) => {
    if (!parsed.length) {
      setBulkQStatus({
        type: "ERR",
        text:
          errors[0] ||
          "No valid questions found. Verify columns: Question, Option A, Option B, Option C, Option D, Correct Answer.",
      });
      return;
    }
    setQuestionBank((prev) => {
      if (bulkQMode === "REPLACE") {
        const affectedCombos = new Set(
          parsed.map((q) => `${q.domain}::${q.track}`),
        );
        const kept = prev.filter(
          (q) => !affectedCombos.has(`${q.domain}::${q.track}`),
        );
        return [...kept, ...parsed];
      }
      return [...prev, ...parsed];
    });
    const bankName = `${bulkQDomain === "DATA_SCIENCE" ? "Data Science" : "Software Development"} — ${
      bulkQTrack === "INTERNSHIP" ? "Internship" : "Full-Time Placement"
    }`;
    setBulkQStatus({
      type: "OK",
      text: `${bulkQMode === "REPLACE" ? "Replaced" : "Imported"} ${parsed.length} question(s) into ${bankName} from ${sourceLabel}${
        errors.length ? ` (${errors.length} row(s) skipped)` : ""
      }.`,
    });
    appendAudit(
      user?.email || "coordinator@study.iitm.ac.in",
      user?.role || "PLACEMENT_COORDINATOR",
      "QUIZ_BANK_BULK_IMPORT",
      `${parsed.length} Qs loaded (${bulkQMode}) from ${sourceLabel}`,
      "SUCCESS",
    );
  };

  const handleQuestionBankFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkImporting(true);
    setBulkQStatus(null);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<string[]>(firstSheet, {
        header: 1,
        defval: "",
      });
      const { parsed, errors } = parseQuestionRows(
        rows,
        bulkQDomain,
        bulkQTrack,
      );
      applyImportedQuestions(parsed, errors, file.name);
    } catch {
      setBulkQStatus({
        type: "ERR",
        text: `Failed to parse "${file.name}". Upload a valid .csv, .xlsx, or .xls spreadsheet.`,
      });
    } finally {
      setBulkImporting(false);
      e.target.value = "";
    }
  };

  const handleQuestionBankSheetUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = bulkSheetUrl.trim();
    if (!rawUrl) {
      setBulkQStatus({
        type: "ERR",
        text: "Paste a Google Sheets share link or direct CSV/XLSX spreadsheet URL.",
      });
      return;
    }
    setBulkImporting(true);
    setBulkQStatus(null);
    try {
      let fetchUrl = rawUrl;
      const gsheetMatch = rawUrl.match(
        /docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/,
      );
      if (gsheetMatch) {
        const sheetId = gsheetMatch[1];
        const gidMatch = rawUrl.match(/[?#&]gid=(\d+)/);
        const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : "";
        fetchUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`;
      }
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/html")) throw new Error("PRIVATE_SHEET");

      const buffer = await res.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<string[]>(firstSheet, {
        header: 1,
        defval: "",
      });
      const { parsed, errors } = parseQuestionRows(
        rows,
        bulkQDomain,
        bulkQTrack,
      );
      applyImportedQuestions(
        parsed,
        errors,
        gsheetMatch ? "Google Spreadsheet Link" : "Spreadsheet URL",
      );
      if (parsed.length) setBulkSheetUrl("");
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message === "PRIVATE_SHEET"
          ? "Spreadsheet is private or requires sign-in. Set sharing to 'Anyone with the link can view' (or File -> Share -> Publish to web as CSV) and retry."
          : "Could not fetch spreadsheet from link (ensure link is publicly accessible or upload the .csv/.xlsx file directly).";
      setBulkQStatus({ type: "ERR", text: msg });
    } finally {
      setBulkImporting(false);
    }
  };

  const handleDownloadSampleQuestionCsv = () => {
    const sampleCsv = [
      "Question,Option A,Option B,Option C,Option D,Correct Answer,Domain,Track",
      '"Which SQL window function assigns consecutive ranks without gaps for ties?","RANK()","DENSE_RANK()","ROW_NUMBER()","NTILE(4)","B","DATA_SCIENCE","INTERNSHIP"',
      '"What is the worst-case time complexity of quicksort?","O(n log n)","O(n)","O(n^2)","O(log n)","C","SOFTWARE_DEVELOPMENT","FULL_TIME"',
    ].join("\n");
    const blob = new Blob([sampleCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "iitm_quiz_question_bank_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  const [qbBanner, setQbBanner] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);

  // Increment 2: Final Stage Examiner Interview Evaluation State
  const [evalSkillsets, setEvalSkillsets] = useState(
    "Python, SQL, FastAPI, Machine Learning",
  );
  const [progRating, setProgRating] = useState<number>(4);
  const [dsRating, setDsRating] = useState<number>(4);
  const [commRating, setCommRating] = useState<number>(4);
  const [isPlacementReady, setIsPlacementReady] = useState<boolean>(true);
  const [performingExceptionallyGood, setPerformingExceptionallyGood] =
    useState<boolean>(false);
  const [remedialTasksText, setRemedialTasksText] = useState(
    "1. Solve 25 medium DSA graph & DP problems\n2. Complete 2 mock system design interviews",
  );
  const [examinerNotes, setExaminerNotes] = useState("");
  const [evalBanner, setEvalBanner] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);
  const [evaluations, setEvaluations] = useState<ExaminerEvaluationRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem("iitm_os_examiner_evaluations_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
      return [];
    },
  );
  const [examinerSlots, setExaminerSlots] = useState<
    Array<{
      id: string;
      instructor: string;
      instructorEmail: string;
      date: string;
      slotTime: string;
      domain: string;
      status: "OPEN" | "REQUESTED" | "ALLOTTED";
      requestedByEmail?: string;
      requestedByName?: string;
    }>
  >(() => {
    try {
      const saved = localStorage.getItem("iitm_examiner_slots_v1");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        "iitm_examiner_slots_v1",
        JSON.stringify(examinerSlots),
      );
    } catch {}
  }, [examinerSlots]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "iitm_examiner_slots_v1" && e.newValue) {
        try {
          setExaminerSlots(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const [oneOnOneSlots, setOneOnOneSlots] = useState<OneOnOneSlotRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem("iitm_os_one_on_one_slots_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
      return [
        {
          id: "SLOT-1001",
          studentEmail: "22f3001842@ds.study.iitm.ac.in",
          studentName: "Aarav Sharma",
          date: "2026-11-22",
          slotTime: "10:30 AM - 11:00 AM IST",
          instructor: "Dr. R. Subramanian",
          status: "SCHEDULED",
        },
      ];
    },
  );
  const [selectedSlotIdForEval, setSelectedSlotIdForEval] =
    useState<string>("");
  const [slotUploadAlert, setSlotUploadAlert] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);
  const [slotPasteText, setSlotPasteText] = useState("");
  const [slotProgressFilter, setSlotProgressFilter] = useState<
    "ALL" | "SCHEDULED" | "COMPLETED"
  >("ALL");
  const [examinerSlotScope, setExaminerSlotScope] = useState<"MINE" | "ALL">(
    "MINE",
  );
  const [manualSlotEmail, setManualSlotEmail] = useState("");
  const [manualSlotName, setManualSlotName] = useState("");
  const [manualSlotDate, setManualSlotDate] = useState("");
  const [manualSlotTime, setManualSlotTime] = useState("");
  const [manualSlotInstructor, setManualSlotInstructor] = useState("");

  // Increment 3: Recruitment, Job Postings & Application Eligibility Engine
  const [jobs, setJobs] = useState<JobDriveItem[]>(() => {
    try {
      const raw = localStorage.getItem("iitm_os_jobs_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_JOBS;
  });
  const [newWorkMode, setNewWorkMode] = useState<
    "HYBRID" | "ONSITE" | "REMOTE"
  >("HYBRID");
  const [newOpeningsCount, setNewOpeningsCount] = useState("4");
  const [newApplicationDeadline, setNewApplicationDeadline] =
    useState("2026-12-15");
  const [newSelectionRounds, setNewSelectionRounds] = useState(
    "Resume Shortlist → Online Coding/Aptitude Test → 2 Technical Rounds → HR",
  );
  const [newRequiredSkillsInput, setNewRequiredSkillsInput] = useState(
    "Python, SQL, Problem Solving",
  );
  const [newMaxBacklogs, setNewMaxBacklogs] = useState("0");
  const [newJdText, setNewJdText] = useState("");
  const [newJdPdfName, setNewJdPdfName] = useState("");
  const [newJdPdfDataUrl, setNewJdPdfDataUrl] = useState("");
  const [activeJdModalJob, setActiveJdModalJob] = useState<JobDriveItem | null>(
    null,
  );
  const [opportunityTrackFilter, setOpportunityTrackFilter] = useState<
    "ALL" | "INTERNSHIP" | "FULL_TIME"
  >("ALL");
  const [opportunityDomainFilter, setOpportunityDomainFilter] = useState<
    "ALL" | QuizDomainOption
  >("ALL");
  const [opportunitySearchQuery, setOpportunitySearchQuery] = useState("");
  const [_recruiterCandidateDossier, setRecruiterCandidateDossier] = useState<{
    loading: boolean;
    error: string | null;
    data: any | null;
    inlineDoc: { title: string; url: string } | null;
  } | null>(null);

  const handleOpenRecruiterCandidateDossier = async (
    studentRoll: string,
    studentName: string,
  ) => {
    const cleanRoll = (studentRoll || "").trim().toUpperCase();
    setRecruiterCandidateDossier({
      loading: true,
      error: null,
      data: null,
      inlineDoc: null,
    });
    try {
      const res = await apiFetch(
        `/api/v1/students/dossier/${encodeURIComponent(cleanRoll)}`,
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setRecruiterCandidateDossier({
        loading: false,
        error: null,
        data,
        inlineDoc: null,
      });
    } catch (err: any) {
      setRecruiterCandidateDossier({
        loading: false,
        error:
          err?.message ||
          `Unable to load dossier for ${studentName} (${cleanRoll})`,
        data: null,
        inlineDoc: null,
      });
    }
  };

  const [recruiterWorkspaceView, setRecruiterWorkspaceView] = useState<
    "MY_DRIVES" | "POST_DRIVE" | "ATS_PIPELINE"
  >("MY_DRIVES");
  const recruiterShowAllDrives = false;

  useEffect(() => {
    try {
      localStorage.setItem(
        "iitm_os_one_on_one_slots_v1",
        JSON.stringify(oneOnOneSlots),
      );
      localStorage.setItem("iitm_os_jobs_v1", JSON.stringify(jobs));
    } catch {}
  }, [oneOnOneSlots, jobs]);
  const [applications, setApplications] = useState<JobApplicationRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem("iitm_os_applications_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
      return [];
    },
  );
  const [selectedResumeIdForApply, setSelectedResumeIdForApply] =
    useState<string>("res-1");
  const [interviews, setInterviews] = useState<InterviewScheduleRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem("iitm_os_interviews_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
      return INITIAL_INTERVIEWS;
    },
  );
  const [offers, setOffers] = useState<OfferLetterRecord[]>(() => {
    try {
      const raw = localStorage.getItem("iitm_os_offers_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_OFFERS;
  });
  const [helpdeskTickets, setHelpdeskTickets] = useState<
    HelpdeskTicketRecord[]
  >([]);
  const [hdCategory, setHdCategory] = useState<string>("PLACEMENT");
  const [hdPriority, setHdPriority] = useState<
    "LOW" | "MEDIUM" | "HIGH" | "URGENT"
  >("MEDIUM");
  const [hdSubject, setHdSubject] = useState<string>("");
  const [hdDescription, setHdDescription] = useState<string>("");
  const [hdFilterStatus, setHdFilterStatus] = useState<string>("ALL");
  const [hdReplyDrafts, setHdReplyDrafts] = useState<Record<string, string>>(
    {},
  );
  const [jobAlert, setJobAlert] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);

  // Recruiter New Job Form
  const [newJobCode, setNewJobCode] = useState("DRV-2026-SWIGGY");
  const [newCompany, setNewCompany] = useState("Swiggy");
  const [newJobTitle, setNewJobTitle] = useState(
    "Data Science Intern — Logistics",
  );
  const [newRoleType, setNewRoleType] =
    useState<JobRoleTypeOption>("INTERNSHIP");
  const [newJobDomain, setNewJobDomain] = useState<QuizDomainOption | "">("");
  const [newLocation, setNewLocation] = useState("Bengaluru");
  const [newCompensation, setNewCompensation] = useState("₹60,000 / month");
  const [newMinCgpa, setNewMinCgpa] = useState("7.50");
  const [newRequireReady, setNewRequireReady] = useState(false);

  // Immutable Audit Trail
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([
    {
      id: "AUD-1001",
      timestamp: "08:00:00 IST",
      actor: "system@iitm.ac.in",
      role: "ADMIN",
      action: "PLATFORM_INITIALIZED",
      resource:
        "Increment 1 (Registration/Vault), Increment 2 (80-Q Bank/Examiner), Increment 3 (4 Drives/Eligibility Engine)",
      status: "SUCCESS",
    },
  ]);

  const [dbHydrated, setDbHydrated] = useState<boolean>(false);
  const [dbSyncStatus, setDbSyncStatus] = useState<
    "SYNCED" | "SYNCING" | "LOCAL_FALLBACK"
  >("SYNCING");
  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return getAccessToken();
    } catch {
      return null;
    }
  });

  const [authReady, setAuthReady] = useState(false);

  // Restore active 30m sliding JWT session from FastAPI /api/v1/auth/me on mount
  useEffect(() => {
    if (!authToken) {
      setAuthReady(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            window.localStorage.removeItem(JWT_STORAGE_KEY);
            if (!cancelled) setAuthToken(null);
          }
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        const mappedRole = fromBackendRole(data.active_role);
        if (data.access_token) {
          window.localStorage.setItem(JWT_STORAGE_KEY, data.access_token);
          setAuthToken(data.access_token);
        }
        setUser({
          email: data.email,
          role: mappedRole,
          name: data.full_name,
        });
        setActiveTab(
          mappedRole === "ADMIN"
            ? "GOVERNANCE"
            : mappedRole === "RECRUITER"
              ? "RECRUITER_COMPANY"
              : mappedRole === "PLACEMENT_COORDINATOR" ||
                  mappedRole === "EXAMINER"
                ? "TRAINING"
                : "DASHBOARD",
        );
      } catch {
        // Keep offline session if backend is unreachable
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load real PostgreSQL user registrations for Admin and Coordinator
  useEffect(() => {
    if (
      !authToken ||
      (user?.role !== "ADMIN" && user?.role !== "PLACEMENT_COORDINATOR")
    )
      return;

    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/admin/registrations`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const rows = await res.json();
        if (cancelled || !Array.isArray(rows) || rows.length === 0) return;
        setRegistrations(
          rows
            .filter((r: Record<string, string>) => {
              const role = fromBackendRole(r.role);
              return role !== "ADMIN";
            })
            .map((r: Record<string, unknown>) => ({
              id: String(r.user_id || ""),
              fullName: String(r.full_name || ""),
              email: String(r.email || ""),
              student_roll: r.student_roll ? String(r.student_roll) : undefined,
              role: fromBackendRole(String(r.role)) as Exclude<Role, "ADMIN">,
              orgOrDept: String(r.organization_or_dept || "IITM BS Portal"),
              status:
                (r.approval_status as RegistrationApprovalStatus) || "PENDING",
              submittedAt: r.created_at
                ? new Date(String(r.created_at)).toLocaleString("en-IN")
                : "PostgreSQL",
              recruiterProfileDetails: r.recruiter_profile
                ? (r.recruiter_profile as RecruiterOnboardingDetails)
                : undefined,
              examinerProfileDetails: r.examiner_profile
                ? (r.examiner_profile as ExaminerOnboardingDetails)
                : undefined,
            })),
        );
        if (user?.role === "ADMIN") {
          const auditRes = await fetch(
            `${API_BASE_URL}/api/v1/audit-logs?limit=150`,
            {
              headers: { Authorization: `Bearer ${authToken}` },
            },
          );
          if (auditRes.ok) {
            const auditRows = await auditRes.json();
            if (
              !cancelled &&
              Array.isArray(auditRows) &&
              auditRows.length > 0
            ) {
              setAuditLogs(
                auditRows.map((a: Record<string, unknown>) => ({
                  id: String(a.id || `AUD-${Math.random()}`),
                  timestamp: a.created_at
                    ? new Date(String(a.created_at)).toLocaleTimeString(
                        "en-IN",
                        {
                          hour12: false,
                        },
                      )
                    : "PostgreSQL",
                  actor: String(a.actor_id || "system@iitm.ac.in"),
                  role: fromBackendRole(String(a.actor_role || "ADMIN")),
                  action: String(a.action || "AUDIT_EVENT"),
                  resource: `${String(a.entity_type || "Entity")} • ${String(a.entity_id || "")}`,
                  status: "SUCCESS" as const,
                })),
              );
            }
          }
        } // End Admin-only audit log fetch
      } catch {
        // Retain snapshot fallback if offline
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authToken, user?.role]);

  const loadedRollRef = useRef<string | null>(null);
  const [activeStudentRoll, setActiveStudentRoll] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (user?.role !== "EXAMINER") return;
    const uName = (user.name || "").toLowerCase();
    const uPrefix = (user.email || "").split("@")[0].toLowerCase();
    const mySlots = oneOnOneSlots.filter((s) => {
      const inst = (s.instructor || "").toLowerCase();
      return (
        (uName && (inst.includes(uName) || uName.includes(inst))) ||
        (uPrefix && inst.includes(uPrefix))
      );
    });
    const slot =
      mySlots.find((s) => s.id === selectedSlotIdForEval) ||
      mySlots.find((s) => s.status === "SCHEDULED") ||
      mySlots[0];
    if (slot?.studentEmail) {
      const derivedRoll = slot.studentEmail.split("@")[0].trim().toUpperCase();
      if (derivedRoll && derivedRoll !== coordTargetRoll) {
        setCoordTargetRoll(derivedRoll);
      }
    }
  }, [
    user?.role,
    user?.name,
    user?.email,
    selectedSlotIdForEval,
    oneOnOneSlots,
  ]);

  const resolveActiveStudentRoll = (): string => {
    if (user?.role === "STUDENT") {
      return (activeStudentRoll || "").trim().toUpperCase();
    }

    return (coordTargetRoll || "").trim().toUpperCase();
  };

  // Hydrate roll-isolated stages, activities, resumes, and scorecard from PostgreSQL
  useEffect(() => {
    if (!authReady || !authToken || !user) return;

    let cancelled = false;
    const isStudentUser = user.role === "STUDENT";

    // Students are identified by the backend using the authenticated user ID.
    // Staff continue using the selected coordinator target roll.
    const requestedRoll = isStudentUser ? "" : resolveActiveStudentRoll();

    loadedRollRef.current = null;
    setDbHydrated(false);

    if (isStudentUser) {
      setActiveStudentRoll(null);
      setTrainingStages([]);
      setActivitySubmissions([]);
      setTrainingStagesByRoll({});
    }

    (async () => {
      try {
        const query = new URLSearchParams({
          student_roll: requestedRoll,
          scope_student_only: String(isStudentUser),
        });

        const res = await apiFetch(
          `/api/v1/portal-state/bootstrap?${query.toString()}`,
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        if (cancelled) return;

        const profileRoll = String(
          data.studentProfile?.studentRoll || data.studentRoll || "",
        )
          .trim()
          .toUpperCase();

        const rollToFetch = isStudentUser ? profileRoll : requestedRoll;

        if (isStudentUser && !rollToFetch) {
          throw new Error(
            "Backend did not return the registered student roll.",
          );
        }

        if (isStudentUser) {
          setActiveStudentRoll(rollToFetch);
        }

        const snap = data.snapshot || {};
        const snapByRoll: Record<string, TrainingStageScore[]> =
          snap.trainingStagesByRoll &&
          typeof snap.trainingStagesByRoll === "object"
            ? snap.trainingStagesByRoll
            : {};

        if (Object.keys(snapByRoll).length > 0) {
          setTrainingStagesByRoll(snapByRoll);
        }

        const databaseStages = Array.isArray(data.trainingStages)
          ? data.trainingStages
          : [];

        const snapshotStages = Array.isArray(snapByRoll[rollToFetch])
          ? snapByRoll[rollToFetch]
          : [];

        const resolvedStages =
          databaseStages.length > 0
            ? databaseStages
            : snapshotStages.length > 0
              ? snapshotStages
              : isStudentUser
                ? createPendingTrainingStages()
                : INITIAL_TRAINING_STAGES;

        setTrainingStages(resolvedStages);

        if (rollToFetch) {
          setTrainingStagesByRoll((prev) => ({
            ...prev,
            [rollToFetch]: resolvedStages,
          }));
        }

        if (Array.isArray(data.activitySubmissions)) {
          setActivitySubmissions(data.activitySubmissions);
        }

        if (
          Array.isArray(snap.registrations) &&
          snap.registrations.length > 0 &&
          user?.role !== "ADMIN" &&
          user?.role !== "PLACEMENT_COORDINATOR"
        ) {
          setRegistrations(
            snap.registrations.filter(
              (r: RegistrationRequestRecord) =>
                r.id !== "REG-101" &&
                r.id !== "REG-104" &&
                r.email?.toLowerCase() !== "22f3001013@ds.study.iitm.ac.in" &&
                r.email?.toLowerCase() !== "22f3001234@ds.study.iitm.ac.in",
            ),
          );
        }

        if (Array.isArray(snap.jobs) && snap.jobs.length > 0) {
          setJobs(snap.jobs);
        }
        if (Array.isArray(snap.questionBank) && snap.questionBank.length > 0) {
          setQuestionBank(mergeSeededQuestionBank(snap.questionBank));
        }
        if (Array.isArray(snap.applications)) {
          setApplications(snap.applications);
        }
        if (Array.isArray(snap.evaluations)) {
          setEvaluations(dedupeEvaluationsByRoll(snap.evaluations));
        }
        if (Array.isArray(snap.oneOnOneSlots)) {
          setOneOnOneSlots(snap.oneOnOneSlots);
        }
        if (Array.isArray(snap.examinerSlots)) {
          const seenKeys = new Set<string>();
          const normalized = snap.examinerSlots
            .map((s: any) => {
              let d = String(s.date || "").trim();
              if (/^\d{2}-\d{2}-\d{4}$/.test(d)) {
                const [dd, mm, yyyy] = d.split("-");
                d = `${yyyy}-${mm}-${dd}`;
              } else if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(d)) {
                const [p1, p2, p3] = d.split("/");
                const yyyy = p3.length === 2 ? `20${p3}` : p3;
                d = `${yyyy}-${p1.padStart(2, "0")}-${p2.padStart(2, "0")}`;
              }
              return { ...s, date: d };
            })
            .filter((s: any) => {
              if (/^\d+(\.\d+)?$/.test(s.date)) return false;
              const k = `${String(s.instructor || "")
                .trim()
                .toLowerCase()}::${s.date}::${String(s.slotTime || "")
                .trim()
                .toLowerCase()}`;
              if (seenKeys.has(k) && s.status === "OPEN") return false;
              seenKeys.add(k);
              return true;
            });
          setExaminerSlots(normalized);
        }

        if (Array.isArray(snap.auditLogs) && snap.auditLogs.length > 0) {
          setAuditLogs(snap.auditLogs);
        }
        if (Array.isArray(snap.interviews)) {
          setInterviews(snap.interviews);
        }
        if (Array.isArray(snap.offers)) {
          setOffers(snap.offers);
        }
        if (Array.isArray(data.helpdeskTickets)) {
          setHelpdeskTickets(data.helpdeskTickets);
        }

        const regList = Array.isArray(snap.registrations)
          ? snap.registrations
          : registrations;

        const matchedStudentReg = regList.find(
          (r: any) =>
            r.role === "STUDENT" &&
            (String(r.email || "")
              .trim()
              .toLowerCase() ===
              String(user?.email || "")
                .trim()
                .toLowerCase() ||
              String(r.rollNumber || "")
                .trim()
                .toUpperCase() === rollToFetch),
        );

        if (matchedStudentReg) {
          if (matchedStudentReg.fullName) {
            setFullName(matchedStudentReg.fullName);
          }
          if (matchedStudentReg.applyingTrack) {
            setStudentApplyingTrack(
              normalizeStudentTrack(matchedStudentReg.applyingTrack),
            );
          }
          if (matchedStudentReg.targetDomain) {
            setStudentTargetDomain(matchedStudentReg.targetDomain);
          }
        }

        if (data.studentProfile && typeof data.studentProfile === "object") {
          const prof = data.studentProfile;
          setFullName(prof.fullName ?? "");
          setCgpaInput(prof.cgpa != null ? String(prof.cgpa) : "");
          setActiveBacklogs(prof.activeBacklogs ?? 0);
          if (prof.programLevel) setProgramLevel(prof.programLevel);
          if (prof.program) setStudentProgram(prof.program);
          if (prof.degreeType) setDegreeType(prof.degreeType);
          if (prof.applyingTrack) {
            setStudentApplyingTrack(normalizeStudentTrack(prof.applyingTrack));
          }
          if (prof.targetDomain) setStudentTargetDomain(prof.targetDomain);
          setPersonalEmail(prof.personalEmail ?? "");
          setMobileNumber(prof.mobileNumber ?? "");
          setLinkedinId(prof.linkedinUrl ?? "");
          setGithubUsername(prof.githubUrl ?? "");
          setKaggleUsername(prof.kaggleUrl ?? "");
        }

        setResumes(Array.isArray(snap.resumes) ? snap.resumes : []);
        setMarksheet(
          snap.marksheet && typeof snap.marksheet === "object"
            ? snap.marksheet
            : null,
        );

        loadedRollRef.current = rollToFetch;
        setDbSyncStatus("SYNCED");
      } catch {
        if (!cancelled) {
          loadedRollRef.current = null;
          if (isStudentUser) {
            setActiveStudentRoll(null);
            setTrainingStages([]);
            setTrainingStagesByRoll({});
            setActivitySubmissions([]);
            setResumes([]);
            setMarksheet(null);
          }
          setDbSyncStatus("LOCAL_FALLBACK");
        }
      } finally {
        if (!cancelled) setDbHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, authToken, user?.email, user?.role, coordTargetRoll]);

  // Write-through sync to PostgreSQL scoped strictly to loadedRollRef.current
  useEffect(() => {
    if (!dbHydrated || !authToken) return;
    const rollToSave = resolveActiveStudentRoll();

    // A student must never sync before bootstrap supplies the backend roll.
    if (user?.role === "STUDENT" && !rollToSave) return;
    if (loadedRollRef.current !== rollToSave) return;
    setTrainingStagesByRoll((prev) => {
      if (!rollToSave) return prev;
      if (prev[rollToSave] === trainingStages) return prev;
      return { ...prev, [rollToSave]: trainingStages };
    });
    setDbSyncStatus("SYNCING");

    const timer = window.setTimeout(async () => {
      try {
        const role = user?.role;
        const isStudent = role === "STUDENT";
        const isAdmin = role === "ADMIN";
        const isStaff = isAdmin || role === "PLACEMENT_COORDINATOR";
        const canSyncTraining = isStaff;
        const canSyncAts = isStudent || isAdmin || role === "RECRUITER";
        const snapshot: Record<string, unknown> = {};
        const syncPayload: Record<string, unknown> = {};

        if (role !== "RECRUITER" && rollToSave) {
          syncPayload.studentRoll = rollToSave;
        }

        if (isStudent || isStaff) {
          syncPayload.activitySubmissions = activitySubmissions;
          syncPayload.helpdeskTickets = helpdeskTickets;
        }

        if (isStaff) {
          if (rollToSave) {
            snapshot.trainingStagesByRoll = {
              ...trainingStagesByRoll,
              [rollToSave]: trainingStages,
            };
          }
        }

        if (canSyncTraining && rollToSave) {
          syncPayload.trainingStages = trainingStages;
        }
        if (isStudent || (canSyncTraining && !!rollToSave)) {
          syncPayload.studentProfile = {
            studentRoll: rollToSave,
            fullName,
            personalEmail,
            mobileNumber,
            program: studentProgram,
            cgpa: cgpaInput.trim() || null,
            activeBacklogs,
            programLevel,
            degreeType,
            applyingTrack: studentApplyingTrack,
            targetDomain: studentTargetDomain,
            githubUrl: githubUsername,
            linkedinUrl: linkedinId,
            kaggleUrl: kaggleUsername,
          };
        }
        if (canSyncAts) {
          const ownRecords = <T extends { studentRoll: string }>(
            records: T[],
          ) =>
            isStudent
              ? records.filter(
                  (record) =>
                    normalizeStudentRoll(record.studentRoll) === rollToSave,
                )
              : records;
          snapshot.applications = ownRecords(applications);
          snapshot.interviews = ownRecords(interviews);
          snapshot.offers = ownRecords(offers);
        }
        if (isStudent || isAdmin) {
          snapshot.resumes = resumes;
          snapshot.marksheet = marksheet;
        }
        if (role === "RECRUITER" || isAdmin) {
          snapshot.jobs =
            role === "RECRUITER"
              ? jobs.filter(
                  (job) =>
                    job.postedByEmail?.toLowerCase() ===
                    user?.email?.toLowerCase(),
                )
              : jobs;
        }
        if (isAdmin) {
          snapshot.registrations = registrations;
          snapshot.auditLogs = auditLogs;
        }
        if (isAdmin || role === "PLACEMENT_COORDINATOR") {
          snapshot.questionBank = questionBank;
        }
        if (Object.keys(snapshot).length > 0) {
          syncPayload.snapshot = snapshot;
        }

        const res = await apiFetch(`/api/v1/portal-state/sync`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(syncPayload),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setDbSyncStatus("SYNCED");
      } catch {
        setDbSyncStatus("LOCAL_FALLBACK");
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    dbHydrated,
    user?.email,
    user?.role,
    coordTargetRoll,
    activeStudentRoll,
    trainingStages,
    activitySubmissions,
    registrations,
    jobs,
    applications,
    evaluations,
    oneOnOneSlots,
    examinerSlots,
    questionBank,
    auditLogs,
    resumes,
    marksheet,
    interviews,
    offers,
    helpdeskTickets,
    fullName,
    cgpaInput,
    activeBacklogs,
    programLevel,
    degreeType,
    studentApplyingTrack,
    studentTargetDomain,
    personalEmail,
    mobileNumber,
    linkedinId,
    githubUsername,
    kaggleUsername,
  ]);

  const appendAudit = useCallback(
    (
      actor: string,
      role: Role,
      action: string,
      resource: string,
      status: "SUCCESS" | "BLOCKED" = "SUCCESS",
    ) => {
      const entry: AuditEntry = {
        id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp:
          new Date().toLocaleTimeString("en-IN", { hour12: false }) + " IST",
        actor,
        role,
        action,
        resource,
        status,
      };
      setAuditLogs((prev) => [entry, ...prev]);
    },
    [],
  );

  const activeTrack =
    (user?.role === "STUDENT"
      ? tracks.find(
          (t) =>
            t.domain === studentTargetDomain &&
            (studentApplyingTrack === "FULL_TIME" || t.track === "INTERNSHIP"),
        )
      : tracks.find((t) => t.id === activeTrackId)) || tracks[0];

  const finalizeQuizAttempt = useCallback(
    (reason: "NORMAL" | "TIMEOUT" | "TAB_SWITCH_VIOLATION") => {
      if (!user) return;

      if (activeTrack.attemptsUsed >= activeTrack.maxAttempts) {
        setIsQuizActive(false);
        setQuizBanner({
          type: "BLOCKED",
          text: `BRULE-12 Enforcement: Maximum ${activeTrack.maxAttempts} assessment attempts exhausted for ${activeTrack.code}.`,
        });
        appendAudit(
          user.email,
          user.role,
          "BRULE_12_BLOCKED",
          `${activeTrack.code} (Attempt #${activeTrack.attemptsUsed + 1})`,
          "BLOCKED",
        );
        return;
      }

      const nextAttemptNum = activeTrack.attemptsUsed + 1;
      const totalQ = drawnQuestions.length || QUESTIONS_PER_QUIZ;
      let correctCount = 0;
      let scorePct = 0;
      let passed = false;

      if (reason === "NORMAL") {
        correctCount = drawnQuestions.reduce(
          (acc, q) => (quizAnswers[q.id] === q.correctIndex ? acc + 1 : acc),
          0,
        );
        scorePct = Math.round((correctCount / totalQ) * 100);
        passed = scorePct >= activeTrack.passThresholdPct;
      }

      setIsQuizActive(false);
      setTracks((prev) =>
        prev.map((t) =>
          t.id === activeTrack.id
            ? {
                ...t,
                attemptsUsed: nextAttemptNum,
                bestScorePct: Math.max(t.bestScorePct ?? 0, scorePct),
              }
            : t,
        ),
      );

      if (reason === "TAB_SWITCH_VIOLATION") {
        appendAudit(
          user.email,
          user.role,
          "ASSESSMENT_TAB_VIOLATION",
          `${activeTrack.code} • Attempt ${nextAttemptNum}/${activeTrack.maxAttempts} auto-failed (0%)`,
          "BLOCKED",
        );
        setQuizBanner({
          type: "BLOCKED",
          text: `Proctoring Violation: Tab/window switch detected! Attempt #${nextAttemptNum} automatically failed (0%). ${
            activeTrack.maxAttempts - nextAttemptNum
          } attempt(s) remaining.`,
        });
        return;
      }

      if (reason === "TIMEOUT") {
        appendAudit(
          user.email,
          user.role,
          "ASSESSMENT_TIMEOUT",
          `${activeTrack.code} • 30:00 timer expired on Attempt ${nextAttemptNum}/${activeTrack.maxAttempts}`,
          "BLOCKED",
        );
        setQuizBanner({
          type: "FAIL",
          text: `Time Expired (30:00)! Attempt #${nextAttemptNum} recorded as failed (0%). ${
            activeTrack.maxAttempts - nextAttemptNum
          } attempt(s) remaining.`,
        });
        return;
      }

      appendAudit(
        user.email,
        user.role,
        passed ? "ASSESSMENT_PASSED" : "ASSESSMENT_FAILED",
        `${activeTrack.code} • ${correctCount}/${totalQ} correct (${scorePct}%) on Attempt ${nextAttemptNum}/${activeTrack.maxAttempts}`,
        "SUCCESS",
      );

      if (passed) {
        const activeStudentRoll = normalizeStudentRoll(
          resolveActiveStudentRoll() || user.email,
        );
        const alreadyHasBadge = badges.some((b) => {
          const bRoll = normalizeStudentRoll(b.studentRoll || b.studentEmail);
          return (
            b.courseCode === activeTrack.code &&
            (!bRoll || bRoll === activeStudentRoll)
          );
        });
        if (!alreadyHasBadge) {
          const hash = Math.random()
            .toString(36)
            .substring(2, 10)
            .toUpperCase();
          const code = `BADGE-IITM-${activeTrack.code.replace(/-/g, "")}-${hash}`;
          const newBadge: SkillBadgeItem = {
            code,
            courseCode: activeTrack.code,
            skillName: activeTrack.skillTag,
            scorePct,
            issuedAt:
              new Date().toLocaleTimeString("en-IN", { hour12: false }) +
              " IST",
            studentRoll: activeStudentRoll,
            studentEmail: user.email,
          };
          setBadges((prev) => [newBadge, ...prev]);
          appendAudit(
            user.email,
            user.role,
            "BADGE_ISSUED",
            `${code} (${activeTrack.skillTag})`,
            "SUCCESS",
          );
        }
        setQuizBanner({
          type: "PASS",
          text: `Auto-Evaluated: ${correctCount}/${totalQ} correct (${scorePct}%) — PASSED! Verified credential "${activeTrack.skillTag}" issued.`,
        });
      } else {
        const remaining = activeTrack.maxAttempts - nextAttemptNum;
        setQuizBanner({
          type: "FAIL",
          text: `Auto-Evaluated: ${correctCount}/${totalQ} correct (${scorePct}% • Required: ${activeTrack.passThresholdPct}%). ${remaining} attempt(s) remaining under BRULE-12.`,
        });
      }
    },
    [activeTrack, appendAudit, badges, drawnQuestions, quizAnswers, user],
  );

  useEffect(() => {
    if (!isQuizActive) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          finalizeQuizAttempt("TIMEOUT");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isQuizActive, finalizeQuizAttempt]);

  useEffect(() => {
    if (!isQuizActive) return;
    const handleVisibilityChange = () => {
      if (document.hidden) finalizeQuizAttempt("TAB_SWITCH_VIOLATION");
    };
    const handleWindowBlur = () => {
      finalizeQuizAttempt("TAB_SWITCH_VIOLATION");
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [isQuizActive, finalizeQuizAttempt]);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const BLOCKED_PUBLIC_DOMAINS = [
    "@gmail.com",
    "@yahoo.com",
    "@hotmail.com",
    "@outlook.com",
    "@icloud.com",
    "@protonmail.com",
  ];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    setAuthError(null);
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setAuthError(
        "Please enter your institutional or corporate email address.",
      );
      return;
    }

    if (selectedRole === "STUDENT") {
      const validDomain = isIitmStudentEmail(normalized);
      if (!validDomain) {
        setAuthError(
          "Domain Guard Rejected: Students must authenticate with @ds.study.iitm.ac.in or @es.study.iitm.ac.in.",
        );
        appendAudit(
          normalized,
          "STUDENT",
          "SSO_DOMAIN_REJECTED",
          "IAM Domain Filter",
          "BLOCKED",
        );
        return;
      }
    } else if (selectedRole === "RECRUITER") {
      if (
        BLOCKED_PUBLIC_DOMAINS.some((d) => normalized.endsWith(d)) ||
        isIitmStudentEmail(normalized)
      ) {
        setAuthError(
          "Domain Guard Rejected: Recruiters must use an official corporate domain (public email providers are blocked).",
        );
        appendAudit(
          normalized,
          "RECRUITER",
          "RECRUITER_PUBLIC_DOMAIN_BLOCKED",
          "IAM Domain Filter",
          "BLOCKED",
        );
        return;
      }
    } else if (
      selectedRole === "ADMIN" &&
      normalized !== "placement.admin@iitm.ac.in"
    ) {
      setAuthError(
        "Admin Access Denied: Only authorized Placement Admin accounts (placement.admin@iitm.ac.in) may sign in as ADMIN.",
      );
      appendAudit(
        normalized,
        "ADMIN",
        "ADMIN_UNAUTHORIZED_EMAIL",
        "IAM Admin Guard",
        "BLOCKED",
      );
      return;
    }

    if (!password.trim()) {
      setAuthError("Please enter your password to sign in.");
      return;
    }

    // Backend FastAPI PostgreSQL JWT authentication is the single authority
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/sso-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalized,
          password: password.trim(),
          full_name: normalized.split("@")[0],
          role: toBackendRole(selectedRole),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const resolvedRole = fromBackendRole(data.active_role);
        if (data.access_token) {
          setAccessToken(data.access_token);
          setAuthToken(data.access_token);
        }
        setPassword("");
        setAuthError(null);
        setActiveTab(
          resolvedRole === "ADMIN"
            ? "GOVERNANCE"
            : resolvedRole === "RECRUITER"
              ? "RECRUITER_COMPANY"
              : resolvedRole === "PLACEMENT_COORDINATOR" ||
                  resolvedRole === "EXAMINER"
                ? "TRAINING"
                : "DASHBOARD",
        );
        setUser({
          email: data.email,
          role: resolvedRole,
          name: data.full_name,
        });

        setAuthReady(true);

        appendAudit(
          data.email,
          resolvedRole,
          "USER_LOGIN_JWT",
          "PostgreSQL IAM + 30m Sliding JWT",
          "SUCCESS",
        );
        return;
      }

      const errBody = await res.json().catch(() => ({}));
      const detail =
        typeof errBody.detail === "string"
          ? errBody.detail
          : "Authentication failed. Please verify your credentials.";
      setAuthError(detail);
      appendAudit(
        normalized,
        selectedRole,
        "IAM_LOGIN_REJECTED",
        detail,
        "BLOCKED",
      );
      return;
    } catch {
      setAuthError(
        "Authentication service unavailable. Please verify backend connectivity and try again.",
      );
      appendAudit(
        normalized,
        selectedRole,
        "IAM_BACKEND_UNREACHABLE",
        "Backend Unavailable",
        "BLOCKED",
      );
      return;
    }
  };

  const handleGoogleLogin = async (credential: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setGoogleLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Google authentication failed. Please try again.",
        );
      }

      if (data.access_token) {
        const resolvedRole = fromBackendRole(data.active_role);

        setAccessToken(data.access_token);
        setAuthToken(data.access_token);
        setUser({
          email: data.email,
          role: resolvedRole,
          name: data.full_name,
        });
        setActiveTab("DASHBOARD");
        setAuthReady(true);

        setGoogleCredential(null);
        setGoogleVerifiedEmail("");
        setPassword("");
        setAuthNotice(null);

        appendAudit(
          data.email,
          "STUDENT",
          "GOOGLE_STUDENT_LOGIN",
          "Google Identity Services",
          "SUCCESS",
        );
        return;
      }

      const approvalStatus = String(data.approval_status ?? "").toUpperCase();

      if (approvalStatus === "PROFILE_REQUIRED") {
        setGoogleCredential(credential);
        setGoogleVerifiedEmail(data.email);

        setStudentDraft((prev) => ({
          ...prev,
          email: data.email,
          fullName: data.full_name || prev.fullName,
          password: "",
        }));

        setSelectedRole("STUDENT");
        setAuthMode("SIGN_UP");
        setOnboardingStep("STUDENT_FORM");
        setAuthNotice(data.message || "Please complete your Student profile.");
        return;
      }

      setGoogleCredential(null);
      setGoogleVerifiedEmail("");
      setAuthNotice(
        data.message ||
          "Your registration is awaiting Placement Admin approval.",
      );

      if (approvalStatus === "REJECTED" || approvalStatus === "INACTIVE") {
        setAuthError(data.message || "Your account cannot access the portal.");
      }
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Google authentication failed. Please try again.",
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleStudentProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setEligibilityVerdict(null);

    if (!googleCredential || !googleVerifiedEmail) {
      setAuthError("Google verification has expired. Please sign in again.");
      return;
    }

    const cleanFullName = studentDraft.fullName.trim();
    const cleanRollNumber = studentDraft.rollNumber.trim().toUpperCase();
    const cleanPersonalEmail = studentDraft.personalEmail.trim().toLowerCase();
    const cleanMobile = studentDraft.mobileNumber.trim();
    const normalizedMobile = normalizePhoneNumber(cleanMobile);
    const cgpaNum = Number(studentDraft.cgpa);

    if (
      !cleanFullName ||
      !cleanRollNumber ||
      !cleanPersonalEmail ||
      !cleanMobile ||
      !studentDraft.cgpa.trim() ||
      Number.isNaN(cgpaNum) ||
      cgpaNum < 0 ||
      cgpaNum > 10 ||
      !studentDraft.gender ||
      !studentDraft.stateName
    ) {
      setAuthError("Please complete all mandatory student profile fields.");
      return;
    }

    if (!normalizedMobile) {
      setAuthError(
        "Enter a valid international phone number with country code (e.g. +91 98765 43210).",
      );
      return;
    }

    if (studentDraft.isWorkingProf) {
      if (
        !studentDraft.yearsExp.trim() ||
        Number(studentDraft.yearsExp) <= 0 ||
        !studentDraft.workDomain ||
        !studentDraft.presentCompany.trim() ||
        !studentDraft.workLocation.trim() ||
        !studentDraft.currentCtc.trim() ||
        Number(studentDraft.currentCtc) < 0
      ) {
        setAuthError(
          "Please complete all mandatory Working Professional details.",
        );
        return;
      }
    }

    const verdict = evaluateStudentEligibility(studentDraft);
    setEligibilityVerdict(verdict);

    if (!verdict.eligible) {
      appendAudit(
        googleVerifiedEmail,
        "STUDENT",
        "ELIGIBILITY_CHECK_FAILED",
        verdict.message,
        "BLOCKED",
      );
      return;
    }

    setGoogleLoading(true);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/auth/google/complete-profile`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            credential: googleCredential,
            student_profile: {
              rollNumber: cleanRollNumber,
              program: studentDraft.program,
              currentLevel: studentDraft.programLevel,
              degreeType: studentDraft.degreeType,
              cgpa: cgpaNum,
              activeBacklogs: studentDraft.activeBacklogs,
              gender: studentDraft.gender,
              personalEmail: cleanPersonalEmail,
              mobileNumber: normalizedMobile,
              state: studentDraft.stateName.trim(),
              category: studentDraft.category,
              isWorkingProfessional: studentDraft.isWorkingProf,
              yearsOfExperience: studentDraft.isWorkingProf
                ? Number(studentDraft.yearsExp)
                : null,
              workDomain: studentDraft.isWorkingProf
                ? studentDraft.workDomain
                : null,
              presentCompany: studentDraft.isWorkingProf
                ? studentDraft.presentCompany.trim()
                : null,
              workLocation: studentDraft.isWorkingProf
                ? studentDraft.workLocation.trim()
                : null,
              currentCtcLpa: studentDraft.isWorkingProf
                ? Number(studentDraft.currentCtc)
                : null,
              applyingTrack: studentDraft.applyingTrack,
              targetDomain: studentDraft.targetDomain,
            },
          }),
        },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to submit your Student profile.",
        );
      }

      // Handle an approved account whose profile was just completed.
      if (data.access_token) {
        const resolvedRole = fromBackendRole(data.active_role);

        setAccessToken(data.access_token);
        setAuthToken(data.access_token);
        setUser({
          email: data.email,
          role: resolvedRole,
          name: data.full_name,
        });
        setActiveTab("DASHBOARD");
        setAuthReady(true);
        setGoogleCredential(null);
        setGoogleVerifiedEmail("");
        setPassword("");
        return;
      }

      const approvalStatus = String(data.approval_status ?? "").toUpperCase();

      if (approvalStatus !== "PENDING") {
        throw new Error(
          data.message || "Unexpected profile submission response.",
        );
      }

      appendAudit(
        googleVerifiedEmail,
        "STUDENT",
        "GOOGLE_STUDENT_PROFILE_SUBMITTED",
        "Awaiting Placement Admin approval",
        "SUCCESS",
      );

      setGoogleCredential(null);
      setGoogleVerifiedEmail("");
      setOnboardingStep("AUTH");
      setAuthMode("SIGN_IN");
      setAuthNotice(
        data.message ||
          "Your Student profile has been submitted. Please wait for Placement Admin approval.",
      );
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Unable to submit your Student profile.",
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCancelGoogleProfile = () => {
    setGoogleCredential(null);
    setGoogleVerifiedEmail("");
    setAuthError(null);
    setAuthNotice(null);
    setEligibilityVerdict(null);
    resetStudentDraft();
    setOnboardingStep("AUTH");
    setAuthMode("SIGN_IN");
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    setAuthError(null);
    if (selectedRole === "ADMIN") {
      setAuthError("Admin accounts cannot self-register.");
      return;
    }

    const normalized = email.trim().toLowerCase();
    const cleanName = regFullName.trim();
    let cleanOrg = regOrgOrDept.trim();
    let examinerDetailsPayload: ExaminerOnboardingDetails | undefined =
      undefined;

    if (selectedRole === "EXAMINER") {
      const cleanMobile = examinerDraft.mobileNumber.trim();
      const normalizedMobile = normalizePhoneNumber(cleanMobile);
      const cleanExOrg = examinerDraft.organization.trim();
      const cleanDesig = examinerDraft.designation.trim();
      const expNum = Number(examinerDraft.yearsExperience);
      const cleanLinkedin = examinerDraft.linkedinUrl.trim();
      const cleanSpecs = examinerDraft.specializations.trim();
      const cleanCvDrive = (examinerDraft.cvDriveUrl || "").trim();

      if (
        !cleanName ||
        !normalized ||
        !password.trim() ||
        !cleanMobile ||
        !cleanExOrg ||
        !cleanDesig ||
        !examinerDraft.yearsExperience.trim() ||
        Number.isNaN(expNum) ||
        expNum < 0 ||
        !cleanLinkedin ||
        !cleanSpecs
      ) {
        setAuthError(
          "Please complete all mandatory Examiner fields (Name, Email, Password, Mobile, Organization, Designation, Experience, LinkedIn URL, and Technical Specializations).",
        );
        return;
      }

      if (!normalizedMobile) {
        setAuthError(
          "Enter a valid international phone number with country code (e.g. +91 98765 43210).",
        );
        return;
      }

      if (!cleanLinkedin.toLowerCase().includes("linkedin.com")) {
        setAuthError(
          "Please enter a valid LinkedIn profile URL (https://www.linkedin.com/in/...).",
        );
        return;
      }

      let normalizedCvUrl: string | undefined = undefined;
      if (cleanCvDrive) {
        const parsedCv = parseGoogleDriveLink(cleanCvDrive);
        if (!parsedCv.isValid) {
          setAuthError(
            "Invalid CV / Faculty ID Google Drive Link: Please paste a valid drive.google.com share link ('Anyone with the link can view') or leave it blank.",
          );
          return;
        }
        normalizedCvUrl = parsedCv.viewUrl;
      }

      if (!examinerDraft.coiAccepted) {
        setAuthError(
          "Please accept the Conflict-of-Interest & Student Confidentiality Declaration before submitting.",
        );
        return;
      }

      const categoryLabels: Record<
        ExaminerOnboardingDetails["category"],
        string
      > = {
        IITM_FACULTY: "IITM Faculty / Instructor",
        IITM_RESEARCH_TA: "IITM PhD / MS Scholar / TA",
        INDUSTRY_MENTOR: "Industry Mentor / Senior Engineer",
        IITM_ALUMNI: "IITM BS Alumni",
      };
      const domainLabels: Record<
        ExaminerOnboardingDetails["evaluationDomain"],
        string
      > = {
        DATA_SCIENCE: "Data Science & ML",
        SOFTWARE_DEVELOPMENT: "Software Development & Systems",
        BOTH: "DS + Software Engineering",
      };

      cleanOrg = `${categoryLabels[examinerDraft.category]} • ${cleanExOrg} (${cleanDesig}, ${expNum} yrs) • Domain: ${domainLabels[examinerDraft.evaluationDomain]} • Cap: ${examinerDraft.weeklyVivaCapacity}/wk`;
      examinerDetailsPayload = {
        ...examinerDraft,
        mobileNumber: normalizedMobile,
        organization: cleanExOrg,
        designation: cleanDesig,
        yearsExperience: String(expNum),
        linkedinUrl: cleanLinkedin,
        portfolioOrScholarUrl:
          (examinerDraft.portfolioOrScholarUrl || "").trim() || undefined,
        specializations: cleanSpecs,
        cvDriveUrl: normalizedCvUrl,
      };
    } else if (selectedRole === "RECRUITER") {
      const cleanMobile = recruiterDraft.mobileNumber.trim();
      const normalizedMobile = normalizePhoneNumber(cleanMobile);
      const cleanCompany = recruiterDraft.companyName.trim();
      const cleanWebsite = recruiterDraft.companyWebsite.trim();
      const cleanHq = recruiterDraft.headquartersLocation.trim();
      const cleanHiringLocs = recruiterDraft.hiringLocations.trim();
      const cleanOverview = recruiterDraft.companyOverview.trim();
      const cleanDesig = recruiterDraft.designation.trim();
      const cleanLinkedin = recruiterDraft.linkedinUrl.trim();
      const cleanRoles = recruiterDraft.targetRoles.trim();
      const cleanComp = recruiterDraft.compensationRange.trim();

      if (
        !cleanName ||
        !normalized ||
        !password.trim() ||
        !cleanMobile ||
        !cleanCompany ||
        !cleanWebsite ||
        !cleanHq ||
        !cleanHiringLocs ||
        !cleanOverview ||
        !cleanDesig ||
        !cleanLinkedin ||
        !cleanRoles ||
        !cleanComp
      ) {
        setAuthError(
          "Please complete all mandatory Company, Location, and Recruiter fields (Company Name, Size, Website, HQ Location, Hiring Locations, Company Overview, Designation, Mobile, LinkedIn URL, Target Roles, and Compensation Band).",
        );
        return;
      }

      if (!normalizedMobile) {
        setAuthError(
          "Enter a valid international phone number with country code (e.g. +91 98765 43210).",
        );
        return;
      }

      const personalDomains = [
        "gmail.com",
        "yahoo.com",
        "hotmail.com",
        "outlook.com",
        "rediffmail.com",
      ];
      const emailDomain = normalized.split("@")[1] || "";
      if (personalDomains.includes(emailDomain)) {
        setAuthError(
          "Corporate Domain Required: Please register using your official company work email (not @gmail.com / @yahoo.com / @outlook.com).",
        );
        return;
      }

      if (!cleanLinkedin.toLowerCase().includes("linkedin.com")) {
        setAuthError(
          "Please enter a valid LinkedIn profile URL (https://www.linkedin.com/in/...).",
        );
        return;
      }

      if (!/^https?:\/\//i.test(cleanWebsite)) {
        setAuthError(
          "Please enter a valid Company Website URL starting with https:// or http://.",
        );
        return;
      }

      if (!recruiterDraft.policyAccepted) {
        setAuthError(
          "Please accept the IITM BS Placement Cell Employer Charter & Offer Policy before submitting.",
        );
        return;
      }

      const companyTypeLabels: Record<
        RecruiterOnboardingDetails["companyType"],
        string
      > = {
        PRODUCT: "Product Engineering",
        MNC_ENTERPRISE: "MNC / Enterprise",
        STARTUP: "High-Growth Startup",
        CONSULTING_ANALYTICS: "Consulting & Analytics",
        RESEARCH_PSU: "R&D Lab / PSU",
      };
      const hiringModeLabels: Record<
        RecruiterOnboardingDetails["hiringMode"],
        string
      > = {
        INTERNSHIP: "Internships",
        FULL_TIME: "Full-Time (FTE)",
        BOTH: "Internship + PPO + FTE",
      };

      const workModeLabels: Record<
        RecruiterOnboardingDetails["workMode"],
        string
      > = {
        HYBRID: "Hybrid",
        ONSITE: "On-Site",
        REMOTE: "Remote",
        FLEXIBLE: "Flexible",
      };
      cleanOrg = `${cleanCompany} (${companyTypeLabels[recruiterDraft.companyType]} • ${recruiterDraft.companySize}) • HQ: ${cleanHq} • Hiring: ${cleanHiringLocs} (${workModeLabels[recruiterDraft.workMode]}) • ${hiringModeLabels[recruiterDraft.hiringMode]} • ${cleanDesig}`;
      var recruiterDetailsPayload: RecruiterOnboardingDetails | undefined = {
        ...recruiterDraft,
        mobileNumber: normalizedMobile,
        companyName: cleanCompany,
        foundedYear: (recruiterDraft.foundedYear || "").trim() || undefined,
        companyWebsite: cleanWebsite,
        companyLinkedinUrl:
          (recruiterDraft.companyLinkedinUrl || "").trim() || undefined,
        cinOrGstNumber:
          (recruiterDraft.cinOrGstNumber || "").trim() || undefined,
        headquartersLocation: cleanHq,
        hiringLocations: cleanHiringLocs,
        companyOverview: cleanOverview,
        designation: cleanDesig,
        linkedinUrl: cleanLinkedin,
        targetRoles: cleanRoles,
        compensationRange: cleanComp,
      };
    } else if (!cleanName || !normalized || !cleanOrg) {
      setAuthError(
        "Please complete Full Name, Email, and Department / Organization details.",
      );
      return;
    }

    if (selectedRole === "STUDENT") {
      const validDomain = isIitmStudentEmail(normalized);
      if (!validDomain) {
        setAuthError(
          "Domain Guard Rejected: Student registration requires @ds.study.iitm.ac.in or @es.study.iitm.ac.in.",
        );
        appendAudit(
          normalized,
          "STUDENT",
          "SIGNUP_DOMAIN_REJECTED",
          "IAM Domain Filter",
          "BLOCKED",
        );
        return;
      }
    } else if (selectedRole === "RECRUITER") {
      if (
        BLOCKED_PUBLIC_DOMAINS.some((d) => normalized.endsWith(d)) ||
        isIitmStudentEmail(normalized)
      ) {
        setAuthError(
          "Recruiter registration requires an official corporate email domain.",
        );
        appendAudit(
          normalized,
          "RECRUITER",
          "SIGNUP_DOMAIN_REJECTED",
          "IAM Domain Filter",
          "BLOCKED",
        );
        return;
      }
    }

    const existing = registrations.find(
      (r) => r.email.toLowerCase() === normalized,
    );
    if (existing) {
      setAuthError(
        `An account with email ${normalized} already exists (Status: ${existing.status}). It cannot be registered again unless deleted by Placement Admin.`,
      );
      return;
    }

    let backendUserId = `REG-${101 + registrations.length}`;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalized,
          password: password.trim(),
          full_name: cleanName,
          role: toBackendRole(selectedRole),
          organization_or_dept: cleanOrg,
          recruiter_profile: recruiterDetailsPayload,
          examiner_profile: examinerDetailsPayload,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        if (created.user_id) backendUserId = created.user_id;
      } else {
        const errBody = await res
          .json()
          .catch(() => ({ detail: "Registration rejected by server." }));
        setAuthError(
          typeof errBody.detail === "string"
            ? errBody.detail
            : `An account with email ${normalized} already exists. Duplicate registration is blocked unless deleted by Placement Admin.`,
        );
        return;
      }
    } catch {
      // Fallback to snapshot registration if offline
    }

    const newRecord: RegistrationRequestRecord = {
      id: backendUserId,
      fullName: cleanName,
      email: normalized,
      role: selectedRole,
      orgOrDept: cleanOrg,
      status: "PENDING",
      submittedAt:
        new Date().toLocaleString("en-IN", { hour12: false }) + " IST",
      examinerProfileDetails: examinerDetailsPayload,
      recruiterProfileDetails:
        typeof recruiterDetailsPayload !== "undefined"
          ? recruiterDetailsPayload
          : undefined,
    };

    setRegistrations((prev) => [
      newRecord,
      ...prev.filter((r) => r.email.toLowerCase() !== normalized),
    ]);
    appendAudit(
      normalized,
      selectedRole,
      "REGISTRATION_SUBMITTED",
      `${newRecord.id} (${selectedRole}) persisted in PostgreSQL -> Awaiting Admin Approval`,
      "SUCCESS",
    );
    setAuthError(null);
    setAuthNotice(
      `Registration saved in PostgreSQL for ${cleanName} (${selectedRole}). Sign-in will unlock once approved by Placement Admin.`,
    );
    resetNonStudentDrafts();
    setEmail(normalized);
    setAuthMode("SIGN_IN");
  };

  const handleRegistrationDecision = async (
    regId: string,
    decision: "APPROVED" | "REJECTED",
  ) => {
    if (!user || user.role !== "ADMIN") return;
    if (authToken && regId.includes("-") && regId.length >= 32) {
      try {
        await fetch(
          `${API_BASE_URL}/api/v1/admin/registrations/${encodeURIComponent(regId)}/decision`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ decision }),
          },
        );
      } catch {
        // Continue with state sync fallback
      }
    }

    let target: RegistrationRequestRecord | undefined;
    setRegistrations((prev) =>
      prev.map((r) => {
        if (r.id !== regId) return r;
        target = { ...r, status: decision, reviewedBy: user.email };
        return target;
      }),
    );
    if (target) {
      appendAudit(
        user.email,
        "ADMIN",
        `REGISTRATION_${decision}`,
        `${target.id} (${target.email} • ${target.role})`,
        "SUCCESS",
      );
    }
  };

  const resolveStudentRegMeta = (emailOrRoll: string) => {
    const clean = String(emailOrRoll || "")
      .trim()
      .toLowerCase();
    const roll = clean.includes("@") ? clean.split("@")[0] : clean;
    const reg = registrations.find(
      (r) =>
        r.role === "STUDENT" &&
        (r.email.toLowerCase() === clean ||
          r.email.toLowerCase().startsWith(`${roll}@`)),
    );
    if (!reg) return null;
    if (reg.studentProfileDetails) {
      return { reg, details: reg.studentProfileDetails };
    }
    const raw = String(reg.orgOrDept || "");
    const parts = raw.split("•").map((s) => s.trim());
    const progToken = (parts[0] || "").toUpperCase();
    const level: ProgramLevelOption =
      progToken.startsWith("BS ") || progToken === "BS"
        ? "BS"
        : progToken.startsWith("BSC")
          ? "BSC"
          : progToken.startsWith("FOUNDATION")
            ? "FOUNDATION"
            : "DIPLOMA";
    const isDeg = level === "BSC" || level === "BS";
    const trackToken = (parts[1] || "").toUpperCase();
    const track: StudentTrackOption = normalizeStudentTrack(trackToken);
    const domainToken = (parts[2] || "").toUpperCase();
    const domain: QuizDomainOption = domainToken.includes("SOFTWARE")
      ? "SOFTWARE_DEVELOPMENT"
      : "DATA_SCIENCE";
    return {
      reg,
      details: {
        personalEmail: "",
        mobileNumber: "",
        cgpa: "",
        activeBacklogs: 0,
        programLevel: level,
        degreeType: "STANDALONE" as DegreeTypeOption,
        applyingTrack: track,
        targetDomain: domain,
        hasDiplomaDataScience: isDeg || raw.includes("Diploma in Data Science"),
        hasDiplomaProgramming: isDeg || raw.includes("Diploma in Programming"),
        gender: "",
        stateName: "",
        category: "GENERAL" as CategoryOption,
        isWorkingProf: false,
      },
    };
  };

  const evaluateStudentEligibility = (
    draft: StudentOnboardingDraft,
  ): { eligible: boolean; message: string } => {
    const isBscOrBs =
      draft.programLevel === "BSC" || draft.programLevel === "BS";
    const hasDsDiploma = isBscOrBs || draft.hasDiplomaDataScience;
    const hasProgDiploma = isBscOrBs || draft.hasDiplomaProgramming;

    if (draft.applyingTrack === "INTERNSHIP") {
      if (draft.targetDomain === "DATA_SCIENCE") {
        if (!hasDsDiploma) {
          return {
            eligible: false,
            message:
              "Eligibility Check Failed: For Data Science Internship, completing the Diploma in Data Science (or BSc/BS) is mandatory.",
          };
        }
        return {
          eligible: true,
          message: `Eligible for Data Science Internship (${isBscOrBs ? `${draft.programLevel} — Both Diplomas Verified` : "Diploma in Data Science verified"}).`,
        };
      }
      if (draft.targetDomain === "SOFTWARE_DEVELOPMENT") {
        if (!hasProgDiploma) {
          return {
            eligible: false,
            message:
              "Eligibility Check Failed: For Software Development Internship, completing the Diploma in Programming (or BSc/BS) is mandatory.",
          };
        }
        return {
          eligible: true,
          message: `Eligible for Software Development Internship (${isBscOrBs ? `${draft.programLevel} — Both Diplomas Verified` : "Diploma in Programming verified"}).`,
        };
      }
    }

    // FULL_TIME registration requires minimum BSc Pass (BSC or BS).
    if (!isBscOrBs) {
      return {
        eligible: false,
        message:
          "Eligibility Check Failed: Full-Time Placement registration requires minimum BSc Pass (BSc / BS level).",
      };
    }

    return {
      eligible: true,
      message: `Eligible for Full-Time Placement and Internship Applications (${draft.programLevel} — Both Diplomas automatically verified).`,
    };
  };

  const handleStudentRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setEligibilityVerdict(null);

    const normalizedEmail = studentDraft.email.trim().toLowerCase();
    const cleanRollNumber = studentDraft.rollNumber.trim().toUpperCase();
    const cleanFullName = studentDraft.fullName.trim();
    const cleanPersonalEmail = studentDraft.personalEmail.trim().toLowerCase();
    const cleanMobile = studentDraft.mobileNumber.trim();
    const cgpaNum = Number(studentDraft.cgpa);
    const backlogsNum = Number(studentDraft.activeBacklogs);
    const yearsExpNum = Number(studentDraft.yearsExp);
    const currentCtcNum = Number(studentDraft.currentCtc);

    if (import.meta.env.DEV) {
      console.table({
        fullName: !!cleanFullName,
        email: !!normalizedEmail,
        rollNumber: cleanRollNumber.length,
        passwordPresent: !!studentDraft.password.trim(),
        personalEmail: !!cleanPersonalEmail,
        cgpaValid: Number.isFinite(cgpaNum) && cgpaNum >= 0 && cgpaNum <= 10,
        backlogsValid:
          Number.isInteger(backlogsNum) &&
          backlogsNum >= 0 &&
          backlogsNum <= 10,
        gender: !!studentDraft.gender,
        stateName: !!studentDraft.stateName,
      });
    }

    if (
      !cleanFullName ||
      !normalizedEmail ||
      cleanRollNumber.length < 8 ||
      cleanRollNumber.length > 32 ||
      (!googleCredential && !studentDraft.password.trim()) ||
      !cleanPersonalEmail ||
      !studentDraft.cgpa.trim() ||
      !Number.isFinite(cgpaNum) ||
      cgpaNum < 0 ||
      cgpaNum > 10 ||
      !Number.isInteger(backlogsNum) ||
      backlogsNum < 0 ||
      backlogsNum > 10 ||
      !studentDraft.gender ||
      !studentDraft.stateName
    ) {
      setAuthError(
        "All fields marked with * are mandatory. Please fill in every required field.",
      );
      return;
    }

    if (!normalizePhoneNumber(cleanMobile)) {
      setAuthError(
        "Enter a valid international phone number with country code (e.g. +91 98765 43210).",
      );
      return;
    }

    if (studentDraft.isWorkingProf) {
      if (
        !studentDraft.yearsExp.trim() ||
        !Number.isFinite(yearsExpNum) ||
        yearsExpNum < 0.5 ||
        yearsExpNum > 40 ||
        yearsExpNum * 2 !== Math.round(yearsExpNum * 2) ||
        !studentDraft.presentCompany.trim() ||
        !studentDraft.workLocation.trim() ||
        !studentDraft.currentCtc.trim() ||
        !Number.isFinite(currentCtcNum) ||
        currentCtcNum < 0 ||
        currentCtcNum > 500
      ) {
        setAuthError(
          "Please enter valid Working Professional details. Experience must be 0.5–40 years in 0.5-year increments, and CTC must be between 0 and 500 LPA.",
        );
        return;
      }
    }

    const validDomain = isIitmStudentEmail(normalizedEmail);
    if (!validDomain) {
      setAuthError("Institutional Email must end with study.iitm.ac.in.");
      appendAudit(
        normalizedEmail,
        "STUDENT",
        "STUDENT_REG_DOMAIN_REJECTED",
        "IAM Domain Guard",
        "BLOCKED",
      );
      return;
    }

    if (!googleCredential) {
      const existing = registrations.find(
        (r) => r.email.toLowerCase() === normalizedEmail,
      );

      if (existing) {
        setAuthError(
          `An account with email ${normalizedEmail} already exists (Status: ${existing.status}). Duplicate registration is blocked unless deleted by Placement Admin.`,
        );
        return;
      }

      try {
        const checkRes = await fetch(
          `${API_BASE_URL}/api/v1/auth/check-email?email=${encodeURIComponent(normalizedEmail)}`,
        );

        if (checkRes.ok) {
          const checkData = await checkRes.json();

          if (checkData.exists) {
            setAuthError(
              `An account with email ${normalizedEmail} is already registered in PostgreSQL (Status: ${checkData.approval_status}). Duplicate registration is blocked unless deleted by Placement Admin.`,
            );
            return;
          }
        }
      } catch {
        // Proceed to backend register check if check-email is unreachable.
      }
    }

    const verdict = evaluateStudentEligibility(studentDraft);
    setEligibilityVerdict(verdict);

    if (!verdict.eligible) {
      appendAudit(
        normalizedEmail,
        "STUDENT",
        "ELIGIBILITY_CHECK_FAILED",
        verdict.message,
        "BLOCKED",
      );
      return;
    }

    appendAudit(
      normalizedEmail,
      "STUDENT",
      "ELIGIBILITY_CHECK_PASSED",
      verdict.message,
      "SUCCESS",
    );
    setOnboardingStep("PAYMENT");
  };

  const handleConfirmPaymentAndEnterDashboard = async () => {
    setPaymentProcessing(true);
    const normalizedEmail = studentDraft.email.trim().toLowerCase();
    const cleanFullName = studentDraft.fullName.trim();
    const rollCode = studentDraft.rollNumber.trim().toUpperCase();
    const normalizedMobile = normalizePhoneNumber(studentDraft.mobileNumber);

    if (!normalizedMobile) {
      setAuthError(
        "Enter a valid international phone number with country code (e.g. +91 98765 43210).",
      );
      setPaymentProcessing(false);
      return;
    }

    const isDegreeLevel =
      studentDraft.programLevel === "BSC" || studentDraft.programLevel === "BS";
    const resolvedDsDiploma = isDegreeLevel
      ? true
      : studentDraft.hasDiplomaDataScience;
    const resolvedProgDiploma = isDegreeLevel
      ? true
      : studentDraft.hasDiplomaProgramming;
    const diplomasLabel = [
      resolvedDsDiploma ? "Diploma in Data Science" : null,
      resolvedProgDiploma ? "Diploma in Programming" : null,
    ]
      .filter(Boolean)
      .join(" + ");

    const orgSummary = `${studentDraft.programLevel} (${diplomasLabel || "Degree"}) • ${
      studentDraft.applyingTrack
    } • ${studentDraft.targetDomain} • CGPA ${studentDraft.cgpa || "N/A"} • Payment: PENDING VERIFICATION`;

    let backendUserId = `REG-${101 + registrations.length}`;
    const studentProfile = {
      rollNumber: rollCode,
      program: studentDraft.program,
      currentLevel: studentDraft.programLevel,
      degreeType: studentDraft.degreeType,
      cgpa: studentDraft.cgpa,
      activeBacklogs: studentDraft.activeBacklogs,
      gender: studentDraft.gender,
      personalEmail: studentDraft.personalEmail.trim().toLowerCase(),
      mobileNumber: normalizedMobile,
      state: studentDraft.stateName.trim(),
      category: studentDraft.category,
      isWorkingProfessional: studentDraft.isWorkingProf,
      yearsOfExperience: studentDraft.isWorkingProf
        ? Number(studentDraft.yearsExp)
        : undefined,
      workDomain: studentDraft.isWorkingProf
        ? studentDraft.workDomain
        : undefined,
      presentCompany: studentDraft.isWorkingProf
        ? studentDraft.presentCompany.trim()
        : undefined,
      workLocation: studentDraft.isWorkingProf
        ? studentDraft.workLocation.trim()
        : undefined,
      currentCtcLpa: studentDraft.isWorkingProf
        ? Number(studentDraft.currentCtc)
        : undefined,
      applyingTrack: studentDraft.applyingTrack,
      targetDomain: studentDraft.targetDomain,
    };

    try {
      const isGoogleRegistration = Boolean(googleCredential);

      const endpoint = isGoogleRegistration
        ? "/api/v1/auth/google/complete-profile"
        : "/api/v1/auth/register";

      const body = isGoogleRegistration
        ? {
            credential: googleCredential,
            student_profile: studentProfile,
          }
        : {
            email: normalizedEmail,
            password: studentDraft.password,
            full_name: cleanFullName,
            role: "STUDENT",
            organization_or_dept: orgSummary,
            student_profile: studentProfile,
          };

      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          errorData.detail || `Registration failed (${res.status})`,
        );
      }

      const created = await res.json();

      if (!created.user_id) {
        throw new Error("Registration succeeded but no user ID was returned.");
      }

      backendUserId = created.user_id;
    } catch (error) {
      console.error("Student registration failed:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Unable to submit registration. Please try again.",
      );
      setPaymentProcessing(false);
      return;
    }

    const newRecord: RegistrationRequestRecord = {
      id: backendUserId,
      fullName: cleanFullName,
      email: normalizedEmail,
      role: "STUDENT",
      orgOrDept: orgSummary,
      status: "PENDING",
      paymentStatus: "PENDING",
      submittedAt:
        new Date().toLocaleString("en-IN", { hour12: false }) + " IST",
      studentProfileDetails: {
        personalEmail: studentDraft.personalEmail.trim().toLowerCase(),
        mobileNumber: studentDraft.mobileNumber.trim(),
        cgpa: studentDraft.cgpa.trim(),
        activeBacklogs: studentDraft.activeBacklogs,
        programLevel: studentDraft.programLevel,
        program: studentDraft.program,
        degreeType: studentDraft.degreeType,
        applyingTrack: studentDraft.applyingTrack,
        targetDomain: studentDraft.targetDomain,
        hasDiplomaDataScience: resolvedDsDiploma,
        hasDiplomaProgramming: resolvedProgDiploma,
        gender: studentDraft.gender,
        stateName: studentDraft.stateName,
        category: studentDraft.category,
        isWorkingProf: studentDraft.isWorkingProf,
        yearsExp: studentDraft.isWorkingProf
          ? studentDraft.yearsExp
          : undefined,
        workDomain: studentDraft.isWorkingProf
          ? studentDraft.workDomain
          : undefined,
        presentCompany: studentDraft.isWorkingProf
          ? studentDraft.presentCompany
          : undefined,
        workLocation: studentDraft.isWorkingProf
          ? studentDraft.workLocation
          : undefined,
        currentCtc: studentDraft.isWorkingProf
          ? studentDraft.currentCtc
          : undefined,
      },
    };

    setRegistrations((prev) => [
      newRecord,
      ...prev.filter((r) => r.email.toLowerCase() !== normalizedEmail),
    ]);

    // Pre-populate student dossier fields for when Admin approves login
    setFullName(cleanFullName);
    setPersonalEmail(studentDraft.personalEmail.trim().toLowerCase());
    setMobileNumber(studentDraft.mobileNumber.trim());
    setCgpaInput(studentDraft.cgpa);
    setActiveBacklogs(studentDraft.activeBacklogs);
    setProgramLevel(studentDraft.programLevel);
    setGender(studentDraft.gender);
    setStateName(studentDraft.stateName);
    setCategory(studentDraft.category);
    setDegreeType(studentDraft.degreeType);
    setStudentTargetDomain(studentDraft.targetDomain);
    setStudentApplyingTrack(studentDraft.applyingTrack);
    setIsWorkingProf(studentDraft.isWorkingProf);
    setYearsExp(studentDraft.yearsExp);
    setWorkDomain(studentDraft.workDomain);
    setPresentCompany(studentDraft.presentCompany);
    setWorkLocation(studentDraft.workLocation);
    setCurrentCtc(studentDraft.currentCtc);

    appendAudit(
      normalizedEmail,
      "STUDENT",
      "REGISTRATION_PAYMENT_CONFIRMED",
      `${newRecord.id} (${rollCode}) -> Payment Confirmed; Queued for Admin Approval`,
      "SUCCESS",
    );

    setPaymentProcessing(false);
    resetStudentDraft();
    setRegFullName("");
    setRegOrgOrDept("");
    setEmail(normalizedEmail);
    setPassword("");
    setOnboardingStep("AUTH");
    setAuthMode("SIGN_IN");
    setAuthError(null);
    setAuthNotice(
      `Registration ${newRecord.id} and payment confirmed for ${cleanFullName}. Your account is now PENDING Placement Admin approval before you can sign in.`,
    );
  };

  const handleSaveRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsedCgpa = parseFloat(cgpaInput);
    if (isNaN(parsedCgpa) || parsedCgpa < 0 || parsedCgpa > 10) {
      setRegAlert({
        type: "ERR",
        text: "Enter a valid CGPA between 0.00 and 10.00.",
      });
      return;
    }
    if (!fullName.trim() || !mobileNumber.trim() || !personalEmail.trim()) {
      setRegAlert({
        type: "ERR",
        text: "Full name, mobile number, and personal email ID are required.",
      });
      return;
    }
    if (isWorkingProf) {
      const exp = parseFloat(yearsExp);
      if (isNaN(exp) || exp < 0 || !presentCompany.trim()) {
        setRegAlert({
          type: "ERR",
          text: "Working professionals must provide years of experience, domain, and present company.",
        });
        return;
      }
    }

    setRegAlert({
      type: "OK",
      text: `Registration Dossier Saved (${category} • ${degreeType.replace("_", " ")} • Level ${programLevel} • CGPA ${parsedCgpa.toFixed(
        2,
      )}).`,
    });
    appendAudit(
      user.email,
      user.role,
      "STUDENT_REGISTRATION_SAVED",
      `${fullName} | ${category} | ${degreeType} | ${programLevel} | CGPA ${parsedCgpa.toFixed(2)}`,
      "SUCCESS",
    );
  };

  const handleSaveHandles = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setHandlesSavedBanner(
      "Developer & LinkedIn handles verified and saved to Student Profile.",
    );
    appendAudit(
      user.email,
      user.role,
      "STUDENT_HANDLES_UPDATED",
      `LinkedIn: ${linkedinId || "N/A"} | GitHub: ${githubUsername || "N/A"} | Kaggle: ${kaggleUsername || "N/A"}`,
      "SUCCESS",
    );
  };

  const handleUploadMarksheet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsedDrive = parseGoogleDriveLink(marksheetDriveUrl);
    if (!parsedDrive.isValid) {
      setMarksheetAlert(
        "Invalid Google Drive Link: Upload your downloaded IITM BS Scorecard PDF to Google Drive ('Anyone with the link can view') and paste the share URL.",
      );
      return;
    }
    const parsedCgpa = parseFloat(cgpaInput);
    if (isNaN(parsedCgpa) || parsedCgpa < 0 || parsedCgpa > 10) {
      setMarksheetAlert("Enter a valid CGPA between 0.00 and 10.00.");
      return;
    }
    const record: MarksheetRecord = {
      fileName: `IITM_BS_Scorecard_${parsedCgpa.toFixed(2)}.pdf`,
      driveUrl: parsedDrive.viewUrl,
      fileSize: "Google Drive",
      cgpa: parsedCgpa.toFixed(2),
      uploadedAt:
        new Date().toLocaleTimeString("en-IN", { hour12: false }) + " IST",
    };
    setMarksheet(record);
    setMarksheetDriveUrl("");
    setMarksheetAlert(null);
    appendAudit(
      user.email,
      user.role,
      "BS_SCORECARD_DRIVE_LINKED",
      `${record.fileName} (CGPA ${record.cgpa})`,
      "SUCCESS",
    );
  };

  const handleAddResume = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (resumes.length >= 3) {
      setVaultAlert(
        "BRULE-55 Enforcement: Maximum 3 active resumes allowed per student.",
      );
      appendAudit(
        user.email,
        user.role,
        "BRULE_55_BLOCKED",
        "Attempted 4th active resume",
        "BLOCKED",
      );
      return;
    }
    const parsedDrive = parseGoogleDriveLink(newResumeDriveUrl);
    if (!parsedDrive.isValid) {
      setVaultAlert(
        "Invalid Google Drive Link: Upload your PDF resume to Google Drive ('Anyone with the link can view') and paste the drive.google.com link.",
      );
      return;
    }
    if (!newTarget.trim()) {
      setVaultAlert(
        "Please specify the target role (e.g., Data Scientist, SDE, Core).",
      );
      return;
    }

    const label =
      newResumeTitle.trim() ||
      `${newTarget.trim().replace(/\s+/g, "_")}_Resume_${resumes.length + 1}.pdf`;

    const created: ResumeItem = {
      id: `res-${Date.now()}`,
      title: label,
      targetRole: newTarget.trim(),
      driveUrl: parsedDrive.viewUrl,
      fileSize: "Google Drive",
      updatedAt: "Just now",
      isPrimary: resumes.length === 0,
    };

    setResumes((prev) => [...prev, created]);
    setSelectedResumeIdForApply(created.id);
    setNewResumeTitle("");
    setNewResumeDriveUrl("");
    setNewTarget("");
    setVaultAlert(null);
    appendAudit(
      user.email,
      user.role,
      "RESUME_DRIVE_LINKED",
      `${created.title} (${created.targetRole})`,
      "SUCCESS",
    );
  };

  const handleDeleteResume = (id: string, title: string) => {
    if (!user) return;
    setResumes((prev) => prev.filter((r) => r.id !== id));
    setVaultAlert(null);
    appendAudit(user.email, user.role, "RESUME_ARCHIVED", title, "SUCCESS");
  };

  const toggleModuleComplete = (trackId: string, moduleId: string) => {
    if (!user) return;
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        return {
          ...t,
          modules: t.modules.map((m) => {
            if (m.id !== moduleId) return m;
            const nextState = !m.completed;
            if (nextState) {
              appendAudit(
                user.email,
                user.role,
                "MODULE_COMPLETED",
                `${t.code}: ${m.title}`,
                "SUCCESS",
              );
            }
            return { ...m, completed: nextState };
          }),
        };
      }),
    );
  };

  // Increment 4: Interviews & Offers State (hydrated from PostgreSQL)

  useEffect(() => {
    setJobAlert(null);
    setRecruiterWorkspaceView("MY_DRIVES");
    if (user?.role === "RECRUITER") {
      const matchedReg = registrations.find(
        (r) =>
          r.email.toLowerCase() === user.email.toLowerCase() &&
          r.role === "RECRUITER",
      );
      const derivedCompany = (
        matchedReg?.recruiterProfileDetails?.companyName ||
        matchedReg?.orgOrDept?.split("•")[0]?.split("(")[0] ||
        ""
      ).trim();
      if (derivedCompany) {
        setNewCompany(derivedCompany);
      }
    }
  }, [user?.email, user?.role, registrations]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "iitm_os_applications_v1",
        JSON.stringify(applications),
      );
      localStorage.setItem("iitm_os_interviews_v1", JSON.stringify(interviews));
      localStorage.setItem("iitm_os_offers_v1", JSON.stringify(offers));
    } catch {}
  }, [applications, interviews, offers]);
  const [placementAlert, setPlacementAlert] = useState<{
    type: "OK" | "ERR";
    text: string;
  } | null>(null);

  const [ivAppId, setIvAppId] = useState<string>("");
  const [ivRoundType, setIvRoundType] =
    useState<InterviewRoundOption>("TECHNICAL_1");
  const [ivMode, setIvMode] = useState<"ONLINE_MEET" | "IN_PERSON">(
    "ONLINE_MEET",
  );
  const [ivDateTime, setIvDateTime] = useState<string>("2026-11-24T14:00");
  const [ivMeetingLink, setIvMeetingLink] = useState<string>(
    "https://meet.google.com/iitm-placement-panel",
  );
  const [ivPanelist, setIvPanelist] = useState<string>(
    "Rohan Kulkarni (Staff Engineer)",
  );

  const [ofrAppId, setOfrAppId] = useState<string>("");
  const [ofrCtcLpa, setOfrCtcLpa] = useState<string>("16.50");
  const [ofrJoiningDate, setOfrJoiningDate] = useState<string>("2027-06-15");
  const [ofrExpiresAt, setOfrExpiresAt] = useState<string>("2026-12-10");

  const handleScheduleInterview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const targetApp =
      applications.find((a) => a.id === ivAppId) || applications[0];
    const studentRoll = targetApp ? targetApp.studentRoll : "22F3001234";
    const studentName = targetApp ? targetApp.studentName : fullName;
    const companyName = targetApp
      ? targetApp.companyName
      : "Google Research India";
    const jobTitle = targetApp ? targetApp.jobTitle : "AI/ML Research Fellow";
    const appId = targetApp ? targetApp.id : `APP-${Date.now()}`;

    const proposedMs = new Date(ivDateTime).getTime();
    if (Number.isNaN(proposedMs)) {
      setPlacementAlert({
        type: "ERR",
        text: "Select a valid interview date and time.",
      });
      return;
    }

    // BRULE-31: 45-minute student conflict check
    const conflict = interviews.find(
      (iv) =>
        iv.studentRoll === studentRoll &&
        (iv.status === "SCHEDULED" || iv.status === "CONFIRMED") &&
        Math.abs(new Date(iv.scheduledAt).getTime() - proposedMs) <
          45 * 60 * 1000,
    );
    if (conflict) {
      const msg = `BRULE-31 Conflict: ${studentName} already has an active interview (${conflict.companyName} at ${conflict.scheduledAt.replace("T", " ")}) within 45 minutes.`;
      setPlacementAlert({ type: "ERR", text: msg });
      appendAudit(
        user.email,
        user.role,
        "INTERVIEW_CONFLICT_BLOCKED",
        msg,
        "BLOCKED",
      );
      return;
    }

    const existingForApp = interviews.filter(
      (iv) => iv.applicationId === appId,
    ).length;
    const created: InterviewScheduleRecord = {
      id: `IV-${Math.floor(100 + Math.random() * 900)}`,
      applicationId: appId,
      studentRoll,
      studentName,
      companyName,
      jobTitle,
      roundNumber: existingForApp + 1,
      roundType: ivRoundType,
      mode: ivMode,
      scheduledAt: ivDateTime,
      meetingLink: ivMeetingLink.trim() || "https://meet.google.com/iitm-panel",
      panelistName: ivPanelist.trim() || "Industry Panelist",
      status: "SCHEDULED",
    };
    setInterviews((prev) => [created, ...prev]);
    if (targetApp && targetApp.status === "APPLIED") {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === targetApp.id ? { ...a, status: "SHORTLISTED" } : a,
        ),
      );
    }
    setPlacementAlert({
      type: "OK",
      text: `Scheduled Round ${created.roundNumber} (${created.roundType}) for ${studentName} with ${companyName}.`,
    });
    appendAudit(
      user.email,
      user.role,
      "INTERVIEW_SCHEDULED",
      `${created.id} — ${companyName} (${created.roundType}) for ${studentRoll}`,
      "SUCCESS",
    );
  };

  const handleUpdateInterviewStatus = (
    ivId: string,
    nextStatus: InterviewStatusOption,
  ) => {
    if (!user) return;
    setInterviews((prev) =>
      prev.map((iv) => (iv.id === ivId ? { ...iv, status: nextStatus } : iv)),
    );
    setPlacementAlert({
      type: "OK",
      text: `Interview ${ivId} updated to ${nextStatus}.`,
    });
    appendAudit(
      user.email,
      user.role,
      "INTERVIEW_STATUS_UPDATED",
      `${ivId} -> ${nextStatus}`,
      "SUCCESS",
    );
  };

  const handleIssueOfferLetter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const targetApp =
      applications.find((a) => a.id === ofrAppId) || applications[0];
    const studentRoll = targetApp ? targetApp.studentRoll : "22F3001234";
    const studentName = targetApp ? targetApp.studentName : fullName;
    const companyName = targetApp ? targetApp.companyName : "Fractal Analytics";
    const roleTitle = targetApp
      ? targetApp.jobTitle
      : "Associate Data Scientist";
    const roleType: JobRoleTypeOption = targetApp
      ? targetApp.roleType
      : "FULL_TIME";
    const appId = targetApp ? targetApp.id : `APP-OFR-${Date.now()}`;
    const parsedCtc = parseFloat(ofrCtcLpa);

    if (Number.isNaN(parsedCtc) || parsedCtc <= 0) {
      setPlacementAlert({
        type: "ERR",
        text: "Enter a valid positive CTC / Stipend annualized value in LPA.",
      });
      return;
    }

    const newOffer: OfferLetterRecord = {
      id: `OFR-${Math.floor(100 + Math.random() * 900)}`,
      offerCode: `OFR-2026-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
      applicationId: appId,
      studentRoll,
      studentName,
      companyName,
      roleTitle,
      roleType,
      ctcLpa: parsedCtc,
      joiningDate: ofrJoiningDate,
      expiresAt: ofrExpiresAt,
      status: "ISSUED",
    };
    setOffers((prev) => [newOffer, ...prev]);
    if (targetApp) {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === targetApp.id ? { ...a, status: "OFFERED" } : a,
        ),
      );
    }
    setPlacementAlert({
      type: "OK",
      text: `Issued offer ${newOffer.offerCode} (${companyName} — ₹${parsedCtc.toFixed(2)} LPA) to ${studentName}.`,
    });
    appendAudit(
      user.email,
      user.role,
      "OFFER_LETTER_ISSUED",
      `${newOffer.offerCode} (${companyName}, ₹${parsedCtc.toFixed(2)} LPA) -> ${studentRoll}`,
      "SUCCESS",
    );
  };

  const handleRespondToOffer = (
    offerId: string,
    decision: "ACCEPTED" | "DECLINED",
  ) => {
    if (!user) return;
    const target = offers.find((o) => o.id === offerId);
    if (!target || target.status !== "ISSUED") return;

    // BRULE-35: Single Accepted Full-Time Offer Lock
    if (decision === "ACCEPTED" && target.roleType === "FULL_TIME") {
      const alreadyAcceptedFt = offers.find(
        (o) =>
          o.studentRoll === target.studentRoll &&
          o.roleType === "FULL_TIME" &&
          o.status === "ACCEPTED",
      );
      if (alreadyAcceptedFt) {
        const msg = `BRULE-35 Lock: Already accepted full-time offer from ${alreadyAcceptedFt.companyName} (${alreadyAcceptedFt.offerCode}).`;
        setPlacementAlert({ type: "ERR", text: msg });
        appendAudit(
          user.email,
          user.role,
          "OFFER_ACCEPT_BLOCKED",
          msg,
          "BLOCKED",
        );
        return;
      }
      setIsPlaced(true);
    }

    setOffers((prev) =>
      prev.map((o) => {
        if (o.id === offerId) {
          return {
            ...o,
            status: decision,
            remarks:
              decision === "ACCEPTED"
                ? "Accepted via IITM BS Placement Portal"
                : "Declined by candidate",
          };
        }
        if (
          decision === "ACCEPTED" &&
          target.roleType === "FULL_TIME" &&
          o.studentRoll === target.studentRoll &&
          o.roleType === "FULL_TIME" &&
          o.status === "ISSUED"
        ) {
          return {
            ...o,
            status: "DECLINED",
            remarks: "Auto-closed under BRULE-35 Single Full-Time Offer Policy",
          };
        }
        return o;
      }),
    );

    setPlacementAlert({
      type: "OK",
      text:
        decision === "ACCEPTED"
          ? `Offer ${target.offerCode} from ${target.companyName} ACCEPTED! Placement status updated.`
          : `Offer ${target.offerCode} from ${target.companyName} declined.`,
    });
    appendAudit(
      user.email,
      user.role,
      `OFFER_${decision}`,
      `${target.offerCode} (${target.companyName})`,
      "SUCCESS",
    );
  };

  const handleAddQuestionToBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const opts = [qbOpt0.trim(), qbOpt1.trim(), qbOpt2.trim(), qbOpt3.trim()];
    if (!qbPrompt.trim() || opts.some((o) => !o)) {
      setQbBanner({
        type: "ERR",
        text: "Provide the question prompt and all 4 options.",
      });
      return;
    }
    const newItem: BankQuestionItem = {
      id: `custom-${Date.now()}`,
      domain: qbDomain,
      track: qbTrack,
      prompt: qbPrompt.trim(),
      options: opts,
      correctIndex: qbCorrectIdx,
    };
    setQuestionBank((prev) => [newItem, ...prev]);
    setQbPrompt("");
    setQbOpt0("");
    setQbOpt1("");
    setQbOpt2("");
    setQbOpt3("");
    setQbCorrectIdx(0);
    setQbBanner({
      type: "OK",
      text: `Added to ${qbDomain.replace("_", " ")} • ${qbTrack.replace(
        "_",
        " ",
      )} Question Bank!`,
    });
    appendAudit(
      user.email,
      user.role,
      "QUESTION_BANK_ADDED",
      `${qbDomain} / ${qbTrack}: "${newItem.prompt.slice(0, 48)}..."`,
      "SUCCESS",
    );
  };

  const handleCreateQuestionDirect = (item: Omit<BankQuestionItem, "id">) => {
    if (!user) return;
    const newItem: BankQuestionItem = {
      ...item,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setQuestionBank((prev) => [newItem, ...prev]);
    setQbBanner({
      type: "OK",
      text: `Added question to ${item.domain.replace("_", " ")} • ${
        item.track === "INTERNSHIP" ? "Internship" : "Full-Time Placement"
      } Question Bank!`,
    });
    appendAudit(
      user.email,
      user.role,
      "QUESTION_BANK_ADDED",
      `${item.domain} / ${item.track}: "${newItem.prompt.slice(0, 48)}..."`,
      "SUCCESS",
    );
  };

  const handleUpdateQuestionInBank = (updated: BankQuestionItem) => {
    if (!user) return;
    setQuestionBank((prev) =>
      prev.map((q) => (q.id === updated.id ? updated : q)),
    );
    setQbBanner({
      type: "OK",
      text: `Updated question ${updated.id} in ${updated.domain.replace("_", " ")} bank.`,
    });
    appendAudit(
      user.email,
      user.role,
      "QUESTION_BANK_UPDATED",
      `Updated ${updated.id} (${updated.domain} / ${updated.track})`,
      "SUCCESS",
    );
  };

  const handleDeleteQuestionFromBank = (questionId: string) => {
    if (!user) return;
    try {
      const raw = localStorage.getItem("iitm_os_deleted_qb_ids_v1");
      const arr: string[] = raw ? JSON.parse(raw) : [];
      if (!arr.includes(questionId)) {
        localStorage.setItem(
          "iitm_os_deleted_qb_ids_v1",
          JSON.stringify([...arr, questionId]),
        );
      }
    } catch {}
    setQuestionBank((prev) => prev.filter((q) => q.id !== questionId));
    setQbBanner({
      type: "OK",
      text: `Removed question ${questionId} from Question Bank.`,
    });
    appendAudit(
      user.email,
      user.role,
      "QUESTION_BANK_DELETED",
      `Deleted question ${questionId}`,
      "SUCCESS",
    );
  };

  const handleDownloadQuestionBankCsv = (
    domainFilter = "ALL",
    trackFilter = "ALL",
  ) => {
    const filtered = questionBank.filter((q) => {
      if (domainFilter !== "ALL" && q.domain !== domainFilter) return false;
      if (trackFilter !== "ALL" && q.track !== trackFilter) return false;
      return true;
    });
    const escapeCsv = (val: string) =>
      `"${String(val || "").replace(/"/g, '""')}"`;
    const letters = ["A", "B", "C", "D"];
    const rows = [
      "ID,Question,Option A,Option B,Option C,Option D,Correct Answer,Domain,Track",
      ...filtered.map((q) =>
        [
          escapeCsv(q.id),
          escapeCsv(q.prompt),
          escapeCsv(q.options[0] || ""),
          escapeCsv(q.options[1] || ""),
          escapeCsv(q.options[2] || ""),
          escapeCsv(q.options[3] || ""),
          escapeCsv(letters[q.correctIndex] || "A"),
          escapeCsv(q.domain),
          escapeCsv(q.track === "INTERNSHIP" ? "INTERNSHIP" : "FULL_TIME"),
        ].join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const suffix =
      domainFilter === "ALL"
        ? "all_4_banks"
        : `${domainFilter.toLowerCase()}_${trackFilter.toLowerCase()}`;
    a.download = `iitm_question_bank_${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStartRandomQuiz = () => {
    if (!user) return;
    if (activeTrack.attemptsUsed >= activeTrack.maxAttempts) {
      setQuizBanner({
        type: "BLOCKED",
        text: `BRULE-12 Enforcement: Maximum ${activeTrack.maxAttempts} assessment attempts exhausted for ${activeTrack.code}.`,
      });
      return;
    }
    const pool = questionBank.filter(
      (q) => q.domain === activeTrack.domain && q.track === activeTrack.track,
    );
    const randomFifteen = drawRandomQuestions(pool, QUESTIONS_PER_QUIZ);
    setDrawnQuestions(randomFifteen);
    setQuizAnswers({});
    setQuizBanner(null);
    setSecondsLeft(QUIZ_DURATION_SECONDS);
    setIsQuizActive(true);
    appendAudit(
      user.email,
      user.role,
      "ASSESSMENT_SESSION_STARTED",
      `${activeTrack.code} • Randomly drew ${randomFifteen.length}/${pool.length} questions (30:00 timer)`,
      "SUCCESS",
    );
  };

  const handleSubmitQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    const unanswered = drawnQuestions.some(
      (q) => quizAnswers[q.id] === undefined,
    );
    if (unanswered) {
      setQuizBanner({
        type: "FAIL",
        text: `Please answer all ${drawnQuestions.length} randomly selected questions before submitting.`,
      });
      return;
    }
    finalizeQuizAttempt("NORMAL");
  };

  const handleSaveExaminerEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const skills = evalSkillsets
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (skills.length === 0) {
      setEvalBanner({
        type: "ERR",
        text: "Specify at least one observed skillset.",
      });
      return;
    }

    const tasks = isPlacementReady
      ? []
      : remedialTasksText
          .split("\n")
          .map((t) => t.trim())
          .filter(Boolean);

    if (!isPlacementReady && tasks.length === 0) {
      setEvalBanner({
        type: "ERR",
        text: "BRULE-18: When student is marked Not Ready, please mention the list of tasks the student should do.",
      });
      return;
    }

    const activeSlot = oneOnOneSlots.find(
      (s) => s.id === selectedSlotIdForEval,
    );

    if (!activeSlot) {
      setEvalBanner({
        type: "ERR",
        text: "Select an assigned one-on-one session before submitting the evaluation.",
      });
      return;
    }

    if (
      !["SCHEDULED", "ALLOTTED"].includes(activeSlot.status) ||
      String(activeSlot.instructorEmail || "")
        .trim()
        .toLowerCase() !== user.email.trim().toLowerCase()
    ) {
      setEvalBanner({
        type: "ERR",
        text: "This session is not approved and assigned to your examiner account.",
      });
      return;
    }

    const slotRoll = String(activeSlot.studentEmail || "")
      .split("@")[0]
      .trim()
      .toUpperCase();

    const cleanRoll = slotRoll.slice(0, 32);

    if (cleanRoll.length < 2) {
      setEvalBanner({
        type: "ERR",
        text: "The assigned session has an invalid student roll number.",
      });
      return;
    }

    const evaluatedStudentLabel = `${activeSlot.studentName} • Roll ${slotRoll} (${activeSlot.studentEmail})`;

    const completedStamp =
      new Date().toLocaleDateString("en-IN") +
      " " +
      new Date().toLocaleTimeString("en-IN", { hour12: false }) +
      " IST";

    setEvalBanner({
      type: "OK",
      text: "Submitting evaluation to the server...",
    });

    try {
      // The dedicated backend endpoint is authoritative for evaluations.
      const res = await apiFetch(
        `${API_BASE_URL}/api/v1/training/examiner/evaluations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            student_roll_number: cleanRoll,
            slot_id: activeSlot.id,
            skillsets_observed: skills,
            programming_rating: progRating,
            data_science_rating: dsRating,
            communication_rating: commRating,
            is_placement_ready: isPlacementReady,
            performing_exceptionally_good: performingExceptionallyGood,
            remedial_tasks: tasks,
            examiner_notes: examinerNotes.trim(),
          }),
        },
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const detail =
          typeof errorData.detail === "string"
            ? errorData.detail
            : "The server rejected the evaluation.";

        setEvalBanner({
          type: "ERR",
          text: `Evaluation was not saved: ${detail}`,
        });
        return;
      }

      // Only update local state after backend confirmation.
      const record: ExaminerEvaluationRecord = {
        id: `EVAL-${Date.now()}`,
        slotId: activeSlot.id,
        studentRoll: cleanRoll,
        examinerEmail: user.email,
        skillsets: skills,
        programmingRating: progRating,
        dataScienceRating: dsRating,
        communicationRating: commRating,
        isPlacementReady,
        performingExceptionallyGood,
        remedialTasks: tasks,
        notes: examinerNotes.trim(),
        evaluatedAt: completedStamp,
      };

      const nextEvaluations = [
        record,
        ...evaluations.filter((ev) => ev.slotId !== activeSlot.id),
      ];

      const updatedSlots = oneOnOneSlots.map((slot) =>
        slot.id === activeSlot.id
          ? {
              ...slot,
              status: "COMPLETED" as const,
              instructorFeedback:
                examinerNotes.trim() ||
                (isPlacementReady
                  ? "Cleared 1-on-1 Viva with strong technical & communication readiness."
                  : "Completed 1-on-1 Viva — please complete the assigned remedial tasks before re-evaluation."),
              isPlacementReady,
              programmingRating: progRating,
              dataScienceRating: dsRating,
              communicationRating: commRating,
              remedialTasks: tasks,
              completedAt: completedStamp,
            }
          : slot,
      );

      setEvaluations(nextEvaluations);
      setOneOnOneSlots(updatedSlots);
      setSelectedSlotIdForEval("");

      try {
        localStorage.setItem(
          "iitm_os_examiner_evaluations_v1",
          JSON.stringify(nextEvaluations),
        );
        localStorage.setItem(
          "iitm_os_one_on_one_slots_v1",
          JSON.stringify(updatedSlots),
        );
      } catch {}

      appendAudit(
        user.email,
        user.role,
        "EXAMINER_INTERVIEW_EVALUATED",
        `Prog ${progRating}/5 | DS ${dsRating}/5 | Comm ${commRating}/5 | Ready: ${
          isPlacementReady ? "Yes" : "No"
        } | Exceptional: ${performingExceptionallyGood ? "Yes" : "No"}`,
        "SUCCESS",
      );

      setEvalBanner({
        type: "OK",
        text: `1-on-1 Viva Completed & Feedback Published for ${evaluatedStudentLabel} (${
          isPlacementReady
            ? "Placement Ready"
            : "Not Ready — Remedial Tasks Assigned"
        }).`,
      });
    } catch (error) {
      setEvalBanner({
        type: "ERR",
        text:
          error instanceof Error
            ? `Evaluation submission failed: ${error.message}`
            : "Evaluation submission failed. Please try again.",
      });
    }
  };

  const ingestParsedSlotRows = async (
    rawRows: Record<string, unknown>[],
    sourceLabel: string,
  ): Promise<boolean> => {
    const normalizeKey = (k: string) =>
      k.toLowerCase().replace(/[^a-z0-9]/g, "");

    const directAssignments: Array<{
      student_email?: string;
      student_roll_number?: string;
      instructor_email: string;
      date: string;
      slot_time: string;
    }> = [];

    type ExaminerPoolSlot = {
      id: string;
      instructor: string;
      instructorEmail: string;
      date: string;
      slotTime: string;
      domain: string;
      status: "OPEN" | "REQUESTED" | "ALLOTTED";
      requestedByEmail?: string;
      requestedByName?: string;
    };

    const poolRows: ExaminerPoolSlot[] = [];
    const validationErrors: string[] = [];
    const seenPoolKeys = new Set<string>();

    rawRows.forEach((row, idx) => {
      const mapped: Record<string, string> = {};

      Object.entries(row).forEach(([k, v]) => {
        mapped[normalizeKey(k)] = String(v ?? "").trim();
      });

      const studentEmail =
        mapped["studentemail"] || mapped["email"] || mapped["mail"] || "";

      const studentName = mapped["studentname"] || mapped["student"] || "";

      const studentRollNumber =
        mapped["studentrollnumber"] ||
        mapped["rollnumber"] ||
        mapped["roll"] ||
        "";

      let date =
        mapped["date"] ||
        mapped["slotdate"] ||
        mapped["vivadate"] ||
        mapped["availabledate"] ||
        "";

      if (/^\d+(\.\d+)?$/.test(date)) {
        const serial = Math.floor(Number(date));
        const utcDays = serial - 25569;
        const dt = new Date(utcDays * 86400 * 1000);

        if (!Number.isNaN(dt.getTime())) {
          date = dt.toISOString().slice(0, 10);
        }
      } else if (/^\d{2}-\d{2}-\d{4}$/.test(date)) {
        const [dd, mm, yyyy] = date.split("-");
        date = `${yyyy}-${mm}-${dd}`;
      } else if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(date)) {
        const [p1, p2, p3] = date.split("/");
        const yyyy = p3.length === 2 ? `20${p3}` : p3;
        const mm = p1.padStart(2, "0");
        const dd = p2.padStart(2, "0");
        date = `${yyyy}-${mm}-${dd}`;
      }

      const slotTime =
        mapped["slottime"] ||
        mapped["timeslot"] ||
        mapped["time"] ||
        mapped["slot"] ||
        "";

      const instructor =
        mapped["instructor"] ||
        mapped["examiner"] ||
        mapped["examinername"] ||
        mapped["name"] ||
        mapped["mentor"] ||
        mapped["panelist"] ||
        "";

      const domain = mapped["domain"] || mapped["track"] || "Data Science";

      const instructorEmail =
        mapped["examineremail"] || mapped["instructoremail"] || "";

      // Mode A: Examiner Availability
      if (!studentEmail && !studentName && !studentRollNumber) {
        if (!Object.values(mapped).some((value) => value.trim())) return;

        const rowNumber = idx + 2;
        const missing: string[] = [];

        if (!instructor) missing.push("Instructor");
        if (!instructorEmail) missing.push("Examiner Email");
        if (!date) missing.push("Date");
        if (!slotTime) missing.push("Slot Time");

        if (missing.length > 0) {
          validationErrors.push(
            `Row ${rowNumber}: missing ${missing.join(", ")}.`,
          );
          return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(instructorEmail)) {
          validationErrors.push(
            `Row ${rowNumber}: invalid Examiner Email (${instructorEmail}).`,
          );
          return;
        }

        const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

        if (!dateMatch) {
          validationErrors.push(`Row ${rowNumber}: Date must be YYYY-MM-DD.`);
          return;
        }

        const year = Number(dateMatch[1]);
        const month = Number(dateMatch[2]);
        const day = Number(dateMatch[3]);
        const parsedDate = new Date(year, month - 1, day);

        if (
          parsedDate.getFullYear() !== year ||
          parsedDate.getMonth() !== month - 1 ||
          parsedDate.getDate() !== day
        ) {
          validationErrors.push(
            `Row ${rowNumber}: invalid calendar date (${date}).`,
          );
          return;
        }

        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        if (date < today) {
          validationErrors.push(
            `Row ${rowNumber}: past dates are not allowed.`,
          );
          return;
        }

        const poolKey = `${instructorEmail.toLowerCase()}|${date}|${slotTime.toLowerCase()}`;

        if (seenPoolKeys.has(poolKey)) {
          validationErrors.push(
            `Row ${rowNumber}: duplicate Examiner, Date and Slot Time.`,
          );
          return;
        }

        seenPoolKeys.add(poolKey);

        poolRows.push({
          id: `EXPOOL-${Date.now()}-${idx + 1}`,
          instructor,
          instructorEmail: instructorEmail.toLowerCase(),
          date,
          slotTime,
          domain,
          status: "OPEN",
        });

        return;
      }

      // Mode B: Direct Student Allotment
      const rowNumber = idx + 2;

      if (!date || !slotTime || !instructor) {
        validationErrors.push(
          `Row ${rowNumber}: direct appointment requires Date, Slot Time and Instructor.`,
        );
        return;
      }

      if (!studentEmail && !studentRollNumber) {
        validationErrors.push(
          `Row ${rowNumber}: student email or roll number is required.`,
        );
        return;
      }

      if (studentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
        validationErrors.push(
          `Row ${rowNumber}: invalid student email (${studentEmail}).`,
        );
        return;
      }

      const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

      if (!dateMatch) {
        validationErrors.push(`Row ${rowNumber}: Date must be YYYY-MM-DD.`);
        return;
      }

      const year = Number(dateMatch[1]);
      const month = Number(dateMatch[2]);
      const day = Number(dateMatch[3]);
      const parsedDate = new Date(year, month - 1, day);

      if (
        parsedDate.getFullYear() !== year ||
        parsedDate.getMonth() !== month - 1 ||
        parsedDate.getDate() !== day
      ) {
        validationErrors.push(
          `Row ${rowNumber}: invalid calendar date (${date}).`,
        );
        return;
      }

      const examiner = registrations.find((r) => {
        if (r.role !== "EXAMINER" || r.status !== "APPROVED") {
          return false;
        }

        if (instructorEmail) {
          return (
            r.email.trim().toLowerCase() ===
            instructorEmail.trim().toLowerCase()
          );
        }

        return (
          r.fullName.trim().toLowerCase() === instructor.trim().toLowerCase()
        );
      });

      if (!examiner) {
        validationErrors.push(
          `Row ${rowNumber}: approved registered examiner not found for ${instructor}.`,
        );
        return;
      }

      directAssignments.push({
        ...(studentEmail ? { student_email: studentEmail.toLowerCase() } : {}),
        ...(studentRollNumber
          ? { student_roll_number: studentRollNumber.toUpperCase() }
          : {}),
        instructor_email: examiner.email.toLowerCase(),
        date,
        slot_time: slotTime,
      });
    });

    // The forEach callback ends above. Validation is outside it.
    if (validationErrors.length > 0) {
      setSlotUploadAlert({
        type: "ERR",
        text: `Upload rejected. ${validationErrors.slice(0, 8).join(" ")} ${
          validationErrors.length > 8
            ? `And ${validationErrors.length - 8} more error(s).`
            : ""
        }`,
      });
      return false;
    }
    if (poolRows.length > 0 && directAssignments.length > 0) {
      setSlotUploadAlert({
        type: "ERR",
        text: "Please upload examiner availability and direct student appointments separately. They are processed as separate transactions.",
      });
      return false;
    }
    if (poolRows.length === 0 && directAssignments.length === 0) {
      setSlotUploadAlert({
        type: "ERR",
        text: "No valid rows found in the uploaded data.",
      });
      return false;
    }

    try {
      let allottedSlots: OneOnOneSlotRecord[] = [];

      if (directAssignments.length > 0) {
        const res = await apiFetch(
          "/api/v1/portal-state/examiner-slots/bulk-allot",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slots: directAssignments }),
          },
        );

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(
            typeof data.detail === "string"
              ? data.detail
              : `Direct appointment import failed (HTTP ${res.status}).`,
          );
        }

        if (
          !Array.isArray(data.slots) ||
          data.slots.length !== directAssignments.length
        ) {
          throw new Error(
            "Backend returned an incomplete appointment response. Please refresh before retrying.",
          );
        }

        allottedSlots = data.slots as OneOnOneSlotRecord[];

        setOneOnOneSlots((prev) => {
          const updated = [...prev];

          allottedSlots.forEach((item) => {
            const existingIdx = updated.findIndex(
              (s) =>
                s.id === item.id ||
                (s.studentEmail?.trim().toLowerCase() ===
                  item.studentEmail?.trim().toLowerCase() &&
                  ["ALLOTTED", "SCHEDULED"].includes(s.status)),
            );

            if (existingIdx >= 0) {
              updated[existingIdx] = item;
            } else {
              updated.unshift(item);
            }
          });

          return updated;
        });
      }

      if (poolRows.length > 0) {
        const availabilityRes = await apiFetch(
          "/api/v1/portal-state/examiner-slots/availability/bulk",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              slots: poolRows.map((slot) => ({
                id: slot.id,
                instructorEmail: slot.instructorEmail,
                date: slot.date,
                slotTime: slot.slotTime,
              })),
            }),
          },
        );

        const availabilityData = await availabilityRes.json().catch(() => ({}));

        if (!availabilityRes.ok) {
          throw new Error(
            typeof availabilityData.detail === "string"
              ? availabilityData.detail
              : `Examiner availability import failed (HTTP ${availabilityRes.status}).`,
          );
        }

        if (
          !Array.isArray(availabilityData.slots) ||
          availabilityData.slots.length !== poolRows.length
        ) {
          throw new Error(
            "Backend returned an incomplete availability response. Refresh before retrying.",
          );
        }

        setExaminerSlots((prev) => {
          const existingIds = new Set(prev.map((slot) => slot.id));
          const additions = availabilityData.slots.filter(
            (slot: any) => !existingIds.has(slot.id),
          );
          return [...prev, ...additions];
        });
      }

      const messages: string[] = [];

      if (poolRows.length > 0) {
        messages.push(
          `Published ${poolRows.length} availability slot(s) as OPEN`,
        );
      }

      if (allottedSlots.length > 0) {
        messages.push(
          `Allotted ${allottedSlots.length} appointment(s) as ALLOTTED`,
        );
      }

      setSlotUploadAlert({
        type: "OK",
        text: `${messages.join(". ")} from ${sourceLabel}.`,
      });

      if (user && allottedSlots.length > 0) {
        appendAudit(
          user.email,
          user.role,
          "ONE_ON_ONE_SLOTS_BULK_UPLOADED",
          `${allottedSlots.length} direct appointment(s) imported via ${sourceLabel}`,
          "SUCCESS",
        );
      }

      return true;
    } catch (error) {
      setSlotUploadAlert({
        type: "ERR",
        text:
          error instanceof Error
            ? error.message
            : "Unable to import appointment rows. Please try again.",
      });

      return false;
    }
  };

  const handleSpreadsheetSlotFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        firstSheet,
        {
          defval: "",
          raw: false,
        },
      );
      await ingestParsedSlotRows(rows, file.name);
    } catch {
      setSlotUploadAlert({
        type: "ERR",
        text: "Could not parse spreadsheet. Please upload a valid .csv, .xlsx, or .xls file.",
      });
    } finally {
      e.target.value = "";
    }
  };

  const handlePasteSlotRowsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotPasteText.trim()) return;
    try {
      const wb = XLSX.read(slotPasteText.trim(), { type: "string" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
        raw: false,
      });
      const succeeded = await ingestParsedSlotRows(
        rows,
        "Pasted Spreadsheet Table",
      );

      if (succeeded) {
        setSlotPasteText("");
      }
    } catch {
      setSlotUploadAlert({
        type: "ERR",
        text: "Failed to parse pasted rows. Include header row: Email, Student Name, Date, Slot Time, Instructor.",
      });
    }
  };

  const handleAddSingleSlot = async (e: React.FormEvent) => {
    e.preventDefault();

    if (
      !manualSlotEmail.trim() ||
      !manualSlotName.trim() ||
      !manualSlotDate.trim() ||
      !manualSlotTime.trim() ||
      !manualSlotInstructor.trim()
    ) {
      setSlotUploadAlert({
        type: "ERR",
        text: "Fill in all 5 fields (Email, Student Name, Date, Slot Time, Instructor).",
      });
      return;
    }

    const examiner = registrations.find(
      (r) =>
        r.role === "EXAMINER" &&
        r.status === "APPROVED" &&
        r.fullName.trim().toLowerCase() ===
          manualSlotInstructor.trim().toLowerCase(),
    );

    if (!examiner) {
      setSlotUploadAlert({
        type: "ERR",
        text: "Selected examiner is not an approved registered examiner. External examiners cannot be directly allotted.",
      });
      return;
    }

    await ingestParsedSlotRows(
      [
        {
          Email: manualSlotEmail.trim(),
          "Student Name": manualSlotName.trim(),
          Date: manualSlotDate.trim(),
          "Slot Time": manualSlotTime.trim(),
          Instructor: examiner.fullName,
          "Examiner Email": examiner.email,
        },
      ],
      "Manual Slot Entry",
    );

    // Clear fields only after successful processing.
    if (slotUploadAlert?.type !== "ERR") {
      setManualSlotEmail("");
      setManualSlotName("");
      setManualSlotDate("");
      setManualSlotTime("");
    }
  };

  const handleDownloadSampleSlotsCsv = () => {
    const csvContent = [
      "Instructor,Examiner Email,Date,Slot Time,Domain",
      "Lalit,lalit@iitm.ac.in,2026-12-28,10:00 AM - 10:30 AM IST,Data Science",
      "Lalit,lalit@iitm.ac.in,2026-12-29,10:30 AM - 11:00 AM IST,Data Science",
      "Lalit,lalit@iitm.ac.in,2026-12-30,11:30 AM - 12:00 PM IST,Data Science",
      "Dr. R. Subramanian,subbu@iitm.ac.in,2026-12-31,02:00 PM - 02:30 PM IST,Software Development",
      "Dr. R. Subramanian,subbu@iitm.ac.in,2027-01-01,02:30 PM - 03:00 PM IST,Software Development",
      "Dr. R. Subramanian,subbu@iitm.ac.in,2027-01-02,10:00 AM - 10:30 AM IST,AI & Machine Learning",
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "iitm_examiner_availability_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  // Increment 3: Live Eligibility Engine Evaluation (BRULE-21 to BRULE-25)
  const computeTrainingAndActivityProgress = () => {
    const l1Stages = trainingStages.filter((s) => s.level === 1);
    const l1Max = l1Stages.reduce((acc, s) => acc + s.maxMarks, 0);
    const l1Obt = l1Stages.reduce((acc, s) => acc + s.obtainedMarks, 0);
    const l1Pct = l1Max ? (l1Obt / l1Max) * 100 : 0;
    const l1StagesPassed = l1Stages.every(
      (s) => s.obtainedMarks >= s.minRequired,
    );
    const l1Passed = l1StagesPassed && l1Pct >= 80;

    const l2Stages = trainingStages.filter((s) => s.level === 2);
    const l2Max = l2Stages.reduce((acc, s) => acc + s.maxMarks, 0);
    const l2Obt = l2Stages.reduce((acc, s) => acc + s.obtainedMarks, 0);
    const l2Pct = l2Max ? (l2Obt / l2Max) * 100 : 0;
    const l2StagesPassed = l2Stages.every(
      (s) => s.obtainedMarks >= s.minRequired,
    );
    const l2Passed = l2StagesPassed && l2Pct >= 60;

    const l3TechTest = trainingStages.find((s) => s.id === "L3-S1")!;
    const l3AiMock = trainingStages.find((s) => s.id === "L3-S2")!;
    const l3OneOnOne = trainingStages.find((s) => s.id === "L3-S3")!;
    const l3PreSessionPassed =
      l3TechTest.obtainedMarks >= l3TechTest.minRequired &&
      l3AiMock.statusText === "Hire";

    // Filter valid activity submissions (within 1-year validity)
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const activeRollForPoints = resolveActiveStudentRoll();
    const validSubmittedIds = new Set(
      activitySubmissions
        .filter((sub) => {
          const subRoll = (sub.studentEmail || "")
            .split("@")[0]
            .trim()
            .toUpperCase();
          return (
            subRoll === activeRollForPoints &&
            sub.reviewStatus === "APPROVED" &&
            new Date(sub.completedDate) >= oneYearAgo
          );
        })
        .map((sub) => sub.activityId),
    );

    const table1Points = ACTIVITY_CATALOG.filter(
      (a) => a.table === "TABLE_1" && validSubmittedIds.has(a.id),
    ).reduce((sum, a) => sum + a.points, 0);

    const table2Points = ACTIVITY_CATALOG.filter(
      (a) =>
        a.table === "TABLE_2" &&
        a.domain === studentTargetDomain &&
        validSubmittedIds.has(a.id),
    ).reduce((sum, a) => sum + a.points, 0);

    const table3Points = ACTIVITY_CATALOG.filter(
      (a) =>
        a.table === "TABLE_3" &&
        a.domain === studentTargetDomain &&
        validSubmittedIds.has(a.id),
    ).reduce((sum, a) => sum + a.points, 0);

    const requiredTotalPoints = studentApplyingTrack === "INTERNSHIP" ? 25 : 50;
    const earnedPointsForTrack =
      studentApplyingTrack === "INTERNSHIP"
        ? table1Points + table2Points
        : table1Points + table2Points + table3Points;

    const internshipPointsMet =
      table1Points >= 10 &&
      table2Points >= 15 &&
      table1Points + table2Points >= 25;
    const fullTimePointsMet =
      table1Points >= 10 &&
      table2Points >= 15 &&
      table3Points >= 25 &&
      table1Points + table2Points + table3Points >= 50;

    const meetsTableMinimums =
      studentApplyingTrack === "INTERNSHIP"
        ? internshipPointsMet
        : fullTimePointsMet;

    const matchingDomainTracks = tracks.filter(
      (t) => t.domain === studentTargetDomain,
    );
    const internshipTrackObj = matchingDomainTracks.find(
      (t) => t.track === "INTERNSHIP",
    );
    const fullTimeTrackObj = matchingDomainTracks.find(
      (t) => t.track !== "INTERNSHIP",
    );

    const hasInternshipBadge = internshipTrackObj
      ? badges.some(
          (b) => b.courseCode === internshipTrackObj.code && b.scorePct >= 75,
        )
      : false;
    const hasFullTimeBadge = fullTimeTrackObj
      ? badges.some(
          (b) => b.courseCode === fullTimeTrackObj.code && b.scorePct >= 75,
        )
      : false;

    const domainTrackQuizPassed =
      studentApplyingTrack === "INTERNSHIP"
        ? hasInternshipBadge
        : studentApplyingTrack === "FULL_TIME"
          ? hasFullTimeBadge
          : hasInternshipBadge || hasFullTimeBadge;

    const eligibleForOneOnOne =
      l1Passed && l2Passed && l3PreSessionPassed && meetsTableMinimums;
    const studentEval = evaluations.find(
      (ev) =>
        String(ev.studentRoll || "")
          .trim()
          .toUpperCase() === activeRollForPoints,
    );
    const oneOnOneCleared = studentEval
      ? Boolean(studentEval.isPlacementReady)
      : l3OneOnOne.statusText === "Yes";
    const overallPlacementReady =
      eligibleForOneOnOne && domainTrackQuizPassed && oneOnOneCleared;

    return {
      l1Obt,
      l1Max,
      l1Pct,
      l1Passed,
      l2Obt,
      l2Max,
      l2Pct,
      l2Passed,
      l3PreSessionPassed,
      table1Points,
      table2Points,
      table3Points,
      earnedPointsForTrack,
      requiredTotalPoints,
      meetsTableMinimums,
      eligibleForOneOnOne,
      oneOnOneCleared,
      overallPlacementReady,
    };
  };

  const handleLogActivityPoint = (e: React.FormEvent) => {
    e.preventDefault();
    setActivityAlert(null);
    const parsedDrive = parseGoogleDriveLink(activityProofUrl);
    if (!parsedDrive.isValid) {
      setActivityAlert(
        "Invalid Google Drive Link: Please upload your PDF or JPG to Google Drive (@ds.study.iitm.ac.in), enable 'Anyone with the link can view', and paste the drive.google.com share URL.",
      );
      return;
    }
    const item = ACTIVITY_CATALOG.find((a) => a.id === selectedActivityToLog);
    if (!item) return;

    const cleanLabel =
      activityEvidenceLabel.trim() ||
      `Google Drive • ${item.title} (${parsedDrive.fileId ? `ID: ${parsedDrive.fileId.slice(0, 8)}...` : "Shared File"})`;

    setActivitySubmissions((prev) => {
      const filtered = prev.filter((s) => s.activityId !== item.id);
      return [
        {
          id: `ACT-${Math.floor(205 + Math.random() * 790)}`,
          studentName: fullName || user?.name || "Student",
          studentEmail: user?.email || "student@ds.study.iitm.ac.in",
          activityId: item.id,
          evidenceFileName: cleanLabel,
          evidenceFileType: "GDRIVE",
          evidenceFileSize: "Google Drive",
          proofUrl: parsedDrive.viewUrl,
          completedDate: activityCompletedDate || "2026-11-15",
          reviewStatus: "PENDING_COORDINATOR",
        },
        ...filtered,
      ];
    });
    setActivityProofUrl("");
    setActivityEvidenceLabel("");
    appendAudit(
      user?.email || "student@ds.study.iitm.ac.in",
      user?.role || "STUDENT",
      "GDRIVE_EVIDENCE_SUBMITTED",
      `${item.title} -> Google Drive Link submitted for Training Coordinator review`,
      "SUCCESS",
    );
  };

  const handleCoordinatorReviewActivity = (
    submissionId: string,
    decision: "APPROVED" | "REJECTED",
    note?: string,
  ) => {
    setActivitySubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId
          ? {
              ...sub,
              reviewStatus: decision,
              reviewerNote:
                note ||
                (decision === "APPROVED"
                  ? "Evidence verified by IIC Training Coordinator"
                  : "Evidence unclear or invalid — re-upload valid PDF/JPG"),
            }
          : sub,
      ),
    );
    appendAudit(
      user?.email || "coordinator@iitm.ac.in",
      "PLACEMENT_COORDINATOR",
      `ACTIVITY_${decision}`,
      `Submission ${submissionId} marked ${decision}`,
      "SUCCESS",
    );
  };

  const handleCoordinatorUpdateStageScore = (
    stageId: string,
    newMarksOrOutcome: string,
    incrementAttempt: boolean,
  ) => {
    setCoordFeedback(null);
    const stage = trainingStages.find((s) => s.id === stageId);
    if (!stage || stage.evaluationType === "ONE_ON_ONE") return;

    if (incrementAttempt && stage.attemptsUsed >= stage.maxAttempts) {
      setCoordFeedback({
        type: "ERR",
        text: `Blocked: ${stage.id} (${stage.title}) has already used ${stage.maxAttempts}/${stage.maxAttempts} attempts.`,
      });
      return;
    }

    const nextAttempt = incrementAttempt
      ? Math.min(stage.maxAttempts, stage.attemptsUsed + 1)
      : Math.max(1, stage.attemptsUsed);

    if (stage.evaluationType === "MARKS") {
      const parsed = Number(newMarksOrOutcome);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > stage.maxMarks) {
        setCoordFeedback({
          type: "ERR",
          text: `Invalid marks for ${stage.id}: Enter a value between 0 and ${stage.maxMarks}.`,
        });
        return;
      }
      setTrainingStages((prev) =>
        prev.map((s) =>
          s.id === stageId
            ? {
                ...s,
                obtainedMarks: parsed,
                attemptsUsed: nextAttempt,
                statusText: parsed >= s.minRequired ? "PASSED" : "BELOW_CUTOFF",
              }
            : s,
        ),
      );
      setCoordFeedback({
        type: "OK",
        text: `Updated ${coordTargetRoll} • ${stage.id} (${stage.title}): ${parsed}/${stage.maxMarks} (Attempt ${nextAttempt}/${stage.maxAttempts}).`,
      });
      appendAudit(
        user?.email || "coordinator@iitm.ac.in",
        "PLACEMENT_COORDINATOR",
        "TRAINING_STAGE_UPDATED",
        `${coordTargetRoll} • ${stage.id}: ${parsed}/${stage.maxMarks} (Attempt ${nextAttempt}/2)`,
        "SUCCESS",
      );
    } else if (stage.evaluationType === "AI_MOCK") {
      const outcome = newMarksOrOutcome === "Hire" ? "Hire" : "No-Hire";
      setTrainingStages((prev) =>
        prev.map((s) =>
          s.id === stageId
            ? {
                ...s,
                attemptsUsed: nextAttempt,
                statusText: outcome,
              }
            : s,
        ),
      );
      setCoordFeedback({
        type: "OK",
        text: `Updated ${coordTargetRoll} • ${stage.id} (${stage.title}): ${outcome} (Attempt ${nextAttempt}/${stage.maxAttempts}).`,
      });
      appendAudit(
        user?.email || "coordinator@iitm.ac.in",
        "PLACEMENT_COORDINATOR",
        "AI_MOCK_OUTCOME_UPDATED",
        `${coordTargetRoll} • ${stage.id}: ${outcome} (Attempt ${nextAttempt}/2)`,
        "SUCCESS",
      );
    }
  };

  const handleDownloadSampleTrainingCsv = () => {
    const header = "roll_no,stage_id,attempt_no,score_or_outcome";
    const sampleRows = [
      `${coordTargetRoll},L1-S1,1,18`,
      `${coordTargetRoll},L1-S2,1,17`,
      `${coordTargetRoll},L1-S3,2,18`,
      `${coordTargetRoll},L1-S4,1,36`,
      `${coordTargetRoll},L1-S5,1,18`,
      `${coordTargetRoll},L2-S1,1,16`,
      `${coordTargetRoll},L2-S2,1,25`,
      `${coordTargetRoll},L2-S3,1,24`,
      `${coordTargetRoll},L3-S1,1,20`,
      `${coordTargetRoll},L3-S2,1,Hire`,
    ];
    const blob = new Blob([[header, ...sampleRows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `iitm_training_scores_${coordTargetRoll}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBatchTrainingCsvUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setCoordFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || "");
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        setCoordFeedback({
          type: "ERR",
          text: "CSV file is empty. Include header and at least one score row.",
        });
        return;
      }

      const updatesByRoll = new Map<
        string,
        Map<string, { attemptNo: number; rawVal: string }>
      >();
      const errors: string[] = [];
      let appliedCount = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(",").map((c) => c.trim());
        if (cols.length < 4) {
          errors.push(
            `Row ${i + 1}: Expected 4 columns (roll_no,stage_id,attempt_no,score_or_outcome).`,
          );
          continue;
        }
        const [rawRoll, stageId, attemptStr, rawVal] = cols;
        const rollNo = rawRoll.trim().toUpperCase();
        if (!rollNo) {
          errors.push(`Row ${i + 1}: Missing roll_no.`);
          continue;
        }
        const stage = INITIAL_TRAINING_STAGES.find(
          (s) => s.id === stageId.toUpperCase(),
        );
        if (!stage || stage.evaluationType === "ONE_ON_ONE") {
          errors.push(
            `Row ${i + 1}: Unknown or Examiner-only stage '${stageId}'.`,
          );
          continue;
        }
        const attemptNo = Number(attemptStr);
        if (![1, 2].includes(attemptNo)) {
          errors.push(
            `Row ${i + 1} (${rollNo}): Attempt ${attemptStr} violates max 2 attempts rule.`,
          );
          continue;
        }
        if (stage.evaluationType === "MARKS") {
          const score = Number(rawVal);
          if (Number.isNaN(score) || score < 0 || score > stage.maxMarks) {
            errors.push(
              `Row ${i + 1} (${stage.id}): Score '${rawVal}' out of range 0-${stage.maxMarks}.`,
            );
            continue;
          }
        }
        if (!updatesByRoll.has(rollNo)) {
          updatesByRoll.set(rollNo, new Map());
        }
        updatesByRoll.get(rollNo)!.set(stage.id, { attemptNo, rawVal });
        appliedCount++;
      }

      const applyStageUpdates = (
        baseStages: TrainingStageScore[],
        stageMap: Map<string, { attemptNo: number; rawVal: string }>,
      ): TrainingStageScore[] =>
        baseStages.map((st) => {
          const upd = stageMap.get(st.id);
          if (!upd) return st;
          if (st.evaluationType === "MARKS") {
            const score = Number(upd.rawVal);
            return {
              ...st,
              attemptsUsed: upd.attemptNo,
              obtainedMarks: score,
              statusText: score >= st.minRequired ? "PASSED" : "BELOW_CUTOFF",
            };
          }
          const outcome =
            upd.rawVal.toLowerCase() === "hire" ? "Hire" : "No-Hire";
          return {
            ...st,
            attemptsUsed: upd.attemptNo,
            statusText: outcome,
          };
        });

      const activeCoordRoll = (coordTargetRoll || "").trim().toUpperCase();
      const persistedRolls: string[] = [];
      for (const [rollNo, stageMap] of updatesByRoll.entries()) {
        try {
          const bootRes = await apiFetch(
            `${API_BASE_URL}/api/v1/portal-state/bootstrap?student_roll=${encodeURIComponent(rollNo)}&scope_student_only=true`,
          );
          const bootData = bootRes.ok ? await bootRes.json() : {};
          const existingStages: TrainingStageScore[] =
            Array.isArray(bootData.trainingStages) &&
            bootData.trainingStages.length > 0
              ? bootData.trainingStages
              : createPendingTrainingStages();
          const mergedStages = applyStageUpdates(existingStages, stageMap);

          if (rollNo === activeCoordRoll) {
            setTrainingStages(mergedStages);
          }

          const syncRes = await apiFetch(
            `${API_BASE_URL}/api/v1/portal-state/sync`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                studentRoll: rollNo,
                trainingStages: mergedStages,
              }),
            },
          );
          if (!syncRes.ok) {
            const errTxt = await syncRes.text();
            errors.push(
              `Roll ${rollNo}: Backend sync failed (${syncRes.status} ${errTxt})`,
            );
          } else {
            persistedRolls.push(rollNo);
          }
        } catch (err) {
          errors.push(`Roll ${rollNo}: Network error during sync`);
          if (rollNo === activeCoordRoll) {
            setTrainingStages((prev) => applyStageUpdates(prev, stageMap));
          }
        }
      }

      setTrainingStagesByRoll((prev) => {
        const next = { ...prev };
        for (const [rNo, sMap] of updatesByRoll.entries()) {
          const base =
            Array.isArray(next[rNo]) && next[rNo].length > 0
              ? next[rNo]
              : createPendingTrainingStages();
          next[rNo] = applyStageUpdates(base, sMap);
        }
        return next;
      });
      const uploadedRolls = Array.from(updatesByRoll.keys());
      const focusRoll = uploadedRolls[uploadedRolls.length - 1];
      if (focusRoll && !updatesByRoll.has(activeCoordRoll)) {
        setCoordTargetRoll(focusRoll);
      }

      appendAudit(
        user?.email || "coordinator@iitm.ac.in",
        "PLACEMENT_COORDINATOR",
        "BATCH_TRAINING_CSV_UPLOADED",
        `Applied ${appliedCount} stage updates across ${updatesByRoll.size} student(s) (${errors.length} rejected)`,
        appliedCount > 0 ? "SUCCESS" : "BLOCKED",
      );

      if (appliedCount > 0) {
        setCoordFeedback({
          type: "OK",
          text: `Batch CSV processed: ${appliedCount} stage record(s) updated & persisted to PostgreSQL across ${updatesByRoll.size} student(s) (${Array.from(updatesByRoll.keys()).join(", ")}).${errors.length > 0 ? ` (${errors.length} row(s) skipped)` : ""}`,
        });
      } else {
        setCoordFeedback({
          type: "ERR",
          text: errors[0] || "No valid stage updates found in CSV.",
        });
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  const handleAttemptTrainingStage = (stageId: string) => {
    setActivityAlert(null);
    setTrainingStages((prev) =>
      prev.map((st) => {
        if (st.id !== stageId) return st;
        if (st.attemptsUsed >= st.maxAttempts) return st;
        const nextAttempt = st.attemptsUsed + 1;
        if (st.evaluationType === "MARKS") {
          const improvedScore = Math.min(
            st.maxMarks,
            Math.max(st.minRequired + 1, st.obtainedMarks + 2),
          );
          return {
            ...st,
            attemptsUsed: nextAttempt,
            obtainedMarks: improvedScore,
            statusText:
              improvedScore >= st.minRequired ? "PASSED" : "BELOW_CUTOFF",
          };
        }
        return {
          ...st,
          attemptsUsed: nextAttempt,
          statusText: "Hire",
        };
      }),
    );
  };

  const handleSimulateOneOnOneSignoff = () => {
    const progress = computeTrainingAndActivityProgress();
    if (!progress.eligibleForOneOnOne) {
      setActivityAlert(
        `1-on-1 Session Blocked: Requires Level 1 (80%), Level 2 (60%), Level 3 Test + AI Mock Hire, and minimum ${progress.requiredTotalPoints} Activity Points (${progress.earnedPointsForTrack}/${progress.requiredTotalPoints} earned).`,
      );
      return;
    }
    setTrainingStages((prev) =>
      prev.map((s) => (s.id === "L3-S3" ? { ...s, statusText: "Yes" } : s)),
    );
    const targetRoll =
      normalizeStudentRoll(resolveActiveStudentRoll() || user?.email) ||
      "22F3001234";
    setEvaluations((prev) => {
      const idx = prev.findIndex(
        (e) => normalizeStudentRoll(e.studentRoll) === targetRoll,
      );
      if (idx >= 0) {
        return prev.map((e, i) =>
          i === idx ? { ...e, isPlacementReady: true } : e,
        );
      }
      return [
        {
          id: `EVAL-${Date.now()}`,
          studentRoll: targetRoll,
          examinerEmail: user?.email || "examiner@iitm.ac.in",
          skillsets: ["Core Domain", "Problem Solving"],
          programmingRating: 4,
          dataScienceRating: 4,
          communicationRating: 4,
          isPlacementReady: true,
          performingExceptionallyGood: false,
          remedialTasks: [],
          notes: "Cleared 1-on-1 Examiner Readiness Viva.",
          evaluatedAt: new Date().toLocaleTimeString("en-IN", {
            hour12: false,
          }),
        },
        ...prev,
      ];
    });
    appendAudit(
      "examiner@iitm.ac.in",
      "EXAMINER",
      "ONE_ON_ONE_READINESS_APPROVED",
      `1-on-1 Session Readiness = Yes (${progress.earnedPointsForTrack} Activity Pts)`,
      "SUCCESS",
    );
  };

  const getActiveStudentBadges = (): SkillBadgeItem[] => {
    const activeRoll = normalizeStudentRoll(
      resolveActiveStudentRoll() || user?.email,
    );
    if (!activeRoll) return badges;
    return badges.filter((b) => {
      const bRoll = normalizeStudentRoll(b.studentRoll || b.studentEmail);
      return !bRoll || bRoll === activeRoll;
    });
  };

  const getActiveStudentEvaluation = ():
    | ExaminerEvaluationRecord
    | undefined => {
    const activeRoll = normalizeStudentRoll(
      resolveActiveStudentRoll() || user?.email,
    );
    if (!activeRoll) return undefined;
    return evaluations.find(
      (ev) => normalizeStudentRoll(ev.studentRoll) === activeRoll,
    );
  };

  const evaluateEligibilityForDrive = (
    job: JobDriveItem,
  ): { eligible: boolean; reasons: string[] } =>
    evaluateDriveEligibility(job, {
      cgpa: parseFloat(cgpaInput) || 0,
      activeBacklogs,
      programLevel,
      studentApplyingTrack,
      isPlaced,
      latestEvaluation: getActiveStudentEvaluation(),
      studentBadges: getActiveStudentBadges(),
      tracks,
    });

  const handleApplyToDrive = (job: JobDriveItem) => {
    if (!user) return;
    const activeRoll = normalizeStudentRoll(
      resolveActiveStudentRoll() || user.email,
    );
    const alreadyAppliedForStudent = applications.some(
      (a) =>
        a.jobId === job.id &&
        normalizeStudentRoll(a.studentRoll) === activeRoll,
    );
    if (alreadyAppliedForStudent) {
      setJobAlert({
        type: "ERR",
        text: `You have already applied to ${job.companyName} (${job.jobCode}).`,
      });
      return;
    }

    const elig = evaluateEligibilityForDrive(job);
    if (!elig.eligible) {
      setJobAlert({
        type: "ERR",
        text: `Application Blocked by Eligibility Engine: ${elig.reasons.join(" ")}`,
      });
      appendAudit(
        user.email,
        user.role,
        "APPLICATION_ELIGIBILITY_BLOCKED",
        `${job.jobCode} • ${elig.reasons.join(" | ")}`,
        "BLOCKED",
      );
      return;
    }

    const chosenResume =
      resumes.find((r) => r.id === selectedResumeIdForApply) || resumes[0];
    if (!chosenResume) {
      setJobAlert({
        type: "ERR",
        text: "Upload at least one PDF resume in your vault before applying.",
      });
      return;
    }

    const newApp: JobApplicationRecord = {
      id: `APP-${Math.floor(1000 + Math.random() * 9000)}`,
      jobId: job.id,
      jobCode: job.jobCode,
      companyName: job.companyName,
      jobTitle: job.title,
      roleType: job.roleType,
      studentRoll: activeRoll,
      studentName: fullName,
      studentCgpa: (parseFloat(cgpaInput) || 0).toFixed(2),
      resumeTitle: chosenResume.title,
      status: "APPLIED",
      appliedAt:
        new Date().toLocaleTimeString("en-IN", { hour12: false }) + " IST",
    };

    setApplications((prev) => [newApp, ...prev]);
    setJobAlert({
      type: "OK",
      text: `Application ${newApp.id} submitted to ${job.companyName} with ${chosenResume.title}.`,
    });
    appendAudit(
      user.email,
      user.role,
      "JOB_APPLICATION_SUBMITTED",
      `${job.jobCode} (${job.companyName}) • Resume: ${chosenResume.title}`,
      "SUCCESS",
    );
  };

  const handleJdPdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setJobAlert({
        type: "ERR",
        text: "Only PDF files (.pdf) are supported for JD upload.",
      });
      e.target.value = "";
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setJobAlert({
        type: "ERR",
        text: "JD PDF must be 2.5 MB or smaller. Compress the PDF or paste the plain-text JD.",
      });
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setNewJdPdfName(file.name);
        setNewJdPdfDataUrl(reader.result);
        setJobAlert({ type: "OK", text: `Attached JD PDF: ${file.name}` });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCreateNewDrive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const code = newJobCode.trim().toUpperCase();
    if (!code || !newCompany.trim() || !newJobTitle.trim()) {
      setJobAlert({
        type: "ERR",
        text: "Job Code, Company Name, and Title are required.",
      });
      return;
    }
    if (!newJobDomain) {
      setJobAlert({
        type: "ERR",
        text: "Please select a Target Domain (Data Science or Software Development) before publishing.",
      });
      return;
    }
    const minCg = parseFloat(newMinCgpa);
    if (isNaN(minCg) || minCg < 0 || minCg > 10) {
      setJobAlert({
        type: "ERR",
        text: "Minimum CGPA must be between 0.00 and 10.00.",
      });
      return;
    }

    if (!newJdText.trim() && !newJdPdfDataUrl) {
      setJobAlert({
        type: "ERR",
        text: "Please either paste the Job Description (JD) text or upload a JD PDF before publishing.",
      });
      return;
    }

    const parsedSkills = newRequiredSkillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedOpenings = Math.max(1, parseInt(newOpeningsCount, 10) || 1);
    const parsedBacklogs = Math.max(0, parseInt(newMaxBacklogs, 10) || 0);
    const summaryExcerpt = newJdText.trim()
      ? newJdText.trim().slice(0, 170) +
        (newJdText.trim().length > 170 ? "..." : "")
      : `Official PDF Job Description attached (${newJdPdfName || "JD.pdf"}). Click View Full JD for complete role details.`;

    const created: JobDriveItem = {
      id: `job-${Date.now()}`,
      jobCode: code,
      companyName: newCompany.trim(),
      title: newJobTitle.trim(),
      roleType: newRoleType,
      domain: newJobDomain,
      location: newLocation.trim() || "Remote / India",
      workMode: newWorkMode,
      compensation: newCompensation.trim() || "Competitive",
      openingsCount: parsedOpenings,
      applicationDeadline: newApplicationDeadline || "2026-12-31",
      selectionRounds:
        newSelectionRounds.trim() ||
        "Resume Shortlist → Technical Interview → HR",
      description: summaryExcerpt,
      jdText: newJdText.trim() || undefined,
      jdPdfName: newJdPdfName || undefined,
      jdPdfDataUrl: newJdPdfDataUrl || undefined,
      postedByEmail: user.email,
      postedAt: new Date().toLocaleDateString("en-IN"),
      minCgpa: minCg,
      maxBacklogs: parsedBacklogs,
      allowedLevels:
        newRoleType === "INTERNSHIP" ? ["DIPLOMA", "BSC", "BS"] : ["BSC", "BS"],
      requireExaminerReady: newRequireReady,
      requiredSkillTags: parsedSkills,
    };

    setJobs((prev) => [created, ...prev]);
    setNewJobDomain("");
    setNewJobCode(`DRV-2026-${Math.floor(100 + Math.random() * 899)}`);
    setNewJdText("");
    setNewJdPdfName("");
    setNewJdPdfDataUrl("");
    setJobAlert({
      type: "OK",
      text: `Published ${created.roleType === "INTERNSHIP" ? "Internship" : "Full-Time (FTE)"} Opportunity ${created.jobCode}: ${created.companyName} — ${created.title}. Live now on Student & Admin Opportunities tabs.`,
    });
    if (user.role === "RECRUITER") {
      setRecruiterWorkspaceView("MY_DRIVES");
    }
    appendAudit(
      user.email,
      user.role,
      "JOB_POSTING_CREATED",
      `${created.jobCode} (${created.companyName} • Min CGPA ${created.minCgpa.toFixed(2)})`,
      "SUCCESS",
    );
  };

  const handleUpdateApplicationStatus = (
    appId: string,
    nextStatus: AppStatusOption,
  ) => {
    if (!user) return;
    let targetApp: JobApplicationRecord | undefined;
    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== appId) return a;
        targetApp = { ...a, status: nextStatus };
        return targetApp;
      }),
    );

    if (
      targetApp &&
      nextStatus === "OFFER_ACCEPTED" &&
      targetApp.roleType === "FULL_TIME"
    ) {
      setIsPlaced(true);
    }

    if (targetApp) {
      appendAudit(
        user.email,
        user.role,
        "APPLICATION_STATUS_UPDATED",
        `${targetApp.id} (${targetApp.companyName}) -> ${nextStatus}${
          nextStatus === "OFFER_ACCEPTED" && targetApp.roleType === "FULL_TIME"
            ? " [BRULE-21 Placement Lock Activated]"
            : ""
        }`,
        "SUCCESS",
      );
    }
  };

  if (!user) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
            Loading IITM Placement Portal...
          </div>
        }
      >
        <AuthOnboardingPortal
          ctx={{
            authError,
            authMode,
            authNotice,
            eligibilityVerdict,
            email,
            examinerDraft,
            handleConfirmPaymentAndEnterDashboard,
            handleLogin,
            handleGoogleLogin,
            handleGoogleStudentProfileSubmit,
            handleCancelGoogleProfile,
            googleCredential,
            googleVerifiedEmail,
            googleLoading,
            handleRegister,
            handleStudentRegistrationSubmit,
            onboardingStep,
            password,
            paymentProcessing,
            recruiterDraft,
            regFullName,
            regOrgOrDept,
            resetNonStudentDrafts,
            resetStudentDraft,
            selectedRole,
            setAuthError,
            setAuthMode,
            setAuthNotice,
            setEligibilityVerdict,
            setEmail,
            setExaminerDraft,
            setOnboardingStep,
            setPassword,
            setRecruiterDraft,
            setRegFullName,
            setRegOrgOrDept,
            setSelectedRole,
            setStudentDraft,
            studentDraft,
          }}
        />
      </Suspense>
    );
  }

  const activePoolSize = questionBank.filter(
    (q) => q.domain === activeTrack.domain && q.track === activeTrack.track,
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-sm">
                  IITM Career & Placement OS
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  Inc 1 • Inc 2 • Inc 3 Live •{" "}
                  {dbSyncStatus === "SYNCED"
                    ? "PostgreSQL Synced"
                    : dbSyncStatus === "SYNCING"
                      ? "Syncing DB..."
                      : "Local Mode"}
                </span>
                {isPlaced && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">
                    PLACED (BRULE-21)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user.role === "ADMIN" ? (
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-bold tracking-wide">
                  ADMIN • FULL CRUD &amp; OVERSIGHT
                </span>
              </div>
            ) : (
              <span className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 border border-indigo-500/40 text-indigo-300">
                {user.role} PORTAL
              </span>
            )}
            <NotificationBell role={user.role} />
            <button
              onClick={() => {
                if (authToken) {
                  void apiFetch("/api/v1/auth/logout", {
                    method: "POST",
                  }).catch(() => undefined);
                }
                clearAccessToken();
                setAuthToken(null);
                setIsQuizActive(false);
                setDbHydrated(false);
                setResumes([]);
                setMarksheet(null);
                setRecruiterCandidateDossier({
                  loading: false,
                  error: null,
                  data: null,
                  inlineDoc: null,
                });
                setPassword("");
                setUser(null);
              }}
              className="ml-2 p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Workspace Module Navigation */}
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap gap-2 border-t border-slate-800/70 pt-2 pb-2">
          {user.role === "STUDENT" ? (
            <>
              <button
                onClick={() => setActiveTab("DASHBOARD")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "DASHBOARD"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Dashboard
              </button>
              <button
                disabled={isQuizActive}
                onClick={() => setActiveTab("IDENTITY")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "IDENTITY"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200 disabled:opacity-40"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                My Profile, Scorecard & Resumes ({resumes.length}/3)
              </button>

              <button
                onClick={() => setActiveTab("TRAINING")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "TRAINING"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Training & Readiness Progress
                {badges.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px]">
                    {badges.length} Badges
                  </span>
                )}
              </button>

              <button
                disabled={isQuizActive}
                onClick={() => setActiveTab("RECRUITMENT")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "RECRUITMENT"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200 disabled:opacity-40"
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                Opportunities (
                {
                  jobs.filter(
                    (j) =>
                      j.domain === studentTargetDomain &&
                      (studentApplyingTrack === "FULL_TIME" ||
                        j.roleType === "INTERNSHIP"),
                  ).length
                }{" "}
                Open • {applications.length} Applied)
              </button>
            </>
          ) : user.role === "PLACEMENT_COORDINATOR" ? (
            <>
              <button
                onClick={() => setActiveTab("TRAINING")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "TRAINING"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Activity Evidence Verification & 3-Level Progress (
                {
                  activitySubmissions.filter(
                    (s) => s.reviewStatus === "PENDING_COORDINATOR",
                  ).length
                }{" "}
                Pending)
              </button>

              <button
                onClick={() => setActiveTab("QUESTION_BANKS")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "QUESTION_BANKS"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Training & Operations
              </button>
              <button
                onClick={() => setActiveTab("NOTIFICATIONS")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "NOTIFICATIONS"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                Send Notifications
              </button>
            </>
          ) : user.role === "EXAMINER" ? (
            <>
              <button
                onClick={() => setActiveTab("TRAINING")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "TRAINING"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                1-on-1 Viva &amp; Student Readiness Evaluation
              </button>
            </>
          ) : user.role === "RECRUITER" ? (
            <>
              <button
                onClick={() => setActiveTab("RECRUITER_COMPANY")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "RECRUITER_COMPANY"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Company Profile &amp; Hiring Charter
              </button>

              <button
                onClick={() => setActiveTab("RECRUITER_DRIVES")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "RECRUITER_DRIVES"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                {(() => {
                  if (user.role !== "RECRUITER") {
                    return `Job Drives & Candidate Shortlisting (${jobs.length} Drives • ${applications.length} ${applications.length === 1 ? "Applicant" : "Applicants"})`;
                  }
                  const matchedReg = registrations.find(
                    (r) =>
                      r.email.toLowerCase() === user.email.toLowerCase() &&
                      r.role === "RECRUITER",
                  );
                  const myCo = (
                    matchedReg?.recruiterProfileDetails?.companyName ||
                    matchedReg?.orgOrDept?.split("•")[0]?.split("(")[0] ||
                    newCompany ||
                    ""
                  )
                    .trim()
                    .toLowerCase();
                  const myJobs = jobs.filter(
                    (j) =>
                      j.postedByEmail?.toLowerCase() ===
                        user.email.toLowerCase() ||
                      (myCo && j.companyName.toLowerCase().includes(myCo)),
                  );
                  const myJobIds = new Set(myJobs.map((j) => j.id));
                  const myAppsCount = applications.filter((a) =>
                    myJobIds.has(a.jobId),
                  ).length;
                  return `Job Drives & Candidate Shortlisting (${myJobs.length} ${myJobs.length === 1 ? "Drive" : "Drives"} • ${myAppsCount} ${myAppsCount === 1 ? "Applicant" : "Applicants"})`;
                })()}
              </button>

              <button
                onClick={() => setActiveTab("PLACEMENT")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "PLACEMENT"
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                {(() => {
                  if (user.role !== "RECRUITER") {
                    return `Interviews & Offer Rollout (${interviews.length + offers.length})`;
                  }
                  const matchedReg = registrations.find(
                    (r) =>
                      r.email.toLowerCase() === user.email.toLowerCase() &&
                      r.role === "RECRUITER",
                  );
                  const myCo = (
                    matchedReg?.recruiterProfileDetails?.companyName ||
                    matchedReg?.orgOrDept?.split("•")[0]?.split("(")[0] ||
                    newCompany ||
                    ""
                  )
                    .trim()
                    .toLowerCase();
                  const myIvCount = interviews.filter(
                    (iv) => myCo && iv.companyName.toLowerCase().includes(myCo),
                  ).length;
                  const myOfferCount = offers.filter(
                    (o) => myCo && o.companyName.toLowerCase().includes(myCo),
                  ).length;
                  return `Interviews & Offer Rollout (${myIvCount + myOfferCount})`;
                })()}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveTab("GOVERNANCE")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "GOVERNANCE"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Executive Command, CRUD &amp; Exports ({
                  registrations.length
                }{" "}
                Users)
              </button>

              <button
                onClick={() => setActiveTab("TRAINING")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "TRAINING"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                Examiner Viva &amp; 3-Level Operations (
                {
                  activitySubmissions.filter(
                    (s) => s.reviewStatus === "PENDING_COORDINATOR",
                  ).length
                }{" "}
                Pending)
              </button>

              <button
                onClick={() => setActiveTab("QUESTION_BANKS")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "QUESTION_BANKS"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Training & Operations
              </button>

              <button
                onClick={() => setActiveTab("RECRUITMENT")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "RECRUITMENT"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                All Job Drives &amp; Shortlisting ({jobs.length} Drives •{" "}
                {applications.length} Apps)
              </button>

              <button
                onClick={() => setActiveTab("PLACEMENT")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "PLACEMENT"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Interviews, Offers &amp; Analytics (
                {interviews.length + offers.length})
              </button>
              <button
                onClick={() => setActiveTab("NOTIFICATIONS")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                  activeTab === "NOTIFICATIONS"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                Send Notifications
              </button>
            </>
          )}

          <button
            onClick={() => setActiveTab("HELPDESK")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
              activeTab === "HELPDESK"
                ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/50"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Helpdesk &amp; Support (
            {
              helpdeskTickets.filter(
                (t) => t.status !== "RESOLVED" && t.status !== "CLOSED",
              ).length
            }{" "}
            Open)
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {activeTab === "DASHBOARD" && user.role === "STUDENT" && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Student Dashboard...
              </div>
            }
          >
            <StudentDashboard
              ctx={{
                user,
                activeStudentRoll,
                fullName,
                jobs,
                applications,
                interviews,
                offers,
                trainingStages,
                activitySubmissions,
                badges: getActiveStudentBadges(),
                resumes,
                isPlaced,
                evaluateEligibilityForDrive,
                setActiveTab,
              }}
            />
          </Suspense>
        )}
        {activeTab === "RECRUITER_COMPANY" && user.role === "RECRUITER" && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Company Profile...
              </div>
            }
          >
            <RecruiterCompanyPortal
              ctx={{
                user,
                registrations,
                setRegistrations,
                editingRecruiterProfile,
                setEditingRecruiterProfile,
                recruiterEditDraft,
                setRecruiterEditDraft,
                setActiveTab,
                appendAudit,
              }}
            />
          </Suspense>
        )}

        {(activeTab === "RECRUITMENT" || activeTab === "RECRUITER_DRIVES") && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Recruitment & Drives...
              </div>
            }
          >
            <RecruitmentPortal
              ctx={{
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
                isPlacementReady,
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
              }}
            />
          </Suspense>
        )}

        {activeTab === "IDENTITY" && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Student Identity & Dossier...
              </div>
            }
          >
            <IdentityPortal
              ctx={{
                activeBacklogs,
                activeStudentRoll,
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
              }}
            />
          </Suspense>
        )}

        {(activeTab === "TRAINING" || activeTab === "QUESTION_BANKS") && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Training & Vetting Workspace...
              </div>
            }
          >
            <TrainingAndVettingPortal
              ctx={{
                questionBanksOnly: activeTab === "QUESTION_BANKS",
                activePoolSize,
                activeTrack,
                examinerSlots,
                setExaminerSlots,
                registrations,
                ingestParsedSlotRows,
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
                handleDownloadRecruiterDrivesReportCsv,
                handleDownloadMasterAllDataCsv,
                trainingStagesByRoll,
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
                setDriveDocPreview,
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
              }}
            />
          </Suspense>
        )}

        {activeTab === "PLACEMENT" && (user.role as Role) !== "STUDENT" && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Interviews & Offers...
              </div>
            }
          >
            <PlacementOffersPortal
              ctx={{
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
              }}
            />
          </Suspense>
        )}

        {activeTab === "GOVERNANCE" && user.role === "ADMIN" && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Executive Command Center...
              </div>
            }
          >
            <AdminGovernancePortal
              ctx={{
                questionBank,
                handleCreateQuestionDirect,
                handleUpdateQuestionInBank,
                handleDeleteQuestionFromBank,
                handleDownloadQuestionBankCsv,
                registrations,
                evaluations,
                applications,
                offers,
                handleRegistrationDecision,
                handleAdminDownloadRosterCsv,
                handleDownloadFullTrainingReportCsv,
                trainingStages,
                trainingStagesByRoll,
                activitySubmissions,
                oneOnOneSlots,
                badges,
                setDriveDocPreview,
                auditLogs,
                jobs,
                adminDirectoryRoleFilter,
                setAdminDirectoryRoleFilter,
                adminDirectorySearch,
                setAdminDirectorySearch,
                adminNewFullName,
                setAdminNewFullName,
                adminNewEmail,
                setAdminNewEmail,
                adminNewPassword,
                setAdminNewPassword,
                adminNewRole,
                setAdminNewRole,
                adminNewOrgOrDept,
                setAdminNewOrgOrDept,
                adminNewStatus,
                setAdminNewStatus,
                adminCommandAlert,
                setAdminCommandAlert,
                editingRegId,
                setEditingRegId,
                editRegDraft,
                setEditRegDraft,
                editingJobId,
                setEditingJobId,
                editJobDraft,
                setEditJobDraft,
                handleAdminCreateUser,
                handleAdminStartEditUser,
                handleAdminSaveEditUser,
                handleAdminDeleteUser,
                handleAdminStartEditJob,
                handleAdminSaveEditJob,
                handleAdminDeleteJob,
                setActiveTab,
              }}
            />
          </Suspense>
        )}

        {activeTab === "NOTIFICATIONS" &&
          (user.role === "ADMIN" || user.role === "PLACEMENT_COORDINATOR") && (
            <Suspense
              fallback={
                <div className="p-8 text-center text-sm text-slate-400">
                  Loading Notification Management...
                </div>
              }
            >
              <NotificationManagementPortal />
            </Suspense>
          )}

        <SharedModals
          ctx={{
            previewSubmission,
            setPreviewSubmission,
            driveDocPreview,
            setDriveDocPreview,
          }}
        />
        {activeTab === "HELPDESK" && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-400">
                Loading Placement Support Helpdesk...
              </div>
            }
          >
            <HelpdeskPortal
              ctx={{
                user,
                fullName,
                helpdeskTickets,
                setHelpdeskTickets,
                hdFilterStatus,
                setHdFilterStatus,
                hdSubject,
                setHdSubject,
                hdCategory,
                setHdCategory,
                hdPriority,
                setHdPriority,
                hdDescription,
                setHdDescription,
                hdReplyDrafts,
                setHdReplyDrafts,
              }}
            />
          </Suspense>
        )}
      </main>
    </div>
  );
}
