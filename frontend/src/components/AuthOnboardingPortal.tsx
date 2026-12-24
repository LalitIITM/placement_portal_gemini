import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Lock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { INDIAN_STATES } from "../data/seedCatalog";
import { normalizePhoneNumber } from "../utils/validation";
import type {
  CategoryOption,
  DegreeTypeOption,
  ExaminerOnboardingDetails,
  ProgramLevelOption,
  ProgramTypeOption,
  QuizDomainOption,
  RecruiterOnboardingDetails,
  Role,
  StudentTrackOption,
  WorkDomainOption,
} from "../types/portal";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AuthOnboardingPortal({ ctx }: { ctx: any }) {
  const {
    authError,
    authMode,
    authNotice,
    eligibilityVerdict,
    email,
    examinerDraft,
    handleConfirmPaymentAndEnterDashboard,
    handleLogin,
    handleGoogleLogin,
    handleCancelGoogleProfile,
    googleCredential,
    googleLoading,
    googleVerifiedEmail,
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
  } = ctx;

  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const [studentFieldErrors, setStudentFieldErrors] = useState<
    Record<string, string>
  >({});

  const validateStudentField = (
    field: string,
    value: string | number,
  ): string => {
    const text = String(value).trim();

    switch (field) {
      case "fullName":
        return text ? "" : "Full name is required.";

      case "rollNumber":
        return text.length >= 8 && text.length <= 32
          ? ""
          : "IITM Roll Number must contain between 8 and 32 characters.";

      case "personalEmail":
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
          ? ""
          : "Enter a valid personal email address.";

      case "mobileNumber":
        return normalizePhoneNumber(text)
          ? ""
          : "Enter a valid international phone number with country code (e.g. +91 98765 43210).";

      case "cgpa": {
        const number = Number(value);
        return text && Number.isFinite(number) && number >= 0 && number <= 10
          ? ""
          : "CGPA must be between 0 and 10.";
      }

      case "activeBacklogs": {
        const number = Number(value);
        return text && Number.isInteger(number) && number >= 0 && number <= 10
          ? ""
          : "Backlogs must be a whole number between 0 and 10.";
      }

      case "yearsExp": {
        const number = Number(value);
        return Number.isFinite(number) &&
          number >= 0.5 &&
          number <= 40 &&
          number * 2 === Math.round(number * 2)
          ? ""
          : "Experience must be between 0.5 and 40 years, in 0.5-year increments.";
      }

      case "presentCompany":
      case "workLocation":
        return text ? "" : "This field is required.";

      case "currentCtc": {
        const number = Number(value);
        return text && Number.isFinite(number) && number >= 0 && number <= 500
          ? ""
          : "CTC must be between 0 and 500 LPA.";
      }

      default:
        return "";
    }
  };

  const updateStudentFieldError = (field: string, value: string | number) => {
    setStudentFieldErrors((previous) => ({
      ...previous,
      [field]: validateStudentField(field, value),
    }));
  };

  const validateStudentForm = (): boolean => {
    const errors: Record<string, string> = {};

    const fields: Array<[string, string | number]> = [
      ["fullName", studentDraft.fullName],
      ["rollNumber", studentDraft.rollNumber],
      ["personalEmail", studentDraft.personalEmail],
      ["mobileNumber", studentDraft.mobileNumber],
      ["cgpa", studentDraft.cgpa],
      ["activeBacklogs", studentDraft.activeBacklogs],
    ];

    if (studentDraft.isWorkingProf) {
      fields.push(
        ["yearsExp", studentDraft.yearsExp],
        ["presentCompany", studentDraft.presentCompany],
        ["workLocation", studentDraft.workLocation],
        ["currentCtc", studentDraft.currentCtc],
      );
    }

    fields.forEach(([field, value]) => {
      const error = validateStudentField(field, value);
      if (error) errors[field] = error;
    });

    setStudentFieldErrors(errors);

    return Object.keys(errors).length === 0;
  };

  useEffect(() => {
    if (selectedRole !== "STUDENT") return;
    if (onboardingStep === "STUDENT_FORM") return;

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (!clientId) {
      setAuthError("Google Sign-In is not configured.");
      return;
    }

    const renderGoogleButton = () => {
      if (!window.google || !googleButtonRef.current) return;

      googleButtonRef.current.innerHTML = "";

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) {
            void handleGoogleLogin(response.credential);
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: 320,
      });
    };

    if (window.google) {
      renderGoogleButton();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    script.onerror = () => {
      setAuthError("Unable to load Google Sign-In. Please try again.");
    };

    document.head.appendChild(script);

    return () => {
      script.onload = null;
    };
  }, [selectedRole, onboardingStep]);

  if (onboardingStep === "STUDENT_FORM") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold mb-2">
              <GraduationCap className="w-4 h-4" />
              {googleCredential
                ? "Google Verified • Student Profile Completion"
                : "Step 1 of 2 • Student Registration & Eligibility Verification"}
            </div>

            <h1 className="text-xl font-bold text-white">
              {googleCredential
                ? "Complete Your Student Profile"
                : "New Student Registration"}
            </h1>

            <p className="text-xs text-slate-400 mt-0.5">
              {googleCredential
                ? "Complete all mandatory details. Your profile will be submitted to Placement Admin for review and approval."
                : "All fields marked with * are mandatory. Your domain & degree eligibility will be verified upon submission."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (googleCredential) {
                handleCancelGoogleProfile();
                return;
              }

              resetStudentDraft();
              setOnboardingStep("AUTH");
              setAuthMode("SIGN_IN");
              setAuthError(null);
              setEligibilityVerdict(null);
            }}
            className="text-xs font-semibold text-indigo-300 hover:text-indigo-200 transition-colors"
          >
            ← Back to Sign In
          </button>
          {authError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {eligibilityVerdict && !eligibilityVerdict.eligible && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-200 text-xs space-y-1.5">
              <div className="font-semibold flex items-center gap-2 text-amber-300">
                <XCircle className="w-4 h-4 shrink-0" />
                Eligibility Requirement Not Met
              </div>
              <p>{eligibilityVerdict.message}</p>
              <p className="text-[11px] text-amber-300/80">
                Rule: Internship requires minimum 1 Diploma in the exact chosen
                domain (Diploma in Data Science for Data Science; Diploma in
                Programming for Software Development). Full-Time placement
                requires minimum BSc Pass.
              </p>
            </div>
          )}

          <form
            onSubmit={(e) => {
              if (!validateStudentForm()) {
                e.preventDefault();
                return;
              }

              handleStudentRegistrationSubmit(e);
            }}
            autoComplete="off"
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Full Name <span className="text-rose-400">*</span>
                </label>

                <input
                  type="text"
                  required
                  value={studentDraft.fullName}
                  onChange={(e) => {
                    const value = e.target.value;

                    setStudentDraft({
                      ...studentDraft,
                      fullName: value,
                    });

                    updateStudentFieldError("fullName", value);
                  }}
                  placeholder="e.g., Ananya Krishnan"
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-slate-100 focus:outline-none ${
                    studentFieldErrors.fullName
                      ? "border-rose-500"
                      : "border-slate-800 focus:border-indigo-500"
                  }`}
                />

                {studentFieldErrors.fullName && (
                  <p className="mt-1 text-rose-400 text-[11px]" role="alert">
                    {studentFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  IITM Roll Number <span className="text-rose-400">*</span>
                </label>

                <input
                  type="text"
                  required
                  value={studentDraft.rollNumber}
                  onChange={(e) => {
                    const value = e.target.value.toUpperCase().trim();

                    setStudentDraft({
                      ...studentDraft,
                      rollNumber: value,
                    });

                    updateStudentFieldError("rollNumber", value);
                  }}
                  placeholder="e.g., 23f1002345"
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-slate-100 focus:outline-none ${
                    studentFieldErrors.rollNumber
                      ? "border-rose-500"
                      : "border-slate-800 focus:border-indigo-500"
                  }`}
                />

                {studentFieldErrors.rollNumber && (
                  <p className="mt-1 text-rose-400 text-[11px]" role="alert">
                    {studentFieldErrors.rollNumber}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  IITM Student Email <span className="text-rose-400">*</span>
                </label>

                {googleCredential ? (
                  <input
                    type="email"
                    value={googleVerifiedEmail}
                    readOnly
                    className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 cursor-not-allowed"
                  />
                ) : (
                  <input
                    type="email"
                    required
                    value={studentDraft.email}
                    onChange={(e) =>
                      setStudentDraft({
                        ...studentDraft,
                        email: e.target.value,
                      })
                    }
                    placeholder="23f1002345@ds.study.iitm.ac.in"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                )}
              </div>

              {!googleCredential && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Create Password <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={studentDraft.password}
                    onChange={(e) =>
                      setStudentDraft({
                        ...studentDraft,
                        password: e.target.value,
                      })
                    }
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Personal Email ID <span className="text-rose-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={studentDraft.personalEmail}
                  onChange={(e) => {
                    const value = e.target.value;
                    setStudentDraft({
                      ...studentDraft,
                      personalEmail: value,
                    });
                    updateStudentFieldError("personalEmail", value);
                  }}
                  placeholder="ananya.personal@gmail.com"
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-slate-100 focus:outline-none ${
                    studentFieldErrors.personalEmail
                      ? "border-rose-500"
                      : "border-slate-800 focus:border-indigo-500"
                  }`}
                />
                {studentFieldErrors.personalEmail && (
                  <p className="mt-1 text-rose-400 text-[11px]" role="alert">
                    {studentFieldErrors.personalEmail}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Mobile Number <span className="text-rose-400">*</span>
                </label>
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={studentDraft.mobileNumber}
                  onChange={(e) => {
                    const value = e.target.value;

                    setStudentDraft({
                      ...studentDraft,
                      mobileNumber: value,
                    });

                    updateStudentFieldError("mobileNumber", value);
                  }}
                  placeholder="e.g., +91 9876543210"
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-slate-100 focus:outline-none ${
                    studentFieldErrors.mobileNumber
                      ? "border-rose-500"
                      : "border-slate-800 focus:border-indigo-500"
                  }`}
                />

                {studentFieldErrors.mobileNumber && (
                  <p className="mt-1 text-rose-400 text-[11px]" role="alert">
                    {studentFieldErrors.mobileNumber}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Current CGPA <span className="text-rose-400">*</span>
                </label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0"
                  max="10"
                  value={studentDraft.cgpa}
                  onChange={(e) => {
                    const value = e.target.value;
                    setStudentDraft({ ...studentDraft, cgpa: value });
                    updateStudentFieldError("cgpa", value);
                  }}
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-slate-100 focus:outline-none ${
                    studentFieldErrors.cgpa
                      ? "border-rose-500"
                      : "border-slate-800 focus:border-indigo-500"
                  }`}
                />
                {studentFieldErrors.cgpa && (
                  <p className="mt-1 text-rose-400 text-[11px]" role="alert">
                    {studentFieldErrors.cgpa}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Active Backlogs <span className="text-rose-400">*</span>
                </label>

                <input
                  type="number"
                  required
                  min="0"
                  max="10"
                  value={studentDraft.activeBacklogs}
                  onChange={(e) => {
                    const value = e.target.value;

                    setStudentDraft({
                      ...studentDraft,
                      activeBacklogs: value === "" ? 0 : Number(value),
                    });

                    updateStudentFieldError("activeBacklogs", value);
                  }}
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-slate-100 focus:outline-none ${
                    studentFieldErrors.activeBacklogs
                      ? "border-rose-500"
                      : "border-slate-800 focus:border-indigo-500"
                  }`}
                />

                {studentFieldErrors.activeBacklogs && (
                  <p className="mt-1 text-rose-400 text-[11px]" role="alert">
                    {studentFieldErrors.activeBacklogs}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Gender <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={studentDraft.gender}
                  onChange={(e) =>
                    setStudentDraft({ ...studentDraft, gender: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  State <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={studentDraft.stateName}
                  onChange={(e) =>
                    setStudentDraft({
                      ...studentDraft,
                      stateName: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="">Select State</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Category <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={studentDraft.category}
                  onChange={(e) =>
                    setStudentDraft({
                      ...studentDraft,
                      category: e.target.value as CategoryOption,
                    })
                  }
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
                <label className="block text-slate-300 font-medium mb-1">
                  Degree Type <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={studentDraft.degreeType}
                  onChange={(e) =>
                    setStudentDraft({
                      ...studentDraft,
                      degreeType: e.target.value as DegreeTypeOption,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="STANDALONE">Standalone</option>
                  <option value="DUAL_DEGREE">Dual Degree</option>
                </select>
              </div>
            </div>

            {/* Academic Standing, Diplomas & Placement Track (Used for Mandatory Eligibility Gate) */}
            <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/30 space-y-3">
              <div className="font-semibold text-indigo-300 flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                Academic Qualification & Track Eligibility{" "}
                <span className="text-rose-400">*</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Academic Programme */}
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Academic Programme <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={studentDraft.program}
                    onChange={(e) =>
                      setStudentDraft({
                        ...studentDraft,
                        program: e.target.value as ProgramTypeOption,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                  >
                    <option value="BS_DATA_SCIENCE">BS Data Science</option>
                    <option value="BS_ELECTRONIC_SYSTEMS">
                      BS Electronic Systems
                    </option>
                    <option value="BS_AEROSPACE">BS Aerospace</option>
                    <option value="BS_DATA_SCIENCE_MANAGEMENT">
                      BS Data Science in Management
                    </option>
                  </select>
                </div>

                {/* Current Program Level */}
                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Current Program Level{" "}
                    <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={studentDraft.programLevel}
                    onChange={(e) => {
                      const nextLevel = e.target.value as ProgramLevelOption;
                      const isDegree =
                        nextLevel === "BSC" || nextLevel === "BS";

                      setStudentDraft({
                        ...studentDraft,
                        programLevel: nextLevel,
                        hasDiplomaDataScience: isDegree
                          ? true
                          : studentDraft.hasDiplomaDataScience,
                        hasDiplomaProgramming: isDegree
                          ? true
                          : studentDraft.hasDiplomaProgramming,
                        applyingTrack:
                          !isDegree &&
                          studentDraft.applyingTrack === "FULL_TIME"
                            ? "INTERNSHIP"
                            : studentDraft.applyingTrack,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                  >
                    <option value="FOUNDATION">Foundation</option>
                    <option value="DIPLOMA">Diploma</option>
                    <option value="BSC">BSc Pass</option>
                    <option value="BS">BS Level</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Applying For <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={studentDraft.applyingTrack}
                    onChange={(e) =>
                      setStudentDraft({
                        ...studentDraft,
                        applyingTrack: e.target.value as StudentTrackOption,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                  >
                    <option value="INTERNSHIP">
                      Internship (Min 1 Domain Diploma)
                    </option>
                    <option
                      value="FULL_TIME"
                      disabled={
                        studentDraft.programLevel !== "BSC" &&
                        studentDraft.programLevel !== "BS"
                      }
                    >
                      Full-Time Placement (Min BSc Pass)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">
                    Target Domain <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={studentDraft.targetDomain}
                    onChange={(e) =>
                      setStudentDraft({
                        ...studentDraft,
                        targetDomain: e.target.value as QuizDomainOption,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                  >
                    <option value="DATA_SCIENCE">Data Science</option>
                    <option value="SOFTWARE_DEVELOPMENT">
                      Software Development
                    </option>
                  </select>
                </div>
              </div>

              {studentDraft.programLevel === "BSC" ||
              studentDraft.programLevel === "BS" ? (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>Both IITM Diplomas Automatically Verified:</strong>{" "}
                    {studentDraft.programLevel} level confirms completion of
                    both Diploma in Data Science and Diploma in Programming
                    (eligible for Internship, Full-Time, or Both).
                  </span>
                </div>
              ) : (
                <div>
                  <label className="block text-slate-300 font-medium mb-1.5">
                    Completed IITM Diplomas{" "}
                    <span className="text-rose-400">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer hover:border-indigo-500/40">
                      <input
                        type="checkbox"
                        checked={studentDraft.hasDiplomaDataScience}
                        onChange={(e) =>
                          setStudentDraft({
                            ...studentDraft,
                            hasDiplomaDataScience: e.target.checked,
                          })
                        }
                        className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-slate-200">
                        Diploma in Data Science Completed
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer hover:border-indigo-500/40">
                      <input
                        type="checkbox"
                        checked={studentDraft.hasDiplomaProgramming}
                        onChange={(e) =>
                          setStudentDraft({
                            ...studentDraft,
                            hasDiplomaProgramming: e.target.checked,
                          })
                        }
                        className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-slate-200">
                        Diploma in Programming Completed
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Working Professional Mandatory Section */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-indigo-400" />
                  Working Professional? <span className="text-rose-400">*</span>
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStudentDraft({ ...studentDraft, isWorkingProf: true })
                    }
                    className={`px-3 py-1 rounded-lg font-semibold border transition ${
                      studentDraft.isWorkingProf
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "bg-slate-900 border-slate-800 text-slate-400"
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStudentDraft({ ...studentDraft, isWorkingProf: false })
                    }
                    className={`px-3 py-1 rounded-lg font-semibold border transition ${
                      !studentDraft.isWorkingProf
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "bg-slate-900 border-slate-800 text-slate-400"
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              {studentDraft.isWorkingProf && (
                <div className="space-y-3 pt-2 border-t border-slate-800/80">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Years of Experience{" "}
                        <span className="text-rose-400">*</span>
                      </label>

                      <input
                        type="number"
                        required
                        step="0.5"
                        min="0.5"
                        max="40"
                        value={studentDraft.yearsExp}
                        onChange={(e) => {
                          const value = e.target.value;

                          setStudentDraft({
                            ...studentDraft,
                            yearsExp: value,
                          });

                          updateStudentFieldError("yearsExp", value);
                        }}
                        placeholder="e.g., 2.5"
                        className={`w-full px-3 py-2 rounded-lg bg-slate-900 border text-slate-100 focus:outline-none ${
                          studentFieldErrors.yearsExp
                            ? "border-rose-500"
                            : "border-slate-800 focus:border-indigo-500"
                        }`}
                      />

                      {studentFieldErrors.yearsExp && (
                        <p
                          className="mt-1 text-rose-400 text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.yearsExp}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Work Domain <span className="text-rose-400">*</span>
                      </label>
                      <select
                        required
                        value={studentDraft.workDomain}
                        onChange={(e) =>
                          setStudentDraft({
                            ...studentDraft,
                            workDomain: e.target.value as WorkDomainOption,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100"
                      >
                        <option value="DATA_SCIENCE">Data Science</option>
                        <option value="SOFTWARE_DEVELOPMENT">
                          Software Development
                        </option>
                        <option value="OTHERS">Others</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Present Company <span className="text-rose-400">*</span>
                      </label>

                      <input
                        type="text"
                        required
                        value={studentDraft.presentCompany}
                        onChange={(e) => {
                          const value = e.target.value;

                          setStudentDraft({
                            ...studentDraft,
                            presentCompany: value,
                          });

                          updateStudentFieldError("presentCompany", value);
                        }}
                        placeholder="e.g., TCS / Fractal / Zoho"
                        className={`w-full px-3 py-2 rounded-lg bg-slate-900 border text-slate-100 focus:outline-none ${
                          studentFieldErrors.presentCompany
                            ? "border-rose-500"
                            : "border-slate-800 focus:border-indigo-500"
                        }`}
                      />

                      {studentFieldErrors.presentCompany && (
                        <p
                          className="mt-1 text-rose-400 text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.presentCompany}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Work Location <span className="text-rose-400">*</span>
                      </label>

                      <input
                        type="text"
                        required
                        value={studentDraft.workLocation}
                        onChange={(e) => {
                          const value = e.target.value;

                          setStudentDraft({
                            ...studentDraft,
                            workLocation: value,
                          });

                          updateStudentFieldError("workLocation", value);
                        }}
                        placeholder="e.g., Bengaluru / Chennai / Remote"
                        className={`w-full px-3 py-2 rounded-lg bg-slate-900 border text-slate-100 focus:outline-none ${
                          studentFieldErrors.workLocation
                            ? "border-rose-500"
                            : "border-slate-800 focus:border-indigo-500"
                        }`}
                      />

                      {studentFieldErrors.workLocation && (
                        <p
                          className="mt-1 text-rose-400 text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.workLocation}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Current CTC (LPA){" "}
                        <span className="text-rose-400">*</span>
                      </label>

                      <input
                        type="number"
                        required
                        step="0.1"
                        min="0"
                        max="500"
                        value={studentDraft.currentCtc}
                        onChange={(e) => {
                          const value = e.target.value;

                          setStudentDraft({
                            ...studentDraft,
                            currentCtc: value,
                          });

                          updateStudentFieldError("currentCtc", value);
                        }}
                        placeholder="e.g., 12.5"
                        className={`w-full px-3 py-2 rounded-lg bg-slate-900 border text-slate-100 focus:outline-none ${
                          studentFieldErrors.currentCtc
                            ? "border-rose-500"
                            : "border-slate-800 focus:border-indigo-500"
                        }`}
                      />

                      {studentFieldErrors.currentCtc && (
                        <p
                          className="mt-1 text-rose-400 text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.currentCtc}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={googleCredential && googleLoading}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {googleCredential
                ? googleLoading
                  ? "Submitting Profile..."
                  : "Submit Student Profile for Admin Approval"
                : "Verify Eligibility & Proceed to Payment"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (onboardingStep === "PAYMENT") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-2">
                <BadgeCheck className="w-4 h-4" />
                Step 2 of 2 • Eligibility Verified
              </div>
              <h1 className="text-xl font-bold text-white">
                Placement Portal Registration Fee
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setOnboardingStep("STUDENT_FORM")}
              className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 hover:border-slate-700"
            >
              ← Edit Form
            </button>
          </div>

          {eligibilityVerdict && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-emerald-300">
                  Eligibility Check Passed
                </p>
                <p className="mt-0.5">{eligibilityVerdict.message}</p>
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Candidate Name</span>
              <span className="text-white font-semibold">
                {studentDraft.fullName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">IITM Email</span>
              <span className="text-slate-200">{studentDraft.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Selected Track & Domain</span>
              <span className="text-indigo-300 font-semibold">
                {studentDraft.applyingTrack} •{" "}
                {studentDraft.targetDomain === "DATA_SCIENCE"
                  ? "Data Science"
                  : "Software Development"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Program Level / CGPA</span>
              <span className="text-slate-200">
                {studentDraft.programLevel} • {studentDraft.cgpa} CGPA
              </span>
            </div>
          </div>

          {/* Payment Gateway Placeholder */}
          <div className="p-5 rounded-xl bg-indigo-950/30 border border-dashed border-indigo-500/40 text-center space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Payment Gateway Integration Placeholder
            </p>
            <p className="text-xs text-slate-400">
              Official IITM Payment Gateway link will be embedded here. Click
              below to confirm payment and submit your verified registration for
              Placement Admin approval.
            </p>
          </div>

          <button
            type="button"
            disabled={paymentProcessing}
            onClick={handleConfirmPaymentAndEnterDashboard}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-sm transition flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            {paymentProcessing
              ? "Confirming Payment..."
              : "Confirm Payment & Submit for Admin Approval"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold mb-4">
          <ShieldCheck className="w-4 h-4" />
          IITM Career OS • Placement & Governance Portal
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white">
          IITM Placement & Career Portal
        </h1>

        <div className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
              Select Role Context
            </label>
            <div className="flex flex-wrap justify-center gap-2">
              {(
                [
                  "STUDENT",
                  "RECRUITER",
                  "EXAMINER",
                  "PLACEMENT_COORDINATOR",
                  "ADMIN",
                ] as Role[]
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setSelectedRole(r);
                    setAuthError(null);
                    setAuthNotice(null);
                    if (r === "ADMIN") {
                      setAuthMode("SIGN_IN");
                    }
                  }}
                  className={`py-2 px-3.5 rounded-lg text-xs font-semibold border transition whitespace-nowrap ${
                    selectedRole === r
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {r === "PLACEMENT_COORDINATOR" ? "COORDINATOR" : r}
                </button>
              ))}
            </div>
          </div>

          {selectedRole !== "ADMIN" ? (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("SIGN_IN");
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  authMode === "SIGN_IN"
                    ? "bg-slate-800 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthNotice(null);
                  setEligibilityVerdict(null);
                  if (selectedRole === "STUDENT") {
                    resetStudentDraft();
                    setOnboardingStep("STUDENT_FORM");
                  } else {
                    resetNonStudentDrafts();
                    setAuthMode("SIGN_UP");
                  }
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  authMode === "SIGN_UP"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Register (Sign Up)
              </button>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
              <span>Administrator Access</span>
              <span className="text-indigo-300 font-semibold">
                Sign In Only (Pre-Provisioned)
              </span>
            </div>
          )}
          {/* Existing Sign In / Register tabs */}

          {/* Google Sign-In button */}
          {selectedRole === "STUDENT" && authMode === "SIGN_IN" && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <div className="h-px flex-1 bg-slate-800" />
                <span>OR CONTINUE WITH</span>
                <div className="h-px flex-1 bg-slate-800" />
              </div>

              <div className="flex justify-center">
                <div ref={googleButtonRef} />
              </div>

              {googleLoading && (
                <p className="text-center text-sm text-slate-400">
                  Verifying Google identity...
                </p>
              )}
            </div>
          )}

          <form
            onSubmit={
              authMode === "SIGN_UP" && selectedRole !== "ADMIN"
                ? handleRegister
                : handleLogin
            }
            className="space-y-3.5"
          >
            {authMode === "SIGN_UP" && selectedRole !== "ADMIN" && (
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder={
                    selectedRole === "STUDENT"
                      ? "e.g., Rohan Deshmukh"
                      : selectedRole === "RECRUITER"
                        ? "e.g., Priya Nair"
                        : "e.g., Dr. Karthik Narayanan"
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                {selectedRole === "RECRUITER"
                  ? "Corporate Work Email"
                  : "Institutional Email"}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  selectedRole === "STUDENT"
                    ? "22f3001013@ds.study.iitm.ac.in"
                    : selectedRole === "RECRUITER"
                      ? "lalit@iit.in"
                      : selectedRole === "EXAMINER"
                        ? "shyam@ds.iitm.ac.in"
                        : selectedRole === "PLACEMENT_COORDINATOR"
                          ? "coordinator@study.iitm.ac.in"
                          : "placement.admin@iitm.ac.in"
                }
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                {selectedRole === "STUDENT" && (
                  <>
                    Allowed student domains:{" "}
                    <span className="text-slate-300">@*s.study.iitm.ac.in</span>
                    ,{" "}
                  </>
                )}
                {selectedRole === "RECRUITER" && (
                  <>
                    Corporate domains only (public Gmail/Yahoo/Outlook addresses
                    blocked).
                  </>
                )}
                {selectedRole === "EXAMINER" && (
                  <>
                    Faculty / industry viva panelists require Placement Admin
                    approval before login.
                  </>
                )}
                {selectedRole === "ADMIN" && (
                  <>
                    Sign in as Admin to review and approve pending Student,
                    Recruiter & Examiner registrations.
                  </>
                )}
              </p>
            </div>

            {authMode === "SIGN_UP" && selectedRole === "EXAMINER" && (
              <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/80 border border-indigo-500/30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-300">
                    Examiner Credentials &amp; Viva Calibration
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    Level 3 Stage 3 Panel
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Examiner Category *
                    </label>
                    <select
                      value={examinerDraft.category}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          category: e.target
                            .value as ExaminerOnboardingDetails["category"],
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="INDUSTRY_MENTOR">
                        Industry Mentor / Senior Engineer
                      </option>
                      <option value="IITM_FACULTY">
                        IITM Faculty / Instructor
                      </option>
                      <option value="IITM_RESEARCH_TA">
                        IITM PhD / MS Scholar / TA
                      </option>
                      <option value="IITM_ALUMNI">
                        IITM BS Alumni (Placed)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Mobile / WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={examinerDraft.mobileNumber}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          mobileNumber: e.target.value,
                        }))
                      }
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Current Organization / Institution *
                    </label>
                    <input
                      type="text"
                      required
                      value={examinerDraft.organization}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          organization: e.target.value,
                        }))
                      }
                      placeholder="e.g., IIT Madras / Google / Ricoh"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Current Designation / Role *
                    </label>
                    <input
                      type="text"
                      required
                      value={examinerDraft.designation}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          designation: e.target.value,
                        }))
                      }
                      placeholder="e.g., Senior ML Engineer / Instructor"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Total Experience (Years) *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="50"
                      required
                      value={examinerDraft.yearsExperience}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          yearsExperience: e.target.value,
                        }))
                      }
                      placeholder="e.g., 4.5"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Primary Evaluation Domain *
                    </label>
                    <select
                      value={examinerDraft.evaluationDomain}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          evaluationDomain: e.target
                            .value as ExaminerOnboardingDetails["evaluationDomain"],
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="BOTH">
                        Both (Data Science + Software Eng)
                      </option>
                      <option value="DATA_SCIENCE">
                        Data Science &amp; Machine Learning
                      </option>
                      <option value="SOFTWARE_DEVELOPMENT">
                        Software Development &amp; Systems
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Core Technical Specializations *
                  </label>
                  <input
                    type="text"
                    required
                    value={examinerDraft.specializations}
                    onChange={(e) =>
                      setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                        ...prev,
                        specializations: e.target.value,
                      }))
                    }
                    placeholder="e.g., Python, SQL, FastAPI, NLP, Deep Learning, System Design"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      LinkedIn Profile URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={examinerDraft.linkedinUrl}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          linkedinUrl: e.target.value,
                        }))
                      }
                      placeholder="https://www.linkedin.com/in/your-profile"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      GitHub / Google Scholar (Optional)
                    </label>
                    <input
                      type="url"
                      value={examinerDraft.portfolioOrScholarUrl || ""}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          portfolioOrScholarUrl: e.target.value,
                        }))
                      }
                      placeholder="https://github.com/username"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Weekly 1-on-1 Viva Capacity *
                    </label>
                    <select
                      value={examinerDraft.weeklyVivaCapacity}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          weeklyVivaCapacity: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value={3}>3 sessions / week</option>
                      <option value={5}>5 sessions / week</option>
                      <option value={8}>8 sessions / week</option>
                      <option value={10}>10+ sessions / week</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Preferred Viva Window *
                    </label>
                    <select
                      value={examinerDraft.preferredTimeWindow}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          preferredTimeWindow: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="Weekday Evenings (6 PM – 9 PM IST)">
                        Weekday Evenings (6 PM – 9 PM IST)
                      </option>
                      <option value="Weekends (10 AM – 6 PM IST)">
                        Weekends (10 AM – 6 PM IST)
                      </option>
                      <option value="Flexible (Weekdays & Weekends)">
                        Flexible (Weekdays &amp; Weekends)
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    CV / Faculty ID Proof — Google Drive Link (Optional)
                  </label>
                  <input
                    type="url"
                    value={examinerDraft.cvDriveUrl || ""}
                    onChange={(e) =>
                      setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                        ...prev,
                        cvDriveUrl: e.target.value,
                      }))
                    }
                    placeholder="https://drive.google.com/file/d/.../view (Anyone with link can view)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={examinerDraft.coiAccepted}
                    onChange={(e) =>
                      setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                        ...prev,
                        coiAccepted: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-500"
                  />
                  <span>
                    I confirm objectivity in 1-on-1 viva evaluations, agree to
                    maintain strict confidentiality of student
                    resumes/scorecards, and will disclose any conflict of
                    interest. *
                  </span>
                </label>
              </div>
            )}

            {authMode === "SIGN_UP" && selectedRole === "RECRUITER" && (
              <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/80 border border-indigo-500/30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-300">
                    Corporate Organization &amp; Recruiter Verification
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Employer Onboarding
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Company / Organization Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={recruiterDraft.companyName}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            companyName: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., Razorpay Software Pvt Ltd"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Organization Category *
                    </label>
                    <select
                      value={recruiterDraft.companyType}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            companyType: e.target
                              .value as RecruiterOnboardingDetails["companyType"],
                          }),
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="PRODUCT">
                        Product Engineering Company
                      </option>
                      <option value="MNC_ENTERPRISE">
                        MNC / Global Enterprise
                      </option>
                      <option value="STARTUP">High-Growth Startup</option>
                      <option value="CONSULTING_ANALYTICS">
                        Consulting &amp; Data Analytics
                      </option>
                      <option value="RESEARCH_PSU">
                        R&amp;D Lab / Public Sector
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Company Size *
                    </label>
                    <select
                      value={recruiterDraft.companySize}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            companySize: e.target.value,
                          }),
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="1–50 employees">1–50 employees</option>
                      <option value="51–250 employees">51–250 employees</option>
                      <option value="251–1,000 employees">
                        251–1,000 employees
                      </option>
                      <option value="1,001–10,000 employees">
                        1,001–10,000 employees
                      </option>
                      <option value="10,000+ Enterprise">
                        10,000+ Enterprise
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Year Founded (Optional)
                    </label>
                    <input
                      type="text"
                      value={recruiterDraft.foundedYear || ""}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            foundedYear: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., 1998"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Work Mode Policy *
                    </label>
                    <select
                      value={recruiterDraft.workMode}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            workMode: e.target
                              .value as RecruiterOnboardingDetails["workMode"],
                          }),
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="HYBRID">Hybrid (Office + WFH)</option>
                      <option value="ONSITE">On-Site / In-Office</option>
                      <option value="REMOTE">Remote (India-wide)</option>
                      <option value="FLEXIBLE">
                        Flexible / Role-Dependent
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Headquarters City &amp; Country *
                    </label>
                    <input
                      type="text"
                      required
                      value={recruiterDraft.headquartersLocation}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            headquartersLocation: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., Kolkata / Bengaluru, India"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Hiring / Job Location(s) *
                    </label>
                    <input
                      type="text"
                      required
                      value={recruiterDraft.hiringLocations}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            hiringLocations: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., Bengaluru, Chennai, Hyderabad, Pune"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Corporate Website URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={recruiterDraft.companyWebsite}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            companyWebsite: e.target.value,
                          }),
                        )
                      }
                      placeholder="https://company.com"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Company LinkedIn Page (Optional)
                    </label>
                    <input
                      type="url"
                      value={recruiterDraft.companyLinkedinUrl || ""}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            companyLinkedinUrl: e.target.value,
                          }),
                        )
                      }
                      placeholder="https://www.linkedin.com/company/..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    About the Company, Products &amp; Engineering Teams *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={recruiterDraft.companyOverview}
                    onChange={(e) =>
                      setRecruiterDraft((prev: RecruiterOnboardingDetails) => ({
                        ...prev,
                        companyOverview: e.target.value,
                      }))
                    }
                    placeholder="Describe your company's core business, technology stack, and teams hiring IITM BS students..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Your Designation / Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={recruiterDraft.designation}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            designation: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., University Talent Partner / EM"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Direct Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={recruiterDraft.mobileNumber}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            mobileNumber: e.target.value,
                          }),
                        )
                      }
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Recruiter LinkedIn Profile URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={recruiterDraft.linkedinUrl}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            linkedinUrl: e.target.value,
                          }),
                        )
                      }
                      placeholder="https://www.linkedin.com/in/your-profile"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      CIN / GSTIN / Reg ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={recruiterDraft.cinOrGstNumber || ""}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            cinOrGstNumber: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., 29AABCR1234F1Z5"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Hiring Engagement Track *
                    </label>
                    <select
                      value={recruiterDraft.hiringMode}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            hiringMode: e.target
                              .value as RecruiterOnboardingDetails["hiringMode"],
                          }),
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="BOTH">Internship + PPO + Full-Time</option>
                      <option value="FULL_TIME">
                        Full-Time Roles Only (FTE)
                      </option>
                      <option value="INTERNSHIP">
                        Summer / Term Internships Only
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Expected Hiring Volume *
                    </label>
                    <select
                      value={recruiterDraft.expectedHeadcount}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            expectedHeadcount: e.target.value,
                          }),
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="1–5 hires">1–5 hires</option>
                      <option value="5–15 hires">5–15 hires</option>
                      <option value="15–30 hires">15–30 hires</option>
                      <option value="30+ hires">30+ hires</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Target Roles *
                    </label>
                    <input
                      type="text"
                      required
                      value={recruiterDraft.targetRoles}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            targetRoles: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., Data Scientist, SDE-1, ML Intern"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      CTC / Monthly Stipend Band *
                    </label>
                    <input
                      type="text"
                      required
                      value={recruiterDraft.compensationRange}
                      onChange={(e) =>
                        setRecruiterDraft(
                          (prev: RecruiterOnboardingDetails) => ({
                            ...prev,
                            compensationRange: e.target.value,
                          }),
                        )
                      }
                      placeholder="e.g., ₹14–18 LPA / ₹45k/mo Stipend"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={recruiterDraft.policyAccepted}
                    onChange={(e) =>
                      setRecruiterDraft((prev: RecruiterOnboardingDetails) => ({
                        ...prev,
                        policyAccepted: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-500"
                  />
                  <span>
                    I confirm I am an authorized hiring representative of this
                    organization and agree to abide by IITM BS Placement Cell
                    offer-letter, compensation, and interview schedule policies.
                    *
                  </span>
                </label>
              </div>
            )}

            {authMode === "SIGN_UP" && selectedRole === "STUDENT" && (
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                  {selectedRole === "STUDENT"
                    ? "Program & Roll Number"
                    : selectedRole === "RECRUITER"
                      ? "Company & Designation"
                      : "Department / Viva Panel Specialization"}
                </label>
                <input
                  type="text"
                  value={regOrgOrDept}
                  onChange={(e) => setRegOrgOrDept(e.target.value)}
                  placeholder={
                    selectedRole === "STUDENT"
                      ? "BS Data Science • Roll 23F1004512"
                      : selectedRole === "RECRUITER"
                        ? "Google India • University Talent Partner"
                        : "Machine Learning & Systems Viva Panel"
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Password
                </label>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your account password"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            {authNotice && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authNotice}</span>
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {authMode === "SIGN_UP" && selectedRole !== "ADMIN"
                ? `Submit ${selectedRole} Registration for Admin Approval`
                : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
