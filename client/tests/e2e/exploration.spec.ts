import {chooseVariant} from "./variant";
import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function boot(page: Page) {
  await page.goto("/");
  await expect(page.locator(".recommendation")).toHaveCount(5);
}
async function hardware(
  page: Page,
  gpu = "NVIDIA GeForce RTX 3060 · 12 GB",
  ram = "48",
) {
  await page.getByLabel("GPU profile (searchable)").fill(gpu);
  await page.getByLabel("GPU profile (searchable)").press("ArrowDown");
  await page.getByLabel("GPU profile (searchable)").press("Enter");
  await expect(page.locator(".recommendation").first()).toContainText("/ 100");
}
async function view(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click();
}
async function addFromBars(page: Page, index: number) {
  await view(page, "Bars");
  await page.locator(".score-row").nth(index).click();
  await page
    .locator(".preview")
    .getByRole("button", { name: "Add favourite", exact: true })
    .click();
}

test("expanded catalog exposes sourced new families and retains exact variants across views", async ({
  page,
  request,
}) => {
  const status = await (await request.get("/api/catalog/status")).json();
  expect(status.releaseCount).toBeGreaterThan(0);
  expect(status.families.map((f: { name: string }) => f.name)).toEqual(
    expect.arrayContaining(["SmolLM", "Falcon", "Qwen", "Gemma", "Phi"]),
  );
  await boot(page);
  await expect(page.locator(".new-catalog tbody tr")).toHaveCount(status.releaseCount);
  await hardware(page);
  await page.getByLabel("Search model or provider").fill("SmolLM2-1.7B-Instruct");
  const row = page.locator(".new-catalog tbody tr");
  await expect(row).toHaveCount(1);
  await chooseVariant(row.getByLabel('Variant'), 'Q8_0');
  await expect(row.locator('td').nth(4)).toContainText(/~\d+/);
  for (const name of ["Tiles", "Bars", "Plot", "Table"]) {
    await view(page, name);
    await expect(page.getByLabel("Search model or provider")).toHaveValue("SmolLM2-1.7B-Instruct");
    if (name === "Tiles")
      await expect(page.locator(".model-tile .quantization-chips button[aria-pressed=true]")).toHaveText("Q8_0");
    if (name === "Plot") await expect(page.locator(".plot-dot")).toHaveCount(1);
  }
  await expect(row.getByLabel("Variant")).toContainText("Q8_0");
  await row.getByRole("link", { name: "SmolLM2-1.7B-Instruct", exact: true }).click();
  await expect(page.locator(".detail-page .quantization-chips button[aria-pressed=true]")).toHaveText("Q8_0");
  await page.locator(".card-evidence mat-expansion-panel-header").click();
  await expect(page.getByRole("link", { name: "Artifact source", exact: true })).toHaveAttribute(
    "href", /^https:\/\/huggingface\.co\/bartowski\/SmolLM2-1.7B-Instruct-GGUF\/tree\/[a-f0-9]{40}$/,
  );
  await page.goto("/methodology");
  await expect(page.locator(".method-page")).toContainText(`${status.releaseCount} releases`);
  await expect(page.locator(".method-page")).toContainText(`${status.artifactCount} GGUF variants`);
});

