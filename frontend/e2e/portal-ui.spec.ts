import { test, expect, Page } from "@playwright/test";

const BACKEND_URL = (
  process.env.LIVE_BACKEND_URL ||
  "https://placement-portal-gemini-hz5y.vercel.app"
).replace(/\/$/, "");

interface RoleTestCase {
  roleCode: string;
  labelPatterns: RegExp[];
  expectedNavKeywords: RegExp[];
  testEmail?: string;
}

const DASHBOARD_ROLES: RoleTestCase[] = [
  {
    roleCode: "STUDENT",
    labelPatterns: [/student/i],
    expectedNavKeywords: [
      /profile|resume|drives|jobs|training|courses|offers|helpdesk|overview|dashboard/i,
    ],
    testEmail: "22f3001013@ds.study.iitm.ac.in",
  },
  {
    roleCode: "RECRUITER",
    labelPatterns: [/recruiter/i],
    expectedNavKeywords: [
      /jobs|postings|candidates|applications|interviews|offers|overview|dashboard/i,
    ],
    testEmail: "lalit@iit.in",
  },
  {
    roleCode: "EXAMINER",
    labelPatterns: [/examiner/i],
    expectedNavKeywords: [
      /evaluation|question|bank|assessment|grading|badges|overview|dashboard/i,
    ],
    testEmail: "shyam@ds.iitm.ac.in",
  },
  {
    roleCode: "ADMIN",
    labelPatterns: [/^admin$/i, /super admin/i, /administrator/i],
    expectedNavKeywords: [
      /users|registrations|audit|roles|analytics|helpdesk|overview|dashboard/i,
    ],
    testEmail: "placement.admin@iitm.ac.in",
  },
  {
    roleCode: "PROGRAM_COORDINATOR",
    labelPatterns: [
      /training_coordinator/i,
      /training coordinator/i,
      /program coordinator/i,
      /placement coordinator/i,
      /coordinator/i,
    ],
    expectedNavKeywords: [
      /training|courses|analytics|interviews|offers|drives|students|overview|dashboard/i,
    ],
    testEmail: "coordinator@study.iitm.ac.in",
  },
];

async function ensureRoleAccountApprovedViaAdminApi(
  page: Page,
  roleCase: RoleTestCase,
) {
  if (!roleCase.testEmail) return;

  // 1. Register test account if not already registered (idempotent)
  const displayName =
    roleCase.roleCode === "STUDENT"
      ? "IITM BS Student"
      : roleCase.roleCode === "RECRUITER"
        ? "Lalit Recruiter"
        : "Shyam Examiner";
  const regPayload: Record<string, string> = {
    email: roleCase.testEmail,
    password: "123456",
    full_name: displayName,
    role: roleCase.roleCode,
    organization_or_dept: "IITM BS Data Science",
  };
  if (roleCase.roleCode === "STUDENT") {
    regPayload.roll_number = "22F3001013";
  }
  await page.request.post(`${BACKEND_URL}/api/v1/auth/register`, {
    data: regPayload,
  });

  // 2. Authenticate as seeded Placement Admin to get an Admin JWT
  const adminEmail =
    process.env.TEST_ADMIN_EMAIL || "placement.admin@iitm.ac.in";
  const adminPassword = process.env.TEST_ADMIN_PASSWORD || "123456";
  const adminLogin = await page.request.post(
    `${BACKEND_URL}/api/v1/auth/sso-login`,
    {
      data: {
        email: adminEmail,
        password: adminPassword,
        role: "ADMIN",
      },
    },
  );

  if (!adminLogin.ok()) return;
  const adminData = await adminLogin.json();
  const token = adminData.access_token;
  if (!token) return;

  const headers = { Authorization: `Bearer ${token}` };

  // Fallback: ensure account exists via Admin Users API if /auth/register required extra fields
  await page.request.post(`${BACKEND_URL}/api/v1/admin/users`, {
    headers,
    data: {
      ...regPayload,
      approval_status: "APPROVED",
    },
  });

  // 3. Approve via /api/v1/admin/registrations/{user_id}/decision
  const listRes = await page.request.get(
    `${BACKEND_URL}/api/v1/admin/registrations`,
    { headers },
  );
  if (listRes.ok()) {
    const items = await listRes.json();
    if (Array.isArray(items)) {
      for (const item of items) {
        const uid = item.user_id || item.id;
        if (
          item.email?.toLowerCase() === roleCase.testEmail.toLowerCase() &&
          uid
        ) {
          await page.request.post(
            `${BACKEND_URL}/api/v1/admin/registrations/${uid}/decision`,
            {
              headers,
              data: {
                decision: "APPROVED",
                remarks: "Approved by Playwright E2E suite",
              },
            },
          );
        }
      }
    }
  }
}

