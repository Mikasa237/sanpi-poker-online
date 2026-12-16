"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { WebSocketServer, WebSocket } = require("ws");
const Engine = require("./engine.js");

const ROOT = __dirname;
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const MAX_ROOM_PEOPLE = 10;
const AUTO_NEXT_MS = 8000;
const ROOM_IDLE_MS = 30 * 60 * 1000;
const LOOK_WINDOW_MS = 8000;
const TOKEN_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const HOST_TOKEN_LIFETIME_SECONDS = 10 * 365 * 24 * 60 * 60;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_AVATAR_BODY_BYTES = 512 * 1024;
const MAX_STORED_AVATAR_BYTES = 192 * 1024;
const TOKEN_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const HOST_ISSUE_SECRET = process.env.HOST_ISSUE_SECRET || "";
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8"
};
const STATIC_COMPRESSION_CACHE = new Map();
const MAX_STATIC_COMPRESSION_CACHE = 32;
const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "same-origin",
  "content-security-policy":
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
};
const QUICK_PHRASES = Object.freeze([
  ["p00", "催促", "你在那儿算命嗦？快点嘛！"],
  ["p01", "催促", "等你出个牌，老子饭都煮熟了！"],
  ["p02", "催促", "磨磨蹭蹭，等到过年嗦？"],
  ["p03", "催促", "搞快点，茶都凉了！"],
  ["p04", "催促", "你娃又断网了嗦？"],
  ["p05", "催促", "想半天，想出朵花没得？"],
  ["p06", "催促", "要不我帮你按嘛？"],
  ["p07", "催促", "兄弟，天都要亮了！"],
  ["p10", "挑衅", "有本事跟到底嘛，莫虚撒！"],
  ["p11", "挑衅", "你那个牌也敢加？胆子有点肥哦！"],
  ["p12", "挑衅", "哪个先跑哪个是耙耳朵！"],
  ["p13", "挑衅", "莫跟我摆龙门阵，来真的！"],
  ["p14", "挑衅", "你敢加，我就敢跟！"],
  ["p15", "挑衅", "整起嘛，怕你个锤子！"],
  ["p16", "挑衅", "喊得凶得很，动手嘛！"],
  ["p17", "挑衅", "来，今天把你安排得明明白白！"],
  ["p20", "嘲讽", "你这个技术，建议去打斗地主！"],
  ["p21", "嘲讽", "哎哟喂，又来给大家发工资了嗦？"],
  ["p22", "嘲讽", "你是来打牌还是来做慈善的？"],
  ["p23", "嘲讽", "你坐到这儿，大家伙都放心了。"],
  ["p24", "嘲讽", "这操作，把我瞌睡都笑醒了！"],
  ["p25", "嘲讽", "谢谢你娃千里送温暖！"],
  ["p26", "嘲讽", "你这个水平，楼下大爷都要笑。"],
  ["p27", "嘲讽", "你这牌打得，脑壳有包嗦？"],
  ["p30", "诈唬", "跟嘛跟嘛，老子等到你跟！"],
  ["p31", "诈唬", "我这牌说出来怕把你吓到。"],
  ["p32", "诈唬", "给你个机会，赶紧跑！"],
  ["p33", "诈唬", "你猜我手头有几张赖子？"],
  ["p34", "诈唬", "今天手气巴适得板！"],
  ["p35", "诈唬", "我都不敢看，怕笑出声。"],
  ["p36", "诈唬", "加这点儿？看不起哪个哦？"],
  ["p37", "诈唬", "这一把，稳当得很！"],
  ["p40", "破防", "妈卖批，又差那么一点点！"],
  ["p41", "破防", "老子今天是撞到鬼了嗦！"],
  ["p42", "破防", "卧槽！你这牌咋个摸出来的？"],
  ["p43", "破防", "你娃跟牌堆有亲戚关系哦？"],
  ["p44", "破防", "啥子情况？这都能输！"],
  ["p45", "破防", "气得老子脑壳痛！"],
  ["p46", "破防", "完了完了，裤儿都输脱了！"],
  ["p47", "破防", "我服了，真的背时！"],
  ["p50", "庆祝", "安逸！今天晚上加个菜！"],
  ["p51", "庆祝", "谢谢各位老板的赞助哈！"],
  ["p52", "庆祝", "巴适得很，继续继续！"],
  ["p53", "庆祝", "承让了哈，兄弟伙！"],
  ["p54", "庆祝", "嘿嘿，闷声发大财！"],
  ["p55", "庆祝", "这才叫技术，学到点嘛！"],
  ["p56", "庆祝", "今晚上火锅我请！"],
  ["p57", "庆祝", "哎呀，不小心又赢了！"],
  ["p60", "回敬", "你莫在那儿给老子扯把子！"],
  ["p61", "回敬", "嘴巴这么厉害，牌咋个嫩个撇哦？"],
  ["p62", "回敬", "你先把你自己管好嘛！"],
  ["p63", "回敬", "莫得意，等到起！"],
  ["p64", "回敬", "你再说一句试哈？"],
  ["p65", "回敬", "爪子嘛，输不起嗦？"],
  ["p66", "回敬", "老子是给你面子，懂不懂？"],
  ["p67", "回敬", "你娃少来这套！"],
  ["p70", "复活", "老子又回来了，你们给我等到！"],
  ["p71", "复活", "刚才那把是热身，现在才开始！"],
  ["p72", "复活", "扶我起来，我还要打！"],
  ["p73", "复活", "又是一条好汉！"],
  ["p74", "复活", "这盘我要把场子找回来！"],
  ["p75", "复活", "莫忙到笑，我又有本钱了！"],
  ["p76", "复活", "我先在旁边看哈热闹。"],
  ["p77", "复活", "再给我一次机会嘛！"],
  ["hurry", "常用", "快点儿吧，我等的花儿都谢了"],
  ["call", "常用", "我跟了"],
  ["think", "常用", "让我想想"],
  ["nice", "常用", "你这牌打得可以啊"],
  ["close", "常用", "就差一点"],
  ["friendly", "常用", "交个朋友，别加啦"],
  ["again", "常用", "再来一局"],
  ["wow", "常用", "这手牌有点东西"]
].map(([id, category, text]) => Object.freeze({ id, category, text })));
const QUICK_PHRASE_MAP = new Map(QUICK_PHRASES.map((phrase) => [phrase.id, phrase]));
const EMOTE_ITEMS = new Set([
  "egg", "tomato", "flower", "slipper", "poop", "brick", "cucumber", "melon",
  "tea", "beer", "champagne", "money", "clap", "clown", "crown", "fish"
]);
const EFFECT_SOUNDS = ["deal", "shuffle", "flip", "chips", "collect", "fold", "allIn", "raise", "turn", "win", "loss"];
const PUBLIC_FILES = new Set([
  "/online.html", "/styles.css", "/online.css", "/midnight.css", "/engine.js", "/online.js",
  "/assets/back.svg", "/assets/club.svg", "/assets/felt.png",
  "/assets/joker-color.svg", "/assets/joker-mono.svg", "/assets/wildcard.svg",
  ...EFFECT_SOUNDS.map((name) => "/assets/" + name + ".mp3"),
  ...QUICK_PHRASES.flatMap((phrase) => [
    "/assets/voice/m-" + phrase.id + ".mp3", "/assets/voice/f-" + phrase.id + ".mp3"
  ])
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function randomCode(length) {
  const bytes = crypto.randomBytes(length);
  let result = "";
  for (let index = 0; index < length; index += 1) {
    result += ROOM_CODE_ALPHABET[bytes[index] % ROOM_CODE_ALPHABET.length];
  }
  return result;
}

function randomId(prefix) {
  return `${prefix}_${crypto.randomBytes(9).toString("base64url")}`;
}

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function signTokenPayload(payload) {
  return crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(payload)
    .digest("base64url");
}

function issueRoomToken(roomCode, userId) {
  const payload = base64url(
    JSON.stringify({
      r: roomCode,
      u: userId,
      e: Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS
    })
  );
  return `${payload}.${signTokenPayload(payload)}`;
}

function verifyRoomToken(token, roomCode) {
  if (typeof token !== "string" || token.length > 1024) {
    return null;
  }
  const [payload, signature] = token.split(".");
  if (!payload || !signature) {
    return null;
  }
  const expected = signTokenPayload(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      parsed.r !== roomCode ||
      typeof parsed.u !== "string" ||
      !Number.isFinite(parsed.e) ||
      parsed.e < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function issueHostToken(ownerId) {
  const payload = base64url(
    JSON.stringify({
      k: "host",
      o: ownerId,
      e: Math.floor(Date.now() / 1000) + HOST_TOKEN_LIFETIME_SECONDS
    })
  );
  return `${payload}.${signTokenPayload(payload)}`;
}

function verifyHostToken(token) {
  if (typeof token !== "string" || token.length > 2048) {
    return null;
  }
  const [payload, signature] = token.split(".");
  if (!payload || !signature) {
    return null;
  }
  const expected = signTokenPayload(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      parsed.k !== "host" ||
      typeof parsed.o !== "string" ||
      !Number.isFinite(parsed.e) ||
      parsed.e < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function verifyHostIssueSecret(value) {
  if (!HOST_ISSUE_SECRET || typeof value !== "string") {
    return false;
  }
  const expected = Buffer.from(HOST_ISSUE_SECRET);
  const supplied = Buffer.from(value);
  return (
    expected.length === supplied.length &&
    crypto.timingSafeEqual(expected, supplied)
  );
}

function normalizeName(value) {
  if (typeof value !== "string") {
    throw new RequestError(400, "请输入昵称。");
  }
  const name = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  const length = Array.from(name).length;
  if (length < 1 || length > 12) {
    throw new RequestError(400, "昵称长度需要为 1–12 个字符。");
  }
  if (/[\u0000-\u001f\u007f<>]/u.test(name)) {
    throw new RequestError(400, "昵称包含不可用字符。");
  }
  return name;
}

function normalizeChatText(value) {
  if (typeof value !== "string") {
    throw new RequestError(400, "请输入聊天内容。");
  }
  const text = value.normalize("NFKC").replace(/\s+/g, " ").trim();
  const length = Array.from(text).length;
  if (length < 1 || length > 60) {
    throw new RequestError(400, "聊天内容需要为 1–60 个字符。");
  }
  if (/[\u0000-\u001f\u007f]/u.test(text)) {
    throw new RequestError(400, "聊天内容包含不可用字符。");
  }
  return text;
}

function decodeAvatar(value) {
  if (typeof value !== "string" || !value) {
    return null;
  }
  if (/^preset:[a-z0-9-]{1,32}$/.test(value)) {
    return { url: value, bytes: null };
  }
  const match = value.match(
    /^data:([^,]*?)(?:;base64),([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    throw new RequestError(400, "头像格式不受支持。");
  }
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > MAX_STORED_AVATAR_BYTES) {
    throw new RequestError(413, "头像文件过大。");
  }
  const validPng =
    bytes.length > 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const validJpeg =
    bytes.length > 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  const validWebp =
    bytes.length > 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP";
  if (!validPng && !validJpeg && !validWebp) {
    throw new RequestError(400, "头像内容不是有效图片。");
  }
  return {
    mimeType: validPng
      ? "image/png"
      : validJpeg
        ? "image/jpeg"
        : "image/webp",
    bytes
  };
}

function seatCapFromValue(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 2 || number > 10) {
    throw new RequestError(400, "房间座位需要设置为 2–10 人。");
  }
  return number;
}

function normalizeStakeSettings(
  anteValue,
  capValue,
  startingChipsValue = 1000
) {
  const ante = Number(anteValue);
  const betCap = Number(capValue);
  const startingChips = Number(startingChipsValue);
  if (
    !Number.isInteger(startingChips) ||
    startingChips < 100 ||
    startingChips > 100000 ||
    startingChips % 100 !== 0
  ) {
    throw new RequestError(
      400,
      "每人本钱需要设置为 100–100000，且为 100 的倍数。"
    );
  }
  if (!Number.isInteger(ante) || ante < 5 || ante > 100 || ante % 5 !== 0) {
    throw new RequestError(400, "底注需要设置为 5–100，且为 5 的倍数。");
  }
  if (
    !Number.isInteger(betCap) ||
    betCap < 0 ||
    betCap > startingChips ||
    betCap % 10 !== 0 ||
    (betCap > 0 && betCap < ante)
  ) {
    throw new RequestError(
      400,
      `单注上限需要为 0–${startingChips}，且为 10 的倍数；0 表示无上限。`
    );
  }
  return { ante, betCap, startingChips };
}

function ensureUniqueName(room, name, exceptUserId) {
  const lowered = name.toLocaleLowerCase("zh-CN");
  for (const participant of room.users.values()) {
    if (
      participant.id !== exceptUserId &&
      participant.name.toLocaleLowerCase("zh-CN") === lowered
    ) {
      throw new RequestError(409, "这个昵称已经有人使用，请换一个。");
    }
  }
}

function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new RequestError(413, "请求内容过大。"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new RequestError(400, "请求格式不正确。"));
      }
    });
    request.on("error", reject);
  });
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body)
  });
  response.end(body);
}

