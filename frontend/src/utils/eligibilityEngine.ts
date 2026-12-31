import type {
  ActivitySubmission,
  ExaminerEvaluationRecord,
  JobDriveItem,
  ProgramLevelOption,
  SkillBadgeItem,
  StudentTrackOption,
  TrainingTrack,
  TrainingStageScore,
} from "../types/portal.js";
import { ACTIVITY_CATALOG } from "../data/seedCatalog.js";

export interface EligibilityContext {
  cgpa: number;
  activeBacklogs: number;
  programLevel: ProgramLevelOption;
  studentApplyingTrack: StudentTrackOption;
  isPlaced: boolean;
  latestEvaluation?: ExaminerEvaluationRecord;
  studentBadges: SkillBadgeItem[];
  tracks: TrainingTrack[];
}

export interface EligibilityCheck {
  label: string;
  ok: boolean;
  /** The student's own value, shown next to the requirement. */
  yours?: string;
}

export interface EligibilityResult {
  eligible: boolean;
  /** Plain-language reasons, each tagged with the business rule it enforces. */
  reasons: string[];
  /** One line per requirement, for checklists in the UI. */
  checks: EligibilityCheck[];
}

/** BRULE-16: activity points count for 180 days from the day the activity was completed. */
export const ACTIVITY_POINT_VALID_DAYS = 180;

export function isActivityPointValid(completedDate: string, today = new Date()): boolean {
  const done = new Date(`${completedDate.slice(0, 10)}T00:00:00`);
  const oldest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ACTIVITY_POINT_VALID_DAYS);
  return done >= oldest;
}

/** Points from approved activities that still count. Sending one activity twice does not count twice. */
export function approvedActivityPoints(
  submissions: Array<Pick<ActivitySubmission, "activityId" | "reviewStatus" | "completedDate">>,
  today = new Date(),
): number {
  const ids = new Set(
    submissions
      .filter((s) => s.reviewStatus === "APPROVED" && isActivityPointValid(s.completedDate, today))
      .map((s) => s.activityId),
  );
  return ACTIVITY_CATALOG.filter((a) => ids.has(a.id)).reduce((sum, a) => sum + a.points, 0);
}

type StageResult = Pick<
  TrainingStageScore,
  "level" | "evaluationType" | "obtainedMarks" | "minRequired" | "maxMarks" | "levelPassPct" | "statusText"
>;

/** For the viva itself, use the examiner's evaluation. */
export function isStagePassed(stage: StageResult): boolean {
  return stage.evaluationType === "MARKS"
    ? stage.obtainedMarks >= stage.minRequired
    : stage.statusText === "Hire";
}

/** One level's marks and whether it is passed, without the viva. Same rule as level_passed in viva_rules.py. */
export function levelProgress(stages: StageResult[], level: number) {
  const scored = stages.filter((s) => s.level === level && s.evaluationType !== "ONE_ON_ONE");
  const obtained = scored.reduce((sum, s) => sum + s.obtainedMarks, 0);
  const max = scored.reduce((sum, s) => sum + s.maxMarks, 0);
  const passPct = scored[0]?.levelPassPct ?? 0;
  const passed = scored.length > 0 && scored.every(isStagePassed) && obtained * 100 >= passPct * max;
  return { obtained, max, passPct, passed, pct: max > 0 ? (obtained / max) * 100 : passed ? 100 : 0 };
}

/** Level 3 results as text, for tables and exports. */
export function levelThreeResults(stages: TrainingStageScore[]): { test: string; mock: string } {
  const list = (type: TrainingStageScore["evaluationType"], text: (s: TrainingStageScore) => string) =>
    stages
      .filter((s) => s.level === 3 && s.evaluationType === type)
      .map((s) => (s.attemptsUsed > 0 ? text(s) : "Not taken"))
      .join(" | ") || "None";
  return {
    test: list("MARKS", (s) => `${s.obtainedMarks}/${s.maxMarks}`),
    mock: list("AI_MOCK", (s) => s.statusText),
  };
}

const LEVEL_LABELS: Record<ProgramLevelOption, string> = {
  FOUNDATION: "Foundation",
  DIPLOMA: "Diploma",
  BSC: "BSc",
  BS: "BS",
};

const DOMAIN_LABELS: Record<string, string> = {
  DATA_SCIENCE: "data science",
  SOFTWARE_DEVELOPMENT: "software development",
};

