"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { WebSocket } = require("../outputs/node_modules/ws");
const Engine = require("../outputs/engine.js");
process.env.SESSION_SECRET ||= "test-session-secret-blind";
const { createGameServer } = require("../outputs/server.js");

async function startServer(options = {}) {
  const app = createGameServer({
    lookWindowMs: 400,
    dealTimings: {
      stepMs: 5,
      roundGapMs: 5,
      openingPauseMs: 5,
      discardMs: 5,
      drawStepMs: 5,
      drawFinishMs: 5
    },
    ...options
  });
  const address = await app.start(0, "127.0.0.1");
  return { app, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function post(baseUrl, route, body) {
  const response = await fetch(baseUrl + route, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {})
  });
  const payload = await response.json();
  return { response, payload };
}

async function createRoom(baseUrl, name, seatCap = 2) {
  const result = await post(baseUrl, "/api/rooms", { name, seatCap });
  assert.equal(result.response.status, 201, result.payload.error);
  return result.payload;
}

async function joinRoom(baseUrl, code, name) {
  const result = await post(baseUrl, `/api/rooms/${code}/join`, { name });
  assert.equal(result.response.status, 201, result.payload.error);
  return result.payload;
}

async function connect(baseUrl, room, token) {
  const socket = new WebSocket(baseUrl.replace("http", "ws") + "/ws");
  const buffered = [];
  const waiters = [];
  function deliver(message) {
    const index = waiters.findIndex((waiter) => waiter.predicate(message));
    if (index >= 0) {
      const waiter = waiters.splice(index, 1)[0];
      clearTimeout(waiter.timer);
      waiter.resolve(message);
      return;
    }
    buffered.push(message);
  }
  socket.on("message", (raw) => {
    try {
      deliver(JSON.parse(String(raw)));
    } catch {
      // Ignore malformed frames in tests.
    }
  });
  await new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });
  function waitFor(predicate, timeoutMs = 4000) {
    const index = buffered.findIndex(predicate);
    if (index >= 0) {
      return Promise.resolve(buffered.splice(index, 1)[0]);
    }
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve };
      waiter.timer = setTimeout(() => {
        const at = waiters.indexOf(waiter);
        if (at >= 0) waiters.splice(at, 1);
        reject(new Error("timed out waiting for WebSocket message"));
      }, timeoutMs);
      waiters.push(waiter);
    });
  }
  socket.send(JSON.stringify({ type: "auth", roomCode: room.roomCode, token }));
  const auth = await waitFor((message) => message.type === "room:state");
  return {
    socket,
    lastState: auth.room,
    send(message) {
      socket.send(JSON.stringify(message));
    },
    waitFor,
    close() {
      socket.close();
    }
  };
}

function playableBet(phase) {
  return (message) =>
    message.room?.game?.phase === phase &&
    !message.room.game.presentation &&
    !message.room.game.look;
}

