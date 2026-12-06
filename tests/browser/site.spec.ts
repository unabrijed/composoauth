import { test, expect } from "@playwright/test";

test("home is a single hero with a floating composer and a separate library", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Know what it takes/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message composioauth" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Demo", exact: true })).toBeVisible();
  await expect(page.locator(".guide-card")).toHaveCount(0);
  await expect(page.locator(".site-footer")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.goto("/guides");
  await expect(page.locator(".guide-card")).toHaveCount(3);
});

test("app confirmation precedes questions and changing audience clears dependent answers", async ({ page }) => {
  const discoveryId = "431e6676-1195-4cbc-8f48-ddd1bc26e3ee";
  const contextId = "61afe559-23d9-4860-856c-45282ae04746";
  const provider = { id: "example", name: "Example", website: "https://example.com", identityUrl: "https://example.com", description: "Synthetic browser fixture", icon: null };
  const source = { id: "s1", title: "Synthetic docs", url: "https://example.com", publisher: "Fixture", kind: "official", checkedAt: "2026-12-05" };
  const profile = { version: 1, provider, actions: [{ id: "read", label: "Read records", sourceIds: ["s1"] }],
    questions: [{ id: "listing", title: "Will you publish a public listing?", why: "Synthetic rule: public listings need review.", options: [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }], when: [{ field: "audience", values: ["external"] }], sourceIds: ["s1"] }], sources: [source], limitations: [], tailored: true };
  const deadlineAt = new Date(Date.now()+60000).toISOString();
  await page.route("**/api/discoveries", (route) => route.fulfill({ json: { id: discoveryId, status: "complete", result: { candidates: [provider], proposedTask: "Read records" }, deadlineAt } }));
  await page.route("**/api/provider-contexts", (route) => route.fulfill({ json: { id: contextId, status: "complete", result: profile, deadlineAt } }));
  let submission: Record<string,unknown> | undefined;
  await page.route("**/api/runs", async (route) => { submission = route.request().postDataJSON(); await route.fulfill({ status: 503, json: { error: "Synthetic saved submission; no model call." } }); });
  await page.goto("/");
  await page.getByRole("textbox",{name:"Message composioauth"}).fill("Example so my agent can read records");
  test.skip(await page.getByRole("button",{name:"Send message"}).isDisabled(),"Live-flow fixture requires configured generation; public demo tests do not.");
  await page.getByRole("button",{name:"Send message"}).click();
  await expect(page.getByRole("heading",{name:"Is this the app you mean?"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"What should your agent do?"})).toHaveCount(0);
  await page.getByRole("button",{name:"Confirm app"}).click();
  await page.getByRole("button",{name:"Read records",exact:true}).click();
  await page.getByRole("button",{name:"Use description",exact:true}).click();
  await page.getByRole("button",{name:"External customers",exact:true}).click();
  await page.getByRole("button",{name:"No",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Here’s the setup we’ll investigate."})).toBeVisible();
  await page.getByRole("button",{name:"Edit setup"}).click();
  await page.getByRole("button",{name:"Use description",exact:true}).click();
  await page.getByRole("button",{name:"Just me",exact:true}).click();
  await page.getByRole("button",{name:"Research this setup"}).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Synthetic saved submission");
  expect(submission?.contextId).toBe(contextId); expect(submission?.audience).toBe("personal"); expect(submission?.answers).toEqual([]);
  expect(submission?.provider).toBeUndefined();
});

test("agent copy is separate from sharing and preserves unresolved requirements", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (value: string) => { sessionStorage.setItem("copied-agent", value); } } }));
  await page.goto("/guides/gmail");
  await expect(page.getByRole("button", { name: "Share guide" })).toBeVisible();
  await page.getByRole("button", { name: "Copy for my agent" }).click();
  await expect(page.getByRole("button", { name: "Prompt copied" })).toBeVisible();
  const prompt = await page.evaluate(() => sessionStorage.getItem("copied-agent"));
  expect(prompt).toContain('"applicability": "unknown"');
  expect(prompt).toContain('"state": "conditional"');
  await expect(page.getByText("Use the following JSON as context", { exact: false })).toHaveCount(0);
});

test("guide checklist persists locally and is not shared with a new browser context", async ({ page, browser }) => {
  await page.goto("/guides/github");
  await expect(page.getByRole("heading", { name: "GitHub setup guide", exact: true })).toBeVisible();
  await page.getByRole("button",{name:"Expand all steps"}).click();
  const checkbox = page.getByRole("checkbox").first();
  await checkbox.check();
  await page.reload();
  await page.getByRole("button",{name:"Expand all steps"}).click();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
  const context = await browser.newContext();
  const shared = await context.newPage();
  await shared.goto(`${process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000"}/guides/github`);
  await shared.getByRole("button",{name:"Expand all steps"}).click();
  await expect(shared.getByRole("checkbox").first()).not.toBeChecked();
  await context.close();
});

test("claims have expandable evidence and inspected source links", async ({ page }) => {
  await page.goto("/guides/slack");
  await page.locator("#overview details summary").click();
  await expect(page.locator("#overview .claim").first()).toBeVisible();
  await expect(page.locator("#overview .claim a").first()).toHaveAttribute("href", /^https:\/\//);
  await expect(page.getByRole("heading",{name:"Your setup, step by step"})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("sharing copies the current guide URL and reports success", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (value: string) => {
      sessionStorage.setItem("test:copied-link", value);
    } } });
  });
  await page.goto("/guides/gmail");
  await page.getByRole("button", { name: "Share guide" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("test:copied-link"))).toBe(page.url());
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("clipboard rejection leaves a usable manual sharing fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("Clipboard disabled"); } } });
  });
  await page.goto("/guides/github");
  await page.getByRole("button", { name: "Share guide" }).click();
  await expect(page.getByRole("status").filter({ hasText: "permanent guide link" })).toBeVisible();
});

test("method and validation disclose the actual testing limits", async ({ page, request }) => {
  await page.goto("/method");
  await expect(page.getByRole("heading", { name: "Three evidence labels" })).toBeVisible();
  const response = await request.get("/validation");
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("GitHub");
  expect(response.headers()["content-type"]).toContain("text/plain");
});

test("unknown guide and malformed submissions fail clearly", async ({ page, request }) => {
  await page.goto("/guides/does-not-exist");
  await expect(page.getByRole("heading", { name: /hasn’t been mapped/ })).toBeVisible();
  const response = await request.post("/api/runs", { data: { provider: "http://localhost" } });
  expect([400, 503]).toContain(response.status());
  expect((await response.json()).error).toBeTruthy();
});
