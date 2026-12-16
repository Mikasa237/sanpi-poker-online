"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..", "outputs");
const onlineHtml = fs.readFileSync(path.join(root, "online.html"), "utf8");
const onlineApp = fs.readFileSync(path.join(root, "online.js"), "utf8");
const onlineCss = fs.readFileSync(path.join(root, "online.css"), "utf8");
const midnightCss = fs.readFileSync(path.join(root, "midnight.css"), "utf8");

test("all online DOM IDs referenced by the controller exist exactly once", () => {
  const htmlIds = Array.from(
    onlineHtml.matchAll(/\bid="([^"]+)"/g),
    (match) => match[1]
  );
  assert.equal(new Set(htmlIds).size, htmlIds.length, "duplicate online ids");
  const idBlock = onlineApp.match(/const ids = \[([\s\S]*?)\];/);
  assert.ok(idBlock, "online id list should exist");
  const appIds = Array.from(idBlock[1].matchAll(/"([^"]+)"/g), (match) => match[1]);
  appIds.forEach((id) => {
    assert.ok(htmlIds.includes(id), `missing online DOM element #${id}`);
  });
});

test("required V13 files and 155 local audio assets are present", () => {
  [
    "styles.css",
    "online.css",
    "midnight.css",
    "engine.js",
    "online.js",
    "server.js",
    "package.json",
    "package-lock.json",
    "README.md",
    "assets/back.svg",
    "assets/club.svg",
    "assets/felt.png",
    "assets/joker-color.svg",
    "assets/joker-mono.svg",
    "assets/wildcard.svg",
    "assets/deal.mp3",
    "assets/shuffle.mp3",
    "assets/flip.mp3",
    "assets/chips.mp3",
    "assets/collect.mp3",
    "assets/fold.mp3",
    "assets/allIn.mp3",
    "assets/raise.mp3",
    "assets/turn.mp3",
    "assets/win.mp3",
    "assets/loss.mp3"
  ].forEach((filename) => {
    const stats = fs.statSync(path.join(root, filename));
    assert.ok(stats.size > 100, `${filename} should not be empty`);
  });
  const voices = fs
    .readdirSync(path.join(root, "assets", "voice"))
    .filter((file) => /^[mf]-[a-z0-9]+\.mp3$/.test(file));
  assert.equal(voices.length, 144);
  for (const filename of [
    "m-p00.mp3",
    "f-p00.mp3",
    "m-p77.mp3",
    "f-p77.mp3",
    "m-hurry.mp3",
    "f-wow.mp3"
  ]) {
    assert.ok(fs.statSync(path.join(root, "assets", "voice", filename)).size > 1000);
  }
});

test("the online client loads only local runtime assets", () => {
  const remoteReferences = Array.from(
    onlineHtml.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g),
    (match) => match[1]
  );
  assert.deepEqual(remoteReferences, []);
  assert.doesNotMatch(onlineApp, /https?:\/\/[^"']+\.mp3/);
  assert.match(onlineApp, /\/assets\/voice\//);
  assert.match(midnightCss, /url\("\/assets\/felt\.png"\)/);
});

test("special card illustrations and V13 table art are referenced", () => {
  assert.match(onlineApp, /assets\/joker-color\.svg/);
  assert.match(onlineApp, /assets\/joker-mono\.svg/);
  assert.match(onlineApp, /assets\/wildcard\.svg/);
  assert.match(onlineApp, /assets\/club\.svg/);
  assert.match(midnightCss, /assets\/back\.svg/);
});

test("V13 blind, effects, voice mixer and auto revival hooks exist", () => {
  assert.match(onlineApp, /look:choose/);
  assert.match(onlineApp, /look:reveal/);
  assert.match(onlineApp, /function renderLook/);
  assert.match(onlineApp, /闷牌/);
  assert.match(onlineApp, /下一手自动复活/);
  assert.match(onlineApp, /function settleClub/);
  assert.match(onlineApp, /function actionBurst/);
  assert.match(onlineApp, /function setupMix/);
  assert.match(onlineApp, /themes = \[/);
  assert.match(onlineHtml, /id="lookPanel"/);
  assert.match(onlineHtml, /id="mixer"/);
  assert.match(onlineHtml, /id="turnReveal"/);
});

test("mobile performance mode and V13 cache-busting links are present", () => {
  assert.match(onlineApp, /HarmonyOS\|OpenHarmony\|ArkWeb/);
  assert.match(onlineApp, /PREFERS_STATIC_BY_DEFAULT/);
  assert.match(onlineApp, /performanceMode/);
  assert.match(onlineApp, /requestAnimationFrame/);
  assert.match(onlineCss, /body\.performance-lite/);
  assert.match(onlineCss, /body\.no-motion/);
  assert.match(onlineCss, /backdrop-filter: none !important/);
  assert.match(onlineHtml, /styles\.css\?v=13/);
  assert.match(onlineHtml, /online\.css\?v=13/);
  assert.match(onlineHtml, /midnight\.css\?v=13/);
  assert.match(onlineHtml, /online\.js\?v=13/);
});