test("clean catalog views preserve search and chart comparisons", async ({
  page,
}) => {
  await boot(page);
  await expect(
    page.getByRole("region", { name: "Popular models · recent HF downloads" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("GPU profile (searchable)"),
  ).toHaveValue("");
  await expect(
    page.locator(".workspace-toolbar,.recommendation-topline,.carousel-footer"),
  ).toHaveCount(0);
  await expect(page.locator(".new-catalog th")).toHaveCount(7);
  await expect(page.locator(".new-catalog tbody button").first()).toBeVisible();
  await addFromBars(page, 0);
  await expect(page.locator(".global-comparison-panel article")).toHaveCount(1);
  await page.getByLabel("Search model or provider").fill("Qwen");
  for (const name of ["Tiles", "Bars", "Plot", "Table"]) {
    await view(page, name);
    await expect(page.getByLabel("Search model or provider")).toHaveValue(
      "Qwen",
    );
    if (name === "Bars" || name === "Plot")
      await expect(
        page.locator(".global-comparison-trigger"),
      ).toBeVisible();
    else
      await expect(page.locator(".global-comparison-trigger")).toBeVisible();
    if (name === "Tiles") {
      await expect(page.locator(".model-tile details")).toHaveCount(0);
      await expect(
        page
          .locator(".model-tile")
          .getByRole("button", { name: /Add favourite|Remove favourite/ }).first(),
      ).toBeVisible();
    }
  }
  await page.getByLabel("Search model or provider").fill("no-such-model");
  await expect(page.getByText("No models match your search.")).toBeVisible();
});

test("profiles, automatic specifications and All tasks recommendations stay independent of catalog filters", async ({
  page,
}) => {
  await boot(page);
  await hardware(page);
  await expect(page.locator('.hardware-specs')).toContainText('360 GB/s');
  await expect(page.locator('.hardware-specs input')).toHaveCount(0);
  await hardware(page, "NVIDIA GeForce RTX 3090 · 24 GB", "128");
  await expect(page.locator('.hardware-specs')).toContainText('24 GiB');
  await expect(page.locator('.hardware-specs')).toContainText('936 GB/s');
  const recommendations = await page
    .locator(".recommendation .summary-heading")
    .allTextContents();
  await page.getByRole('button',{name:'Coding',exact:true}).click();
  expect(await page.locator('.recommendation .summary-heading').allTextContents()).toEqual(recommendations);
  await expect(page.locator('.new-catalog tbody tr').first()).toBeVisible();
  await page.getByLabel("Search model or provider").fill("Qwen");
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  expect(
    await page.locator(".recommendation .summary-heading").allTextContents(),
  ).toEqual(recommendations);
  await page
    .locator(".recommendation:visible")
    .getByRole("link", { name: "Details" })
    .click();
  await expect(page.locator(".recommendation-reason")).toContainText(
    "original-model quality",
  );
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("region", {name:"Simulated chat"})).toContainText("Write a Python function");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByRole("button", {name:"Play", exact:true})).toBeVisible();
  const text = await page.getByRole("region", {name:"Simulated chat"}).textContent();
  await page.waitForTimeout(250);
  expect(await page.getByRole("region", {name:"Simulated chat"}).textContent()).toEqual(text);
  await page.getByRole("navigation", { name:"Main navigation" }).getByRole("link", { name: "Explorer", exact: true }).click();
  await expect(page.getByLabel("Search model or provider")).toHaveValue("Qwen");
});

test("unlimited favourites, exact variants and persistence through the chart preview", async ({
  page,
}) => {
  await boot(page);
  for (let i = 0; i < 3; i++) {
    await addFromBars(page, i);
    await expect(page.locator(".global-comparison-panel article")).toHaveCount(i + 1);
  }
  await addFromBars(page, 3);
  await expect(page.locator(".global-comparison-panel article")).toHaveCount(4);
  const first = await page
    .locator(".global-comparison-panel .saved-card .summary-heading > a")
    .first()
    .textContent();
  await view(page, "Table");
  await expect(page.locator(".global-comparison-trigger")).toBeVisible();
  await chooseVariant(page.locator('.new-catalog mat-select').first(), 'Q8_0');
  await view(page, "Bars");
  expect(
    await page.locator(".global-comparison-panel .saved-card .summary-heading > a").first().textContent(),
  ).toEqual(first);
  await expect(
    page.locator(".global-comparison-panel .saved-variant").first(),
  ).toContainText("Q4_K_M");
  await page.reload();
  await view(page, "Bars");
  await expect(page.locator(".global-comparison-panel article")).toHaveCount(4);
  await page.locator(".global-comparison-trigger").click();
  await page
    .locator(".global-comparison-panel article")
    .first()
    .getByRole("button", { name: /Remove/ })
    .click();
  await expect(page.locator(".global-comparison-panel article")).toHaveCount(3);
});

test("incomplete hardware and unknown model routes are explicit", async ({ page }) => {
  await boot(page);
  await page.getByLabel("GPU profile (searchable)").fill("Unknown NVIDIA GPU");
  await page.getByLabel("GPU profile (searchable)").press("ArrowDown");
  await page.getByLabel("GPU profile (searchable)").press("Enter");
  await page.getByLabel("GPU profile (searchable)").press("Tab");
  await expect(page.locator(".new-catalog")).toContainText("Select a GPU");
  await page.goto("/models/missing");
  await expect(
    page.getByRole("heading", { name: "Model not found" }),
  ).toBeVisible();
});