function shareOrigin(request) {
  const forwardedProto = request.headers["x-forwarded-proto"];
  const protocol = forwardedProto ? String(forwardedProto).split(",")[0] : "http";
  return `${protocol}://${request.headers.host || "localhost"}`;
}

function createUserId() {
  return randomId("u");
}

function createParticipant(room, name, joinedAt, avatarUrl) {
  return {
    id: createUserId(),
    name,
    avatarUrl: avatarUrl || "preset:jester",
    joinedAt: joinedAt ?? Date.now(),
    seat: null,
    connected: false,
    socket: null,
    pendingRemoval: false,
    pendingSeatRelease: false,
    blockedFromSeat: false,
    leaving: false,
    chatMuted: false,
    lastChatAt: 0,
    chatTimes: [],
    lastEmoteAt: 0,
    rewindEligible: false,
    rewindStage: 0,
    revivalsUsed: 0,
    revivalHandNo: null
  };
}

function findOpenSeat(room) {
  return room.seats.findIndex((userId) => !userId);
}

function seatParticipant(room, participant) {
  if (participant.seat !== null) {
    return true;
  }
  const index = findOpenSeat(room);
  if (index < 0) {
    return false;
  }
  room.seats[index] = participant.id;
  participant.seat = index;
  return true;
}

function seatWaitingParticipants(room) {
  const waiting = Array.from(room.users.values())
    .filter(
      (participant) =>
        participant.seat === null &&
        !participant.leaving &&
        !participant.pendingRemoval &&
        !participant.pendingSeatRelease &&
        !participant.blockedFromSeat &&
        !participant.eliminated
    )
    .sort((left, right) => left.joinedAt - right.joinedAt);
  for (const participant of waiting) {
    if (!seatParticipant(room, participant)) {
      break;
    }
  }
}

function releasePendingSeats(room) {
  for (const participant of Array.from(room.users.values())) {
    const gamePlayer =
      room.game && participant.seat !== null
        ? room.game.players[participant.seat]
        : null;
    const eliminated =
      gamePlayer &&
      gamePlayer.id === participant.id &&
      gamePlayer.eliminated;
    const preservedRewind = eliminated && participant.rewindEligible;
    if ((participant.pendingRemoval || eliminated) && !preservedRewind) {
      if (participant.seat !== null) {
        room.seats[participant.seat] = null;
        participant.seat = null;
      }
      participant.pendingRemoval = false;
      participant.pendingSeatRelease = false;
    }
    if (participant.leaving) {
      room.users.delete(participant.id);
      if (room.hostId === participant.id) {
        transferHost(room, participant.id);
      }
    }
  }
}

function chooseNextHost(room, excludingUserId) {
  const seatedConnected = Array.from(room.users.values())
    .filter(
      (participant) =>
        participant.id !== excludingUserId &&
        participant.connected &&
        participant.seat !== null
    )
    .sort((left, right) => left.joinedAt - right.joinedAt);
  if (seatedConnected.length) {
    return seatedConnected[0].id;
  }
  const connected = Array.from(room.users.values())
    .filter(
      (participant) =>
        participant.id !== excludingUserId && participant.connected
    )
    .sort((left, right) => left.joinedAt - right.joinedAt);
  return connected[0]?.id ?? null;
}

function transferHost(room, excludingUserId) {
  room.hostId = chooseNextHost(room, excludingUserId);
}

function roomSeatDescriptors(room) {
  return room.seats.map((userId) => {
    if (!userId) {
      return null;
    }
    const participant = room.users.get(userId);
    if (!participant || participant.pendingRemoval || participant.leaving) {
      return null;
    }
    if (participant.eliminated && participant.rewindEligible) {
      return null;
    }
    return {
      id: participant.id,
      name: participant.name,
      stack: participant.stack
    };
  });
}

function seatedCount(room) {
  return room.seats.filter(Boolean).length;
}

function activeGameCount(room) {
  if (!room.game) {
    return seatedCount(room);
  }
  return room.game.players.filter((player) => !player.eliminated).length;
}

function cancelAutoNext(room) {
  if (room.autoTimer) {
    clearTimeout(room.autoTimer);
    room.autoTimer = null;
  }
  room.nextHandAt = null;
}

function cancelPresentation(room) {
  if (room.presentationTimer) {
    clearTimeout(room.presentationTimer);
    room.presentationTimer = null;
  }
  room.presentation = null;
}

function presentationEvent(room) {
  if (!room.presentation) {
    return null;
  }
  return {
    type: "room:presentation",
    presentation: {
      kind: room.presentation.kind,
      stage: room.presentation.stage,
      sequence: room.presentation.sequence,
      last: room.presentation.last || null
    }
  };
}

function clearLook(room) {
  if (room.lookTimer) {
    clearTimeout(room.lookTimer);
    room.lookTimer = null;
  }
  room.look = null;
}

function lookCanBlind(room) {
  return room.betCap === 0 || room.betCap >= room.ante * 2;
}

function seatedAutoRevivalCandidates(room) {
  return Array.from(room.users.values()).filter(
    (participant) =>
      participant.seat !== null &&
      participant.rewindEligible &&
      !participant.leaving &&
      !participant.pendingRemoval
  );
}

function activeSeatedParticipants(room) {
  return Array.from(room.users.values()).filter(
    (participant) =>
      participant.seat !== null &&
      !participant.eliminated &&
      !participant.leaving &&
      !participant.pendingRemoval
  );
}

function finishTableWithoutRevival(room) {
  const remaining = activeSeatedParticipants(room);
  room.game.tableOver = remaining.length === 1
    ? {
        status: "won",
        winnerId: remaining[0].id,
        winnerName: remaining[0].name,
        reason: remaining[0].name + " 成为最后的赢家"
      }
    : { status: "ended", reason: "所有玩家都已耗尽筹码" };
  if (room.game.summary) {
    room.game.summary.tableOver = Engine.clone(room.game.tableOver);
  }
  room.status = "matchOver";
  room.waitingReturn = false;
  cancelAutoNext(room);
  appendSystemChat(room, room.game.tableOver.reason);
}

