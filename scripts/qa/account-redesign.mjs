// Run against an isolated local database/server only. No production or provider calls.
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import argon from "argon2";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
Object.assign(process.env, parseEnv(readFileSync(".env.local", "utf8")));
assert.equal(
  new URL(process.env.DATABASE_URL).pathname,
  "/hamloprod_account_redesign_test",
);
const db = new PrismaClient(),
  base = "http://localhost:3485";
const output = "/tmp/hamlo-account-redesign-qa";
mkdirSync(output, { recursive: true });
function wave() {
  const count = 8000 * 20,
    data = Buffer.alloc(44 + count * 2);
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
  data.writeUInt32LE(count * 2, 40);
  return data;
}
async function run() {
  await db.$executeRawUnsafe("TRUNCATE TABLE beats, users CASCADE");
  const tag = randomUUID().slice(0, 8),
    password = "Account-QA-123456";
  const buyer = await db.user.create({
    data: {
      email: `account-${tag}@example.invalid`,
      displayName: "Артист с длинным именем",
      passwordHash: await argon.hash(password),
      loyalty: {
        create: { points: 75, userEmail: `account-${tag}@example.invalid` },
      },
    },
  });
  const admin = await db.user.create({
    data: { email: `admin-${tag}@example.invalid`, role: "ADMIN" },
  });
  const foreign = await db.user.create({
    data: {
      email: `foreign-${tag}@example.invalid`,
      passwordHash: await argon.hash(password),
    },
  });
  const empty = await db.user.create({
    data: {
      email: `empty-${tag}@example.invalid`,
      passwordHash: await argon.hash(password),
    },
  });
  const orders = [],
    available = [];
  async function beat(title, status, index) {
    return db.beat.create({
      data: {
        title,
        slug: `redesign-${tag}-${index}`,
        caseNumber: `QA-${tag}-${index}`,
        genre: "trap",
        substyle: "classic",
        bpm: 140,
        durationSeconds: 120,
        description: "Описание бита для проверки компактной карточки.",
        priceUsd: 20,
        priceRub: 2000,
        status,
        publishedAt: new Date(),
        previewKey: status === "sold" ? null : "qa/preview.wav",
        createdAt: new Date(Date.now() - index * 60000),
      },
    });
  }
  for (let i = 0; i < 23; i++) {
    const b = await beat(
      i === 0
        ? "Ночной город"
        : i === 1
          ? "Очень длинное название купленного бита для проверки переноса текста на телефоне"
          : `Покупка ${String(i).padStart(2, "0")}`,
      "sold",
      i,
    );
    orders.push(
      await db.order.create({
        data: {
          beatId: b.id,
          buyerUserId: buyer.id,
          buyerEmail: buyer.email,
          status: i === 2 ? "pending_free_checkout" : "paid",
          provider: "contact",
          basePriceUsd: 20,
          finalPriceUsd: 20,
          basePrice: 2000,
          finalPrice: 2000,
          currency: "RUB",
          paidAt: new Date(),
          deliveryArchiveKey: i === 3 ? null : `qa/${tag}/${i}.zip`,
          createdAt: new Date(Date.now() - i * 60000),
        },
      }),
    );
  }
  for (let i = 0; i < 4; i++)
    available.push(
      await beat(
        i === 0
          ? "Доступный бит"
          : `Длинное название доступного бита ${i} для телефона`,
        "available",
        30 + i,
      ),
    );
  const requests = [];
  for (const [i, status] of [
    "draft",
    "pending_payment",
    "failed",
    "cancelled",
  ].entries())
    requests.push(
      await db.order.create({
        data: {
          beatId: available[i].id,
          buyerUserId: buyer.id,
          buyerEmail: buyer.email,
          status,
          provider: i === 1 ? "stripe" : "contact",
          basePriceUsd: 20,
          finalPriceUsd: 20,
          basePrice: 2000,
          finalPrice: 2000,
          currency: "RUB",
          deliveryArchiveKey: `qa/${tag}/unpaid.zip`,
          deliveryMp3Url: "https://delivery.example.invalid/unpaid.zip",
        },
      }),
    );
  await db.beat.update({
    where: { id: available[0].id },
    data: {
      status: "reserved",
      reservationOrderId: requests[0].id,
      reservationBuyerId: buyer.id,
      reservationExpiresAt: new Date(Date.now() + 86400000),
    },
  });
  const foreignBeat = await beat("Чужая покупка", "sold", 50);
  const foreignOrder = await db.order.create({
    data: {
      beatId: foreignBeat.id,
      buyerUserId: foreign.id,
      buyerEmail: foreign.email,
      status: "paid",
      basePriceUsd: 20,
      finalPriceUsd: 20,
      deliveryArchiveKey: `qa/${tag}/foreign.zip`,
    },
  });
  await db.orderMessage.create({
    data: {
      orderId: orders[0].id,
      authorUserId: admin.id,
      authorRole: "admin",
      text: "Файлы готовы",
      clientMessageId: randomUUID(),
    },
  });
  await db.userConversation.create({
    data: {
      userId: buyer.id,
      lastAdminAt: new Date(),
      messages: {
        create: {
          authorId: admin.id,
          authorRole: "admin",
          text: "Привет! Твои покупки готовы.",
          clientMessageId: randomUUID(),
        },
      },
    },
  });
  await db.loyaltyGrant.create({
    data: {
      id: randomUUID(),
      userId: buyer.id,
      amount: 25,
      reason: "Бонус от HaM",
      authorId: admin.id,
    },
  });
  await db.contentRating.create({
    data: {
      userId: buyer.id,
      userEmail: buyer.email,
      contentType: "beat",
      contentId: available[0].id,
      rating: 5,
    },
  });
  const browser = await puppeteer.launch({
    executablePath: await chromium.executablePath(),
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--autoplay-policy=no-user-gesture-required",
    ],
    headless: true,
  });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setCookie({ name: "hp_locale", value: "ru", url: base });
    async function login(user) {
      const response = await fetch(base + "/api/auth/login", {
        method: "POST",
        headers: { Origin: base, "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password }),
      });
      assert.equal(response.status, 200);
      const cookie = response.headers.get("set-cookie").split(";")[0],
        [name, value] = cookie.split("=");
      await page.setCookie({
        name,
        value,
        url: base,
        path: "/",
        httpOnly: true,
        secure: true,
      });
      return cookie;
    }
    async function go(path) {
      console.log("Checking", path);
      await page.goto(base + path, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      await page.waitForFunction(() => {
        const el = document.querySelector("[data-mobile-menu]");
        return (
          el && Object.keys(el).some((key) => key.startsWith("__reactProps$"))
        );
      });
    }
    async function fits() {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `overflow at ${await page.evaluate(() => innerWidth)}`,
      );
    }
    const cookie = await login(buyer);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewport({
        width,
        height: 900,
        isMobile: width < 768,
        hasTouch: width < 768,
      });
      await go("/profile");
      await fits();
      assert.equal(
        await page.$$eval("[data-purchase-row]", (els) => els.length),
        20,
      );
      const text = await page.$eval(
        "[data-account-shell]",
        (el) => el.textContent,
      );
      assert.ok(
        text.includes("Ночной город") && !text.includes("Чужая покупка"),
      );
      assert.ok(!text.includes("Ожидает оплаты"));
      assert.equal(
        await page.$$eval('a[href$="/download"]', (els) => els.length),
        20,
      );
      const metrics = await page.$$eval("[data-purchase-row]", (els) =>
        els.slice(0, 4).map((el) => ({
          height: Math.round(el.getBoundingClientRect().height),
          buttons: [...el.querySelectorAll("a")]
            .filter((a) => /Скачать бит|Лицензия PDF/.test(a.textContent))
            .map((a) => ({
              height: a.getBoundingClientRect().height,
              color: getComputedStyle(a).color,
              background: getComputedStyle(a).backgroundColor,
            })),
        })),
      );
      assert.ok(
        metrics.every((row) =>
          row.buttons.every((button) => button.height >= 44),
        ),
      );
      await page.screenshot({
        path: `${output}/purchases-${width}.png`,
        fullPage: false,
      });
      console.log("Purchases layout", JSON.stringify({ width, rows: metrics }));
    }
    await go("/profile?tab=purchases&page=2");
    assert.equal(
      await page.$$eval("[data-purchase-row]", (els) => els.length),
      3,
    );
    await go("/profile?tab=purchases&q=Ночной");
    assert.equal(
      await page.$$eval("[data-purchase-row]", (els) => els.length),
      1,
    );
    await go(`/profile?tab=purchases&q=${encodeURIComponent("Чужая")}`);
    assert.equal(await page.$$("[data-purchase-row]").then((x) => x.length), 0);
    await go("/profile?tab=purchases&q=несуществующий");
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes(
        "ничего не найдено",
      ),
    );
    await go("/profile?tab=purchases");
    await page.select("#purchase-sort", "oldest");
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get("sort") === "oldest",
    );
    await page.waitForSelector("[data-purchase-row]");
    assert.equal(
      await page.$eval("[data-purchase-row]", (el) => el.dataset.orderId),
      orders.at(-1).id,
    );
    await page.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
    });
    await page.select("#account-section", "requests");
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get("tab") === "requests",
    );
    await page.waitForSelector("[data-purchase-row]");
    await fits();
    assert.equal(
      await page.$$eval("[data-purchase-row]", (els) => els.length),
      4,
    );
    assert.equal(
      await page.$$eval(
        'a[href$="/download"], a[href$="/beat-file"]',
        (els) => els.length,
      ),
      0,
    );
    assert.ok(
      !(await page.$eval("main", (el) => el.innerHTML)).includes(
        "delivery.example.invalid/unpaid.zip",
      ),
    );
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes("Бронь до"),
    );
    await page.screenshot({
      path: `${output}/requests-390.png`,
      fullPage: false,
    });
    console.log(
      "PASS: owned purchase/request separation, search, sorting, pagination, reservation and mobile navigation.",
    );
    for (const [id, status] of [
      [requests[0].id, 409],
      [foreignOrder.id, 404],
    ])
      for (const kind of ["file", "pdf"]) {
        const response = await fetch(
          base +
            (kind === "file"
              ? `/api/orders/${id}/beat-file`
              : `/api/contracts/${id}/download`),
          { headers: { Cookie: cookie }, redirect: "manual" },
        );
        assert.equal(response.status, status);
      }
    const zip = await fetch(base + `/api/orders/${orders[0].id}/beat-file`, {
      headers: { Cookie: cookie },
      redirect: "manual",
    });
    assert.equal(zip.status, 307);
    assert.equal(
      new URL(zip.headers.get("location")).hostname,
      "storage.example.invalid",
    );
    console.log(
      "PASS: own ZIP route signs download; unpaid and foreign ZIP/PDF routes reject access. No storage/provider request.",
    );
    await go("/profile?tab=points");
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes("Ещё 25"),
    );
    await fits();
    await go("/profile?tab=ratings");
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes(
        "Доступный бит",
      ),
    );
    await go("/profile?tab=vst");
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes(
        "Доступ по ключу из письма",
      ),
    );
    await fits();
    await go("/profile?tab=details");
    await fits();
    await page.type("input[name=fullName]", "Иван Тестовый");
    await page.type("input[name=country]", "Россия");
    await page.type("input[name=city]", "Москва");
    await page.click("main button[type=submit]");
    await page.waitForFunction(() =>
      document.querySelector("main")?.textContent.includes("Данные сохранены"),
    );
    assert.equal(
      (await db.buyerLicenseProfile.findUnique({ where: { userId: buyer.id } }))
        .city,
      "Москва",
    );
    await go("/profile/messages");
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes("Привет!"),
    );
    await fits();
    console.log(
      "PASS: points, ratings, VST access labels, real license profile save and account messages.",
    );
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (
        request.url().includes("/api/beats/") &&
        request.url().includes("/preview")
      )
        void request.respond({
          status: 200,
          contentType: "audio/wav",
          body: wave(),
        });
      else void request.continue();
    });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewport({
        width,
        height: 900,
        isMobile: width < 768,
        hasTouch: width < 768,
      });
      await go("/beats?q=доступ");
      await fits();
      const metrics = await page.$eval(
        '[data-beat-card]:has(button[aria-label^="Play:"])',
        (el) => ({
          top: Math.round(el.getBoundingClientRect().top),
          height: Math.round(el.getBoundingClientRect().height),
        }),
      );
      assert.ok(metrics.height < 300, JSON.stringify(metrics));
      if (width < 768)
        assert.equal(
          await page.$eval(
            "[data-sticky-player]",
            (el) => getComputedStyle(el).display,
          ),
          "none",
        );
      await page.screenshot({
        path: `${output}/catalogue-${width}.png`,
        fullPage: false,
      });
      console.log("Catalogue layout", JSON.stringify({ width, ...metrics }));
    }
    await page.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
    });
    await go("/beats");
    const playable = await page.$(
      '[data-beat-card] button[aria-label^="Play:"]',
    );
    assert.ok(playable);
    await playable.click();
    await page.waitForFunction(() => {
      const audio = document.querySelector("[data-sticky-player] audio");
      return audio && !audio.paused && audio.currentTime > 0.05;
    });
    assert.ok(
      await page.$eval(
        "[data-sticky-player]",
        (el) => el.getBoundingClientRect().height < 100,
      ),
    );
    await page.click("button[aria-controls=player-controls]");
    assert.equal(
      await page.$eval(
        "#player-controls",
        (el) => getComputedStyle(el).display,
      ),
      "grid",
    );
    await page.click("button[aria-controls=player-controls]");
    assert.equal(
      await page.$eval("[data-sticky-player] audio", (el) => el.paused),
      false,
    );
    await page.waitForFunction(() => {
      const dock = document
          .querySelector("[data-mobile-navigation]")
          ?.getBoundingClientRect(),
        player = document
          .querySelector("[data-sticky-player]")
          ?.getBoundingClientRect();
      return dock && player && dock.bottom <= player.top - 8;
    });
    await page.screenshot({ path: `${output}/player-390.png` });
    const buy = await page.$("[data-beat-card] button[aria-haspopup=dialog]");
    await buy.click();
    await page.waitForSelector("dialog[open]");
    await page.keyboard.press("Escape");
    assert.equal(
      await buy.evaluate((el) => document.activeElement === el),
      true,
    );
    console.log(
      "PASS: compact catalogue, playback, player expand/collapse, navigation clearance and purchase chooser focus.",
    );
    await page.setCookie({ name: "hp_locale", value: "en", url: base });
    await go("/profile");
    assert.ok(
      (await page.$eval("h1", (el) => el.textContent)).includes("My purchases"),
    );
    await fits();
    await login(empty);
    await go("/profile");
    assert.equal(
      await page.$$eval("[data-purchase-row]", (els) => els.length),
      0,
    );
    assert.ok(
      (await page.$eval("main", (el) => el.textContent)).includes("first beat"),
    );
    await page.deleteCookie(
      { name: "__Host-hp_session", url: base },
      { name: "hp_session", url: base },
    );
    await go("/profile?tab=purchases&q=test");
    assert.equal(new URL(page.url()).pathname, "/auth");
    assert.equal(
      new URL(page.url()).searchParams.get("next"),
      "/profile?tab=purchases&q=test",
    );
    assert.deepEqual(errors, []);
    assert.equal(await db.order.count(), 28);
    assert.equal(
      (await db.loyaltyPoint.findUnique({ where: { userId: buyer.id } }))
        .points,
      75,
    );
    console.log(
      "PASS: English, empty library, exact login destination, no JavaScript errors, no sale/payment/point mutations.",
    );
  } finally {
    await browser.close();
    await db.$disconnect();
  }
}
run().catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