test("desktop and mobile accessibility, drawer and screenshots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await boot(page);
  await hardware(page);
  await page.screenshot({ path: "test-results/desktop.png", fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await view(page, "Plot");
  await page.locator(".global-comparison-trigger").click();
  await expect(page.locator(".global-comparison-trigger")).not.toBeVisible();
  await page.getByRole("button", {name:"Close favourites and comparison"}).click();
  await page.getByRole("button", {name:"Table",exact:true}).focus();
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() => document.activeElement !== document.body),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("full GPU placement, context and variant changes use shared estimates", async ({
  page,
}) => {
  await boot(page);
  await hardware(page);
  await page
    .getByLabel("Search model or provider")
    .fill("Qwen2.5-14B-Instruct");
  const row = page.locator(".new-catalog tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Insufficient VRAM");
  await expect(page.getByLabel("Consider CPU offloading")).toHaveCount(0);
  await expect(page.getByLabel(/System RAM/)).toHaveCount(1);
  await expect(row.locator("td").nth(4)).toContainText("Insufficient VRAM");
  await expect(row.locator("td").nth(5)).toContainText("0 / 100");
  await addFromBars(page, 0);
  await expect(page.locator(".global-comparison-panel article")).toHaveCount(1);
  await view(page, "Table");
  await chooseVariant(row.getByLabel('Variant'), 'Q8_0');
  await view(page, "Bars");
  await page.locator(".score-row").first().click();
  await expect(
    page.locator(".preview .quantization-chips button[aria-pressed=true]"),
  ).toHaveText("Q8_0");
  await page
    .getByLabel("Requested context · K tokens")
    .fill("4");
  await expect(page.locator(".preview")).toContainText(
    "4K tokens requested",
  );
  await expect(
    page.locator(".global-comparison-panel .saved-variant"),
  ).toContainText("Q4_K_M");
  await expect(page.locator(".global-comparison-panel")).toContainText(
    "GiB estimated",
  );
});

test("same-task scores agree across recommendation, table and detail; plot keyboard preview", async ({
  page,
}) => {
  await boot(page);
  await hardware(page);
  const first = page.locator(".recommendation").first();
  const name = await first.locator(".summary-heading a").textContent();
  const score = await first.locator(".summary-heading strong").textContent();
  const row = page
    .locator(".new-catalog tbody tr")
    .filter({ has: page.getByRole("link", { name: name!, exact: true }) });
  await expect(row.locator("td").nth(5)).toContainText(
    score!.split("/")[0].replace("Score", "").trim(),
  );
  await view(page, "Plot");
  await page.locator(".plot-dot").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".preview")).toBeVisible();
  await first.getByRole("link", { name: "Details" }).click();
  await expect(page.locator(".detail-page .summary-heading strong")).toHaveText(
    score!,
  );
  await page.getByRole("navigation", { name:"Main navigation" }).getByRole("link", { name: "Explorer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Plot", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ["Tiles", "Bars", "Plot", "Table"]) {
    await view(page, name);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("intro hierarchy, detached carousel arrows and flush comparison panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await boot(page);
  await hardware(page);
  const form = await page.locator(".hardware-form").boundingBox(),
    card = await page.locator(".recommendations").boundingBox(),
    title = await page.locator("#intro-title").boundingBox();
  expect(form!.x + form!.width).toBeLessThan(card!.x);
  expect(title!.y + title!.height).toBeLessThan(Math.min(form!.y, card!.y));
  expect(Math.abs(form!.y - card!.y)).toBeLessThan(2);
  expect(
    await page.locator(".intro-grid").evaluate((el) => ({
      background: getComputedStyle(el).backgroundColor,
      border: getComputedStyle(el).borderTopWidth,
    })),
  ).toEqual({ background: "rgba(0, 0, 0, 0)", border: "0px" });
  await expect(
    page.getByRole("button", { name: "Previous recommendation" }),
  ).not.toBeVisible();
  for (let i = 1; i <= 5; i++) {
    await expect(page.locator(".recommendation:visible")).toHaveAttribute(
      "aria-label",
      `Recommendation ${i} of 5`,
    );
    const box = await page.locator(".recommendation:visible").boundingBox(),
      next = await page.locator(".carousel-next").boundingBox();
    expect(next!.x - box!.x - box!.width).toBeGreaterThanOrEqual(8);
    if (i > 1) {
      await expect(
        page.getByRole("button", { name: "Previous recommendation" }),
      ).toBeVisible();
      const prev = await page.locator(".carousel-previous").boundingBox();
      expect(box!.x - prev!.x - prev!.width).toBeGreaterThanOrEqual(8);
    }
    await page.getByRole("button", { name: "Next recommendation" }).click();
  }
  await page.locator(".carousel-next").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".recommendation:visible")).toHaveAttribute(
    "aria-label",
    "Recommendation 2 of 5",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".recommendation:visible")).toHaveAttribute(
    "aria-label",
    "Recommendation 1 of 5",
  );
  await view(page, "Bars");
  await page.locator(".global-comparison-trigger").click();
  const panel = await page.locator(".global-comparison-panel").boundingBox();
  const catalog = await page.locator(".catalog-workspace").boundingBox();
  expect(panel!.x).toBeGreaterThan(catalog!.x + catalog!.width);
  expect(panel!.y).toBe(0);
});