function makeLookView(room, viewerId) {
  const look = room.look;
  if (!look) {
    return null;
  }
  const viewer = room.users.get(viewerId);
  const seat = viewer?.seat;
  const eligible = seat !== null && seat !== undefined && look.eligibleSeats.has(seat);
  const decisions = {};
  for (const [seatIndex, choice] of look.decisions.entries()) {
    decisions[String(seatIndex)] = choice;
  }
  const rawChoice = eligible ? look.decisions.get(seat) : null;
  return {
    canBlind: Boolean(look.canBlind),
    phase: look.phase,
    choices: decisions,
    eligible,
    choice: rawChoice && rawChoice !== "pending" ? rawChoice : null
  };
}

function startLookPhase(room, broadcast, phase) {
  clearLook(room);
  if (!room.game || room.game.phase !== phase) {
    return false;
  }
  const active = room.game.players.filter(
    (player) => !player.eliminated && !player.folded && !player.allIn && player.stack > 0
  );
  if (!active.length) {
    return false;
  }
  const eligibleSeats =
    phase === "bet1"
      ? active.map((player) => player.seat)
      : active.filter((player) => player.blind).map((player) => player.seat);
  if (!eligibleSeats.length) {
    return false;
  }
  const decisions = new Map();
  active.forEach((player) => {
    decisions.set(
      player.seat,
      phase === "bet2" && !player.blind ? "see" : "pending"
    );
  });
  room.look = {
    handNo: room.game.handNo,
    phase,
    decisions,
    eligibleSeats: new Set(eligibleSeats),
    canBlind: lookCanBlind(room)
  };
  room.status = "choosing";
  cancelAutoNext(room);
  broadcast(room);
  room.lookTimer = setTimeout(() => {
    if (!room.look) {
      return;
    }
    room.lookTimer = null;
    completeLookPhase(room);
    broadcast(room);
  }, room.lookWindowMs || LOOK_WINDOW_MS);
  room.lookTimer.unref?.();
  return true;
}

function completeLookPhase(room) {
  const look = room.look;
  if (!look) {
    return false;
  }
  for (const [seat, decision] of look.decisions.entries()) {
    const player = room.game?.players?.[seat];
    if (!player) {
      continue;
    }
    if (decision === "blind") {
      player.blind = true;
    } else {
      player.blind = false;
      player.blindCredit = 0;
    }
  }
  clearLook(room);
  room.status = "playing";
  return true;
}

function requestNextHand(room, broadcast) {
  if (!room.game || room.game.phase !== "complete" || room.game.tableOver) {
    throw new RequestError(409, "当前不能开始下一手。");
  }
  if (room.look) {
    return;
  }
  const candidates = seatedAutoRevivalCandidates(room);
  if (candidates.some((participant) => !participant.connected)) {
    cancelAutoNext(room);
    room.waitingReturn = true;
    broadcast(room);
    return;
  }
  room.waitingReturn = false;
  beginNextHand(room, broadcast);
}

function startInitialPresentation(room, broadcast) {
  cancelPresentation(room);
  clearLook(room);
  const order = room.game.dealOrder.filter(
    (index) => !room.game.players[index].eliminated
  );
  room.presentation = {
    kind: "initial",
    stage: "hole",
    sequence: 0,
    index: -1,
    order,
    revealedHoles: [],
    revealedUps: [],
    revealedDraws: [],
    last: null
  };
  room.status = "dealing";
  broadcast(room, presentationEvent(room));
  const stepMs = room.dealTimings?.stepMs || 220;
  const roundGapMs = room.dealTimings?.roundGapMs || 350;
  const openingPauseMs = room.dealTimings?.openingPauseMs || 450;

  const revealHole = () => {
    const presentation = room.presentation;
    if (!presentation) {
      return;
    }
    presentation.index += 1;
    if (presentation.index < presentation.order.length) {
      const seat = presentation.order[presentation.index];
      presentation.revealedHoles.push(seat);
      presentation.sequence += 1;
      presentation.last = { seat, slot: "hole", sequence: presentation.sequence };
      broadcast(room, presentationEvent(room));
      room.presentationTimer = setTimeout(revealHole, stepMs);
      return;
    }
    presentation.stage = "up";
    presentation.index = -1;
    room.presentationTimer = setTimeout(revealUp, roundGapMs);
  };

  const revealUp = () => {
    const presentation = room.presentation;
    if (!presentation) {
      return;
    }
    presentation.index += 1;
    if (presentation.index < presentation.order.length) {
      const seat = presentation.order[presentation.index];
      presentation.revealedUps.push(seat);
      presentation.sequence += 1;
      presentation.last = { seat, slot: "up", sequence: presentation.sequence };
      broadcast(room, presentationEvent(room));
      room.presentationTimer = setTimeout(revealUp, stepMs);
      return;
    }
    presentation.stage = "opening";
    broadcast(room, presentationEvent(room));
    room.presentationTimer = setTimeout(() => {
      if (!room.presentation) {
        return;
      }
      cancelPresentation(room);
      if (room.game.phase === "complete") {
        handleCompletedHand(room);
        scheduleAutoNext(room, broadcast);
        broadcast(room);
      } else if (!startLookPhase(room, broadcast, "bet1")) {
        room.status = "playing";
        broadcast(room);
      }
    }, openingPauseMs);
  };

  room.presentationTimer = setTimeout(revealHole, roundGapMs);
}

function startDrawPresentation(room, broadcast) {
  cancelPresentation(room);
  const alive = room.game.players.filter(
    (player) => !player.eliminated && !player.folded
  );
  const startIndex = alive.some(
    (player) => player.seat === room.game.openerIndex
  )
    ? room.game.openerIndex
    : alive[0]?.seat;
  const baseOrder = alive.map((player) => player.seat);
  const offset = baseOrder.indexOf(startIndex);
  const order =
    offset >= 0
      ? baseOrder.slice(offset).concat(baseOrder.slice(0, offset))
      : baseOrder;
  room.presentation = {
    kind: "draw",
    stage: room.game.midHandReshuffle ? "reshuffle" : "discard",
    sequence: 0,
    index: -1,
    order,
    revealedHoles: [],
    revealedUps: [],
    revealedDraws: [],
    last: null
  };
  room.status = "dealing";
  const discardMs = room.dealTimings?.discardMs || 450;
  const drawStepMs = room.dealTimings?.drawStepMs || 250;
  const drawFinishMs = room.dealTimings?.drawFinishMs || 500;
  broadcast(room, presentationEvent(room));

  const beginDraw = () => {
    if (!room.presentation) {
      return;
    }
    room.presentation.stage = "draw";
    room.presentation.index = -1;
    broadcast(room);
    revealDraw();
  };

  const revealDraw = () => {
    const presentation = room.presentation;
    if (!presentation) {
      return;
    }
    presentation.index += 1;
    if (presentation.index < presentation.order.length) {
      const seat = presentation.order[presentation.index];
      presentation.revealedDraws.push(seat);
      presentation.sequence += 1;
      presentation.last = {
        seat,
        slot: "draw",
        sequence: presentation.sequence
      };
      broadcast(room, presentationEvent(room));
      room.presentationTimer = setTimeout(revealDraw, drawStepMs);
      return;
    }
    presentation.stage = "opening2";
    broadcast(room, presentationEvent(room));
    room.presentationTimer = setTimeout(() => {
      if (!room.presentation) {
        return;
      }
      cancelPresentation(room);
      if (room.game.phase === "complete") {
        handleCompletedHand(room);
        scheduleAutoNext(room, broadcast);
        broadcast(room);
      } else if (!startLookPhase(room, broadcast, "bet2")) {
        room.status = "playing";
        broadcast(room);
      }
    }, drawFinishMs);
  };

  room.presentationTimer = setTimeout(
    beginDraw,
    room.game.midHandReshuffle ? 900 : discardMs
  );
}

function scheduleAutoNext(room, broadcast) {
  cancelAutoNext(room);
  if (
    room.status !== "playing" ||
    !room.game ||
    room.game.phase !== "complete" ||
    room.game.tableOver ||
    room.paused
  ) {
    return;
  }
  const candidates = seatedAutoRevivalCandidates(room);
  const activeCount =
    room.game.players.filter((player) => !player.eliminated).length + candidates.length;
  if (activeCount < 2) {
    return;
  }
  if (candidates.some((participant) => !participant.connected)) {
    room.waitingReturn = true;
    return;
  }
  room.waitingReturn = false;
  room.nextHandAt = Date.now() + (room.autoNextMs || AUTO_NEXT_MS);
  room.autoTimer = setTimeout(() => {
    room.autoTimer = null;
    room.nextHandAt = null;
    try {
      requestNextHand(room, broadcast);
    } catch (error) {
      room.paused = true;
      broadcast(room, { type: "error", message: error.message });
    }
  }, room.autoNextMs || AUTO_NEXT_MS);
  room.autoTimer.unref?.();
}