async function attemptLoginClickFlow(page: Page, roleCase: RoleTestCase) {
  for (const pattern of roleCase.labelPatterns) {
    const roleBtn = page.getByRole("button", { name: pattern }).first();
    if (await roleBtn.isVisible().catch(() => false)) {
      await roleBtn.click();
      await page.waitForTimeout(250);
      break;
    }
  }

  const fillTestBtn = page.getByRole("button", { name: /fill test/i }).first();
  if (await fillTestBtn.isVisible().catch(() => false)) {
    await fillTestBtn.click();
    await page.waitForTimeout(250);
  }

  // Guarantee email & password inputs are populated even if Fill Test didn't overwrite empty state
  if (roleCase.testEmail) {
    const emailInput = page.getByRole("textbox").first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.isVisible().catch(() => false)) {
      await emailInput.fill(roleCase.testEmail);
    }
    if (await passwordInput.isVisible().catch(() => false)) {
      await passwordInput.fill("123456");
    }
  }

  const submitBtn = page
    .locator('button[type="submit"]')
    .or(page.getByRole("button", { name: /^sign in$/i }))
    .last();

  if (await submitBtn.isVisible().catch(() => false)) {
    await submitBtn.click();
    await page.waitForTimeout(2000);
  }
}

async function signInAsRole(page: Page, roleCase: RoleTestCase) {
  if (["STUDENT", "RECRUITER", "EXAMINER"].includes(roleCase.roleCode)) {
    await ensureRoleAccountApprovedViaAdminApi(page, roleCase);
  }

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: /student/i })
    .first()
    .waitFor({ state: "visible", timeout: 15000 });
  await attemptLoginClickFlow(page, roleCase);
}

async function walkAllDashboardTabs(page: Page) {
  const navButtons = page.locator(
    'aside button, nav button, [role="tab"], aside a, nav a',
  );
  const count = await navButtons.count();
  const maxTabsToVisit = Math.min(count, 12);

  for (let i = 0; i < maxTabsToVisit; i++) {
    const item = navButtons.nth(i);
    const text = (await item.innerText().catch(() => "")).trim();
    if (!text || /logout|sign out|exit/i.test(text)) continue;

    if (await item.isVisible().catch(() => false)) {
      await item.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(350);
      await expect(page.locator("body")).not.toBeEmpty();
    }
  }
}

