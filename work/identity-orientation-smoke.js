"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
let chromium = null;
for (const candidate of [
  process.env.PLAYWRIGHT_CORE_PATH,
  "./browser-tools/node_modules/playwright-core",
  "C:/Users/21802/.workbuddy/binaries/node/workspace/node_modules/playwright-core"
]) {
  if (!candidate) continue;
  try {
    ({ chromium } = require(candidate));
    break;
  } catch {
    // Try the next local runtime.
  }
}
if (!chromium) {
  throw new Error("playwright-core is required for browser smoke tests");
}

process.env.SESSION_SECRET = "identity-orientation-test-secret";
process.env.HOST_ISSUE_SECRET = "identity-orientation-host-secret";
const { createGameServer, handleCompletedHand } = require(
  "../outputs/server.js"
);

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const SCREENSHOT_ROOT = __dirname;
let BASE = "";
let runningApp = null;
let runningBrowser = null;

async function createRoom(name, seatCap = 2) {
  const response = await fetch(`${BASE}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, seatCap, avatar: "preset:jester" })
  });
  const payload = await response.json();
  assert.equal(response.status, 201, payload.error);
  return payload;
}

async function joinRoom(code, name) {
  const response = await fetch(`${BASE}/api/rooms/${code}/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, avatar: "preset:jester" })
  });
  const payload = await response.json();
  assert.equal(response.status, 201, payload.error);
  return payload;
}

async function waitForConnected(page) {
  await page.waitForFunction(
    () => document.querySelector("#connectionBadge")?.textContent.includes("已连接"),
    null,
    { timeout: 10000 }
  );
}

async function waitForRoom(page) {
  await page.locator("#roomScreen").waitFor({ state: "visible", timeout: 10000 });
  await waitForConnected(page);
}

async function assertNoHorizontalScroll(page, label) {
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  assert.ok(
    dimensions.scrollWidth <= dimensions.clientWidth + 1,
    `${label} horizontal overflow: ${JSON.stringify(dimensions)}`
  );
}

async function waitUntil(predicate, label, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function assertStaticMobileProfile(browser, options, label) {
  const context = await browser.newContext(options);
  const profilePage = await context.newPage();
  await profilePage.goto(`${BASE}/online.html`);
  await profilePage.evaluate(() => localStorage.clear());
  await profilePage.reload();
  await profilePage.locator("#entryScreen").waitFor({
    state: "visible",
    timeout: 10000
  });
  const full = await profilePage.evaluate(() => ({
    bodyClass: document.body.classList.contains("performance-lite"),
    htmlClass: document.documentElement.classList.contains("performance-lite"),
    noMotion: document.body.classList.contains("no-motion")
  }));
  assert.equal(full.bodyClass, false, `${label} defaults to full effects`);
  assert.equal(full.htmlClass, false, `${label} html defaults to full effects`);
  assert.equal(full.noMotion, false, `${label} motion defaults on`);

  await profilePage.evaluate(() => {
    localStorage.setItem(
      "sanpi-online-preferences",
      JSON.stringify({
        sound: true,
        motion: true,
        performanceMode: "lite",
        effectsChosen: true,
        localChatMuted: false
      })
    );
  });
  await profilePage.reload();
  await profilePage.locator("#entryScreen").waitFor({ state: "visible" });
  const lite = await profilePage.evaluate(() => ({
    bodyClass: document.body.classList.contains("performance-lite"),
    htmlClass: document.documentElement.classList.contains("performance-lite"),
    noMotion: document.body.classList.contains("no-motion"),
    ambientDisplay: getComputedStyle(document.querySelector(".ambient")).display,
    loadingAnimation: getComputedStyle(
      document.querySelector(".loading-mark")
    ).animationName
  }));
  assert.equal(lite.bodyClass, true, `${label} saved lite body`);
  assert.equal(lite.htmlClass, true, `${label} saved lite html`);
  assert.equal(lite.noMotion, true, `${label} saved no-motion`);
  assert.equal(lite.ambientDisplay, "none", `${label} ambient hidden in lite`);
  assert.equal(lite.loadingAnimation, "none", `${label} CSS animation off in lite`);
  await context.close();
}

async function assertUprightHandCards(page, label) {
  await page.waitForFunction(
    () => document.querySelector("#onlinePhaseText")?.textContent.includes("下注"),
    null,
    { timeout: 15000 }
  );
  await page.waitForTimeout(450);
  const hand = await page.evaluate(() => {
    const slots = Array.from(
      document.querySelectorAll("#onlineHumanHandZone .hero-card-slot")
    );
    return {
      slots: slots.map((slot) => {
        const rect = slot.getBoundingClientRect();
        const card = slot.querySelector(".playing-card");
        const bottom = slot.querySelector(".card-corner.bottom");
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
          slotTransform: getComputedStyle(slot).transform,
          cardTransform: card ? getComputedStyle(card).transform : null,
          bottomCornerDisplay: bottom ? getComputedStyle(bottom).display : null
        };
      })
    };
  });
  assert.equal(hand.slots.length, 3, `${label} should show three card slots`);
  hand.slots.forEach((slot, index) => {
    assert.ok(slot.width > 0 && slot.height > 0, `${label} slot ${index + 1}`);
    assert.equal(slot.slotTransform, "none", `${label} slot ${index + 1} rotation`);
    if (slot.bottomCornerDisplay !== null) {
      assert.equal(
        slot.bottomCornerDisplay,
        "none",
        `${label} slot ${index + 1} should not repeat an upside-down corner`
      );
    }
    if (index > 0) {
      assert.ok(
        hand.slots[index - 1].right <= slot.left,
        `${label} cards ${index} and ${index + 1} overlap`
      );
    }
  });
}