test("two look phases enforce blind odds and allow the second look to reveal", async (t) => {
  const server = await startServer({ lookWindowMs: 600 });
  t.after(() => server.app.close());
  const room = await createRoom(server.baseUrl, "暗打房主", 2);
  const guest = await joinRoom(server.baseUrl, room.roomCode, "暗打访客");
  const hostClient = await connect(server.baseUrl, room, room.token);
  const guestClient = await connect(server.baseUrl, room, guest.token);
  const hostId = room.userId;
  const guestId = guest.userId;

  hostClient.send({ type: "host:start", ante: 10, betCap: 1000, startingChips: 1000 });
  const look1 = await hostClient.waitFor(
    (message) => message.room?.game?.look?.phase === "bet1"
  );
  assert.deepEqual(look1.room.game.look.choices, { 0: "pending", 1: "pending" });
  assert.equal(look1.room.game.look.canBlind, true);

  hostClient.send({
    type: "look:choose",
    handNo: look1.room.game.handNo,
    phase: "bet1",
    choice: "blind"
  });
  guestClient.send({
    type: "look:choose",
    handNo: look1.room.game.handNo,
    phase: "bet1",
    choice: "see"
  });

  let state = await hostClient.waitFor(playableBet("bet1"));
  const hostPlayer = () => state.room.game.players.find((player) => player.id === hostId);
  const guestPlayer = () => state.room.game.players.find((player) => player.id === guestId);
  assert.equal(hostPlayer().blind, true);
  assert.equal(hostPlayer().holeCard, null);
  assert.equal(hostPlayer().hasHiddenHole, true);
  assert.equal(guestPlayer().blind, false);
  assert.equal(guestPlayer().holeCard, null);
  assert.equal(guestPlayer().hasHiddenHole, true);
  const guestBet = await guestClient.waitFor(playableBet("bet1"));
  assert.ok(guestBet.room.game.players.find((player) => player.id === guestId).holeCard);

  const firstActor = state.room.game.actorIndex;
  const actorIsBlind = state.room.game.players[firstActor].id === hostId;
  const actorClient = actorIsBlind ? hostClient : guestClient;
  const otherClient = actorIsBlind ? guestClient : hostClient;
  actorClient.send({
    type: "action",
    handNo: state.room.game.handNo,
    requestId: "blind-raise",
    action: { type: "raise", amount: 10 }
  });
  state = await hostClient.waitFor(
    (message) =>
      playableBet("bet1")(message) &&
      message.room.game.actorIndex !== null &&
      message.room.game.actorIndex !== firstActor
  );
  assert.equal(state.room.game.currentBet, actorIsBlind ? 20 : 10);
  const secondSeat = state.room.game.actorIndex;
  const legal = Engine.getLegalActions(state.room.game, secondSeat);
  assert.equal(legal.call.amount, actorIsBlind ? 20 : 5);
  otherClient.send({
    type: "action",
    handNo: state.room.game.handNo,
    requestId: "blind-call",
    action: { type: "call" }
  });

  const blindSeat = state.room.game.players.find((player) => player.blind).seat;
  const seenSeat = state.room.game.players.find((player) => !player.blind).seat;
  const blindClient = blindSeat === 0 ? hostClient : guestClient;
  const seenClient = blindSeat === 0 ? guestClient : hostClient;
  const blindLook = await blindClient.waitFor(
    (message) => message.room?.game?.look?.phase === "bet2"
  );
  assert.equal(blindLook.room.game.look.choices[String(blindSeat)], "pending");
  assert.equal(blindLook.room.game.look.choices[String(seenSeat)], "see");
  assert.equal(blindLook.room.game.look.eligible, true);
  assert.equal(blindLook.room.game.look.choice, null);
  const seenLook = await seenClient.waitFor(
    (message) => message.room?.game?.look?.phase === "bet2"
  );
  assert.equal(seenLook.room.game.look.eligible, false);

  blindClient.send({
    type: "look:choose",
    handNo: blindLook.room.game.handNo,
    phase: "bet2",
    choice: "see"
  });
  const bet2 = await blindClient.waitFor(playableBet("bet2"));
  const revealedSelf = bet2.room.game.players.find(
    (player) => player.id === (blindSeat === 0 ? hostId : guestId)
  );
  assert.equal(revealedSelf.blind, false);
  assert.equal(revealedSelf.hasHiddenHole, false);
  assert.ok(revealedSelf.holeCard);

  hostClient.close();
  guestClient.close();
});

