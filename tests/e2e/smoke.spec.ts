import { expect, test } from "@playwright/test";

const SAMPLE_RUN_ID = "55555555-5555-4555-8555-555555555555";
const BACKEND_URL = process.env.E2E_BACKEND_URL ?? "http://127.0.0.1:4000";

test.describe("NEXORA Phase 6 Smoke Suite", () => {
  test("home page renders hero, primary CTAs, BaseScan badge, and receipt lookup validation", async ({
    page
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        name: /Verify code, not promises/i
      })
    ).toBeVisible();

    await expect(page.getByRole("link", { name: /Create Milestone Escrow/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Open Dashboard/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Base Sepolia \(84532\)/i })).toHaveAttribute(
      "href",
      /https:\/\/sepolia\.basescan\.org/
    );

    // Empty submit surfaces accessible inline error rather than silent no-op
    await page.getByRole("button", { name: /Inspect Receipt/i }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /Enter a Referee Run UUID/i })
    ).toBeVisible();

    const lookupInput = page.getByLabel("Verify a Public Verification Receipt");
    await expect(lookupInput).toBeVisible();
    await lookupInput.fill(SAMPLE_RUN_ID);
    await page.getByRole("button", { name: /Inspect Receipt/i }).click();

    await expect(page).toHaveURL(new RegExp(`/receipts/${SAMPLE_RUN_ID}$`));
    await expect(
      page.getByRole("heading", { name: /Verification Receipt Unavailable/i })
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("theme switcher defaults to dark mode and toggles to light mode", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveClass(/\bdark\b/);

    await page.getByRole("button", { name: /Switch to light mode/i }).click();
    await expect(html).not.toHaveClass(/\bdark\b/);

    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await expect(html).toHaveClass(/\bdark\b/);
  });

  test("SSR receipt route renders public unavailable fallback cleanly without wallet provider", async ({
    request
  }) => {
    const response = await request.get(`/receipts/${SAMPLE_RUN_ID}`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain("Verification Receipt Unavailable");
    expect(html).not.toContain("privy");
  });

  test("dashboard, escrow creation, and arbiter routes enforce Web3 auth & guardrails", async ({
    page
  }) => {
    await page.goto("/dashboard");
    await expect(page.getByText(/Sign in to view your escrows/i)).toBeVisible();

    await page.goto("/escrows/new");
    await expect(page.getByRole("heading", { name: /Create Milestone Escrow/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in to Continue/i })).toBeVisible();

    // Verify 10 MB hidden test archive client-side guard triggers cleanly
    const oversizedBuffer = Buffer.alloc(10 * 1024 * 1024 + 1024, 0x61);
    await page.locator("#hiddenArchive").setInputFiles({
      name: "oversized.tar.gz",
      mimeType: "application/gzip",
      buffer: oversizedBuffer
    });
    await expect(page.getByText(/exceeds the 10 MB maximum/i)).toBeVisible();

    await page.goto("/arbiter");
    await expect(page.getByText(/Technical Arbiter Sign-In Required/i)).toBeVisible();
  });

  test("backend /health endpoint reports live database and Base RPC status", async ({
    request
  }) => {
    test.skip(
      Boolean(process.env.CI) && !process.env.E2E_BACKEND_URL,
      "Live backend /health check runs when E2E_BACKEND_URL is configured"
    );
    const res = await request.get(`${BACKEND_URL}/health`);
    expect(res.status()).toBe(200);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        status: string;
        database: { ok: boolean };
        blockchainRpc: { ok: boolean };
      };
    };
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("ok");
    expect(body.data.database.ok).toBe(true);
    expect(body.data.blockchainRpc.ok).toBe(true);
  });
});