test("bar detail rail, plot preview and compact tiles", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await boot(page);
  await hardware(page);
  await addFromBars(page, 0);
  await addFromBars(page, 1);
  await page.locator(".score-row").first().click();
  await expect(page.locator(".preview-heading")).toBeVisible();
  const bars = await page.locator(".score-bars").boundingBox(),
    preview = await page.locator(".preview").boundingBox();
  expect(preview!.x).toBeGreaterThan(bars!.x + bars!.width);
  await page.screenshot({
    path: "test-results/wireframe-bars.png",
    fullPage: true,
  });
  await view(page, "Plot");
  await page.locator(".plot-dot").first().click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelector(".preview")!.getBoundingClientRect().top -
          document.querySelector(".speed-plot")!.getBoundingClientRect().bottom,
      ),
    )
    .toBeGreaterThan(0);
  await page.screenshot({
    path: "test-results/wireframe-plot.png",
    fullPage: true,
  });
  await view(page, "Tiles");
  await expect(
    page.locator(".model-tile").first().locator(".quantization-chips"),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/wireframe-tiles.png",
    fullPage: true,
  });
});

test("feedback uses a transient dismissible snackbar without moving page content", async ({
  page,
}) => {
  await page.clock.install();
  await boot(page);
  await view(page, "Bars");
  await page.locator(".score-row").first().click();
  const before = await page
    .locator("#intro-title")
    .evaluate((el) => (el as HTMLElement).offsetTop);
  await page
    .locator(".preview")
    .getByRole("button", { name: "Add favourite", exact: true })
    .click();
  await expect(page.locator(".snackbar")).toContainText("Favourite saved");
  await expect(page.locator('.atlas-workspace > p[role="status"]')).toHaveCount(
    0,
  );
  expect(
    await page
      .locator("#intro-title")
      .evaluate((el) => (el as HTMLElement).offsetTop),
  ).toBe(before);
  expect(
    await page
      .locator(".snackbar")
      .evaluate((el) => getComputedStyle(el).position),
  ).toBe("fixed");
  await page.clock.fastForward(6001);
  await expect(page.locator(".snackbar")).toHaveCount(0);
  await page
    .locator(".preview")
    .getByRole("button", { name: "Remove favourite" })
    .click();
  await expect(page.locator(".snackbar")).toContainText("Favourite removed");
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(page.locator(".snackbar")).toHaveCount(0);
});

test("model detail summary offers favourites without a self-link", async ({
  page,
}) => {
  await boot(page);
  await page
    .locator(".recommendation:visible")
    .getByRole("link", { name: "Details" })
    .click();
  await expect(page.locator(".detail-page atlas-summary .actions")).toHaveCount(1);
  await expect(
    page
      .locator(".detail-page atlas-summary")
      .getByRole("button", { name: /Add favourite|Remove favourite/ }),
  ).toHaveCount(1);
  await expect(
    page.locator(".detail-page atlas-summary .details-link"),
  ).toHaveCount(0);
  await expect(
    page.locator(".detail-page atlas-summary .quantization-chips"),
  ).toBeVisible();
});