async function main() {
  runningApp = createGameServer({
    lookWindowMs: 1000,
    dealTimings: {
      stepMs: 15,
      roundGapMs: 15,
      openingPauseMs: 15,
      discardMs: 15,
      drawStepMs: 15,
      drawFinishMs: 15
    }
  });
  const address = await runningApp.start(0, "127.0.0.1");
  BASE = `http://127.0.0.1:${address.port}`;
  runningBrowser = await chromium.launch({
    headless: true,
    executablePath: CHROME
  });
  const browser = runningBrowser;
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto(`${BASE}/online.html`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#identityPin").waitFor({ state: "visible" });
  assert.equal(
    await page.locator("#identityTitle").textContent(),
    "设置这台设备的身份"
  );
  await page.screenshot({
    path: path.join(SCREENSHOT_ROOT, "identity-gate.png"),
    fullPage: false
  });

  await page.locator("#identityPin").fill("052816");
  await page.locator("#createName").fill("本机甲");
  await page.locator('#createPresetAvatars [data-preset="fox"]').click();
  await page.locator("#createSeatCap").selectOption("10");
  assert.equal(await page.locator("#createRoomButton").isEnabled(), true);
  await page.locator("#createRoomButton").click();
  await waitForRoom(page);

  const identity = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("sanpi-online-identity-v1"))
  );
  assert.equal(identity.version, 1);
  assert.equal(identity.name, "本机甲");
  assert.equal(identity.avatar, "preset:fox");
  assert.match(identity.pinHash, /^[a-f0-9]{64}$/);
  assert.notEqual(identity.pinHash, "052816");
  assert.equal("pin" in identity, false);

  await page.reload();
  await waitForRoom(page);
  assert.equal(await page.locator("#entryScreen").isHidden(), true);

  const secondRoom = await createRoom("第二桌房主", 2);
  await page.goto(secondRoom.shareUrl);
  await page.locator("#identityTitle").waitFor({ state: "visible" });
  assert.equal(
    await page.locator("#identityTitle").textContent(),
    "输入本机身份码"
  );
  assert.equal(await page.locator("#joinProfileFields").isHidden(), true);

  await page.locator("#identityPin").fill("999999");
  await page.waitForFunction(
    () =>
      !document.querySelector("#identityError").hidden &&
      document.querySelector("#identityError").textContent.includes("不正确"),
    null,
    { timeout: 5000 }
  );
  await page.locator("#identityPin").fill("052816");
  await page.waitForFunction(
    () => document.querySelector("#identityTitle").textContent === "本机身份已验证",
    null,
    { timeout: 5000 }
  );
  assert.equal(await page.locator("#joinName").inputValue(), "本机甲");
  await page.locator("#joinRoomButton").click();
  await waitForRoom(page);

  await page.locator("#renameButton").click();
  await page.locator("#renameInput").fill("本机乙");
  await page.locator('#renamePresetAvatars [data-preset="cat"]').click();
  await page.locator("#renameForm button[type=submit]").click();
  await page.waitForFunction(
    () => {
      const stored = JSON.parse(
        localStorage.getItem("sanpi-online-identity-v1") || "{}"
      );
      return stored.name === "本机乙" && stored.avatar === "preset:cat";
    },
    null,
    { timeout: 5000 }
  );

  const thirdRoom = await createRoom("重置测试房主", 2);
  await page.goto(thirdRoom.shareUrl);
  await page.evaluate(() => {
    localStorage.setItem("sanpi-online-host-token", "host-token-sentinel");
  });
  await page.locator("#resetIdentityButton").waitFor({ state: "visible" });
  await page.locator("#resetIdentityButton").click();
  await page.waitForFunction(
    () => localStorage.getItem("sanpi-online-identity-v1") === null
  );
  const resetState = await page.evaluate(() => ({
    identity: localStorage.getItem("sanpi-online-identity-v1"),
    hostToken: localStorage.getItem("sanpi-online-host-token"),
    roomTokens: Object.keys(localStorage).filter((key) =>
      key.startsWith("sanpi-online-token:")
    ).length
  }));
  assert.equal(resetState.identity, null);
  assert.equal(resetState.hostToken, "host-token-sentinel");
  assert.equal(resetState.roomTokens, 0);

  await page.goto(`${BASE}/online.html`);
  await page.locator("#identityPin").fill("123456");
  await page.locator("#createName").fill("横屏测试");
  await page.locator("#createSeatCap").selectOption("10");
  await page.locator("#createRoomButton").click();
  await waitForRoom(page);
  const roomCode = page.url().split("/").pop();
  for (let index = 1; index <= 9; index += 1) {
    await joinRoom(roomCode, `横屏玩家${index}`);
  }
  await page.locator("#lobbyStartButton").waitFor({ state: "visible" });
  await page.waitForFunction(
    () => !document.querySelector("#lobbyStartButton").disabled,
    null,
    { timeout: 10000 }
  );
  await page.locator("#lobbyStartButton").click();
  await page.locator("#onlineGameArea").waitFor({ state: "visible" });
  await page.waitForFunction(
    () => document.querySelectorAll("#onlineSeatLayer .seat").length === 9,
    null,
    { timeout: 10000 }
  );
  await page.locator("#lookPanel").waitFor({ state: "visible", timeout: 10000 });
  assert.match(
    await page.locator("#lookTitle").textContent(),
    /要看底牌吗/
  );
  await page.locator("#lookSee").click();
  await assertUprightHandCards(page, "390x844 portrait");

  await page.locator("#onlineMotionToggle").click();
  const liteGame = await page.evaluate(() => ({
    bodyClass: document.body.classList.contains("performance-lite"),
    noMotion: document.body.classList.contains("no-motion"),
    turnAnimation: getComputedStyle(
      document.querySelector("#onlineTurnAlert")
    ).animationName,
    backdrop: getComputedStyle(
      document.querySelector("#mobileToolsBackdrop")
    ).backdropFilter,
    flightCards: document.querySelectorAll(".dealing-flight-card").length
  }));
  assert.equal(liteGame.bodyClass, true);
  assert.equal(liteGame.noMotion, true);
  assert.equal(liteGame.turnAnimation, "none");
  assert.equal(liteGame.backdrop, "none");
  assert.equal(liteGame.flightCards, 0);
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("sanpi-online-preferences"))
          .performanceMode
    ),
    "lite"
  );
  await page.locator("#onlineMotionToggle").click();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("sanpi-online-preferences"))
          .performanceMode
    ),
    "full"
  );

  await assertNoHorizontalScroll(page, "390x844 portrait");
  assert.equal(
    await page.locator("#mobileOrientationButton").isVisible(),
    true
  );
  await page.locator("#mobileOrientationButton").click();
  assert.equal(
    await page.evaluate(() =>
      localStorage.getItem("sanpi-online-orientation")
    ),
    "portrait"
  );
  await page.locator("#mobileOrientationButton").click();
  assert.equal(
    await page.evaluate(() =>
      localStorage.getItem("sanpi-online-orientation")
    ),
    "landscape"
  );
  await page.locator("#orientationPrompt").waitFor({ state: "visible" });
  await page.screenshot({
    path: path.join(SCREENSHOT_ROOT, "orientation-prompt.png"),
    fullPage: false
  });

  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator("#orientationPrompt").waitFor({ state: "hidden" });
  await assertUprightHandCards(page, "844x390 landscape");
  await assertNoHorizontalScroll(page, "844x390 landscape");
  const landscape = await page.evaluate(() => ({
    layout: document.body.dataset.screenLayout,
    seats: document.querySelectorAll("#onlineSeatLayer .seat").length,
    tableHeight: document.querySelector("#onlineTableShell").getBoundingClientRect()
      .height,
    actionVisible: Boolean(
      document.querySelector("#onlineActionDock").getBoundingClientRect().height
    )
  }));
  assert.equal(landscape.layout, "landscape");
  assert.equal(landscape.seats, 9);
  assert.ok(landscape.tableHeight > 250);
  assert.equal(landscape.actionVisible, true);
  await page.screenshot({
    path: path.join(SCREENSHOT_ROOT, "identity-orientation-landscape.png"),
    fullPage: false
  });

  await page.locator("#mobileToolsButton").click();
  await page.locator("#orientationModeSelect").waitFor({ state: "visible" });
  await page.locator("#orientationModeSelect").selectOption("portrait");
  await page.locator("#orientationPrompt").waitFor({ state: "visible" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#orientationPrompt").waitFor({ state: "hidden" });
  await assertNoHorizontalScroll(page, "390x844 restored portrait");
  await page.setViewportSize({ width: 320, height: 700 });
  await assertNoHorizontalScroll(page, "320x700 portrait");
  assert.equal(await page.locator("#onlineHumanHandZone").isVisible(), true);
  await page.setViewportSize({ width: 768, height: 320 });
  await assertNoHorizontalScroll(page, "768x320 landscape");
  await page.locator("#orientationAutoButton").click();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.locator("#orientationPrompt").waitFor({ state: "hidden" });
  assert.equal(
    await page.locator("#mobileOrientationButton").isHidden(),
    true
  );
  await assertNoHorizontalScroll(page, "1366x768 desktop");

  const legacyContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const legacyPage = await legacyContext.newPage();
  await legacyPage.goto(`${BASE}/online.html`);
  await legacyPage.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("sanpi-online-name", "旧昵称");
    localStorage.setItem("sanpi-online-avatar", "preset:owl");
  });
  await legacyPage.reload();
  assert.equal(await legacyPage.locator("#createName").inputValue(), "旧昵称");
  assert.equal(await legacyPage.locator("#createProfileFields").isVisible(), true);
  assert.equal(
    await legacyPage.evaluate(
      () => localStorage.getItem("sanpi-online-identity-v1")
    ),
    null
  );
  await legacyPage.setViewportSize({ width: 320, height: 700 });
  await assertNoHorizontalScroll(legacyPage, "320x700 identity entry");
  await legacyContext.close();

  await assertStaticMobileProfile(
    browser,
    {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
    },
    "iOS Safari"
  );
  await assertStaticMobileProfile(
    browser,
    {
      viewport: { width: 360, height: 780 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      userAgent:
        "Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36 ArkWeb/4.1.6.1 Mobile HuaweiBrowser/14.0"
    },
    "HarmonyOS ArkWeb"
  );

  const revivalRoomCode = page.url().split("/").pop();
  const room = runningApp.rooms.get(revivalRoomCode);
  const host = room.users.get(room.hostId);
  const hostSeat = host.seat;
  room.game.players[hostSeat].eliminated = true;
  room.game.players[hostSeat].stack = 0;
  room.game.phase = "complete";
  room.game.tableOver = null;
  room.game.summary = {
    handNo: room.game.handNo,
    reason: "自动回溯界面测试",
    showdown: false,
    potTotal: 10,
    evaluations: [],
    settlements: [],
    outrightWinner: 0,
    winners: [0],
    awards: [{ playerIndex: 0, playerId: "", name: "测试", amount: 10 }],
    carryPotIn: 0,
    carryPotOut: 0,
    startingStacks: []
  };
  handleCompletedHand(room);
  assert.equal(host.rewindEligible, true);
  const previousHandNo = room.game.handNo;
  await page.evaluate(() =>
    localStorage.setItem("sanpi-online-orientation", "auto")
  );
  await page.reload();
  await waitForRoom(page);
  await page.waitForFunction(
    () => document.querySelector("#lookPanel") && !document.querySelector("#lookPanel").hidden,
    null,
    { timeout: 10000 }
  );
  await waitUntil(
    () =>
      room.game.handNo === previousHandNo + 1 &&
      !host.eliminated &&
      host.revivalsUsed === 1 &&
      host.revivalHandNo === room.game.handNo,
    "browser automatic revival"
  );
  assert.equal(host.revivalsUsed, 1);
  assert.equal(host.stack, room.startingChips - room.ante);
  assert.equal(host.seat, hostSeat);
  assert.equal(host.eliminated, false);
  assert.equal(host.rewindEligible, false);

  assert.deepEqual(errors, []);
  await browser.close();
  runningBrowser = null;
  await runningApp.close();
  runningApp = null;
  console.log(
    JSON.stringify({
      identityPin: "persisted and verified",
      sessionRefresh: "reconnected without PIN",
      identityReset: "room sessions cleared, host token preserved",
      legacyProfileMigration: "name and avatar prefilled",
      lookChoice: "first blind/see prompt shown and selectable",
      autoRevivalUi: "1-turn rewinder restored automatically at next hand",
      staticProfiles: ["iOS Safari", "HarmonyOS ArkWeb"],
      orientations: ["auto", "portrait", "landscape"],
      landscapeSeats: 9,
      errors
    })
  );
}

main().catch(async (error) => {
  console.error(error);
  if (runningBrowser) {
    await runningBrowser.close().catch(() => {});
  }
  if (runningApp) {
    await runningApp.close().catch(() => {});
  }
  process.exitCode = 1;
});
