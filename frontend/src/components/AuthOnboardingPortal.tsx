import {
  AlertTriangle,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  GraduationCap,
  ListChecks,
  Lock,
  Mail,
  ShieldCheck,
  XCircle,
  Info,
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
  const step1Ref = useRef<HTMLDivElement | null>(null);
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [showForgot, setShowForgot] = useState(false);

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
          : "Roll number must have between 8 and 32 characters.";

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

  const validateStudentStepOne = (): boolean => {
    const fields: Array<[string, string | number]> = [
      ["fullName", studentDraft.fullName],
      ["rollNumber", studentDraft.rollNumber],
      ["personalEmail", studentDraft.personalEmail],
      ["mobileNumber", studentDraft.mobileNumber],
    ];
    if (studentDraft.isWorkingProf) {
      fields.push(
        ["yearsExp", studentDraft.yearsExp],
        ["presentCompany", studentDraft.presentCompany],
        ["workLocation", studentDraft.workLocation],
        ["currentCtc", studentDraft.currentCtc],
      );
    }
    const errors: Record<string, string> = {};
    fields.forEach(([field, value]) => {
      const error = validateStudentField(field, value);
      if (error) errors[field] = error;
    });
    setStudentFieldErrors((prev) => ({ ...prev, ...errors }));
    if (Object.keys(errors).length > 0) return false;
    const invalid = step1Ref.current?.querySelector<HTMLInputElement>(
      "input:invalid, select:invalid",
    );
    if (invalid) {
      invalid.reportValidity();
      return false;
    }
    return true;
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
      // Google sign-in is optional; the button is hidden when it isn't configured.
      console.warn("VITE_GOOGLE_CLIENT_ID is not set; Google sign-in is disabled.");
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
      <div className="min-h-screen bg-canvas flex items-start justify-center px-6 py-10">
        <div className="card w-full max-w-3xl p-8 space-y-6">
          <div className="row-between">
            <div className="brand p-0 border-0 text-ink">
              <span className="brand-mark">IITM</span>
              <span>
                <span className="brand-name text-ink">Placement Portal</span>
                <br />
                <span className="brand-sub text-muted">BS Degree Programme, IIT Madras</span>
              </span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setRegStep(1);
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
            >
              Back to sign in
            </button>
          </div>

          <RegistrationSteps current={regStep} />

          <div>
            <h1>
              {googleCredential
                ? "Complete your profile"
                : regStep === 1
                  ? "Create your account"
                  : "Academic details"}
            </h1>
            <p className="muted mt-1">
              {regStep === 1
                ? "Fields marked * are required. Use your IITM student email."
                : "We use these to check which drives you can apply to. Internships need the diploma for your chosen domain; full-time roles need at least a BSc."}
            </p>
          </div>
          {authError && (
            <div className="p-3.5 rounded-xl bg-danger-bg border border-[#f2c4bf] text-danger text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {eligibilityVerdict && !eligibilityVerdict.eligible && (
            <div className="p-4 rounded-xl bg-warning-bg border border-[#f1d9a8] text-warning text-xs space-y-1.5">
              <div className="font-semibold flex items-center gap-2 text-warning">
                <XCircle className="w-4 h-4 shrink-0" />
                Eligibility requirement not met
              </div>
              <p>{eligibilityVerdict.message}</p>
              <p className="text-[11px] text-warning">
                Rule: Internship requires minimum 1 diploma in the exact chosen
                domain (Diploma in Data Science for Data Science; Diploma in
                Programming for Software Development). Full-Time placement
                requires minimum BSc pass.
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
            <div ref={step1Ref} className={regStep === 1 ? "space-y-4" : "hidden"}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Full name <span className="text-danger">*</span>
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
                  className={`w-full px-3 py-2 rounded-lg bg-surface-2 border text-ink focus:outline-none ${
                    studentFieldErrors.fullName
                      ? "border-danger"
                      : "border-line focus:border-maroon-700"
                  }`}
                />

                {studentFieldErrors.fullName && (
                  <p className="mt-1 text-danger text-[11px]" role="alert">
                    {studentFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Roll number <span className="text-danger">*</span>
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
                  className={`w-full px-3 py-2 rounded-lg bg-surface-2 border text-ink focus:outline-none ${
                    studentFieldErrors.rollNumber
                      ? "border-danger"
                      : "border-line focus:border-maroon-700"
                  }`}
                />

                {studentFieldErrors.rollNumber && (
                  <p className="mt-1 text-danger text-[11px]" role="alert">
                    {studentFieldErrors.rollNumber}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Institute email <span className="text-danger">*</span>
                </label>

                {googleCredential ? (
                  <input
                    type="email"
                    value={googleVerifiedEmail}
                    readOnly
                    className="w-full px-3 py-2 rounded-lg bg-[#efecea] border border-line-strong text-ink-2 cursor-not-allowed"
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
                    className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink focus:outline-none focus:border-maroon-700"
                  />
                )}
              </div>

              {!googleCredential && (
                <div>
                  <label className="block text-ink-2 font-medium mb-1">
                    Password <span className="text-danger">*</span>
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
                    className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink focus:outline-none focus:border-maroon-700"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Personal email <span className="text-danger">*</span>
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
                  className={`w-full px-3 py-2 rounded-lg bg-surface-2 border text-ink focus:outline-none ${
                    studentFieldErrors.personalEmail
                      ? "border-danger"
                      : "border-line focus:border-maroon-700"
                  }`}
                />
                {studentFieldErrors.personalEmail && (
                  <p className="mt-1 text-danger text-[11px]" role="alert">
                    {studentFieldErrors.personalEmail}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Mobile number <span className="text-danger">*</span>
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
                  className={`w-full px-3 py-2 rounded-lg bg-surface-2 border text-ink focus:outline-none ${
                    studentFieldErrors.mobileNumber
                      ? "border-danger"
                      : "border-line focus:border-maroon-700"
                  }`}
                />

                {studentFieldErrors.mobileNumber && (
                  <p className="mt-1 text-danger text-[11px]" role="alert">
                    {studentFieldErrors.mobileNumber}
                  </p>
                )}
              </div>
            </div>

            {/* Working Professional Mandatory Section */}
            <div className="p-4 rounded-xl bg-surface-2 border border-line space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-maroon-700" />
                  Working professional? <span className="text-danger">*</span>
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStudentDraft({ ...studentDraft, isWorkingProf: true })
                    }
                    className={`px-3 py-1 rounded-lg font-semibold border transition ${
                      studentDraft.isWorkingProf
                        ? "bg-maroon-700 border-maroon-700 text-white"
                        : "bg-white border-line text-muted"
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
                        ? "bg-maroon-700 border-maroon-700 text-white"
                        : "bg-white border-line text-muted"
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              {studentDraft.isWorkingProf && (
                <div className="space-y-3 pt-2 border-t border-line">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-ink-2 mb-1">
                        Years of experience{" "}
                        <span className="text-danger">*</span>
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
                        className={`w-full px-3 py-2 rounded-lg bg-white border text-ink focus:outline-none ${
                          studentFieldErrors.yearsExp
                            ? "border-danger"
                            : "border-line focus:border-maroon-700"
                        }`}
                      />

                      {studentFieldErrors.yearsExp && (
                        <p
                          className="mt-1 text-danger text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.yearsExp}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-ink-2 mb-1">
                        Work domain <span className="text-danger">*</span>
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
                        className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
                      >
                        <option value="DATA_SCIENCE">Data Science</option>
                        <option value="SOFTWARE_DEVELOPMENT">
                          Software Development
                        </option>
                        <option value="OTHERS">Others</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-ink-2 mb-1">
                        Current company <span className="text-danger">*</span>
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
                        className={`w-full px-3 py-2 rounded-lg bg-white border text-ink focus:outline-none ${
                          studentFieldErrors.presentCompany
                            ? "border-danger"
                            : "border-line focus:border-maroon-700"
                        }`}
                      />

                      {studentFieldErrors.presentCompany && (
                        <p
                          className="mt-1 text-danger text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.presentCompany}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-ink-2 mb-1">
                        Work location <span className="text-danger">*</span>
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
                        className={`w-full px-3 py-2 rounded-lg bg-white border text-ink focus:outline-none ${
                          studentFieldErrors.workLocation
                            ? "border-danger"
                            : "border-line focus:border-maroon-700"
                        }`}
                      />

                      {studentFieldErrors.workLocation && (
                        <p
                          className="mt-1 text-danger text-[11px]"
                          role="alert"
                        >
                          {studentFieldErrors.workLocation}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-ink-2 mb-1">
                        Current CTC (LPA){" "}
                        <span className="text-danger">*</span>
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
                        className={`w-full px-3 py-2 rounded-lg bg-white border text-ink focus:outline-none ${
                          studentFieldErrors.currentCtc
                            ? "border-danger"
                            : "border-line focus:border-maroon-700"
                        }`}
                      />

                      {studentFieldErrors.currentCtc && (
                        <p
                          className="mt-1 text-danger text-[11px]"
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
            </div>

            <div className={regStep === 2 ? "space-y-4" : "hidden"}>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  CGPA <span className="text-danger">*</span>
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
                  className={`w-full px-3 py-2 rounded-lg bg-surface-2 border text-ink focus:outline-none ${
                    studentFieldErrors.cgpa
                      ? "border-danger"
                      : "border-line focus:border-maroon-700"
                  }`}
                />
                {studentFieldErrors.cgpa && (
                  <p className="mt-1 text-danger text-[11px]" role="alert">
                    {studentFieldErrors.cgpa}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Active backlogs <span className="text-danger">*</span>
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
                  className={`w-full px-3 py-2 rounded-lg bg-surface-2 border text-ink focus:outline-none ${
                    studentFieldErrors.activeBacklogs
                      ? "border-danger"
                      : "border-line focus:border-maroon-700"
                  }`}
                />

                {studentFieldErrors.activeBacklogs && (
                  <p className="mt-1 text-danger text-[11px]" role="alert">
                    {studentFieldErrors.activeBacklogs}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Gender <span className="text-danger">*</span>
                </label>
                <select
                  required
                  value={studentDraft.gender}
                  onChange={(e) =>
                    setStudentDraft({ ...studentDraft, gender: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  State <span className="text-danger">*</span>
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
                  className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                >
                  <option value="">Select state</option>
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
                <label className="block text-ink-2 font-medium mb-1">
                  Category <span className="text-danger">*</span>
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
                  className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                >
                  <option value="GENERAL">General</option>
                  <option value="GENERAL_EWS">General-EWS</option>
                  <option value="OBC">OBC</option>
                  <option value="OBC_NCL">OBC-NCL</option>
                  <option value="SC_ST">SC/ST</option>
                </select>
              </div>
              <div>
                <label className="block text-ink-2 font-medium mb-1">
                  Degree type <span className="text-danger">*</span>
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
                  className="w-full px-3 py-2 rounded-lg bg-surface-2 border border-line text-ink"
                >
                  <option value="STANDALONE">Standalone</option>
                  <option value="DUAL_DEGREE">Dual degree</option>
                </select>
              </div>
            </div>

            {/* Academic Standing, Diplomas & Placement Track (Used for Mandatory Eligibility Gate) */}
            <div className="p-4 rounded-xl bg-surface-2 border border-maroon-100 space-y-3">
              <div className="font-semibold text-maroon-700 flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                Academic Qualification & Track Eligibility{" "}
                <span className="text-danger">*</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Academic Programme */}
                <div>
                  <label className="block text-ink-2 font-medium mb-1">
                    Programme <span className="text-danger">*</span>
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
                  >
                    <option value="BS_DATA_SCIENCE">BS Data Science</option>
                    <option value="BS_ELECTRONIC_SYSTEMS">
                      BS electronic systems
                    </option>
                    <option value="BS_AEROSPACE">BS aerospace</option>
                    <option value="BS_DATA_SCIENCE_MANAGEMENT">
                      BS Data Science in management
                    </option>
                  </select>
                </div>

                {/* Current Program Level */}
                <div>
                  <label className="block text-ink-2 font-medium mb-1">
                    Current level{" "}
                    <span className="text-danger">*</span>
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
                  >
                    <option value="FOUNDATION">Foundation</option>
                    <option value="DIPLOMA">Diploma</option>
                    <option value="BSC">BSc pass</option>
                    <option value="BS">BS level</option>
                  </select>
                </div>

                <div>
                  <label className="block text-ink-2 font-medium mb-1">
                    Looking for <span className="text-danger">*</span>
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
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
                  <label className="block text-ink-2 font-medium mb-1">
                    Target domain <span className="text-danger">*</span>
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-ink"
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
                <div className="p-3 rounded-lg bg-success-bg border border-[#bfe0cd] text-success text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>Both IITM diplomas automatically verified:</strong>{" "}
                    {studentDraft.programLevel} level confirms completion of
                    both Diploma in Data Science and Diploma in Programming
                    (eligible for Internship, Full-Time, or Both).
                  </span>
                </div>
              ) : (
                <div>
                  <label className="block text-ink-2 font-medium mb-1.5">
                    Completed IITM diplomas{" "}
                    <span className="text-danger">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white border border-line cursor-pointer hover:border-maroon-100">
                      <input
                        type="checkbox"
                        checked={studentDraft.hasDiplomaDataScience}
                        onChange={(e) =>
                          setStudentDraft({
                            ...studentDraft,
                            hasDiplomaDataScience: e.target.checked,
                          })
                        }
                        className="rounded border-line-strong text-maroon-700 focus:ring-maroon-700/25"
                      />
                      <span className="text-ink">
                        Diploma in Data Science completed
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white border border-line cursor-pointer hover:border-maroon-100">
                      <input
                        type="checkbox"
                        checked={studentDraft.hasDiplomaProgramming}
                        onChange={(e) =>
                          setStudentDraft({
                            ...studentDraft,
                            hasDiplomaProgramming: e.target.checked,
                          })
                        }
                        className="rounded border-line-strong text-maroon-700 focus:ring-maroon-700/25"
                      />
                      <span className="text-ink">
                        Diploma in programming completed
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            </div>

            <div className="row-between pt-2">
              {regStep === 2 ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRegStep(1)}
                >
                  Back
                </button>
              ) : (
                <span />
              )}
              {regStep === 1 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => {
                    if (validateStudentStepOne()) setRegStep(2);
                  }}
                >
                  Continue
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={googleCredential && googleLoading}
                  className="btn btn-primary btn-lg"
                >
                  {googleCredential
                    ? googleLoading
                      ? "Submitting..."
                      : "Send profile for approval"
                    : "Check eligibility and continue"}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (onboardingStep === "PAYMENT") {
    return (
      <div className="min-h-screen bg-canvas flex items-start justify-center px-6 py-10">
        <div className="card w-full max-w-3xl p-8 space-y-6">
          <RegistrationSteps current={3} />
          <div className="row-between">
            <div>
              <h1>Registration fee</h1>
              <p className="muted mt-1">
                Pay the fee notified by the placement office. Your registration then goes to the admin for approval.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRegStep(2);
                setOnboardingStep("STUDENT_FORM");
              }}
              className="btn btn-secondary btn-sm"
            >
              Edit details
            </button>
          </div>

          {eligibilityVerdict && (
            <div className="p-3.5 rounded-xl bg-success-bg border border-[#bfe0cd] text-success text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-success">
                  Eligibility check passed
                </p>
                <p className="mt-0.5">{eligibilityVerdict.message}</p>
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl bg-surface-2 border border-line space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Candidate name</span>
              <span className="text-ink font-semibold">
                {studentDraft.fullName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">IITM email</span>
              <span className="text-ink">{studentDraft.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Selected track & domain</span>
              <span className="text-maroon-700 font-semibold">
                {studentDraft.applyingTrack} •{" "}
                {studentDraft.targetDomain === "DATA_SCIENCE"
                  ? "Data Science"
                  : "Software Development"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Program level / CGPA</span>
              <span className="text-ink">
                {studentDraft.programLevel} • {studentDraft.cgpa} CGPA
              </span>
            </div>
          </div>

          {/* Payment Gateway Placeholder */}
          <div className="p-5 rounded-xl bg-maroon-50 border border-dashed border-maroon-100 text-center space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-maroon-700">
              Payment gateway integration placeholder
            </p>
            <p className="text-xs text-muted">
              Official IITM payment gateway link will be embedded here. Click
              below to confirm payment and submit your verified registration for
              placement admin approval.
            </p>
          </div>

          <button
            type="button"
            disabled={paymentProcessing}
            onClick={handleConfirmPaymentAndEnterDashboard}
            className="w-full py-3 px-4 rounded-xl bg-success hover:bg-[#17643f] disabled:opacity-50 text-white font-semibold text-sm transition flex items-center justify-center gap-2"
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

  const roleOptions: Array<{ role: Role; label: string; icon: typeof GraduationCap }> = [
    { role: "STUDENT", label: "Student", icon: GraduationCap },
    { role: "RECRUITER", label: "Recruiter", icon: Building2 },
    { role: "EXAMINER", label: "Examiner", icon: ClipboardCheck },
    { role: "PLACEMENT_COORDINATOR", label: "Coordinator", icon: ListChecks },
    { role: "ADMIN", label: "Admin", icon: ShieldCheck },
  ];
  const isSignUp = authMode === "SIGN_UP" && selectedRole !== "ADMIN";
  const emailHint: Record<Role, string> = {
    STUDENT:
      "Students sign in with a @ds.study.iitm.ac.in or @es.study.iitm.ac.in address.",
    RECRUITER:
      "Use your company email. Gmail, Yahoo and Outlook addresses are not accepted.",
    EXAMINER:
      "Examiner accounts can sign in once the placement office approves them.",
    PLACEMENT_COORDINATOR: "Use your IITM staff email.",
    ADMIN: "Admin accounts are created by the placement office.",
  };

  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="brand" style={{ padding: 0, border: 0 }}>
          <span className="brand-mark">IITM</span>
          <span>
            <span className="brand-name">Placement Portal</span>
            <br />
            <span className="brand-sub">BS Degree Programme, IIT Madras</span>
          </span>
        </div>

        <div>
          <h1>
            Placements for the <span>BS degree</span> community
          </h1>
          <p>
            Finish your readiness training, apply to drives you qualify for,
            and follow each interview and offer from one account.
          </p>
          <ul className="auth-points">
            <li>
              <Filter />
              <span>
                Jobs are matched to your CGPA, programme and training level, so
                you only see drives you can apply to.
              </span>
            </li>
            <li>
              <GraduationCap />
              <span>
                Readiness training runs in three levels and ends with a
                one-on-one viva with an examiner.
              </span>
            </li>
            <li>
              <ShieldCheck />
              <span>
                The placement office verifies every recruiter and examiner
                before they get access.
              </span>
            </li>
          </ul>
        </div>

        <p className="text-[12.5px]" style={{ color: "rgba(255,255,255,.6)" }}>
          Placement Office, IIT Madras BS Degree Programme
        </p>
      </aside>

      <main className="auth-main">
        <div className={`auth-card${isSignUp ? " max-w-[560px]" : ""}`}>
          <h2>{isSignUp ? "Create an account" : "Sign in"}</h2>
          <p className="muted mt-1">
            {isSignUp
              ? "Fill in your details. The placement office reviews each request before the account is activated."
              : "Choose how you use the portal, then sign in with your registered email."}
          </p>

          <div className="mt-6">
            <span className="label">I am a</span>
            <div className="role-grid mt-2">
              {roleOptions.map(({ role: r, label, icon: Icon }) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={selectedRole === r}
                  onClick={() => {
                    setSelectedRole(r);
                    setAuthError(null);
                    setAuthNotice(null);
                    if (r === "ADMIN") {
                      setAuthMode("SIGN_IN");
                    }
                  }}
                  className={`role-opt${selectedRole === r ? " on" : ""}`}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {selectedRole !== "ADMIN" && (
            <div className="segmented w-full mt-5">
              <button
                type="button"
                className={`flex-1 justify-center${authMode === "SIGN_IN" ? " on" : ""}`}
                onClick={() => {
                  setAuthMode("SIGN_IN");
                  setAuthError(null);
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className={`flex-1 justify-center${authMode === "SIGN_UP" ? " on" : ""}`}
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
              >
                Register
              </button>
            </div>
          )}

          <form
            onSubmit={isSignUp ? handleRegister : handleLogin}
            className="stack-sm mt-5"
          >
            {isSignUp && (
              <div className="field">
                <label htmlFor="reg-full-name">Full name</label>
                <input
                  id="reg-full-name"
                  className="input"
                  type="text"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder={
                    selectedRole === "RECRUITER" ? "Priya Nair" : "Dr. Karthik Narayanan"
                  }
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">
                {selectedRole === "RECRUITER" ? "Work email" : "Email"}
              </label>
              <div className="input-icon">
                <Mail />
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    selectedRole === "STUDENT"
                      ? "22f1000000@ds.study.iitm.ac.in"
                      : selectedRole === "RECRUITER"
                        ? "name@company.com"
                        : selectedRole === "EXAMINER"
                          ? "name@ds.iitm.ac.in"
                          : selectedRole === "PLACEMENT_COORDINATOR"
                            ? "name@study.iitm.ac.in"
                            : "name@iitm.ac.in"
                  }
                />
              </div>
              <span className="hint">{emailHint[selectedRole as Role]}</span>
            </div>

            {authMode === "SIGN_UP" && selectedRole === "EXAMINER" && (
              <div className="space-y-3 p-3.5 rounded-xl bg-surface-2 border border-maroon-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-maroon-700">
                    Examiner credentials and viva calibration
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-maroon-50 text-maroon-700 border border-maroon-100">
                    Level 3 Stage 3 panel
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Examiner category *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="INDUSTRY_MENTOR">
                        Industry mentor / senior engineer
                      </option>
                      <option value="IITM_FACULTY">
                        IITM faculty / instructor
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
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Mobile / WhatsApp number *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Current organization / institution *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Current designation / role *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Total experience (years) *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Primary evaluation domain *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="BOTH">
                        Both (Data Science + Software Eng)
                      </option>
                      <option value="DATA_SCIENCE">
                        Data Science and machine learning
                      </option>
                      <option value="SOFTWARE_DEVELOPMENT">
                        Software Development and systems
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-2 mb-1">
                    Core technical specializations *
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      LinkedIn profile URL *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Weekly one-on-one viva capacity *
                    </label>
                    <select
                      value={examinerDraft.weeklyVivaCapacity}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          weeklyVivaCapacity: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value={3}>3 sessions / week</option>
                      <option value={5}>5 sessions / week</option>
                      <option value={8}>8 sessions / week</option>
                      <option value={10}>10+ sessions / week</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Preferred viva window *
                    </label>
                    <select
                      value={examinerDraft.preferredTimeWindow}
                      onChange={(e) =>
                        setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                          ...prev,
                          preferredTimeWindow: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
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
                  <label className="block text-[11px] font-medium text-ink-2 mb-1">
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                  />
                </div>

                <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-ink-2">
                  <input
                    type="checkbox"
                    checked={examinerDraft.coiAccepted}
                    onChange={(e) =>
                      setExaminerDraft((prev: ExaminerOnboardingDetails) => ({
                        ...prev,
                        coiAccepted: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-line-strong bg-white text-maroon-700"
                  />
                  <span>
                    I confirm objectivity in one-on-one viva evaluations, agree to
                    maintain strict confidentiality of student
                    resumes/scorecards, and will disclose any conflict of
                    interest. *
                  </span>
                </label>
              </div>
            )}

            {authMode === "SIGN_UP" && selectedRole === "RECRUITER" && (
              <div className="space-y-3 p-3.5 rounded-xl bg-surface-2 border border-maroon-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-maroon-700">
                    Corporate organization and recruiter verification
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-success-bg text-success border border-[#bfe0cd]">
                    Employer onboarding
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Company / organization legal name *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Organization category *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="PRODUCT">
                        Product engineering company
                      </option>
                      <option value="MNC_ENTERPRISE">
                        MNC / global enterprise
                      </option>
                      <option value="STARTUP">High-Growth startup</option>
                      <option value="CONSULTING_ANALYTICS">
                        Consulting and data analytics
                      </option>
                      <option value="RESEARCH_PSU">
                        R&amp;D lab / public sector
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Company size *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="1–50 employees">1 to 50 employees</option>
                      <option value="51–250 employees">51 to 250 employees</option>
                      <option value="251–1,000 employees">
                        251 to 1,000 employees
                      </option>
                      <option value="1,001–10,000 employees">
                        1,001 to 10,000 employees
                      </option>
                      <option value="10,000+ Enterprise">
                        10,000+ Enterprise
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Work mode policy *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="HYBRID">Hybrid (office + WFH)</option>
                      <option value="ONSITE">On-Site / In-Office</option>
                      <option value="REMOTE">Remote (india-wide)</option>
                      <option value="FLEXIBLE">
                        Flexible / Role-Dependent
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Headquarters city and country *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Hiring / job location(s) *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Corporate website URL *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-2 mb-1">
                    About the company, products and engineering teams *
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Your designation / title *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Direct mobile number *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Recruiter LinkedIn profile URL *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Hiring engagement track *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="BOTH">Internship + PPO + Full-Time</option>
                      <option value="FULL_TIME">
                        Full-Time Roles Only (FTE)
                      </option>
                      <option value="INTERNSHIP">
                        Summer / term internships only
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Expected hiring volume *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    >
                      <option value="1–5 hires">1 to 5 hires</option>
                      <option value="5–15 hires">5 to 15 hires</option>
                      <option value="15–30 hires">15 to 30 hires</option>
                      <option value="30+ hires">30+ hires</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      Target roles *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-ink-2 mb-1">
                      CTC / monthly stipend band *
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
                      className="w-full px-3 py-2 rounded-lg bg-white border border-line text-xs text-ink focus:outline-none focus:border-maroon-700"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-ink-2">
                  <input
                    type="checkbox"
                    checked={recruiterDraft.policyAccepted}
                    onChange={(e) =>
                      setRecruiterDraft((prev: RecruiterOnboardingDetails) => ({
                        ...prev,
                        policyAccepted: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-line-strong bg-white text-maroon-700"
                  />
                  <span>
                    I confirm I am an authorized hiring representative of this
                    organization and agree to abide by IITM BS placement cell
                    offer-letter, compensation, and interview schedule policies.
                    *
                  </span>
                </label>
              </div>
            )}

            {authMode === "SIGN_UP" && selectedRole === "STUDENT" && (
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-muted mb-1.5">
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
                  className="w-full px-3.5 py-2.5 rounded-lg bg-surface-2 border border-line text-ink text-sm focus:outline-none focus:border-maroon-700"
                />
              </div>
            )}

            <div className="field">
              <div className="row-between">
                <label htmlFor="auth-password">Password</label>
                {!isSignUp && (
                  <button
                    type="button"
                    className="link-btn text-[12.5px]"
                    aria-expanded={showForgot}
                    onClick={() => setShowForgot((v) => !v)}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="input-icon">
                <Lock />
                <input
                  id="auth-password"
                  className="input"
                  type="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignUp ? "Choose a password" : "Enter your password"}
                />
              </div>
            </div>

            {showForgot && !isSignUp && (
              <div className="alert alert-info" role="status">
                <Info />
                <span>
                  {selectedRole === "STUDENT" && import.meta.env.VITE_GOOGLE_CLIENT_ID
                    ? "Passwords can't be reset from this page yet. Sign in with Google using your IITM student account, or write to the placement office from your registered email and they will reset it."
                    : "Passwords can't be reset from this page yet. Write to the placement office from your registered email and they will reset it for you."}
                </span>
              </div>
            )}

            {authNotice && (
              <div className="alert alert-success" role="status">
                <CheckCircle2 />
                <span>{authNotice}</span>
              </div>
            )}

            {authError && (
              <div className="alert alert-danger" role="alert">
                <AlertTriangle />
                <span>{authError}</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg btn-block mt-2">
              {isSignUp ? "Send for approval" : "Sign in"}
            </button>
          </form>

          {selectedRole === "STUDENT" && authMode === "SIGN_IN" && Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID) && (
            <>
              <div className="or">or</div>
              <div className="flex justify-center">
                <div ref={googleButtonRef} />
              </div>
              {googleLoading && (
                <p className="text-center text-[12.5px] muted mt-2">
                  Checking your Google account...
                </p>
              )}
            </>
          )}

          <p className="text-[11.5px] faint mt-6 text-center">
            Recruiter and examiner accounts are activated after the placement
            office approves them.
          </p>
        </div>
      </main>
    </div>
  );
}

function RegistrationSteps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["1. Account", "2. Academic details", "3. Registration fee"];
  return (
    <div className="wizard" aria-label={`Step ${current} of 3`}>
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < current ? " done" : n === current ? " now" : "";
        return (
          <div key={label} className={`wizard-step${state}`}>
            <div className="bar" />
            <span>{label}</span>
          </div>
        );
      })}
    </div>
  );
}
