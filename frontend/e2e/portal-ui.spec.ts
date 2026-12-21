import { test, expect, Page } from "@playwright/test";

const BACKEND_URL = (
  process.env.LIVE_BACKEND_URL || "http://127.0.0.1:8000"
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
    roleCode: "PLACEMENT_COORDINATOR",
    labelPatterns: [
      /training_coordinator/i,
      /training coordinator/i,
      /program coordinator/i,
      /placement coordinator/i,
      /coordinator/i,
    ],
    expectedNavKeywords: [
      /activity evidence|question banks|helpdesk|examiner|placement readiness/i,
    ],
    testEmail: "coordinator@study.iitm.ac.in",
  },
];

async function ensureRoleAccountApprovedViaAdminApi(
  page: Page,
  roleCase: RoleTestCase,
) {
  if (!roleCase.testEmail) return;

  const displayName =
    roleCase.roleCode === "STUDENT"
      ? "CI Test Student (22F3001013)"
      : roleCase.roleCode === "RECRUITER"
        ? "Lalit Recruiter"
        : "Shyam Examiner";

  // 1. Authenticate as seeded Placement Admin to get an Admin JWT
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
  expect(
    adminLogin.ok(),
    `Admin SSO login failed (${adminLogin.status()}): ${await adminLogin.text()}`,
  ).toBeTruthy();

  const adminData = await adminLogin.json();
  const token = adminData.access_token;
  expect(token, "Admin SSO login did not return access_token").toBeTruthy();
  const headers = { Authorization: `Bearer ${token}` };

  // 2. Provision the account if it does not already exist.
  // Students must be registered with a complete profile before Admin approval.
  const checkRes = await page.request.get(
    `${BACKEND_URL}/api/v1/auth/check-email?email=${encodeURIComponent(roleCase.testEmail)}`,
  );
  const checkData = checkRes.ok() ? await checkRes.json() : { exists: false };

  if (!checkData.exists) {
    const registrationData =
      roleCase.roleCode === "STUDENT"
        ? {
            email: roleCase.testEmail,
            password: "123456",
            full_name: displayName,
            role: "STUDENT",
            organization_or_dept: "IITM BS Portal",
            student_profile: {
              roll_number: "22F3001013",
              program: "BS_DATA_SCIENCE",
              current_level: "DIPLOMA",
              degree_type: "STANDALONE",
              cgpa: "7.50",
              active_backlogs: 0,
              gender: "Not specified",
              personal_email: roleCase.testEmail,
              mobile_number: "9876543210",
              state: "Tamil Nadu",
              category: "GENERAL",
              is_working_professional: false,
              applying_track: "INTERNSHIP",
              target_domain: "DATA_SCIENCE",
            },
          }
        : {
            email: roleCase.testEmail,
            password: "123456",
            full_name: displayName,
            role: roleCase.roleCode,
          };

    const regRes = await page.request.post(
      `${BACKEND_URL}/api/v1/auth/register`,
      { data: registrationData },
    );

    if (roleCase.roleCode === "STUDENT") {
      expect(
        [201, 409],
        `Student registration failed (${regRes.status()}): ${await regRes.text()}`,
      ).toContain(regRes.status());
    } else if (regRes.status() !== 201 && regRes.status() !== 409) {
      const createRes = await page.request.post(
        `${BACKEND_URL}/api/v1/admin/users`,
        {
          headers,
          data: {
            email: roleCase.testEmail,
            full_name: displayName,
            role: roleCase.roleCode,
            organization_or_dept: "IITM BS Portal",
            approval_status: "APPROVED",
            password: "123456",
          },
        },
      );

      expect(
        createRes.status(),
        `Admin user provisioning failed for ${roleCase.testEmail}: ${await createRes.text()}`,
      ).toBe(201);
    }
  }

  // 3. Approve any PENDING/REJECTED record via /api/v1/admin/registrations/{user_id}/decision
  const listRes = await page.request.get(
    `${BACKEND_URL}/api/v1/admin/registrations`,
    { headers },
  );
  expect(
    listRes.ok(),
    `Failed to list registrations (${listRes.status()}): ${await listRes.text()}`,
  ).toBeTruthy();

  const items = await listRes.json();
  if (Array.isArray(items)) {
    for (const item of items) {
      const uid = item.user_id || item.id;
      if (
        item.email?.toLowerCase() === roleCase.testEmail.toLowerCase() &&
        uid &&
        item.approval_status !== "APPROVED"
      ) {
        const decisionRes = await page.request.post(
          `${BACKEND_URL}/api/v1/admin/registrations/${uid}/decision`,
          {
            headers,
            data: {
              decision: "APPROVED",
              remarks: "Approved by Playwright E2E suite",
            },
          },
        );
        expect(
          decisionRes.ok(),
          `Failed to approve ${roleCase.testEmail}: ${await decisionRes.text()}`,
        ).toBeTruthy();
      }
    }
  }

  // 4. Verify backend sso-login succeeds before driving browser UI
  const verifyLogin = await page.request.post(
    `${BACKEND_URL}/api/v1/auth/sso-login`,
    {
      data: {
        email: roleCase.testEmail,
        password: "123456",
        full_name: displayName,
        role: roleCase.roleCode,
      },
    },
  );
  expect(
    verifyLogin.ok(),
    `Pre-UI sso-login verification failed for ${roleCase.testEmail} (${verifyLogin.status()}): ${await verifyLogin.text()}`,
  ).toBeTruthy();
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
    const emailInput = page.locator('input[type="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await emailInput.isVisible().catch(() => false)) {
      await emailInput.click();
      await emailInput.fill("");
      await emailInput.fill(roleCase.testEmail);
      await expect(emailInput).toHaveValue(roleCase.testEmail);
    }
    if (await passwordInput.isVisible().catch(() => false)) {
      await passwordInput.fill("123456");
      await expect(passwordInput).toHaveValue("123456");
    }
  }

  const submitBtn = page
    .locator('button[type="submit"]')
    .or(page.getByRole("button", { name: /^sign in$/i }))
    .last();

  if (await submitBtn.isVisible().catch(() => false)) {
    await Promise.all([
      page
        .waitForResponse(
          (res) =>
            res.url().includes("/api/v1/auth/sso-login") &&
            res.request().method() === "POST",
          { timeout: 15000 },
        )
        .catch(() => null),
      submitBtn.click(),
    ]);
    await page.waitForTimeout(500);
  }
}