test("look timeout defaults to see and an insufficient cap disables blind", async (t) => {
  const timeoutServer = await startServer({ lookWindowMs: 30 });
  t.after(() => timeoutServer.app.close());
  const room = await createRoom(timeoutServer.baseUrl, "超时房主", 2);
  const guest = await joinRoom(timeoutServer.baseUrl, room.roomCode, "超时访客");
  const hostClient = await connect(timeoutServer.baseUrl, room, room.token);
  const guestClient = await connect(timeoutServer.baseUrl, room, guest.token);
  hostClient.send({ type: "host:start", ante: 10, betCap: 1000, startingChips: 1000 });
  await hostClient.waitFor((message) => message.room?.game?.look?.phase === "bet1");
  const bet1 = await hostClient.waitFor(playableBet("bet1"));
  assert.ok(bet1.room.game.players.every((player) => player.blind === false));
  assert.ok(bet1.room.game.players.find((player) => player.id === room.userId).holeCard);
  const guestBet = await guestClient.waitFor(playableBet("bet1"));
  assert.ok(guestBet.room.game.players.find((player) => player.id === guest.userId).holeCard);
  hostClient.close();
  guestClient.close();

  const capServer = await startServer({ lookWindowMs: 600 });
  t.after(() => capServer.app.close());
  const capRoom = await createRoom(capServer.baseUrl, "封顶房主", 2);
  const capGuest = await joinRoom(capServer.baseUrl, capRoom.roomCode, "封顶访客");
  const capHost = await connect(capServer.baseUrl, capRoom, capRoom.token);
  const capGuestClient = await connect(capServer.baseUrl, capRoom, capGuest.token);
  capHost.send({ type: "host:start", ante: 100, betCap: 100, startingChips: 1000 });
  const capLook = await capHost.waitFor(
    (message) => message.room?.game?.look?.phase === "bet1"
  );
  assert.equal(capLook.room.game.look.canBlind, false);
  capHost.send({
    type: "look:choose",
    handNo: capLook.room.game.handNo,
    phase: "bet1",
    choice: "blind"
  });
  const rejected = await capHost.waitFor((message) => message.type === "error");
  assert.match(rejected.message, /上限不足/);
  capHost.send({
    type: "look:choose",
    handNo: capLook.room.game.handNo,
    phase: "bet1",
    choice: "see"
  });
  capGuestClient.send({
    type: "look:choose",
    handNo: capLook.room.game.handNo,
    phase: "bet1",
    choice: "see"
  });
  await capHost.waitFor(playableBet("bet1"));
  capHost.close();
  capGuestClient.close();
});

test("72 quick phrases, directed replies and 16 props use V13 message fields", async (t) => {
  const server = await startServer({ lookWindowMs: 400 });
  t.after(() => server.app.close());
  const room = await createRoom(server.baseUrl, "聊天房主", 2);
  const guest = await joinRoom(server.baseUrl, room.roomCode, "聊天访客");
  const hostClient = await connect(server.baseUrl, room, room.token);
  const guestClient = await connect(server.baseUrl, room, guest.token);
  assert.equal(hostClient.lastState.chat.quickPhrases.length, 72);
  assert.equal(hostClient.lastState.chat.emoteItems.length, 16);

  hostClient.send({
    type: "chat:send",
    kind: "quick",
    voice: "f",
    phraseId: "p00",
    targetId: guest.userId,
    replyTo: ""
  });
  const quick = await guestClient.waitFor(
    (message) => message.type === "room:chat" && message.message?.phraseId === "p00"
  );
  assert.equal(quick.message.voice, "f");
  assert.equal(quick.message.targetId, guest.userId);
  assert.match(quick.message.text, /算命/);

  guestClient.send({
    type: "chat:send",
    kind: "text",
    text: "回敬你",
    targetId: room.userId,
    replyTo: quick.message.id
  });
  const reply = await hostClient.waitFor(
    (message) => message.type === "room:chat" && message.message?.text === "回敬你"
  );
  assert.equal(reply.message.replyTo, quick.message.id);
  assert.equal(reply.message.targetId, room.userId);

  hostClient.send({
    type: "emote:throw",
    item: "brick",
    targetId: guest.userId,
    replyTo: quick.message.id
  });
  const emote = await guestClient.waitFor(
    (message) => message.type === "room:emote" && message.message?.item === "brick"
  );
  assert.equal(emote.message.kind, "emote");
  assert.equal(emote.message.targetId, guest.userId);
  assert.equal(emote.message.replyTo, quick.message.id);

  hostClient.close();
  guestClient.close();
});

