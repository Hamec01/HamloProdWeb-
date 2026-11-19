// Extended browser acceptance checks. Requires the named isolated QA database.
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import assert from "node:assert/strict";
import sharp from "sharp";
import https from "node:https";
import { parseEnv } from "node:util";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { once } from "node:events";

Object.assign(process.env, parseEnv(readFileSync(".env.local", "utf8")));
assert.equal(
  new URL(process.env.DATABASE_URL).pathname,
  "/hamloprod_account_redesign_test",
);
assert.equal(process.env.S3_ENDPOINT, "https://localhost:3486");
const base = "http://localhost:3485",
  output = "/tmp/hamlo-account-layout-fixtures";
const db = new PrismaClient(),
  errors = [],
  report = [];
mkdirSync(output + "/downloads", { recursive: true });
const buyer = await db.user.findFirstOrThrow({
  where: { email: { startsWith: "account-" } },
});
const paid = await db.order.findFirstOrThrow({
  where: { buyerUserId: buyer.id, status: "paid" },
  orderBy: { createdAt: "desc" },
  include: { beat: true },
});
const available = await db.beat.findFirstOrThrow({
  where: { status: "available" },
  orderBy: { createdAt: "desc" },
});
const orderCount = await db.order.count(),
  balance = await db.loyaltyPoint.findUniqueOrThrow({
    where: { userId: buyer.id },
  });
const zip = Buffer.from("504b0506000000000000000000000000000000000000", "hex");
const cover = await sharp({
  create: { width: 72, height: 72, channels: 3, background: "#68543b" },
})
  .png()
  .toBuffer();
