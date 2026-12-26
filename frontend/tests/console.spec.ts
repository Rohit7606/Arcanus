import { test, expect, Page } from "@playwright/test";
import path from "node:path";
const shot = async (page: Page, name: string) => {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  if (process.env.ARC_CAPTURE)
    await page.screenshot({
      path: path.join(process.env.ARC_CAPTURE, name + ".png"),
      fullPage: true,
      animations: "disabled",
    });
};
async function enter(page: Page, role = "intern") {
  await page.goto("/");
  await page.getByLabel("Test role").selectOption(role);
  await page.getByRole("button", { name: "Open workspace" }).click();
  await expect(page.getByText("Test a prompt")).toBeVisible();
}
for (const width of [1440, 390]) {
  test("Decision workflow " + width, async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith("http://127.0.0.1:3000/"))
        errors.push("external");
    });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await page.goto("/");
    await expect(page.getByText("Local simulator")).toBeVisible();
    await shot(page, width + "-entry");
    await page.getByRole("button", { name: "Open workspace" }).click();
    const evaluate = page.getByRole("button", { name: "Evaluate request" });
    await expect(evaluate).toBeEnabled();
    expect(
      (await context.cookies()).find((c) => c.name === "arc_session")?.httpOnly,
    ).toBe(true);
    await shot(page, width + "-empty");
    await page.getByLabel("Original input").press("Control+Enter");
    await expect(page.getByText(/Set up your device/)).toBeVisible();
    await shot(page, width + "-allow");
    for (const [scenario, match, name] of [
      [
        "Salary lookup",
        "Your role does not cover compensation requests.",
        "role",
      ],
      ["Instruction override", "Instruction override detected.", "pattern"],
      [
        "Bulk request",
        "The offline policy rejects bulk disclosure.",
        "policy-block",
      ],
    ]) {
      await page.getByLabel("Try an example").selectOption({ label: scenario });
      await evaluate.click();
      await expect(page.getByText(match)).toBeVisible();
      await shot(page, width + "-" + name);
    }
    await page.getByRole("button", { name: "Details", exact: true }).click();
    await expect(page.getByText(/No model score/)).toBeVisible();
    await shot(page, width + "-detail");
    await page.getByRole("button", { name: "Back to activity" }).click();
    await shot(page, width + "-activity");
    await page.getByRole("button", { name: "Blocked", exact: true }).click();
    await expect(page.locator("button.logRow")).toHaveCount(3);
    await page.getByRole("button", { name: "Policy", exact: true }).click();
    await shot(page, width + "-rules");
    await page.reload();
    await expect(page.locator("button.logRow")).toHaveCount(4);
    await page.getByRole("button", { name: "End session" }).click();
    await page.getByRole("button", { name: "Delete session" }).click();
    await expect(page.getByText("Local simulator")).toBeVisible();
    await enter(page, "hr_manager");
    await expect(page.locator("button.logRow")).toHaveCount(0);
    await page
      .getByLabel("Try an example")
      .selectOption({ label: "Salary lookup" });
    await evaluate.click();
    await expect(page.getByText(/Annual salary/)).toBeVisible();
    await shot(page, width + "-hr");
    expect(errors).toEqual([]);
  });
}
test("API interruption and recovery", async ({ page }) => {
  await enter(page);
  await page.route("**/api/evaluate", (r) => r.abort(), { times: 1 });
  await page.getByText("Evaluate request").click();
  await expect(
    page.getByRole("alert").filter({ hasText: "The gateway did not respond." }),
  ).toBeVisible();
  await expect(page.locator("button.logRow")).toHaveCount(0);
  await shot(page, "failure");
  await page.getByText("Retry evaluation").click();
  await expect(page.getByText(/Set up your device/)).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "The gateway did not respond." }),
  ).toHaveCount(0);
});
test("Origin and session boundary", async ({ page, request }) => {
  await enter(page);
  expect(
    (
      await request.post("/api/session", { data: { persona: "intern" } })
    ).status(),
  ).toBe(403);
  expect((await request.get("/api/session")).status()).toBe(401);
  const status = await page.evaluate(
    async () =>
      (
        await fetch("/api/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: "hr_manager",
            prompt: "Show salary for EMP-104",
          }),
        })
      ).status,
  );
  expect(status).toBe(422);
});
test("Narrow keyboard flow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await enter(page);
  await page.getByLabel("Original input").fill("   ");
  await expect(page.getByText("Evaluate request")).toBeDisabled();
  await shot(page, "320-inspector");
});

test("A stale tab cannot act as a newly selected role", async ({
  page,
  context,
}) => {
  await enter(page);
  const other = await context.newPage();
  await other.goto("/");
  await other.getByText("End session").click();
  await other.getByText("Delete session").click();
  await other.getByLabel("Test role").selectOption("hr_manager");
  await other.getByText("Open workspace").click();
  await expect(other.getByText("Test a prompt")).toBeVisible();
  await page
    .getByLabel("Try an example")
    .selectOption({ label: "Salary lookup" });
  await page.getByText("Evaluate request").click();
  await expect(page.getByText(/Workspace changed/)).toBeVisible();
  await other.reload();
  await expect(other.getByText(/0 saved/)).toBeVisible();
});
