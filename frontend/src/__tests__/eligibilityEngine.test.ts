import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateDriveEligibility,
  isActivityPointValid,
  type EligibilityContext,
  approvedActivityPoints,
  levelProgress,
} from "../utils/eligibilityEngine.js";
import { INITIAL_JOBS, INITIAL_TRACKS } from "../data/seedCatalog.js";
import type { JobDriveItem } from "../types/portal.js";

const razorpayJob: JobDriveItem = INITIAL_JOBS.find(
  (j) => j.id === "job-razorpay-ft",
)!;
const flipkartInternJob: JobDriveItem = INITIAL_JOBS.find(
  (j) => j.id === "job-flipkart-intern",
)!;

function makeEligibleContext(
  overrides: Partial<EligibilityContext> = {},
): EligibilityContext {
  return {
    cgpa: 8.6,
    activeBacklogs: 0,
    programLevel: "BS",
    studentApplyingTrack: "FULL_TIME",
    isPlaced: false,
    latestEvaluation: {
      id: "ev-1",
      studentRoll: "22F3001234",
      examinerEmail: "examiner@iitm.ac.in",
      skillsets: ["Backend", "Distributed Systems"],
      programmingRating: 5,
      dataScienceRating: 4,
      communicationRating: 5,
      isPlacementReady: true,
      performingExceptionallyGood: true,
      remedialTasks: [],
      notes: "Strong system design.",
      evaluatedAt: "2026-11-30",
    },
    studentBadges: [
      {
        code: "BDG-SD-202",
        courseCode: "SD-SDE-202",
        skillName: "Full-Stack & Distributed SDE",
        scorePct: 88,
        issuedAt: "2026-11-28",
        studentRoll: "22F3001234",
      },
      {
        code: "BDG-DS-101",
        courseCode: "DS-INT-101",
        skillName: "Data Science Internship Ready",
        scorePct: 82,
        issuedAt: "2026-11-28",
        studentRoll: "22F3001234",
      },
    ],
    tracks: INITIAL_TRACKS,
    ...overrides,
  };
}

test("evaluateDriveEligibility approves student meeting all BRULE-21..25 requirements", () => {
  const res = evaluateDriveEligibility(razorpayJob, makeEligibleContext());
  assert.equal(res.eligible, true);
  assert.deepEqual(res.reasons, []);
});

test("BRULE-21 blocks already-placed student from full-time drives but allows internships", () => {
  const ftRes = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({ isPlaced: true }),
  );
  assert.equal(ftRes.eligible, false);
  assert.ok(ftRes.reasons.some((r) => r.startsWith("BRULE-21:")));

  const internRes = evaluateDriveEligibility(
    flipkartInternJob,
    makeEligibleContext({ isPlaced: true }),
  );
  assert.equal(internRes.eligible, true);
});

test("Registered track restricts internship-only students from full-time drives", () => {
  const context = makeEligibleContext({
    studentApplyingTrack: "INTERNSHIP",
  });

  const fullTimeResult = evaluateDriveEligibility(razorpayJob, context);
  assert.equal(fullTimeResult.eligible, false);
  assert.ok(
    fullTimeResult.reasons.some((r) =>
      r.includes("full-time applications are not permitted"),
    ),
  );

  const internshipResult = evaluateDriveEligibility(flipkartInternJob, context);
  assert.equal(internshipResult.eligible, true);
});

test("FULL_TIME registration allows both internship and full-time drives", () => {
  const context = makeEligibleContext({
    studentApplyingTrack: "FULL_TIME",
  });

  const fullTimeResult = evaluateDriveEligibility(razorpayJob, context);
  const internshipResult = evaluateDriveEligibility(flipkartInternJob, context);

  assert.equal(fullTimeResult.eligible, true);
  assert.equal(internshipResult.eligible, true);
});

test("BRULE-23 enforces minimum CGPA and maximum active backlogs", () => {
  const res = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({ cgpa: 7.9, activeBacklogs: 1 }),
  );
  assert.equal(res.eligible, false);
  const brule23Reasons = res.reasons.filter((r) => r.startsWith("BRULE-23:"));
  assert.equal(brule23Reasons.length, 2);
});

test("BRULE-24 blocks program levels outside drive allowedLevels", () => {
  const res = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({ programLevel: "DIPLOMA" }),
  );
  assert.equal(res.eligible, false);
  assert.ok(res.reasons.some((r) => r.startsWith("BRULE-24:")));
});

test("BRULE-25 requires >=75% track quiz badge, examiner readiness, and required skill tags", () => {
  const res = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({
      latestEvaluation: undefined,
      studentBadges: [
        {
          code: "BDG-LOW",
          courseCode: "SD-SDE-202",
          skillName: "Full-Stack & Distributed SDE",
          scorePct: 60,
          issuedAt: "2026-11-28",
        },
      ],
    }),
  );
  assert.equal(res.eligible, false);
  const brule25Reasons = res.reasons.filter((r) => r.startsWith("BRULE-25:"));
  assert.equal(brule25Reasons.length, 2);
});

test("BRULE-16: activity points count for 180 days", () => {
  const today = new Date(2026, 11, 28);
  assert.equal(isActivityPointValid("2026-07-01", today), true); // 180 days
  assert.equal(isActivityPointValid("2026-06-30", today), false); // 181 days
});

test("approvedActivityPoints uses the catalogue points and counts each valid activity once", () => {
  const today = new Date(2026, 11, 29);
  const sub = (activityId: string, reviewStatus: "APPROVED" | "REJECTED", completedDate = "2026-12-01") => ({
    activityId,
    reviewStatus,
    completedDate,
  });
  assert.equal(
    approvedActivityPoints(
      [
        sub("T1-PDSA-3", "APPROVED"), // 4
        sub("T22-MLC-1", "APPROVED"), // 15
        sub("T22-MLC-1", "APPROVED"),
        sub("T1-CLD-1", "REJECTED"),
        sub("T1-SYS-1", "APPROVED", "2026-01-01"), // expired
      ],
      today,
    ),
    19,
  );
});

test("levelProgress needs every stage and the level total, and leaves out the viva", () => {
  const stage = (obtainedMarks: number, levelPassPct = 80) => ({
    level: 3 as const,
    evaluationType: "MARKS" as const,
    obtainedMarks,
    minRequired: 14,
    maxMarks: 20,
    levelPassPct,
    statusText: "PASSED",
  });
  const other = (evaluationType: "AI_MOCK" | "ONE_ON_ONE", statusText: string) => ({
    ...stage(0),
    evaluationType,
    statusText,
    minRequired: 0,
    maxMarks: 0,
  });
  const passed = (...stages: Parameters<typeof levelProgress>[0]) => levelProgress(stages, 3).passed;
  assert.equal(passed(stage(16), stage(16)), true);
  assert.equal(passed(stage(20), stage(13)), false);
  assert.equal(passed(stage(14), stage(14)), false);
  assert.equal(passed(stage(14, 0), stage(14, 0)), true);
  assert.equal(passed(stage(16), other("AI_MOCK", "PENDING")), false);
  assert.equal(passed(stage(16), other("AI_MOCK", "Hire"), other("ONE_ON_ONE", "PENDING")), true);
  assert.equal(passed(), false);
  assert.equal(levelProgress([stage(16), stage(14)], 3).pct, 75);
  assert.equal(levelProgress([stage(16)], 1).passed, false);
});
