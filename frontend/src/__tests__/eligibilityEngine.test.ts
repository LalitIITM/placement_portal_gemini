import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDriveEligibility, type EligibilityContext } from "../utils/eligibilityEngine.js";
import { INITIAL_JOBS, INITIAL_TRACKS } from "../data/seedCatalog.js";
import type { JobDriveItem } from "../types/portal.js";

const razorpayJob: JobDriveItem = INITIAL_JOBS.find((j) => j.id === "job-razorpay-ft")!;
const flipkartInternJob: JobDriveItem = INITIAL_JOBS.find((j) => j.id === "job-flipkart-intern")!;

function makeEligibleContext(overrides: Partial<EligibilityContext> = {}): EligibilityContext {
  return {
    cgpa: 8.6,
    activeBacklogs: 0,
    programLevel: "BS",
    studentApplyingTrack: "BOTH",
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
  const ftRes = evaluateDriveEligibility(razorpayJob, makeEligibleContext({ isPlaced: true }));
  assert.equal(ftRes.eligible, false);
  assert.ok(ftRes.reasons.some((r) => r.startsWith("BRULE-21:")));

  const internRes = evaluateDriveEligibility(flipkartInternJob, makeEligibleContext({ isPlaced: true }));
  assert.equal(internRes.eligible, true);
});

test("BRULE-22 enforces registered student track compatibility", () => {
  const res = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({ studentApplyingTrack: "INTERNSHIP" })
  );
  assert.equal(res.eligible, false);
  assert.ok(res.reasons.some((r) => r.startsWith("BRULE-22:")));
});

test("BRULE-23 enforces minimum CGPA and maximum active backlogs", () => {
  const res = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({ cgpa: 7.9, activeBacklogs: 1 })
  );
  assert.equal(res.eligible, false);
  const brule23Reasons = res.reasons.filter((r) => r.startsWith("BRULE-23:"));
  assert.equal(brule23Reasons.length, 2);
});

test("BRULE-24 blocks program levels outside drive allowedLevels", () => {
  const res = evaluateDriveEligibility(
    razorpayJob,
    makeEligibleContext({ programLevel: "DIPLOMA" })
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
    })
  );
  assert.equal(res.eligible, false);
  const brule25Reasons = res.reasons.filter((r) => r.startsWith("BRULE-25:"));
  assert.equal(brule25Reasons.length, 2);
});
