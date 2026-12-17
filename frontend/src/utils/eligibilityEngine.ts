import type {
  ExaminerEvaluationRecord,
  JobDriveItem,
  ProgramLevelOption,
  SkillBadgeItem,
  StudentTrackOption,
  TrainingTrack,
} from "../types/portal.js";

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

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

/**
 * Pure BRULE-21 through BRULE-25 eligibility evaluator for IITM BS Placement & Internship drives.
 */
export function evaluateDriveEligibility(
  job: JobDriveItem,
  ctx: EligibilityContext,
): EligibilityResult {
  const reasons: string[] = [];
  const examinerReady = Boolean(
    ctx.latestEvaluation && ctx.latestEvaluation.isPlacementReady,
  );
  const earnedSkillNames = new Set(ctx.studentBadges.map((b) => b.skillName));

  if (ctx.isPlaced && job.roleType === "FULL_TIME") {
    reasons.push(
      "BRULE-21: Student already holds an accepted full-time placement offer.",
    );
  }
  if (ctx.cgpa < job.minCgpa) {
    reasons.push(
      `BRULE-23: Minimum CGPA ${job.minCgpa.toFixed(2)} required (yours: ${ctx.cgpa.toFixed(2)}).`,
    );
  }
  if (ctx.activeBacklogs > job.maxBacklogs) {
    reasons.push(
      `BRULE-23: Max ${job.maxBacklogs} active backlogs allowed (yours: ${ctx.activeBacklogs}).`,
    );
  }
  if (!job.allowedLevels.includes(ctx.programLevel)) {
    reasons.push(
      `BRULE-24: Requires level ${job.allowedLevels.join("/")} (yours: ${ctx.programLevel}).`,
    );
  }
  if (
    ctx.studentApplyingTrack === "INTERNSHIP" &&
    job.roleType === "FULL_TIME"
  ) {
    reasons.push(
      "Registered track is INTERNSHIP; full-time applications are not permitted.",
    );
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
      `BRULE-25: Mandatory proctored 15-question ${job.domain.replace("_", " ")} (${job.roleType}) quiz (>= 75%) not yet passed.`,
    );
  }
  if (!examinerReady) {
    reasons.push(
      "BRULE-25: Requires 'Placement Ready' declaration by the Examiner after your 1-on-1 interview.",
    );
  }

  const missingBadges = job.requiredSkillTags.filter(
    (tag: string) => !earnedSkillNames.has(tag),
  );
  if (missingBadges.length > 0) {
    reasons.push(
      `BRULE-25: Missing verified quiz badge: ${missingBadges.join(", ")}.`,
    );
  }

  return { eligible: reasons.length === 0, reasons };
}