function beginNextHand(room, broadcast) {
  if (!room.game || room.game.phase !== "complete" || room.game.tableOver) {
    throw new RequestError(409, "当前不能开始下一手。");
  }
  releasePendingSeats(room);
  seatWaitingParticipants(room);
  const candidates = seatedAutoRevivalCandidates(room);
  if (candidates.some((participant) => !participant.connected)) {
    cancelAutoNext(room);
    room.waitingReturn = true;
    broadcast(room);
    return;
  }
  const revived = [];
  for (const participant of candidates) {
    participant.revivalsUsed = (participant.revivalsUsed || 0) + 1;
    participant.rewindStage = participant.revivalsUsed;
    participant.rewindEligible = false;
    participant.eliminated = false;
    participant.pendingSeatRelease = false;
    participant.blockedFromSeat = false;
    participant.stack = room.startingChips;
    participant.revivalHandNo = null;
    const gamePlayer = room.game.players[participant.seat];
    if (gamePlayer) {
      gamePlayer.stack = room.startingChips;
      gamePlayer.eliminated = false;
      gamePlayer.allIn = false;
    }
    revived.push(participant);
  }
  room.waitingReturn = false;
  const seats = roomSeatDescriptors(room);
  Engine.syncOnlineSeats(room.game, seats);
  const active = room.game.players.filter((player) => !player.eliminated).length;
  if (active < 2) {
    room.paused = true;
    throw new RequestError(409, "至少需要两名有筹码的在座玩家。");
  }
  Engine.startNextHand(room.game);
  for (const participant of revived) {
    const gamePlayer = room.game.players[participant.seat];
    if (gamePlayer) {
      participant.stack = gamePlayer.stack;
    }
    participant.revivalHandNo = room.game.handNo;
    appendSystemChat(
      room,
      participant.name +
        " 以 " +
        participant.revivalsUsed +
        " 转回溯者身份自动复活，并获得 " +
        room.startingChips +
        " 筹码。"
    );
  }
  room.paused = false;
  cancelAutoNext(room);
  startInitialPresentation(room, broadcast);
}

function startNewMatch(room, broadcast) {
  releasePendingSeats(room);
  for (const participant of room.users.values()) {
    participant.eliminated = false;
    participant.blockedFromSeat = false;
    participant.pendingSeatRelease = false;
    participant.rewindEligible = false;
    participant.rewindStage = 0;
    participant.revivalsUsed = 0;
    participant.revivalHandNo = null;
    participant.stack = room.startingChips;
  }
  seatWaitingParticipants(room);
  const onlinePlayers = roomSeatDescriptors(room);
  if (onlinePlayers.filter(Boolean).length < 2) {
    throw new RequestError(409, "至少需要两名玩家入座才能开局。");
  }
  room.game = Engine.createGame({
    mode: "online",
    playerCount: room.seatCap,
    onlinePlayers,
    startingChips: room.startingChips,
    ante: room.ante,
    minBet: room.ante,
    betCap: room.betCap
  });
  Engine.startNextHand(room.game);
  room.paused = false;
  room.waitingReturn = false;
  room.matchStartedAt = Date.now();
  clearLook(room);
  cancelAutoNext(room);
  startInitialPresentation(room, broadcast);
}

function handleCompletedHand(room) {
  if (!room.game || room.game.phase !== "complete") {
    return;
  }
  for (const participant of room.users.values()) {
    if (participant.seat === null) {
      continue;
    }
    const gamePlayer = room.game.players[participant.seat];
    if (!gamePlayer || gamePlayer.id !== participant.id) {
      continue;
    }
    if (gamePlayer.eliminated) {
      participant.eliminated = true;
      participant.stack = 0;
      if (!participant.rewindEligible) {
        participant.rewindEligible = true;
        participant.rewindStage = participant.revivalsUsed + 1;
        appendSystemChat(
          room,
          participant.name +
            " 筹码耗尽，下一手将自动以 " +
            participant.rewindStage +
            " 转回溯者身份复活。"
        );
      }
      participant.pendingSeatRelease = false;
      participant.blockedFromSeat = false;
    } else {
      participant.stack = gamePlayer.stack;
      participant.eliminated = false;
    }
    if (participant.pendingRemoval || participant.leaving) {
      participant.pendingSeatRelease = true;
      participant.rewindEligible = false;
    }
  }
  const candidates = seatedAutoRevivalCandidates(room);
  if (candidates.length) {
    room.game.tableOver = null;
    if (room.game.summary) {
      room.game.summary.tableOver = null;
    }
    room.status = "playing";
    room.waitingReturn = candidates.some((participant) => !participant.connected);
  } else if (room.game.tableOver) {
    room.status = "matchOver";
    room.waitingReturn = false;
    cancelAutoNext(room);
  } else {
    room.status = "playing";
    room.waitingReturn = false;
  }
}

function makePublicGame(room, viewerId) {
  if (!room.game) {
    return null;
  }
  const game = Engine.clone(room.game);
  game.deckCount = game.deck.length;
  game.deck = [];
  game.hasDiscard = Boolean(game.discardCard);
  game.discardCard = null;
  delete game.seed;
  delete game.rngState;
  delete game.aiRngState;
  const viewerIndex = game.players.findIndex((player) => player.id === viewerId);
  const actualPhase = game.phase;
  let equity = null;
  if (
    viewerIndex >= 0 &&
    !game.players[viewerIndex].eliminated &&
    !game.players[viewerIndex].folded &&
    !game.players[viewerIndex].blind &&
    ["bet1", "bet2"].includes(actualPhase) &&
    !room.presentation &&
    !room.look
  ) {
    const signature = [
      game.handNo,
      game.phase,
      ...game.players
        .filter((player) => !player.eliminated && !player.folded)
        .map((player) =>
          [player.seat, player.upCard?.id || "", player.drawCard?.id || ""].join(":")
        )
    ].join("|");
    if (!room.equityCache || room.equityCache.signature !== signature) {
      room.equityCache = { signature, byViewer: new Map() };
    }
    if (!room.equityCache.byViewer.has(viewerId)) {
      room.equityCache.byViewer.set(
        viewerId,
        Engine.estimateEquityByPlayer(game, viewerIndex, 400)
      );
    }
    equity = room.equityCache.byViewer.get(viewerId);
  }

  let initialDealMasked = false;
  if (room.presentation) {
    const presentation = room.presentation;
    game.presentation = {
      kind: presentation.kind,
      stage: presentation.stage,
      sequence: presentation.sequence,
      last: presentation.last
    };
    game.phase = presentation.kind === "initial" ? "dealing" : "drawing";
    game.actorIndex = null;
    game.summary = null;
    game.tableOver = null;
    game.openingIndex = null;
    game.openerIndex = null;
    if (presentation.kind === "draw" && presentation.stage !== "opening2") {
      game.secondOpenerIndex = null;
      game.secondOpeningFallback = false;
    }
    game.logs = game.logs.filter(
      (entry) =>
        entry.hand !== game.handNo ||
        (entry.type === "phase" && presentation.stage !== "opening")
    );
    game.players.forEach((player) => {
      const seat = player.seat;
      if (presentation.kind === "initial") {
        initialDealMasked = true;
        const dealtHole = Boolean(room.game.players[seat]?.holeCard);
        if (presentation.revealedHoles.includes(seat)) {
          player.hasHiddenHole = dealtHole;
          player.holeCard = null;
        } else {
          player.hasHiddenHole = false;
          player.holeCard = null;
        }
        if (!presentation.revealedUps.includes(seat)) {
          player.upCard = null;
        }
        player.drawCard = null;
      } else if (!presentation.revealedDraws.includes(seat)) {
        player.drawCard = null;
      }
    });
  }

  if (!initialDealMasked) {
    game.players.forEach((player) => {
      const isSelf = player.id === viewerId;
      const revealed =
        !room.presentation && actualPhase === "complete" && player.revealed;
      if (!isSelf && !revealed) {
        player.hasHiddenHole = Boolean(player.holeCard);
        player.holeCard = null;
      } else if (isSelf) {
        const hideForFirstLook = Boolean(room.look && room.look.phase === "bet1");
        const hideAsBlind = Boolean(player.blind && !revealed);
        if (hideForFirstLook || hideAsBlind) {
          player.hasHiddenHole = Boolean(player.holeCard);
          player.holeCard = null;
        } else {
          player.hasHiddenHole = false;
        }
      }
    });
  }

  if (room.look) {
    game.look = makeLookView(room, viewerId);
    game.phase = "choosing";
    game.actorIndex = null;
    game.summary = null;
    game.tableOver = null;
    game.presentation = null;
    equity = null;
  } else {
    game.look = null;
  }
  game.equity = equity;
  return game;
}

function appendSystemChat(room, text) {
  const message = {
    id: `chat_${++room.chatSequence}`,
    kind: "system",
    text,
    userId: null,
    name: "系统",
    avatarUrl: "preset:jester",
    createdAt: Date.now()
  };
  room.chatMessages.push(message);
  if (room.chatMessages.length > 50) {
    room.chatMessages.splice(0, room.chatMessages.length - 50);
  }
  return message;
}

