import { test, expect, APIRequestContext, Page } from "@playwright/test";

const BACKEND_URL = (process.env.LIVE_BACKEND_URL || "http://127.0.0.1:8001").replace(/\/$/, "");
const CONFIG = `${BACKEND_URL}/api/v1/training/config`;
const PASSWORD = "123456";
const HEADER =
  "stage_id,level,stage_num,title,description,evaluation_type,max_marks,min_required,level_pass_percent";
const LEVELS = [
  "L1-TALK,1,1,Public speaking,Give a short talk,MARKS,50,25,55",
  "L2-APT,2,1,Aptitude round,Solve the paper,MARKS,40,20,50",
  "L3-CODE,3,1,Coding test,Write code,MARKS,30,15,0",
  "L3-VIVA,3,2,Final viva,Meet the examiner,ONE_ON_ONE,0,0,0",
];

const csvFile = (rows: string[]) => ({
  name: "levels.csv",
  mimeType: "text/csv",
  buffer: Buffer.from([HEADER, ...rows].join("\n")),
});

async function login(request: APIRequestContext, email: string, role: string): Promise<string> {
  const res = await request.post(`${BACKEND_URL}/api/v1/auth/sso-login`, {
    data: { email, password: PASSWORD, role },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()).access_token;
}

async function openPortal(page: Page, token: string) {
  await page.addInitScript((jwt) => localStorage.setItem("iitm_placement_jwt", jwt), token);
  await page.goto("/", { waitUntil: "domcontentloaded" });
}

test.describe.serial("Training levels come from the uploaded CSV", () => {
  let staff = "";

  test.beforeAll(async ({ request }) => {
    staff = await login(request, "coordinator@study.iitm.ac.in", "PLACEMENT_COORDINATOR");
  });

  // The other specs use the standard levels.
  test.afterAll(async ({ request }) => {
    const headers = { Authorization: `Bearer ${staff}` };
    const template = await request.get(`${CONFIG}/template`, { headers });
    const restored = await request.post(`${CONFIG}/publish`, {
      headers,
      multipart: { file: { name: "levels.csv", mimeType: "text/csv", buffer: await template.body() } },
    });
    expect(restored.ok(), await restored.text()).toBeTruthy();
  });

  test("a coordinator fixes a wrong file, then publishes it", async ({ page }) => {
    await openPortal(page, staff);
    await page.getByRole("button", { name: "Training levels" }).first().click();
    await expect(page.getByRole("cell", { name: "Placement Prep" })).toBeVisible();

    await page.getByLabel("CSV file").setInputFiles(csvFile(LEVELS.slice(0, 3)));
    await expect(page.getByRole("alert")).toContainText("Exactly one ONE_ON_ONE stage is needed");
    await expect(page.getByRole("button", { name: "Publish levels" })).toHaveCount(0);

    await page.getByLabel("CSV file").setInputFiles(csvFile(LEVELS));
    await expect(page.getByRole("cell", { name: "Public speaking" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("levels-preview.png"), fullPage: true });
    await page.getByRole("button", { name: "Publish levels" }).click();
    await expect(page.getByRole("status").filter({ hasText: "is published with 4 stages" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Placement Prep" })).toHaveCount(0);
    await expect(page.getByRole("cell", { name: "Public speaking" })).toBeVisible();
  });

  test("a student sees the published levels", async ({ page, request }) => {
    const roll = `26L${Date.now().toString(36)}`.toUpperCase();
    const email = `${roll.toLowerCase()}@ds.study.iitm.ac.in`;
    const admin = await login(request, "placement.admin@iitm.ac.in", "ADMIN");
    const registered = await request.post(`${BACKEND_URL}/api/v1/auth/register`, {
      data: {
        email,
        password: PASSWORD,
        full_name: "Levels Student",
        role: "STUDENT",
        organization_or_dept: "IITM BS Data Science",
        student_profile: {
          rollNumber: roll,
          program: "BS_DATA_SCIENCE",
          currentLevel: "BSC",
          degreeType: "STANDALONE",
          cgpa: "8.40",
          activeBacklogs: 0,
          gender: "Prefer not to say",
          personalEmail: `${roll.toLowerCase()}@example.com`,
          mobileNumber: "9876543210",
          state: "Tamil Nadu",
          category: "GENERAL",
          isWorkingProfessional: false,
          applyingTrack: "INTERNSHIP",
          targetDomain: "DATA_SCIENCE",
        },
      },
    });
    expect(registered.status(), await registered.text()).toBe(201);
    const approved = await request.post(
      `${BACKEND_URL}/api/v1/admin/registrations/${(await registered.json()).user_id}/decision`,
      { headers: { Authorization: `Bearer ${admin}` }, data: { decision: "APPROVED" } },
    );
    expect(approved.ok(), await approved.text()).toBeTruthy();

    await openPortal(page, await login(request, email, "STUDENT"));
    await page.getByRole("button", { name: "Training", exact: true }).first().click();
    await expect(page.getByText("Public speaking")).toBeVisible();
    await expect(page.getByText("Needs 55% overall and every stage").first()).toBeVisible();
    await expect(page.getByText("Placement Prep")).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("levels-student.png"), fullPage: true });
  });
});