/**
 * Pure BRULE-21 through BRULE-25 eligibility evaluator for IITM BS Placement & Internship drives.
 */
export function evaluateDriveEligibility(
  job: JobDriveItem,
  ctx: EligibilityContext,
): EligibilityResult {
  const reasons: string[] = [];
  const checks: EligibilityCheck[] = [];
  const examinerReady = Boolean(
    ctx.latestEvaluation && ctx.latestEvaluation.isPlacementReady,
  );
  const earnedSkillNames = new Set(ctx.studentBadges.map((b) => b.skillName));
  const domainLabel = DOMAIN_LABELS[job.domain] ?? job.domain.toLowerCase();
  const trackLabel = job.roleType === "FULL_TIME" ? "full-time" : "internship";

  if (ctx.isPlaced && job.roleType === "FULL_TIME") {
    reasons.push("BRULE-21: You already have an accepted full-time offer.");
    checks.push({ label: "No accepted full-time offer", ok: false });
  }

  const cgpaOk = ctx.cgpa >= job.minCgpa;
  if (!cgpaOk) {
    reasons.push(
      `BRULE-23: Needs a CGPA of ${job.minCgpa.toFixed(2)} or above (yours is ${ctx.cgpa.toFixed(2)}).`,
    );
  }
  checks.push({
    label: `CGPA ${job.minCgpa.toFixed(2)} or above`,
    ok: cgpaOk,
    yours: ctx.cgpa.toFixed(2),
  });

  const backlogsOk = ctx.activeBacklogs <= job.maxBacklogs;
  if (!backlogsOk) {
    reasons.push(
      `BRULE-23: Allows at most ${job.maxBacklogs} active backlogs (you have ${ctx.activeBacklogs}).`,
    );
  }
  checks.push({
    label:
      job.maxBacklogs === 0
        ? "No active backlogs"
        : `At most ${job.maxBacklogs} active backlogs`,
    ok: backlogsOk,
    yours: String(ctx.activeBacklogs),
  });

  const levelOk = job.allowedLevels.includes(ctx.programLevel);
  const levelList = job.allowedLevels.map((l) => LEVEL_LABELS[l] ?? l).join(", ");
  if (!levelOk) {
    reasons.push(
      `BRULE-24: Open to ${levelList} students (you are at ${LEVEL_LABELS[ctx.programLevel] ?? ctx.programLevel} level).`,
    );
  }
  checks.push({
    label: `${levelList} level`,
    ok: levelOk,
    yours: LEVEL_LABELS[ctx.programLevel] ?? ctx.programLevel,
  });

  if (
    ctx.studentApplyingTrack === "INTERNSHIP" &&
    job.roleType === "FULL_TIME"
  ) {
    reasons.push(
      "You registered for internships, so full-time applications are not permitted.",
    );
    checks.push({ label: "Registered for full-time roles", ok: false });
  }

  const trackDomainObj = ctx.tracks.find(
    (t) => t.domain === job.domain && t.track === job.roleType,
  );
  const passedTrackQuiz = trackDomainObj
    ? ctx.studentBadges.some(
        (b) => b.courseCode === trackDomainObj.code && b.scorePct >= 75,
      )
    : ctx.studentBadges.some((b) => b.scorePct >= 75);

  if (!passedTrackQuiz) {
    reasons.push(
      `BRULE-25: Pass the ${domainLabel} ${trackLabel} quiz with 75% or more.`,
    );
  }
  checks.push({
    label: `Passed the ${domainLabel} ${trackLabel} quiz`,
    ok: passedTrackQuiz,
  });

  if (!examinerReady) {
    reasons.push(
      "BRULE-25: An examiner has to mark you placement ready after your viva.",
    );
  }
  checks.push({ label: "Marked placement ready after the viva", ok: examinerReady });

  const missingBadges = job.requiredSkillTags.filter(
    (tag: string) => !earnedSkillNames.has(tag),
  );
  if (missingBadges.length > 0) {
    reasons.push(
      `BRULE-25: Needs the ${missingBadges.join(", ")} badge${missingBadges.length > 1 ? "s" : ""}.`,
    );
  }
  if (job.requiredSkillTags.length > 0) {
    checks.push({
      label: `Badge: ${job.requiredSkillTags.join(", ")}`,
      ok: missingBadges.length === 0,
    });
  }

  return { eligible: reasons.length === 0, reasons, checks };
}