function makeRoomView(room, participant) {
  const users = Array.from(room.users.values())
    .sort((left, right) => left.joinedAt - right.joinedAt)
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      avatarUrl: entry.avatarUrl || "preset:jester",
      seat: entry.seat,
      connected: entry.connected,
      isHost: entry.id === room.hostId,
      isSelf: entry.id === participant.id,
      eliminated: Boolean(entry.eliminated),
      rewindEligible: Boolean(entry.rewindEligible),
      rewindStage: entry.rewindStage || 0,
      revivalsUsed: entry.revivalsUsed || 0,
      revivalHandNo: entry.revivalHandNo ?? null,
      pendingSeatRelease: Boolean(entry.pendingSeatRelease),
      chatMuted: Boolean(entry.chatMuted)
    }));
  return {
    type: "room:state",
    room: {
      code: room.code,
      seatCap: room.seatCap,
      ante: room.ante,
      betCap: room.betCap,
      startingChips: room.startingChips,
      status: room.status,
      hostId: room.hostId,
      paused: room.paused,
      nextHandAt: room.nextHandAt,
      autoNextMs: room.autoNextMs || AUTO_NEXT_MS,
      waitingReturn: Boolean(room.waitingReturn),
      users,
      seats: room.seats.map((userId) => {
        if (!userId) {
          return null;
        }
        const entry = room.users.get(userId);
        return entry
          ? {
              userId: entry.id,
              name: entry.name,
              avatarUrl: entry.avatarUrl || "preset:jester",
              connected: entry.connected,
              eliminated: Boolean(entry.eliminated),
              rewindEligible: Boolean(entry.rewindEligible),
              rewindStage: entry.rewindStage || 0,
              revivalsUsed: entry.revivalsUsed || 0,
              revivalHandNo: entry.revivalHandNo ?? null,
              stack: Number.isFinite(entry.stack) ? entry.stack : null
            }
          : null;
      }),
      spectators: users.filter((entry) => entry.seat === null),
      rewinders: users.filter((entry) => entry.rewindEligible),
      self: users.find((entry) => entry.id === participant.id),
      chat: {
        enabled: room.chatEnabled,
        messages: room.chatMessages.slice(),
        quickPhrases: QUICK_PHRASES.map((phrase) => ({
          id: phrase.id,
          text: phrase.text,
          category: phrase.category
        })),
        emoteItems: Array.from(EMOTE_ITEMS),
        muted: Boolean(participant.chatMuted)
      },
      game: makePublicGame(room, participant.id)
    }
  };
}