let pdf;
const storage = https.createServer(
  {
    key: readFileSync(output + "/key.pem"),
    cert: readFileSync(output + "/cert.pem"),
  },
  (request, response) => {
    const pathname = new URL(request.url, "https://localhost:3486").pathname;
    if (pathname.endsWith(".pdf")) {
      response.writeHead(200, { "Content-Type": "application/pdf" });
      response.end(pdf);
    } else if (pathname.endsWith(".zip")) {
      response.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="QA-beat.zip"',
      });
      response.end(zip);
    } else if (pathname.endsWith(".png")) {
      response.writeHead(200, { "Content-Type": "image/png" });
      response.end(cover);
    } else {
      response.writeHead(404);
      response.end();
    }
  },
);
storage.listen(3486, "127.0.0.1");
await once(storage, "listening");
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--ignore-certificate-errors",
    "--autoplay-policy=no-user-gesture-required",
  ],
  headless: true,
});
try {
  const document = await browser.newPage();
  await document.setContent(
    "<h1>LOCAL QA ONLY</h1><p>Synthetic purchase document for download verification.</p>",
  );
  pdf = Buffer.from(await document.pdf({ format: "A4" }));
  await document.close();
  await db.order.update({
    where: { id: paid.id },
    data: {
      contractPdfKey: "qa/license.pdf",
      deliveryMp3Url: "https://localhost:3486/qa-private/secondary.zip",
    },
  });
  await db.beat.update({
    where: { id: paid.beatId },
    data: { coverKey: "qa/cover.png" },
  });
  await db.beat.update({
    where: { id: available.id },
    data: {
      coverKey: "qa/cover.png",
      priceRub: 12345678,
      title: "Длинноеназваниебезпробелов".repeat(4),
    },
  });
  const page = await browser.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setCookie({ name: "hp_locale", value: "ru", url: base });
  const login = await fetch(base + "/api/auth/login", {
    method: "POST",
    headers: { Origin: base, "Content-Type": "application/json" },
    body: JSON.stringify({ email: buyer.email, password: "Account-QA-123456" }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0],
    [name, value] = cookie.split("=");
  await page.setCookie({
    name,
    value,
    url: base,
    path: "/",
    httpOnly: true,
    secure: true,
  });
  async function go(path) {
    await page.goto(base + path, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    await page.waitForFunction(() => {
      const el = window.document.querySelector("[data-mobile-menu]");
      return (
        el && Object.keys(el).some((key) => key.startsWith("__reactProps$"))
      );
    });
    await page.evaluate(() => {
      window.document.documentElement.style.scrollBehavior = "auto";
    });
  }
  async function point(handle) {
    await handle.evaluate((el) =>
      el.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant",
      }),
    );
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    let result = await handle.evaluate((el) => {
      const find = () => {
        const r = el.getBoundingClientRect();
        for (const x of [0.5, 0.25, 0.75])
          for (const y of [0.5, 0.25, 0.75]) {
            const px = r.left + r.width * x,
              py = r.top + r.height * y;
            if (px < 0 || px >= innerWidth || py < 0 || py >= innerHeight)
              continue;
            const hit = window.document.elementFromPoint(px, py);
            if (el === hit || el.contains(hit)) return { x: px, y: py };
          }
        return null;
      };
      let p = find();
      if (!p) {
        const panels = [
          ...window.document.querySelectorAll(
            "[data-mobile-navigation], [data-sticky-player]",
          ),
        ].filter(
          (e) => getComputedStyle(e).display !== "none" && !e.contains(el),
        );
        const bottom = Math.min(
          innerHeight,
          ...panels.map((e) => e.getBoundingClientRect().top),
        );
        const r = el.getBoundingClientRect();
        scrollBy({
          top: r.top + r.height / 2 - Math.max(100, bottom / 2),
          behavior: "instant",
        });
        p = find();
      }
      return {
        point: p,
        text:
          el.getAttribute("aria-label") ||
          el.textContent?.trim().slice(0, 70) ||
          el.tagName,
        rect: el.getBoundingClientRect().toJSON(),
      };
    });
    assert.ok(result.point, "Blocked target: " + JSON.stringify(result));
    return result.point;
  }
  async function press(selector) {
    const handle =
      typeof selector === "string" ? await page.$(selector) : selector;
    assert.ok(handle, "Missing control " + selector);
    const p = await point(handle);
    if ((await page.viewport()).hasTouch) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  }
  async function layout(label) {
    const result = await page.evaluate(() => {
      const outside = [];
      for (const container of window.document.querySelectorAll(
        "[data-purchase-row], [data-beat-card], dialog[open]",
      )) {
        const bounds = container.getBoundingClientRect();
        for (const el of container.querySelectorAll(
          "a, button, input, select",
        )) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const modal = el.closest("dialog[open]");
          if (modal && modal !== container) continue;
          if (r.left < bounds.left - 1 || r.right > bounds.right + 1)
            outside.push({
              text: el.textContent?.trim().slice(0, 50),
              left: r.left - bounds.left,
              right: r.right - bounds.right,
            });
        }
      }
      return {
        viewport: innerWidth,
        scroll: window.document.documentElement.scrollWidth,
        outside,
        headingOverflow: [...window.document.querySelectorAll("main h1")].some(
          (el) => el.scrollWidth > el.clientWidth + 1,
        ),
      };
    });
    assert.ok(
      result.scroll <= result.viewport,
      `${label} page overflow ${JSON.stringify(result)}`,
    );
    assert.deepEqual(result.outside, [], `${label} control overflow`);
    assert.equal(result.headingOverflow, false, `${label} heading clipped`);
  }
  async function targets() {
    const handles = await page.$$(
      "main a, main button, main input:not([type=hidden]), main select, main textarea, main summary",
    );
    let count = 0;
    for (const handle of handles) {
      const relevant = await handle.evaluate((el) => {
        const r = el.getBoundingClientRect();
        if (
          !r.width ||
          !r.height ||
          el.disabled ||
          !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        )
          return false;
        if (el.closest("details:not([open])") && !el.closest("summary"))
          return false;
        const row = el.closest("[data-purchase-row]");
        if (row) {
          const rows = [
            ...window.document.querySelectorAll("[data-purchase-row]"),
          ];
          const index = rows.indexOf(row);
          return index < 2 || index === rows.length - 1;
        }
        return true;
      });
      if (relevant) {
        await point(handle);
        count++;
      }
    }
    return count;
  }
  const matrix = [
    [320, 568],
    [360, 640],
    [390, 844],
    [430, 932],
    [640, 800],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1280, 800],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ];
  for (const [width, height] of process.argv.includes("--interactions-only")
    ? []
    : matrix) {
    await page.setViewport({
      width,
      height,
      isMobile: width < 768 || width === 844,
      hasTouch: width < 768 || width === 844,
    });
    let controls = 0;
    for (const path of [
      "/profile",
      "/profile?tab=requests",
      "/profile?tab=vst",
      "/profile?tab=points",
      "/profile?tab=details",
      "/profile/messages",
      "/beats?q=длинноеназвание",
    ]) {
      await go(path);
      await layout(`${width}x${height} ${path}`);
      controls += await targets();
    }
    report.push({ width, height, hitTargets: controls });
    console.log("PASS layouts and hit targets", JSON.stringify(report.at(-1)));
  }
  if (report.length)
    writeFileSync(output + "/matrix.json", JSON.stringify(report));
  const cdp = await browser.target().createCDPSession();
  await cdp.send("Browser.setDownloadBehavior", {
    behavior: "allowAndName",
    downloadPath: output + "/downloads",
    eventsEnabled: true,
  });
  async function download(selector, signature) {
    let guid;
    const completed = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(Error("Download timeout"));
      }, 20000);
      const begin = (event) => {
        guid = event.guid;
      };
      const progress = (event) => {
        if (event.guid === guid && event.state === "completed") {
          cleanup();
          resolve(guid);
        }
      };
      function cleanup() {
        clearTimeout(timer);
        cdp.off("Browser.downloadWillBegin", begin);
        cdp.off("Browser.downloadProgress", progress);
      }
      cdp.on("Browser.downloadWillBegin", begin);
      cdp.on("Browser.downloadProgress", progress);
    });
    await press(selector);
    const file = await completed;
    assert.ok(
      readFileSync(output + "/downloads/" + file)
        .subarray(0, signature.length)
        .equals(Buffer.from(signature)),
      "Wrong download bytes",
    );
  }
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1366, 768],
  ]) {
    if (process.argv.includes("--desktop-only") && width < 768) continue;
    await page.setViewport({
      width,
      height,
      isMobile: width < 768,
      hasTouch: width < 768,
    });
    await go("/profile");
    await download(`[data-order-id="${paid.id}"] a[href$="/beat-file"]`, "PK");
    await download(`[data-order-id="${paid.id}"] a[href$="/download"]`, "%PDF");
    await download(
      `[data-order-id="${paid.id}"] a[href*="secondary.zip"]`,
      "PK",
    );
    await press(`[data-order-id="${paid.id}"] a[aria-label*="заказ"]`);
    await page.waitForFunction(
      (id) => location.pathname === "/orders/" + id,
      {},
      paid.id,
    );
    await page.waitForSelector("main textarea");
    await layout("Order conversation");
    await press("main textarea");
    const message = `Local QA message ${width} ${Date.now()}`;
    await page.keyboard.type(message);
    const form = await page.$("main textarea");
    const submit = await form.evaluateHandle((el) =>
      el.closest("form").querySelector("button[type=submit]"),
    );
    await press(submit);
    await page.waitForFunction(
      (text) =>
        window.document.querySelector("main")?.textContent.includes(text),
      {},
      message,
    );
    await go("/profile?tab=requests");
    const request = await page.$('[data-purchase-row] a[class*="primary"]');
    await press(request);
    await page.waitForFunction(() => location.pathname.startsWith("/orders/"));
    await page.waitForSelector("main textarea");
    await layout("Request conversation");
    await go("/profile");
    await press("#purchase-search");
    await page.keyboard.type("Ночной");
    await page.keyboard.press("Enter");
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get("q") === "Ночной",
    );
    await page.waitForSelector("[data-purchase-row]");
    assert.equal(
      await page.$$eval("[data-purchase-row]", (els) => els.length),
      1,
    );
    await go("/profile");
    await press("#purchase-sort");
    await page.select("#purchase-sort", "oldest");
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get("sort") === "oldest",
    );
    await go("/profile");
    const next = await page.$('nav[aria-label="Страницы заказов"] a');
    await press(next);
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get("page") === "2",
    );
    await page.waitForSelector("[data-purchase-row]");
    assert.equal(
      await page.$$eval("[data-purchase-row]", (els) => els.length),
      3,
    );
    if (width < 1024) {
      await press("#account-section");
      await page.keyboard.press("Escape");
      await page.select("#account-section", "points");
      await page.waitForFunction(
        () => new URL(location.href).searchParams.get("tab") === "points",
      );
    } else {
      for (const tab of [
        "purchases",
        "vst",
        "requests",
        "messages",
        "points",
        "ratings",
        "details",
      ]) {
        const href =
          tab === "messages" ? "/profile/messages" : "/profile?tab=" + tab;
        await press(`aside nav a[href="${href}"]`);
        await page.waitForFunction(
          (href) => location.pathname + location.search === href,
          {},
          href,
        );
        await layout(`Desktop navigation ${tab}`);
      }
    }
    if (width >= 768) {
      const account = 'header button[aria-haspopup="menu"]';
      await press(account);
      await page.waitForSelector("[role=menu]");
      for (const item of await page.$$("[role=menu] a, [role=menu] button"))
        if (await item.evaluate((el) => el.checkVisibility()))
          await point(item);
      await page.keyboard.press("Escape");
      assert.equal(
        await page.$eval(account, (el) => window.document.activeElement === el),
        true,
      );
      await press(account);
      await page.waitForSelector("[role=menu]");
      await press('[role=menu] a[href="/profile?tab=points"]');
      await page.waitForFunction(
        () => new URL(location.href).searchParams.get("tab") === "points",
      );
    }
    await go("/beats?q=длинноеназвание");
    const buy = await page.$("[data-beat-card] button[aria-haspopup=dialog]");
    await press(buy);
    await page.waitForSelector("dialog[open]");
    await layout("Purchase chooser");
    const modal = await page.$eval("dialog[open]", (el) => ({
      width: el.getBoundingClientRect().width,
      scroll: el.scrollWidth,
      client: el.clientWidth,
    }));
    assert.ok(modal.scroll <= modal.client);
    for (const control of await page.$$(
      "dialog[open] a, dialog[open] button",
    )) {
      if (await control.evaluate((el) => !el.disabled && el.checkVisibility()))
        await point(control);
    }
    await press("dialog[open] button[aria-label]");
    assert.equal(
      await buy.evaluate((el) => window.document.activeElement === el),
      true,
    );
    if (width >= 768) {
      const likeSelector = '[data-beat-card] button[aria-label="Лайк"]';
      const firstLike = page.waitForResponse(
        (response) =>
          response.url().includes("/reaction") &&
          response.request().method() === "POST",
      );
      await press(likeSelector);
      assert.equal((await firstLike).status(), 200);
      await page.waitForFunction(
        (selector) => !document.querySelector(selector)?.disabled,
        {},
        likeSelector,
      );
      await page.waitForFunction(
        (selector) =>
          window.document
            .querySelector(selector)
            ?.getAttribute("aria-pressed") === "true",
        {},
        likeSelector,
      );
      const repeatedLike = page.waitForResponse(
        (response) =>
          response.url().includes("/reaction") &&
          response.request().method() === "POST",
      );
      await press(likeSelector);
      assert.equal((await repeatedLike).status(), 200);
      assert.equal(
        await db.beatReaction.count({
          where: { userId: buyer.id, beatId: available.id, reaction: "like" },
        }),
        1,
      );
      await browser
        .defaultBrowserContext()
        .overridePermissions(base, ["clipboard-read", "clipboard-write"]);
      await press('[data-beat-card] button[aria-label="Поделиться"]');
      await page.waitForFunction(async () =>
        (await navigator.clipboard.readText()).includes("/beats/"),
      );
    }
    await press("[data-beat-card] h3 a");
    await page.waitForFunction(
      (slug) => location.pathname === "/beats/" + slug,
      {},
      available.slug,
    );
    await page.waitForSelector("main h1");
    await layout("Beat detail long title");
    console.log("PASS actual clicks and downloads", width);
  }
  for (const [width, height] of matrix) {
    await page.setViewport({
      width,
      height,
      isMobile: width < 768 || width === 844,
      hasTouch: width < 768 || width === 844,
    });
    await go("/beats/" + available.slug);
    await layout(`Long detail title ${width}`);
  }
  // Account navigation with the real player both collapsed and expanded.
  await page.setViewport({
    width: 320,
    height: 568,
    isMobile: true,
    hasTouch: true,
  });
  await go("/beats?q=длинноеназвание");
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (request.url().includes("/preview")) {
      const data = Buffer.alloc(44 + 8000 * 2 * 30);
      data.write("RIFF");
      data.writeUInt32LE(data.length - 8, 4);
      data.write("WAVEfmt ", 8);
      data.writeUInt32LE(16, 16);
      data.writeUInt16LE(1, 20);
      data.writeUInt16LE(1, 22);
      data.writeUInt32LE(8000, 24);
      data.writeUInt32LE(16000, 28);
      data.writeUInt16LE(2, 32);
      data.writeUInt16LE(16, 34);
      data.write("data", 36);
      data.writeUInt32LE(data.length - 44, 40);
      void request.respond({
        status: 200,
        contentType: "audio/wav",
        body: data,
      });
    } else void request.continue();
  });
  await press('[data-beat-card] button[aria-label^="Play:"]');
  await page.waitForFunction(() => {
    const audio = window.document.querySelector("[data-sticky-player] audio");
    return audio && !audio.paused;
  });
  for (const expanded of [false, true]) {
    if (expanded) await press("button[aria-controls=player-controls]");
    await page.waitForFunction(() => {
      const nav = window.document
          .querySelector("[data-mobile-navigation]")
          .getBoundingClientRect(),
        player = window.document
          .querySelector("[data-sticky-player]")
          .getBoundingClientRect();
      return nav.bottom <= player.top - 8;
    });
    await press("[data-mobile-profile]");
    await page.waitForSelector("[data-mobile-sheet][open]");
    await layout("Mobile account sheet");
    await press("[data-mobile-close]");
    assert.equal(
      await page.$eval("[data-sticky-player] audio", (el) => el.paused),
      false,
    );
  }
  await press("button[aria-controls=player-controls]");
  for (const width of [390, 1366]) {
    await page.setViewport({
      width,
      height: 900,
      isMobile: width < 768,
      hasTouch: width < 768,
    });
    await go("/profile");
    await page.screenshot({
      path: `${output}/verified-purchases-${width}.png`,
    });
  }
  assert.deepEqual(errors, []);
  assert.equal(await db.order.count(), orderCount);
  assert.equal(
    (await db.loyaltyPoint.findUniqueOrThrow({ where: { userId: buyer.id } }))
      .points,
    balance.points,
  );
  writeFileSync(
    output + "/report.json",
    JSON.stringify(
      {
        viewports: report.length
          ? report
          : JSON.parse(readFileSync(output + "/matrix.json", "utf8")),
        javascriptErrors: errors,
        ordersUnchanged: true,
        realDownloads:
          "ZIP and PDF from local fixture storage; application handlers and ownership checks real",
      },
      null,
      2,
    ),
  );
  console.log("PASS: all layout and interaction checks; no payment or sale.");
} catch (error) {
  console.error("FAILED", error.stack);
  for (const page of await browser.pages()) {
    console.error("PAGE", page.url());
    await page.screenshot({ path: output + "/failure.png" }).catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  await db.$disconnect();
  storage.close();
}