async function signInAsRole(page: Page, roleCase: RoleTestCase) {
  if (["STUDENT", "RECRUITER", "EXAMINER"].includes(roleCase.roleCode)) {
    await ensureRoleAccountApprovedViaAdminApi(page, roleCase);
  }

  // Always start from the application origin.
  await page.goto("/", { waitUntil: "domcontentloaded" });

  // Explicitly terminate an existing authenticated session before switching roles.
  const signOutButton = page.locator('button[title="Sign Out"]');

  if (await signOutButton.isVisible().catch(() => false)) {
    const [logoutResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/auth/logout") &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      signOutButton.click(),
    ]);

    expect(
      logoutResponse.ok(),
      `Logout failed: ${logoutResponse.status()} ${logoutResponse.statusText()}`,
    ).toBeTruthy();
  }

  // Reload the public application after logout.
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await page
    .getByRole("button", { name: /^sign in$/i })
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
    await expect(page.locator("body")).toContainText(
      /Active Bank:\s*(2[4-9]|[3-9]\d)\s*Qs/i,
    );
    await expect(page.locator("body")).not.toContainText(/Pool:\s*20\s*Qs/i);

    // 2. Verify Coordinator Question Bank 4-pool counts, search, inline edit, delete & CSV download
    const coordRole = DASHBOARD_ROLES.find(
      (r) => r.roleCode === "PLACEMENT_COORDINATOR",
    )!;
    await signInAsRole(page, coordRole);
    const coordTrainingTab = page.getByRole("button", {
      name: /training\s*&\s*operations/i,
    });
    await expect(coordTrainingTab).toBeVisible();
    await coordTrainingTab.click();
    await expect(page.locator("body")).toContainText(
      /All 4 Banks \((9[6-9]|\d{3,})\)/i,
    );
    if (await coordTrainingTab.isVisible().catch(() => false)) {
      await coordTrainingTab.click();
      await page.waitForTimeout(600);
    }

    await expect(page.locator("body")).toContainText(
      /All 4 Banks \((9[6-9]|\d{3,})\)/i,
    );
    await expect(page.locator("body")).toContainText(
      /DS • Internship \((2[4-9]|[3-9]\d)\)/i,
    );
    await expect(page.locator("body")).toContainText(
      /DS • Full-Time \((2[4-9]|[3-9]\d)\)/i,
    );
    await expect(page.locator("body")).toContainText(
      /SD • Internship \((2[4-9]|[3-9]\d)\)/i,
    );
    await expect(page.locator("body")).toContainText(
      /SD • Full-Time \((2[4-9]|[3-9]\d)\)/i,
    );

    // Trigger CSV export in Coordinator portal and verify file download
    const coordDownloadPromise = page
      .waitForEvent("download", { timeout: 10000 })
      .catch(() => null);
    const downloadCsvBtn = page
      .getByRole("button", { name: /Download All \(\d+\) CSV/i })
      .first();
    if (await downloadCsvBtn.isVisible().catch(() => false)) {
      await downloadCsvBtn.click();
      const download = await coordDownloadPromise;
      if (download) {
        expect(download.suggestedFilename()).toMatch(
          /iitm_question_bank_.*\.csv$/i,
        );
      }
    }

    // 3. Verify Admin Governance Question Bank CRUD (Create -> Read -> Update -> Delete) + CSV download
    const adminRole = DASHBOARD_ROLES.find((r) => r.roleCode === "ADMIN")!;
    await signInAsRole(page, adminRole);
    const govTab = page.getByRole("button", {
      name: /training\s*&\s*operations/i,
    });

    await expect(govTab).toBeVisible();
    await govTab.click();

    await expect(page.locator("body")).toContainText(
      /Quiz Question Bank Database/i,
    );

    await expect(page.locator("body")).toContainText(
      /Quiz Question Bank Database/i,
    );

    await expect(page.locator("body")).toContainText(
      /Quiz Question Bank Database/i,
    );

    const createForm = page
      .locator("form")
      .filter({ hasText: /DomainData ScienceSoftware/i })
      .first();
    await expect(createForm).toBeVisible();
    const testPrompt = `E2E CRUD Verification Prompt ${Date.now().toString(36)}`;
    const updatedPrompt = `${testPrompt} (Updated)`;

    try {
      await createForm.getByPlaceholder("Question prompt...").fill(testPrompt);
      await createForm.getByPlaceholder("Option A").fill("Alpha Option");
      await createForm.getByPlaceholder("Option B").fill("Beta Option");
      await createForm.getByPlaceholder("Option C").fill("Gamma Option");
      await createForm.getByPlaceholder("Option D").fill("Delta Option");
      await createForm.getByRole("button", { name: /Add Question/i }).click();

      // Search & verify created question
      const searchBox = page
        .getByPlaceholder("Search questions or options...")
        .last();
      await searchBox.fill(testPrompt);
      await expect(page.locator("body")).toContainText(testPrompt);

      // Update inline (scoped to the created question row)
      const qRow = page
        .locator("div.rounded-xl")
        .filter({ hasText: testPrompt })
        .last();
      await qRow.getByRole("button", { name: /^Edit$/i }).click();
      const editCard = page
        .locator("div.rounded-xl")
        .filter({ hasText: /Editing /i })
        .last();
      await editCard
        .locator(`input[value="${testPrompt}"]`)
        .fill(updatedPrompt);
      await editCard.getByRole("button", { name: /Save Changes/i }).click();
      await searchBox.fill(updatedPrompt);
      await expect(page.locator("body")).toContainText(updatedPrompt);

      // Delete cleanly so test state stays pristine
      const updatedRow = page
        .locator("div.rounded-xl")
        .filter({ hasText: updatedPrompt })
        .last();
      await updatedRow.getByRole("button", { name: /^Delete$/i }).click();
      await expect(page.locator("body")).not.toContainText(updatedPrompt);
      await page.waitForLoadState("networkidle");
    } finally {
      // Guarantee cleanup even if an assertion failed mid-test
      const searchBox = page
        .getByPlaceholder("Search questions or options...")
        .last();
      if (await searchBox.isVisible().catch(() => false)) {
        await searchBox.fill(testPrompt);
        const leftoverRow = page
          .locator("div.rounded-xl")
          .filter({ hasText: testPrompt })
          .last();
        if (await leftoverRow.isVisible().catch(() => false)) {
          const delBtn = leftoverRow.getByRole("button", { name: /^Delete$/i });
          if (await delBtn.isVisible().catch(() => false)) {
            await delBtn.click();
            await page.waitForLoadState("networkidle").catch(() => {});
          }
        }
        await searchBox.fill("");
      }
    }
  });
});