function sendSocket(socket, payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function createGameServer(options = {}) {
  const rooms = new Map();
  const avatars = new Map();
  const requestBuckets = new Map();
  const defaultAutoNextMs = Number(options.autoNextMs) || AUTO_NEXT_MS;
  const defaultLookWindowMs = Number(options.lookWindowMs) || LOOK_WINDOW_MS;
  const defaultDealTimings = Object.assign(
    {
      stepMs: 220,
      roundGapMs: 350,
      openingPauseMs: 450,
      discardMs: 450,
      drawStepMs: 250,
      drawFinishMs: 500
    },
    options.dealTimings || {}
  );
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_BODY_BYTES
  });
  const httpServer = http.createServer(handleHttp);

  function allowRequest(request, bucketName, limit, windowMs) {
    const address =
      request.socket.remoteAddress ||
      request.headers["x-forwarded-for"] ||
      "unknown";
    const key = `${bucketName}:${address}`;
    const now = Date.now();
    const bucket = requestBuckets.get(key) || { start: now, count: 0 };
    if (now - bucket.start > windowMs) {
      bucket.start = now;
      bucket.count = 0;
    }
    bucket.count += 1;
    requestBuckets.set(key, bucket);
    return bucket.count <= limit;
  }

  function touchRoom(room) {
    room.lastActiveAt = Date.now();
  }

  function deleteRoom(room) {
    cancelAutoNext(room);
    clearLook(room);
    if (room.presentationTimer) {
      clearTimeout(room.presentationTimer);
      room.presentationTimer = null;
    }
    for (const avatarId of room.avatarIds || []) {
      avatars.delete(avatarId);
    }
    rooms.delete(room.code);
  }

  function storeAvatar(room, input) {
    const decoded = decodeAvatar(input);
    if (!decoded) {
      return "preset:jester";
    }
    if (!decoded.bytes) {
      return decoded.url;
    }
    const avatarId = randomId("avatar");
    avatars.set(avatarId, {
      bytes: decoded.bytes,
      mimeType: decoded.mimeType,
      roomCode: room.code
    });
    room.avatarIds.add(avatarId);
    return `/api/avatars/${avatarId}`;
  }

  function broadcast(room, directMessage) {
    touchRoom(room);
    for (const participant of room.users.values()) {
      if (participant.connected && participant.socket) {
        sendSocket(participant.socket, makeRoomView(room, participant));
      }
    }
    if (directMessage) {
      for (const participant of room.users.values()) {
        if (participant.connected && participant.socket) {
          sendSocket(participant.socket, directMessage);
        }
      }
    }
  }

  function broadcastEvent(room, payload) {
    for (const participant of room.users.values()) {
      if (participant.connected && participant.socket) {
        sendSocket(participant.socket, payload);
      }
    }
  }

  function appendChat(room, message) {
    room.chatMessages.push(message);
    if (room.chatMessages.length > 50) {
      room.chatMessages.splice(0, room.chatMessages.length - 50);
    }
    return message;
  }

  function nextChatId(room) {
    room.chatSequence = (room.chatSequence || 0) + 1;
    return `chat_${room.chatSequence}`;
  }

  function checkChatRate(participant) {
    const now = Date.now();
    if (now - participant.lastChatAt < 1500) {
      throw new RequestError(429, "发送太快，请稍等一下。");
    }
    participant.chatTimes = participant.chatTimes.filter(
      (timestamp) => now - timestamp < 60_000
    );
    if (participant.chatTimes.length >= 10) {
      throw new RequestError(429, "一分钟内发送的消息太多了。");
    }
    participant.lastChatAt = now;
    participant.chatTimes.push(now);
  }

  function normalizeChatTarget(room, participant, message) {
    const targetId = String(message.targetId || "");
    const replyTo = String(message.replyTo || "");
    if (targetId) {
      const target = room.users.get(targetId);
      if (!target || target.id === participant.id) {
        throw new RequestError(400, "请选择其他玩家作为互动目标。");
      }
    }
    return {
      ...(targetId ? { targetId } : {}),
      ...(replyTo ? { replyTo } : {})
    };
  }

  function handleChatMessage(room, participant, message) {
    if (!room.chatEnabled) {
      throw new RequestError(403, "房主已经关闭聊天。");
    }
    if (participant.chatMuted) {
      throw new RequestError(403, "你已被房主禁言。");
    }
    checkChatRate(participant);
    let kind = "text";
    let text;
    let phraseId = null;
    let voice = null;
    if (message.kind === "quick") {
      const phrase = QUICK_PHRASE_MAP.get(String(message.phraseId || ""));
      if (!phrase) {
        throw new RequestError(400, "快捷语不存在。");
      }
      kind = "quick";
      text = phrase.text;
      phraseId = phrase.id;
      voice = message.voice === "f" ? "f" : "m";
    } else {
      text = normalizeChatText(message.text);
    }
    const direction = normalizeChatTarget(room, participant, message);
    const chatMessage = appendChat(room, {
      id: nextChatId(room),
      kind,
      text,
      ...(phraseId ? { phraseId, voice } : {}),
      ...direction,
      userId: participant.id,
      name: participant.name,
      avatarUrl: participant.avatarUrl,
      createdAt: Date.now()
    });
    broadcastEvent(room, { type: "room:chat", message: chatMessage });
  }

  function handleEmote(room, participant, message) {
    if (!room.chatEnabled) {
      throw new RequestError(403, "房主已经关闭互动。");
    }
    if (participant.chatMuted) {
      throw new RequestError(403, "你已被房主禁言。");
    }
    const target = room.users.get(message.targetId);
    if (!target || target.id === participant.id) {
      throw new RequestError(400, "请选择其他玩家作为投掷目标。");
    }
    if (!EMOTE_ITEMS.has(message.item)) {
      throw new RequestError(400, "未知投掷道具。");
    }
    const now = Date.now();
    if (now - participant.lastEmoteAt < 3000) {
      throw new RequestError(429, "投掷太快，请稍等一下。");
    }
    participant.lastEmoteAt = now;
    const replyTo = String(message.replyTo || "");
    const chatMessage = appendChat(room, {
      id: nextChatId(room),
      kind: "emote",
      item: message.item,
      targetId: target.id,
      ...(replyTo ? { replyTo } : {}),
      text: "",
      userId: participant.id,
      name: participant.name,
      avatarUrl: participant.avatarUrl,
      createdAt: now
    });
    broadcastEvent(room, {
      type: "room:emote",
      message: chatMessage
    });
  }

  function getRoom(code) {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room) {
      throw new RequestError(404, "房间不存在或已经关闭。");
    }
    return room;
  }

  function participantForToken(room, token) {
    const payload = verifyRoomToken(token, room.code);
    if (!payload) {
      return null;
    }
    return room.users.get(payload.u) || null;
  }

  function participantForAnyToken(token) {
    for (const room of rooms.values()) {
      const participant = participantForToken(room, token);
      if (participant) {
        return { room, participant };
      }
    }
    return null;
  }

  function renameParticipant(room, participant, value) {
    const name = normalizeName(value);
    ensureUniqueName(room, name, participant.id);
    const oldName = participant.name;
    participant.name = name;
    if (room.game && participant.seat !== null) {
      const player = room.game.players[participant.seat];
      if (player) {
        player.name = name;
      }
      room.game.logs.forEach((log) => {
        log.text = log.text.split(oldName).join(name);
      });
      if (room.game.summary) {
        room.game.summary.reason = room.game.summary.reason
          .split(oldName)
          .join(name);
        room.game.summary.awards.forEach((award) => {
          if (award.playerIndex === participant.seat) {
            award.name = name;
          }
        });
        room.game.summary.evaluations.forEach((evaluation) => {
          if (evaluation.playerIndex === participant.seat) {
            evaluation.name = name;
          }
        });
      }
      if (room.game.tableOver) {
        room.game.tableOver.reason = room.game.tableOver.reason
          .split(oldName)
          .join(name);
        if (room.game.tableOver.winnerId === participant.id) {
          room.game.tableOver.winnerName = name;
        }
      }
    }
  }

  function markSeatRelease(room, participant) {
    participant.pendingRemoval = true;
    participant.pendingSeatRelease = true;
    participant.blockedFromSeat = true;
    if (
      room.game &&
      ["bet1", "bet2"].includes(room.game.phase) &&
      participant.seat !== null &&
      room.game.actorIndex === participant.seat
    ) {
      const phaseBefore = room.game.phase;
      Engine.performAction(room.game, { type: "fold" });
      const drawStarted =
        phaseBefore === "bet1" &&
        room.game.phase !== "bet1" &&
        room.game.players.some((player) => Boolean(player.drawCard));
      if (drawStarted) {
        startDrawPresentation(room, broadcast);
      } else if (room.game.phase === "complete") {
        handleCompletedHand(room);
        scheduleAutoNext(room, broadcast);
      }
    }
  }

  function removeParticipant(room, participant) {
    if (participant.socket) {
      participant.socket.close(4003, "left room");
      participant.socket = null;
    }
    if (participant.seat !== null) {
      room.seats[participant.seat] = null;
      participant.seat = null;
    }
    room.users.delete(participant.id);
    if (room.hostId === participant.id) {
      transferHost(room, participant.id);
    }
  }

  function leaveParticipant(room, participant) {
    if (room.hostId === participant.id) {
      transferHost(room, participant.id);
    }
    if (
      room.game &&
      ["bet1", "bet2"].includes(room.game.phase) &&
      participant.seat !== null
    ) {
      participant.leaving = true;
      markSeatRelease(room, participant);
      return;
    }
    removeParticipant(room, participant);
  }

  function handleHostCommand(room, participant, message) {
    if (room.hostId !== participant.id) {
      throw new RequestError(403, "只有房主可以执行这个操作。");
    }
    if (message.type === "host:start") {
      cancelAutoNext(room);
      if (
        room.status === "lobby" ||
        room.status === "matchOver" ||
        !room.game
      ) {
        if (
          Number.isFinite(Number(message.ante)) ||
          Number.isFinite(Number(message.betCap)) ||
          Number.isFinite(Number(message.startingChips))
        ) {
          const stakes = normalizeStakeSettings(
            message.ante ?? room.ante,
            message.betCap ?? room.betCap,
            message.startingChips ?? room.startingChips
          );
          room.ante = stakes.ante;
          room.betCap = stakes.betCap;
          room.startingChips = stakes.startingChips;
        }
        startNewMatch(room, broadcast);
      } else if (room.game.phase === "complete") {
        requestNextHand(room, broadcast);
      }
      return;
    }
    if (message.type === "host:settings") {
      if (!room.game || room.status === "lobby" || room.status === "matchOver") {
        const stakes = normalizeStakeSettings(
          message.ante,
          message.betCap,
          message.startingChips ?? room.startingChips
        );
        room.ante = stakes.ante;
        room.betCap = stakes.betCap;
        room.startingChips = stakes.startingChips;
        return;
      }
      throw new RequestError(409, "牌局进行中不能修改底注和上限。");
    }
    if (message.type === "host:pause") {
      room.paused = true;
      cancelAutoNext(room);
      return;
    }
    if (message.type === "host:resume") {
      room.paused = false;
      scheduleAutoNext(room, broadcast);
      return;
    }
    if (message.type === "host:skip") {
      const target = room.users.get(message.targetId);
      if (!target || target.seat === null) {
        throw new RequestError(404, "找不到该玩家。");
      }
      if (target.id === participant.id) {
        throw new RequestError(400, "房主不能跳过自己的回合。");
      }
      if (!room.game || room.game.actorIndex !== target.seat) {
        throw new RequestError(409, "该玩家当前没有行动权。");
      }
      markSeatRelease(room, target);
      return;
    }
    if (message.type === "host:remove") {
      const target = room.users.get(message.targetId);
      if (!target || target.id === participant.id) {
        throw new RequestError(400, "无效的移座目标。");
      }
      if (target.seat === null) {
        throw new RequestError(409, "该玩家已经在旁观。");
      }
      if (!room.game || room.game.phase === "complete") {
        room.seats[target.seat] = null;
        target.seat = null;
        target.pendingRemoval = false;
        target.blockedFromSeat = true;
        return;
      }
      markSeatRelease(room, target);
      return;
    }
    if (message.type === "host:transfer") {
      const target = room.users.get(message.targetId);
      if (!target || !target.connected) {
        throw new RequestError(404, "找不到该在线玩家。");
      }
      room.hostId = target.id;
      return;
    }
    if (message.type === "host:chat:mute") {
      const target = room.users.get(message.targetId);
      if (!target || target.id === participant.id) {
        throw new RequestError(400, "无效的禁言目标。");
      }
      target.chatMuted = Boolean(message.muted);
      return;
    }
    if (message.type === "host:chat:clear") {
      room.chatMessages = [];
      broadcastEvent(room, {
        type: "room:chat-history",
        messages: room.chatMessages
      });
      return;
    }
    if (message.type === "host:chat:enable") {
      room.chatEnabled = Boolean(message.enabled);
      return;
    }
    if (message.type === "host:end") {
      if (!room.game) {
        throw new RequestError(409, "牌局尚未开始。");
      }
      cancelAutoNext(room);
      clearLook(room);
      cancelPresentation(room);
      for (const entry of room.users.values()) {
        entry.rewindEligible = false;
        entry.pendingSeatRelease = false;
      }
      room.game.tableOver = {
        status: "ended",
        reason: "房主已结束本桌"
      };
      if (room.game.summary) {
        room.game.summary.tableOver = Engine.clone(room.game.tableOver);
      }
      room.status = "matchOver";
      room.paused = false;
      room.waitingReturn = false;
      appendSystemChat(room, room.game.tableOver.reason);
      return;
    }
    throw new RequestError(400, "未知的房主操作。");
  }

  function handleAction(room, participant, message) {
    if (room.presentation) {
      throw new RequestError(409, "正在发牌，请稍候。");
    }
    if (room.look) {
      throw new RequestError(409, "请先完成看牌选择。");
    }
    if (!room.game || room.status !== "playing") {
      throw new RequestError(409, "牌局尚未开始。");
    }
    if (participant.seat === null) {
      throw new RequestError(403, "旁观者不能下注。");
    }
    if (participant.pendingRemoval || participant.leaving) {
      throw new RequestError(403, "该座位正在等待本手结束后释放。");
    }
    if (room.game.phase !== "bet1" && room.game.phase !== "bet2") {
      throw new RequestError(409, "当前不在下注阶段。");
    }
    if (message.handNo !== room.game.handNo) {
      throw new RequestError(409, "这手牌已经结束，请等待最新状态。");
    }
    const requestId = String(message.requestId || "");
    const requestKey = message.handNo + ":" + requestId;
    if (requestId) {
      room.processedRequests ||= new Map();
      const seen = room.processedRequests.get(participant.id) || [];
      if (seen.includes(requestKey)) {
        return;
      }
    }
    if (room.game.actorIndex !== participant.seat) {
      throw new RequestError(409, "还没有轮到你。");
    }
    const action = message.action || {};
    const phaseBefore = room.game.phase;
    Engine.performAction(room.game, {
      type: action.type,
      amount: action.amount
    });
    if (action.type === "raise") {
      broadcastEvent(room, {
        type: "table:fx",
        kind: "raise",
        amount: room.game.currentBet || 0,
        seat: participant.seat
      });
    } else if (action.type === "all_in") {
      broadcastEvent(room, {
        type: "table:fx",
        kind: "all",
        amount: room.game.currentBet || 0,
        seat: participant.seat
      });
    }
    if (requestId) {
      const seen = room.processedRequests.get(participant.id) || [];
      seen.push(requestKey);
      if (seen.length > 40) {
        seen.splice(0, seen.length - 40);
      }
      room.processedRequests.set(participant.id, seen);
    }
    const drawStarted =
      phaseBefore === "bet1" &&
      room.game.phase !== "bet1" &&
      room.game.players.some((player) => Boolean(player.drawCard));
    if (drawStarted) {
      startDrawPresentation(room, broadcast);
    } else if (room.game.phase === "complete") {
      handleCompletedHand(room);
      scheduleAutoNext(room, broadcast);
    }
  }

  function handleEarlyFold(room, participant, message) {
    if (room.presentation) {
      throw new RequestError(409, "正在发牌，请稍候。");
    }
    if (room.look) {
      throw new RequestError(409, "请先完成看牌选择。");
    }
    if (!room.game || room.status !== "playing") {
      throw new RequestError(409, "牌局尚未开始。");
    }
    if (participant.seat === null) {
      throw new RequestError(403, "旁观者不能弃牌。");
    }
    if (message.handNo !== room.game.handNo) {
      throw new RequestError(409, "这手牌已经结束。");
    }
    const requestId = String(message.requestId || "");
    const requestKey = message.handNo + ":early:" + requestId;
    room.processedRequests ||= new Map();
    const seen = room.processedRequests.get(participant.id) || [];
    if (requestId && seen.includes(requestKey)) {
      return;
    }
    if (!Engine.getEarlyFoldEligibility(room.game, participant.seat)) {
      throw new RequestError(409, "当前不能提前弃牌。");
    }
    Engine.performEarlyFold(room.game, participant.seat);
    if (requestId) {
      seen.push(requestKey);
      if (seen.length > 40) {
        seen.splice(0, seen.length - 40);
      }
      room.processedRequests.set(participant.id, seen);
    }
    if (room.game.phase === "complete") {
      handleCompletedHand(room);
      scheduleAutoNext(room, broadcast);
    }
  }

  function handleLookChoose(room, participant, message) {
    const look = room.look;
    if (!look) {
      throw new RequestError(409, "当前不在看牌选择阶段。");
    }
    if (message.handNo !== look.handNo || message.phase !== look.phase) {
      throw new RequestError(409, "看牌选择已经结束，请等待最新状态。");
    }
    if (
      participant.seat === null ||
      !look.eligibleSeats.has(participant.seat) ||
      participant.pendingRemoval ||
      participant.leaving
    ) {
      throw new RequestError(403, "你当前没有看牌选择资格。");
    }
    if (look.decisions.get(participant.seat) !== "pending") {
      throw new RequestError(409, "本次看牌选择已经提交。");
    }
    if (message.choice !== "see" && message.choice !== "blind") {
      throw new RequestError(400, "请选择看牌或闷牌。");
    }
    if (message.choice === "blind" && !look.canBlind) {
      throw new RequestError(409, "本桌下注上限不足，当前只能选择看牌。");
    }
    look.decisions.set(participant.seat, message.choice);
    const allDecided = Array.from(look.eligibleSeats).every(
      (seat) => look.decisions.get(seat) !== "pending"
    );
    if (allDecided) {
      completeLookPhase(room);
    }
  }

  function handleLookReveal(room, participant, message) {
    if (room.presentation) {
      throw new RequestError(409, "正在发牌，请稍候。");
    }
    if (room.look) {
      throw new RequestError(409, "请先完成当前看牌选择。");
    }
    if (!room.game || room.status !== "playing") {
      throw new RequestError(409, "牌局尚未开始。");
    }
    if (participant.seat === null) {
      throw new RequestError(403, "旁观者不能查看底牌。");
    }
    if (
      message.handNo !== room.game.handNo ||
      message.phase !== room.game.phase
    ) {
      throw new RequestError(409, "当前回合已经结束。");
    }
    try {
      Engine.revealBlindCard(room.game, participant.seat);
    } catch (error) {
      throw new RequestError(409, error.message || "当前不能查看底牌。");
    }
  }

  function handleSocketMessage(socket, raw) {
    let message;
    try {
      message = JSON.parse(String(raw));
    } catch {
      sendSocket(socket, { type: "error", message: "消息格式不正确。" });
      return;
    }
    if (!socket.auth && message.type !== "auth") {
      sendSocket(socket, { type: "error", message: "请先完成房间认证。" });
      return;
    }
    try {
      if (message.type === "auth") {
        const room = getRoom(message.roomCode);
        const participant = participantForToken(room, message.token);
        if (!participant) {
          throw new RequestError(401, "房间凭证已失效，请重新加入。");
        }
        if (participant.leaving) {
          throw new RequestError(403, "你已离开这个房间。");
        }
        if (participant.socket && participant.socket !== socket) {
          participant.socket.close(4001, "session replaced");
        }
        participant.socket = socket;
        participant.connected = true;
        if (!room.hostId) {
          room.hostId = participant.id;
        }
        socket.auth = {
          roomCode: room.code,
          userId: participant.id
        };
        clearTimeout(socket.authTimer);
        touchRoom(room);
        sendSocket(socket, makeRoomView(room, participant));
        broadcast(room);
        if (
          room.waitingReturn &&
          room.game?.phase === "complete" &&
          !room.paused &&
          seatedAutoRevivalCandidates(room).every((entry) => entry.connected)
        ) {
          try {
            room.waitingReturn = false;
            requestNextHand(room, broadcast);
          } catch {
            room.waitingReturn = true;
          }
        }
        return;
      }

      const room = getRoom(socket.auth.roomCode);
      const participant = room.users.get(socket.auth.userId);
      if (!participant || participant.socket !== socket) {
        throw new RequestError(401, "当前连接已经失效。");
      }
      if (participant.leaving) {
        throw new RequestError(403, "你已离开这个房间。");
      }
      if (message.type === "rename") {
        renameParticipant(room, participant, message.name);
      } else if (message.type === "early-fold") {
        handleEarlyFold(room, participant, message);
      } else if (message.type === "look:choose") {
        handleLookChoose(room, participant, message);
      } else if (message.type === "look:reveal") {
        handleLookReveal(room, participant, message);
      } else if (message.type === "chat:send") {
        handleChatMessage(room, participant, message);
      } else if (message.type === "emote:throw") {
        handleEmote(room, participant, message);
      } else if (message.type === "action") {
        handleAction(room, participant, message);
      } else if (message.type === "host:start") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:settings") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:pause") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:resume") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:skip") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:remove") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:transfer") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:chat:mute") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:chat:clear") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:chat:enable") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "host:end") {
        handleHostCommand(room, participant, message);
      } else if (message.type === "leave") {
        leaveParticipant(room, participant);
        if (!room.users.size) {
          deleteRoom(room);
        }
        broadcast(room);
        return;
      } else {
        throw new RequestError(400, "未知操作。");
      }
      touchRoom(room);
      broadcast(room);
    } catch (error) {
      sendSocket(socket, {
        type: "error",
        message: error.message || "操作失败。"
      });
      if (!socket.auth) {
        socket.close(4004, "authentication failed");
      }
    }
  }

  wss.on("connection", (socket, request) => {
    const origin = request.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== request.headers.host) {
          socket.close(4003, "origin rejected");
          return;
        }
      } catch {
        socket.close(4003, "origin rejected");
        return;
      }
    }
    socket.isAlive = true;
    socket.on("pong", () => {
      socket.isAlive = true;
    });
    socket.authTimer = setTimeout(() => {
      if (!socket.auth) {
        socket.close(4008, "authentication timeout");
      }
    }, 5000);
    socket.on("message", (raw) => handleSocketMessage(socket, raw));
    socket.on("close", () => {
      clearTimeout(socket.authTimer);
      if (!socket.auth) {
        return;
      }
      const room = rooms.get(socket.auth.roomCode);
      const participant = room?.users.get(socket.auth.userId);
      if (participant && participant.socket === socket) {
        participant.socket = null;
        participant.connected = false;
        touchRoom(room);
        const candidates = seatedAutoRevivalCandidates(room);
        if (
          room.game?.phase === "complete" &&
          candidates.some((entry) => !entry.connected)
        ) {
          cancelAutoNext(room);
          room.waitingReturn = true;
        }
        broadcast(room);
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, 30000);
  heartbeat.unref?.();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const room of Array.from(rooms.values())) {
      const hasConnections = Array.from(room.users.values()).some(
        (participant) => participant.connected
      );
      if (!hasConnections && now - room.lastActiveAt > ROOM_IDLE_MS) {
        deleteRoom(room);
      }
    }
  }, 60000);
  cleanup.unref?.();

  async function handleHttp(request, response) {
    const requestUrl = new URL(request.url, `http://${request.headers.host}`);
    try {
      if (request.method === "GET" && requestUrl.pathname === "/api/health") {
        response.setHeader("access-control-allow-origin", "*");
        sendJson(response, 200, {
          ok: true,
          rooms: rooms.size,
          uptimeSeconds: Math.round(process.uptime())
        });
        return;
      }
      if (request.method === "OPTIONS" && requestUrl.pathname === "/api/health") {
        response.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "x-pinggy-no-screen"
        });
        response.end();
        return;
      }

      if (
        request.method === "POST" &&
        requestUrl.pathname === "/api/host-links"
      ) {
        if (!verifyHostIssueSecret(request.headers["x-host-issue-secret"])) {
          throw new RequestError(401, "房主链接维护接口未授权。");
        }
        if (!allowRequest(request, "host-link", 6, 60_000)) {
          throw new RequestError(429, "操作过于频繁，请稍后再试。");
        }
        const ownerId = randomId("host");
        const token = issueHostToken(ownerId);
        sendJson(response, 201, {
          ownerId,
          token,
          hostUrl: `${shareOrigin(request)}/host#owner=${token}`
        });
        return;
      }

      if (
        request.method === "POST" &&
        requestUrl.pathname === "/api/host/verify"
      ) {
        const body = await readJsonBody(request);
        const payload = verifyHostToken(body.token);
        if (!payload) {
          throw new RequestError(401, "永久房主链接无效或已过期。");
        }
        sendJson(response, 200, {
          valid: true,
          ownerId: payload.o,
          expiresAt: payload.e * 1000
        });
        return;
      }

      if (
        request.method === "POST" &&
        requestUrl.pathname === "/api/rooms"
      ) {
        if (!allowRequest(request, "create", 12, 60_000)) {
          throw new RequestError(429, "创建房间过于频繁，请稍后再试。");
        }
        if (rooms.size >= 500) {
          throw new RequestError(503, "当前房间数量已满，请稍后再试。");
        }
        const body = await readJsonBody(request, MAX_AVATAR_BODY_BYTES);
        const hostPayload = body.ownerToken
          ? verifyHostToken(body.ownerToken)
          : null;
        if (body.ownerToken && !hostPayload) {
          throw new RequestError(401, "永久房主链接无效或已过期。");
        }
        const name = normalizeName(body.name);
        const seatCap = seatCapFromValue(body.seatCap);
        let code = randomCode(ROOM_CODE_LENGTH);
        while (rooms.has(code)) {
          code = randomCode(ROOM_CODE_LENGTH);
        }
        const now = Date.now();
        const room = {
          code,
          seatCap,
          ownerId: hostPayload?.o || null,
          ante: 10,
          betCap: 0,
          startingChips: 1000,
          hostId: null,
          status: "lobby",
          paused: false,
          autoNextMs: defaultAutoNextMs,
          lookWindowMs: defaultLookWindowMs,
          dealTimings: defaultDealTimings,
          nextHandAt: null,
          autoTimer: null,
          users: new Map(),
          seats: Array(seatCap).fill(null),
          game: null,
          presentation: null,
          presentationTimer: null,
          equityCache: null,
          chatEnabled: true,
          chatMessages: [],
          chatSequence: 0,
          look: null,
          lookTimer: null,
          waitingReturn: false,
          avatarIds: new Set(),
          createdAt: now,
          lastActiveAt: now,
          processedRequests: new Map()
        };
        const avatarUrl = storeAvatar(room, body.avatar);
        const participant = createParticipant(room, name, now, avatarUrl);
        room.hostId = participant.id;
        room.users.set(participant.id, participant);
        seatParticipant(room, participant);
        rooms.set(room.code, room);
        sendJson(response, 201, {
          roomCode: room.code,
          token: issueRoomToken(room.code, participant.id),
          userId: participant.id,
          shareUrl: `${shareOrigin(request)}/room/${room.code}`
        });
        return;
      }

      if (
        request.method === "POST" &&
        requestUrl.pathname === "/api/profile/avatar"
      ) {
        const authorization = request.headers.authorization || "";
        const token = authorization.startsWith("Bearer ")
          ? authorization.slice(7)
          : "";
        const session = participantForAnyToken(token);
        if (!session) {
          throw new RequestError(401, "登录凭证无效。");
        }
        const body = await readJsonBody(request, MAX_AVATAR_BODY_BYTES);
        const avatarUrl = storeAvatar(session.room, body.avatar);
        session.participant.avatarUrl = avatarUrl;
        touchRoom(session.room);
        broadcast(session.room);
        sendJson(response, 200, { avatarUrl });
        return;
      }

      const joinMatch = requestUrl.pathname.match(
        /^\/api\/rooms\/([A-Z0-9]{6})\/join$/
      );
      if (request.method === "POST" && joinMatch) {
        if (!allowRequest(request, "join", 30, 60_000)) {
          throw new RequestError(429, "加入操作过于频繁，请稍后再试。");
        }
        const room = getRoom(joinMatch[1]);
        const body = await readJsonBody(request, MAX_AVATAR_BODY_BYTES);
        const existing = body.token
          ? participantForToken(room, body.token)
          : null;
        if (existing) {
          if (existing.leaving) {
            throw new RequestError(403, "你已离开这个房间。");
          }
          sendJson(response, 200, {
            roomCode: room.code,
            token: issueRoomToken(room.code, existing.id),
            userId: existing.id,
            shareUrl: `${shareOrigin(request)}/room/${room.code}`
          });
          return;
        }
        if (room.users.size >= MAX_ROOM_PEOPLE) {
          throw new RequestError(409, "房间已满（最多 10 人）。");
        }
        const name = normalizeName(body.name);
        ensureUniqueName(room, name);
        const avatarUrl = storeAvatar(room, body.avatar);
        const participant = createParticipant(room, name, null, avatarUrl);
        room.users.set(participant.id, participant);
        if (!room.hostId) {
          room.hostId = participant.id;
        }
        if (room.status === "lobby" || room.status === "matchOver") {
          seatParticipant(room, participant);
        }
        touchRoom(room);
        broadcast(room);
        sendJson(response, 201, {
          roomCode: room.code,
          token: issueRoomToken(room.code, participant.id),
          userId: participant.id,
          shareUrl: `${shareOrigin(request)}/room/${room.code}`
        });
        return;
      }

      if (request.method === "GET") {
        const avatarMatch = requestUrl.pathname.match(
          /^\/api\/avatars\/(avatar_[A-Za-z0-9_-]+)$/
        );
        if (avatarMatch) {
          const avatar = avatars.get(avatarMatch[1]);
          if (!avatar) {
            throw new RequestError(404, "头像不存在。");
          }
          response.writeHead(200, {
            ...SECURITY_HEADERS,
            "content-type": avatar.mimeType,
            "cache-control": "private, max-age=3600",
            "content-length": avatar.bytes.length
          });
          response.end(avatar.bytes);
          return;
        }
        if (
          requestUrl.pathname === "/" ||
          requestUrl.pathname === "/index.html"
        ) {
          response.writeHead(302, {
            ...SECURITY_HEADERS,
            location: "/online.html"
          });
          response.end();
          return;
        }
        if (
          requestUrl.pathname === "/online" ||
          requestUrl.pathname === "/online.html" ||
          requestUrl.pathname === "/host" ||
          requestUrl.pathname === "/host/" ||
          /^\/room\/[A-Z0-9]{6}\/?$/.test(requestUrl.pathname)
        ) {
          serveFile(request, response, path.join(ROOT, "online.html"));
          return;
        }
        if (requestUrl.pathname === "/favicon.ico") {
          response.writeHead(204);
          response.end();
          return;
        }
        const requestedPath = decodeURIComponent(requestUrl.pathname);
        const staticPath = path.normalize(path.join(ROOT, requestedPath));
        const relativePath = path.relative(ROOT, staticPath);
        const safePath =
          relativePath &&
          !relativePath.startsWith("..") &&
          !path.isAbsolute(relativePath) &&
          PUBLIC_FILES.has(`/${relativePath.split(path.sep).join("/")}`);
        if (safePath && fs.existsSync(staticPath)) {
          const stats = fs.statSync(staticPath);
          if (stats.isFile()) {
            serveFile(request, response, staticPath);
            return;
          }
        }
      }
      throw new RequestError(404, "页面不存在。");
    } catch (error) {
      sendJson(response, error.status || 500, {
        error: error.message || "服务器内部错误。"
      });
    }
  }

  server_upgrade: {
    httpServer.on("upgrade", (request, socket, head) => {
      const requestUrl = new URL(request.url, `http://${request.headers.host}`);
      if (requestUrl.pathname !== "/ws") {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (webSocket) => {
        wss.emit("connection", webSocket, request);
      });
    });
  }

  function acceptsEncoding(header, name) {
    return String(header || "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .some((entry) => {
        const [encoding, ...parameters] = entry.split(";");
        if (encoding !== name) {
          return false;
        }
        return !parameters.some((parameter) =>
          /^q=0(?:\.0*)?$/.test(parameter.trim())
        );
      });
  }

  function compressedStaticFile(filePath, data, mtimeMs, encoding) {
    const cacheKey = `${filePath}:${mtimeMs}:${encoding}`;
    const cached = STATIC_COMPRESSION_CACHE.get(cacheKey);
    if (cached) {
      return cached;
    }
    const compressed =
      encoding === "br"
        ? zlib.brotliCompressSync(data, {
            params: {
              [zlib.constants.BROTLI_PARAM_QUALITY]: 4
            }
          })
        : zlib.gzipSync(data, { level: 6 });
    if (STATIC_COMPRESSION_CACHE.size >= MAX_STATIC_COMPRESSION_CACHE) {
      STATIC_COMPRESSION_CACHE.delete(
        STATIC_COMPRESSION_CACHE.keys().next().value
      );
    }
    STATIC_COMPRESSION_CACHE.set(cacheKey, compressed);
    return compressed;
  }

  function serveFile(request, response, filePath) {
    const extension = path.extname(filePath).toLowerCase();
    const stats = fs.statSync(filePath);
    let data = fs.readFileSync(filePath);
    const headers = {
      ...SECURITY_HEADERS,
      "content-type": MIME_TYPES[extension] || "application/octet-stream",
      "cache-control":
        extension === ".html" || extension === ".js" || extension === ".css"
          ? "no-cache"
          : "public, max-age=300"
    };
    const compressible = /^\.(?:html|js|css|svg|json)$/i.test(extension);
    if (compressible && data.length >= 512) {
      const accepted = request.headers["accept-encoding"];
      if (acceptsEncoding(accepted, "br")) {
        data = compressedStaticFile(filePath, data, stats.mtimeMs, "br");
        headers["content-encoding"] = "br";
        headers.vary = "accept-encoding";
      } else if (acceptsEncoding(accepted, "gzip")) {
        data = compressedStaticFile(filePath, data, stats.mtimeMs, "gzip");
        headers["content-encoding"] = "gzip";
        headers.vary = "accept-encoding";
      }
    }
    response.writeHead(200, {
      ...headers,
      "content-length": data.length
    });
    response.end(data);
  }

  function close() {
    clearInterval(heartbeat);
    clearInterval(cleanup);
    for (const room of rooms.values()) {
      cancelAutoNext(room);
    }
    for (const socket of wss.clients) {
      socket.terminate();
    }
    return new Promise((resolve) => {
      wss.close(() => {
        if (httpServer.listening) {
          httpServer.close(resolve);
        } else {
          resolve();
        }
      });
    });
  }

  return {
    httpServer,
    rooms,
    start(port = 0, host = "127.0.0.1") {
      return new Promise((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(port, host, () => {
          httpServer.off("error", reject);
          resolve(httpServer.address());
        });
      });
    },
    close
  };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "0.0.0.0";
  const app = createGameServer();
  app.start(port, host).then(() => {
    console.log(`三皮牌局服务已启动：http://${host}:${port}`);
  }).catch((error) => {
    console.error("服务启动失败", error);
    process.exitCode = 1;
  });
}

module.exports = {
  createGameServer,
  handleCompletedHand,
  makePublicGame,
  normalizeName,
  seatCapFromValue,
  normalizeStakeSettings,
  ROOM_CODE_ALPHABET,
  MAX_ROOM_PEOPLE
};