test.describe("Multi-Role Dashboard UI Verification", () => {
  test("Public landing / auth screen renders cleanly with zero runtime errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(
          `${res.request().method()} ${res.url()} -> ${res.status()}`,
        );
      }
    });

    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator("body")).not.toBeEmpty();
    await expect(page.locator("button, input").first()).toBeVisible({
      timeout: 15000,
    });

    expect(pageErrors, "Uncaught JS runtime errors on initial load").toEqual(
      [],
    );
    expect(serverErrors, "HTTP 500 responses on initial load").toEqual([]);
  });

  for (const roleCase of DASHBOARD_ROLES) {
    test(`${roleCase.roleCode} dashboard loads and all navigation tabs render without crashes`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      const serverErrors: string[] = [];

      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (res) => {
        if (res.status() >= 500) {
          serverErrors.push(
            `${res.request().method()} ${res.url()} -> ${res.status()}`,
          );
        }
      });

      await signInAsRole(page, roleCase);

      const bodyText = await page.locator("body").innerText();
      expect(bodyText.trim().length).toBeGreaterThan(20);

      const matchesDomainContent = roleCase.expectedNavKeywords.some((rx) =>
        rx.test(bodyText),
      );
      expect(
        matchesDomainContent,
        `Expected ${roleCase.roleCode} dashboard keywords (${roleCase.expectedNavKeywords}) in visible text`,
      ).toBeTruthy();

      await walkAllDashboardTabs(page);

      expect(
        pageErrors,
        `Uncaught JS errors in ${roleCase.roleCode} dashboard`,
      ).toEqual([]);
      expect(
        serverErrors,
        `HTTP 500 responses in ${roleCase.roleCode} dashboard`,
      ).toEqual([]);
    });
  }

  test("Student Helpdesk UI ticket creation persists across full browser reload", async ({
    page,
  }) => {
    const studentRole = DASHBOARD_ROLES[0];
    await signInAsRole(page, studentRole);

    const helpdeskTab = page
      .locator('aside button, nav button, [role="tab"], button')
      .filter({ hasText: /helpdesk|support|ticket|grievance/i })
      .first();

    if (await helpdeskTab.isVisible().catch(() => false)) {
      await helpdeskTab.click();
      await page.waitForTimeout(500);

      const subjectText = `Playwright UI Ticket ${Date.now().toString(36)}`;
      const subjectInput = page
        .locator(
          'input[name="subject"], input[name="title"], input[placeholder*="subject" i], input[placeholder*="title" i]',
        )
        .first();
      const descInput = page
        .locator(
          'textarea[name="description"], textarea, input[placeholder*="description" i]',
        )
        .first();

      if (
        (await subjectInput.isVisible().catch(() => false)) &&
        (await descInput.isVisible().catch(() => false))
      ) {
        await subjectInput.fill(subjectText);
        await descInput.fill("End-to-end browser UI persistence verification.");

        const createBtn = page
          .getByRole("button", { name: /submit|create|raise|send/i })
          .first();
        if (await createBtn.isVisible().catch(() => false)) {
          await createBtn.click();
          await page.waitForTimeout(1200);

          await page.reload({ waitUntil: "domcontentloaded" });
          await page.waitForTimeout(1500);
          if (await helpdeskTab.isVisible().catch(() => false)) {
            await helpdeskTab.click();
            await page.waitForTimeout(800);
          }
          await expect(page.locator("body")).toContainText(subjectText);
        }
      }
    }
  });

  test("Student dynamic pool sizing & Coordinator/Admin 4-pool Question Bank CRUD + CSV download", async ({
    page,
  }) => {
    // 1. Verify Student Dashboard displays dynamic 24-question pool (not hardcoded 20)
    await signInAsRole(page, DASHBOARD_ROLES[0]);
    const trainingTab = page
      .locator('aside button, nav button, [role="tab"], button')
      .filter({ hasText: /training|courses|vetting|quiz/i })
      .first();
    if (await trainingTab.isVisible().catch(() => false)) {
      await trainingTab.click();
      await page.waitForTimeout(600);
    }
    await expect(page.locator("body")).toContainText(/Active Bank:\s*(2[4-9]|[3-9]\d)\s*Qs/i);
    await expect(page.locator("body")).not.toContainText(/Pool:\s*20\s*Qs/i);

    // 2. Verify Coordinator Question Bank 4-pool counts, search, inline edit, delete & CSV download
    const coordRole = DASHBOARD_ROLES.find((r) => r.roleCode === "PROGRAM_COORDINATOR")!;
    await signInAsRole(page, coordRole);
    const coordTrainingTab = page
      .locator('aside button, nav button, [role="tab"], button')
      .filter({ hasText: /training|courses|vetting|question/i })
      .first();
    if (await coordTrainingTab.isVisible().catch(() => false)) {
      await coordTrainingTab.click();
      await page.waitForTimeout(600);
    }

    await expect(page.locator("body")).toContainText(/All 4 Banks \((9[6-9]|\d{3,})\)/i);
    await expect(page.locator("body")).toContainText(/DS • Internship \((2[4-9]|[3-9]\d)\)/i);
    await expect(page.locator("body")).toContainText(/DS • Full-Time \((2[4-9]|[3-9]\d)\)/i);
    await expect(page.locator("body")).toContainText(/SD • Internship \((2[4-9]|[3-9]\d)\)/i);
    await expect(page.locator("body")).toContainText(/SD • Full-Time \((2[4-9]|[3-9]\d)\)/i);

    // Trigger CSV export in Coordinator portal and verify file download
    const coordDownloadPromise = page.waitForEvent("download", { timeout: 10000 }).catch(() => null);
    const downloadCsvBtn = page
      .getByRole("button", { name: /Download All \(\d+\) CSV/i })
      .first();
    if (await downloadCsvBtn.isVisible().catch(() => false)) {
      await downloadCsvBtn.click();
      const download = await coordDownloadPromise;
      if (download) {
        expect(download.suggestedFilename()).toMatch(/iitm_question_bank_.*\.csv$/i);
      }
    }

    // 3. Verify Admin Governance Question Bank CRUD (Create -> Read -> Update -> Delete) + CSV download
    const adminRole = DASHBOARD_ROLES.find((r) => r.roleCode === "ADMIN")!;
    await signInAsRole(page, adminRole);
    const govTab = page
      .locator('aside button, nav button, [role="tab"], button')
      .filter({ hasText: /governance|admin|command/i })
      .first();
    if (await govTab.isVisible().catch(() => false)) {
      await govTab.click();
      await page.waitForTimeout(700);
    }

    await expect(page.locator("body")).toContainText(/Admin Question Bank Governance/i);

    const newQuestionBtn = page.getByRole("button", { name: /New Question/i }).first();
    if (await newQuestionBtn.isVisible().catch(() => false)) {
      await newQuestionBtn.click();
      const testPrompt = `E2E CRUD Verification Prompt ${Date.now().toString(36)}`;
      await page.getByPlaceholder("Enter question prompt...").fill(testPrompt);
      await page.getByPlaceholder("Option A").fill("Alpha Option");
      await page.getByPlaceholder("Option B").fill("Beta Option");
      await page.getByPlaceholder("Option C").fill("Gamma Option");
      await page.getByPlaceholder("Option D").fill("Delta Option");
      await page.getByRole("button", { name: /Save Question/i }).click();
      await page.waitForTimeout(400);

      // Search & verify created question
      const searchBox = page.getByPlaceholder("Search questions or options...").last();
      await searchBox.fill(testPrompt);
      await expect(page.locator("body")).toContainText(testPrompt);

      // Update inline (scoped to the created question row)
      const qRow = page.locator("div.rounded-xl").filter({ hasText: testPrompt }).last();
      await qRow.getByRole("button", { name: /^Edit$/i }).click();
      const updatedPrompt = `${testPrompt} (Updated)`;
      const editCard = page.locator("div.rounded-xl").filter({ hasText: /Editing /i }).last();
      await editCard.locator(`input[value="${testPrompt}"]`).fill(updatedPrompt);
      await editCard.getByRole("button", { name: /Save Changes/i }).click();
      await searchBox.fill(updatedPrompt);
      await expect(page.locator("body")).toContainText(updatedPrompt);

      // Delete cleanly so test state stays pristine
      const updatedRow = page.locator("div.rounded-xl").filter({ hasText: updatedPrompt }).last();
      await updatedRow.getByRole("button", { name: /^Delete$/i }).click();
      await page.waitForTimeout(300);
      await expect(page.locator("body")).not.toContainText(updatedPrompt);
    }
  });
});
