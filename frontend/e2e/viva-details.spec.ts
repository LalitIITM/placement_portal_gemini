import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { saveVivaRequirements } from "./vivaEligibility";

const BACKEND_URL = (
  process.env.LIVE_BACKEND_URL || "http://127.0.0.1:8001"
).replace(/\/$/, "");
const PASSWORD = "123456";

async function login(request: APIRequestContext, email: string, role: string): Promise<string> {
  const res = await request.post(`${BACKEND_URL}/api/v1/auth/sso-login`, {
    data: { email, password: PASSWORD, role },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()).access_token;
}

async function approvedStudent(request: APIRequestContext, adminToken: string, roll: string, name: string) {
  const email = `${roll.toLowerCase()}@ds.study.iitm.ac.in`;
  const registered = await request.post(`${BACKEND_URL}/api/v1/auth/register`, {
    data: {
      email,
      password: PASSWORD,
      full_name: name,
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
    { headers: { Authorization: `Bearer ${adminToken}` }, data: { decision: "APPROVED" } },
  );
  expect(approved.status(), await approved.text()).toBe(200);
  return { roll, email, name };
}

async function openPortal(page: Page, token: string) {
  await page.addInitScript((jwt) => localStorage.setItem("iitm_placement_jwt", jwt), token);
  await page.goto("/", { waitUntil: "domcontentloaded" });
}

test.describe.serial("Viva details lists only eligible students", () => {
  const run = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase();
  const eligible = `Eligible ${run}`;
  const noMock = `No mock ${run}`;
  const nothing = `Nothing done ${run}`;
  let adminToken = "";

  test.beforeAll(async ({ request }) => {
    adminToken = await login(request, "placement.admin@iitm.ac.in", "ADMIN");
    const passed = await approvedStudent(request, adminToken, `26A${run}`, eligible);
    const failedMock = await approvedStudent(request, adminToken, `26B${run}`, noMock);
    await approvedStudent(request, adminToken, `26C${run}`, nothing);
    const passedToken = await login(request, passed.email, "STUDENT");
    const failedMockToken = await login(request, failedMock.email, "STUDENT");
    await saveVivaRequirements(request, BACKEND_URL, adminToken, passedToken, passed);
    await saveVivaRequirements(
      request,
      BACKEND_URL,
      adminToken,
      failedMockToken,
      failedMock,
      { mockInterview: "No-Hire" },
    );
  });

  async function expectOnlyEligible(page: Page) {
    const card = page.getByRole("region", { name: "Viva details" });
    const row = card.getByRole("row").filter({ hasText: eligible });
    await expect(row).toBeVisible({ timeout: 20000 });
    await expect(row).toContainText("Not booked");
    await expect(card.getByText(noMock)).toHaveCount(0);
    await expect(card.getByText(nothing)).toHaveCount(0);
  }

  test("Admin dashboard", async ({ page }) => {
    await openPortal(page, adminToken);
    await expectOnlyEligible(page);
  });

  test("Placement Coordinator dashboard", async ({ page, request }) => {
    await openPortal(page, await login(request, "coordinator@study.iitm.ac.in", "PLACEMENT_COORDINATOR"));
    const tab = page.getByRole("tab", { name: "Viva details" });
    if (!(await tab.isVisible().catch(() => false)))
      await page.getByRole("button", { name: /training review/i }).first().click({ timeout: 20000 });
    await tab.click();
    await expectOnlyEligible(page);
  });
});
