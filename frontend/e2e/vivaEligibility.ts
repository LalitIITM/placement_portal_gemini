import { expect, APIRequestContext } from "@playwright/test";

// [id, level, stage, marks out of, pass mark]
const STAGES: Array<[string, number, number, number, number]> = [
  ["L1-S1", 1, 1, 20, 14],
  ["L1-S2", 1, 2, 20, 14],
  ["L1-S3", 1, 3, 20, 14],
  ["L1-S4", 1, 4, 40, 28],
  ["L1-S5", 1, 5, 20, 14],
  ["L2-S1", 2, 1, 20, 14],
  ["L2-S2", 2, 2, 30, 21],
  ["L2-S3", 2, 3, 30, 21],
  ["L3-S1", 3, 1, 25, 15],
  ["L3-S2", 3, 2, 0, 0],
];

// Data Science: 10 points from Table 1, 15 from Table 2 and 25 from Table 3.
const ACTIVITIES = [
  "T1-PDSA-3",
  "T1-SYS-1",
  "T1-CLD-1",
  "T22-MLC-1",
  "T32-AIML-1",
  "T32-AWS-1",
  "T32-VIZ-1",
];

async function sync(
  request: APIRequestContext,
  backendUrl: string,
  token: string,
  data: Record<string, unknown>,
) {
  const res = await request.put(`${backendUrl}/api/v1/portal-state/sync`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  expect(res.ok(), await res.text()).toBeTruthy();
}

/**
 * Records training results as staff, submits activities as the student,
 * then approves those existing submissions as staff.
 */
export async function saveVivaRequirements(
  request: APIRequestContext,
  backendUrl: string,
  staffToken: string,
  studentToken: string,
  student: { roll: string; email: string; name: string },
  { mockInterview = "Hire" }: { mockInterview?: "Hire" | "No-Hire" } = {},
) {
  // 1. Staff records training-stage results.
  await sync(request, backendUrl, staffToken, {
    studentRoll: student.roll,
    trainingStages: STAGES.map(([id, level, stageNum, max, min]) => ({
      id,
      level,
      stageNum,
      title: id,
      description: id,
      evaluationType: id === "L3-S2" ? "AI_MOCK" : "MARKS",
      maxMarks: max,
      minRequired: min,
      obtainedMarks: max,
      attemptsUsed: 1,
      maxAttempts: 2,
      statusText: id === "L3-S2" ? mockInterview : "PASSED",
    })),
  });

  // Use the same stable IDs for student submission and staff review.
  const submissions = ACTIVITIES.map((activityId) => ({
    id: `${student.roll}-${activityId}`.slice(0, 32),
    studentName: student.name,
    studentEmail: student.email,
    activityId,
    evidenceFileName: "evidence.pdf",
    evidenceFileType: "GDRIVE",
    evidenceFileSize: "Google Drive",
    completedDate: new Date().toISOString().slice(0, 10),
    reviewStatus: "PENDING_COORDINATOR",
  }));

  // 2. The student creates the submissions. The backend supplies identity
  // and immutable catalogue snapshots from the published database catalogue.
  await sync(request, backendUrl, studentToken, {
    studentRoll: student.roll,
    activitySubmissions: submissions,
  });

  // 3. Staff approves the submissions that now exist.
  await sync(
    request,
    backendUrl,
    staffToken,
    {
      studentRoll: student.roll,
      activitySubmissions: submissions.map((submission) => ({
        ...submission,
        reviewStatus: "APPROVED",
      })),
    },
  );
}
