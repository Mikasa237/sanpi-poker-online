"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../outputs/engine.js");

function card(rank, suit, deck) {
  const result = Engine.buildDeck().find(
    (entry) =>
      entry.rank === rank &&
      (suit ? entry.suit === suit : entry.suit === null) &&
      (!deck || entry.deck === deck)
  );
  assert.ok(result, `missing card ${rank}/${suit}/${deck}`);
  return result;
}

function chooseSimpleAction(state) {
  const legal = Engine.getLegalActions(state, state.actorIndex);
  if (legal.call) {
    return { type: "call" };
  }
  if (legal.raise) {
    return { type: "raise", amount: legal.raise.min };
  }
  if (legal.allIn) {
    return { type: "all_in" };
  }
  return { type: "fold" };
}

function playHandToCompletion(state) {
  let actions = 0;
  while (["bet1", "bet2"].includes(state.phase)) {
    assert.ok(state.actorIndex !== null, "betting phase must have an actor");
    Engine.performAction(state, chooseSimpleAction(state));
    actions += 1;
    assert.ok(actions < 200, "hand should terminate");
  }
  assert.equal(state.phase, "complete");
}

test("two decks contain exactly 94 unique cards with the required specials", () => {
  const deck = Engine.buildDeck();
  assert.equal(deck.length, 94);
  assert.equal(new Set(deck.map((entry) => entry.id)).size, 94);
  assert.equal(deck.filter((entry) => entry.kind === "normal").length, 88);
  assert.equal(deck.filter((entry) => entry.kind === "wild").length, 2);
  assert.equal(deck.filter((entry) => entry.rank === "SJ").length, 2);
  assert.equal(deck.filter((entry) => entry.rank === "BJ").length, 2);
  assert.equal(deck.filter((entry) => entry.rank === "A").length, 8);
  assert.equal(deck.filter((entry) => entry.rank === "2").length, 8);
});

test("dealing gives every player one hidden and one public card", () => {
  const state = Engine.createGame({ seed: 101, playerCount: 7 });
  Engine.startNextHand(state);
  assert.equal(state.players.length, 7);
  assert.equal(state.players.every((player) => player.holeCard), true);
  assert.equal(state.players.every((player) => player.upCard), true);
  assert.equal(state.deck.length, 80);
  assert.equal(
    state.players.every(
      (player) => player.handContribution === 10 && player.roundContribution === 0
    ),
    true
  );
  const allCardIds = [
    ...state.players.flatMap((player) => [player.holeCard.id, player.upCard.id]),
    ...state.deck.map((entry) => entry.id)
  ];
  assert.equal(allCardIds.length, 94);
  assert.equal(new Set(allCardIds).size, 94);
  assert.equal(
    state.players[state.actorIndex].upCard.id,
    state.players
      .slice()
      .sort((left, right) => {
        if (left.upCard.value !== right.upCard.value) {
          return right.upCard.value - left.upCard.value;
        }
        return right.upCard.suitValue - left.upCard.suitValue;
      })[0].upCard.id
  );
});

test("ante is separate from the betting target and all-in remains available", () => {
  const state = Engine.createGame({ seed: 111, playerCount: 4 });
  Engine.startNextHand(state);
  const legal = Engine.getLegalActions(state, state.actorIndex);
  assert.equal(state.currentBet, 0);
  assert.ok(legal.raise);
  assert.ok(legal.allIn);
  Engine.performAction(state, { type: "raise", amount: legal.raise.min });
  assert.equal(state.currentBet, 10);
  const nextLegal = Engine.getLegalActions(state, state.actorIndex);
  assert.equal(nextLegal.call.amount, 10);
  assert.ok(nextLegal.allIn);
});

test("a player whose whole stack is the ante is handled as all-in", () => {
  const state = Engine.createGame({ seed: 112, playerCount: 4 });
  state.players[0].stack = state.config.ante;
  Engine.startNextHand(state);
  assert.equal(state.players[0].stack, 0);
  assert.equal(state.players[0].allIn, true);
  if (state.phase !== "complete") {
    assert.notEqual(state.actorIndex, 0);
    assert.ok(["bet1", "bet2"].includes(state.phase));
  }
});

test("triple tiers override target rank and lower target rank wins inside a tier", () => {
  const naturalFive = Engine.evaluateHand([
    card("5", "S", "A"),
    card("5", "H", "A"),
    card("5", "C", "A")
  ]);
  const pairAceWithWild = Engine.evaluateHand([
    card("A", "S", "A"),
    card("A", "H", "B"),
    card("L", null, "A")
  ]);
  assert.equal(naturalFive.tier, 3);
  assert.equal(pairAceWithWild.tier, 2);
  assert.ok(Engine.compareEvaluations(naturalFive, pairAceWithWild) > 0);

  const pairSixWithWild = Engine.evaluateHand([
    card("6", "S", "A"),
    card("6", "H", "B"),
    card("L", null, "A")
  ]);
  const singleFiveWithTwoWild = Engine.evaluateHand([
    card("5", "S", "A"),
    card("L", null, "A"),
    card("L", null, "B")
  ]);
  assert.equal(singleFiveWithTwoWild.tier, 1);
  assert.ok(Engine.compareEvaluations(pairSixWithWild, singleFiveWithTwoWild) > 0);

  const naturalAce = Engine.evaluateHand([
    card("A", "S", "A"),
    card("A", "H", "A"),
    card("A", "C", "B")
  ]);
  const naturalKing = Engine.evaluateHand([
    card("K", "S", "A"),
    card("K", "H", "A"),
    card("K", "C", "B")
  ]);
  assert.ok(Engine.compareEvaluations(naturalKing, naturalAce) > 0);

  const naturalAceOtherSuits = Engine.evaluateHand([
    card("A", "S", "B"),
    card("A", "H", "B"),
    card("A", "D", "B")
  ]);
  assert.equal(Engine.compareEvaluations(naturalAce, naturalAceOtherSuits), 0);
});

test("normal hands use only rank sum and wildcard counts as 18", () => {
  const wildHand = Engine.evaluateHand([
    card("5", "D", "A"),
    card("6", "D", "A"),
    card("L", null, "A")
  ]);
  assert.equal(wildHand.kind, "sum");
  assert.equal(wildHand.score, 29);

  const aceJokerHand = Engine.evaluateHand([
    card("A", "D", "A"),
    card("7", "D", "A"),
    card("8", "S", "A")
  ]);
  assert.equal(aceJokerHand.score, 29);
  assert.equal(Engine.compareEvaluations(wildHand, aceJokerHand), 0);

  const spadeAce = Engine.evaluateHand([
    card("A", "S", "A"),
    card("7", "D", "A"),
    card("8", "D", "A")
  ]);
  const heartAce = Engine.evaluateHand([
    card("A", "H", "A"),
    card("7", "D", "A"),
    card("8", "D", "A")
  ]);
  assert.equal(Engine.compareEvaluations(spadeAce, heartAce), 0);
});

test("identical two-deck cards produce a complete tie", () => {
  const first = Engine.evaluateHand([
    card("A", "S", "A"),
    card("7", "D", "B"),
    card("8", "C", "A")
  ]);
  const second = Engine.evaluateHand([
    card("A", "S", "B"),
    card("7", "D", "A"),
    card("8", "C", "B")
  ]);
  assert.equal(Engine.compareEvaluations(first, second), 0);
});

test("a complete hand passes both betting rounds and conserves chips", () => {
  const state = Engine.createGame({ seed: 202, playerCount: 5 });
  Engine.startNextHand(state);
  const startingTotal = state.startingStacks.reduce((sum, value) => sum + value, 0);
  playHandToCompletion(state);
  const endingTotal = state.players.reduce((sum, player) => sum + player.stack, 0);
  assert.equal(endingTotal, startingTotal);
  assert.ok(state.players.every((player) => player.stack >= 0));
  assert.ok(state.summary);
  assert.equal(state.summary.showdown, true);
  const ids = [
    ...state.players.flatMap((player) =>
      [player.holeCard, player.upCard, player.drawCard]
        .filter(Boolean)
        .map((entry) => entry.id)
    ),
    state.discardCard.id,
    ...state.deck.map((entry) => entry.id)
  ];
  assert.equal(ids.length, 94);
  assert.equal(new Set(ids).size, 94);
});

test("folding all opponents ends the hand without drawing a third card", () => {
  const state = Engine.createGame({ seed: 303, playerCount: 4 });
  Engine.startNextHand(state);
  const opener = state.actorIndex;
  let safety = 0;
  while (state.phase === "bet1" && safety < 20) {
    if (state.actorIndex === opener) {
      const legal = Engine.getLegalActions(state, state.actorIndex);
      Engine.performAction(state, { type: "raise", amount: legal.raise.min });
    } else {
      Engine.performAction(state, { type: "fold" });
    }
    safety += 1;
  }
  assert.equal(state.phase, "complete");
  assert.equal(state.summary.showdown, false);
  assert.equal(state.players[opener].drawCard, null);
  assert.equal(state.summary.winners.includes(opener), true);
});

test("the best hand takes the entire pot without side pots", () => {
  const state = Engine.createGame({ seed: 404, playerCount: 4 });
  Engine.startNextHand(state);
  state.players.forEach((player) => {
    player.stack = 0;
    player.folded = false;
    player.handContribution = 0;
  });
  state.players[0].handContribution = 100;
  state.players[1].handContribution = 200;
  state.players[2].handContribution = 200;
  state.players[3].handContribution = 50;
  state.players[3].folded = true;
  const strong = { key: [1, 40] };
  const middle = { key: [1, 30] };
  const weak = { key: [1, 20] };
  const result = Engine.settlePots(
    state,
    { 0: strong, 1: middle, 2: weak },
    null
  );
  assert.equal(state.players[0].stack, 550);
  assert.equal(state.players[1].stack, 0);
  assert.equal(state.players[2].stack, 0);
  assert.equal(state.players[3].stack, 0);
  assert.equal(
    result.awards.reduce((sum, award) => sum + award.amount, 0),
    550
  );
});

test("equal winners split the pot immediately", () => {
  const state = Engine.createGame({ seed: 505, playerCount: 4 });
  state.dealerIndex = 0;
  state.players.forEach((player) => {
    player.stack = 0;
    player.folded = false;
    player.handContribution = 0;
  });
  state.players[0].handContribution = 55;
  state.players[2].handContribution = 55;
  const tied = { key: [1, 50] };
  const result = Engine.settlePots(
    state,
    { 0: tied, 2: tied },
    null
  );
  assert.deepEqual(
    result.awards.map((award) => [award.playerIndex, award.amount]),
    [[2, 55], [0, 55]]
  );
  assert.deepEqual(result.settlements[0].winners, [2, 0]);
  assert.equal(result.settlements[0].carried, false);
  assert.equal(state.players[0].stack + state.players[2].stack, 110);
});

test("the strongest hand takes the entire pot when lower players tie", () => {
  const state = Engine.createGame({ seed: 506, playerCount: 3 });
  state.players.forEach((player) => {
    player.stack = 0;
    player.folded = false;
    player.handContribution = 0;
  });
  state.players[0].handContribution = 50;
  state.players[1].handContribution = 100;
  state.players[2].handContribution = 100;
  const result = Engine.settlePots(
    state,
    {
      0: { key: [1, 50] },
      1: { key: [1, 40] },
      2: { key: [1, 40] }
    },
    null
  );
  assert.equal(state.players[0].stack, 250);
  assert.equal(state.players[1].stack, 0);
  assert.equal(state.players[2].stack, 0);
  assert.equal(
    result.awards.reduce((sum, award) => sum + award.amount, 0),
    250
  );
  assert.equal(result.settlements.some((settlement) => settlement.carried), false);
});

test("1000 automated hands always terminate with legal cards and chips", () => {
  const state = Engine.createGame({
    seed: 606,
    playerCount: 7,
    difficulty: "casual",
    startingChips: 1000000
  });
  for (let hand = 0; hand < 1000; hand += 1) {
    Engine.startNextHand(state);
    const startingTotal =
      state.startingStacks.reduce((sum, value) => sum + value, 0) +
      (state.carryPot || 0);
    let actions = 0;
    while (["bet1", "bet2"].includes(state.phase)) {
      assert.ok(state.actorIndex !== null);
      Engine.performAction(state, chooseSimpleAction(state));
      actions += 1;
      assert.ok(actions < 200, `hand ${hand + 1} did not terminate`);
    }
    const endingTotal =
      state.players.reduce((sum, player) => sum + player.stack, 0) +
      (state.carryPot || 0);
    assert.equal(endingTotal, startingTotal, `chip leak in hand ${hand + 1}`);
    assert.ok(state.players.every((player) => player.stack >= 0));
    if (state.summary.showdown) {
      const observed = state.players.flatMap((player) =>
        [player.holeCard, player.upCard, player.drawCard]
          .filter(Boolean)
          .map((entry) => entry.id)
      );
      observed.push(state.discardCard.id);
      observed.push(...state.deck.map((entry) => entry.id));
      assert.equal(new Set(observed).size, observed.length);
      assert.ok(observed.length <= 94);
    }
  }
});

test("the deck is reused across hands and only reshuffles when capacity is low", () => {
  const state = Engine.createGame({
    seed: 616,
    playerCount: 4,
    startingChips: 100000
  });
  Engine.startNextHand(state);
  assert.equal(state.reshuffledThisHand, true);
  assert.equal(state.deckCycle, 1);
  playHandToCompletion(state);

  const remainingBeforeSecondHand = state.deck.map((entry) => entry.id);
  Engine.startNextHand(state);
  assert.equal(state.reshuffledThisHand, false);
  assert.equal(state.deckCycle, 1);
  const firstDealt = state.players.find(
    (player) => player.holeCard
  ).holeCard.id;
  assert.ok(remainingBeforeSecondHand.includes(firstDealt));

  let hands = 2;
  while (state.deckCycle === 1 && hands < 30) {
    playHandToCompletion(state);
    Engine.startNextHand(state);
    hands += 1;
  }
  assert.ok(state.deckCycle >= 2);
  assert.ok(state.lastReshuffleHand);
});

test("zero-chip AI players are excluded from the next hand without rebuying", () => {
  const state = Engine.createGame({ seed: 707, playerCount: 4 });
  state.players[1].stack = 0;
  Engine.startNextHand(state);
  assert.equal(state.players[1].eliminated, true);
  assert.equal(state.players[1].stack, 0);
  assert.equal(state.players[1].holeCard, null);
  assert.equal(state.players[1].upCard, null);
  assert.equal(state.players[1].rebuys, 0);
  assert.equal(
    state.players.filter((player) => !player.eliminated).length,
    3
  );
  assert.equal(state.deck.length, 88);
});

test("human bust ends the table while AI bust does not", () => {
  const state = Engine.createGame({ seed: 808, playerCount: 4 });
  state.handNo = 1;
  state.players[1].stack = 0;
  assert.equal(Engine.updateEliminations(state), null);
  assert.equal(state.players[1].eliminated, true);
  assert.equal(state.tableOver, null);

  state.players[0].stack = 0;
  const over = Engine.updateEliminations(state);
  assert.equal(over.status, "lost");
  assert.equal(state.players[0].eliminated, true);
});

test("if every opponent is eliminated the human wins the table", () => {
  const state = Engine.createGame({ seed: 909, playerCount: 4 });
  state.handNo = 1;
  state.players.slice(1).forEach((player) => {
    player.stack = 0;
  });
  const over = Engine.updateEliminations(state);
  assert.equal(over.status, "won");
  assert.equal(state.players[0].eliminated, false);
});

test("online mode supports ten players and empty room seats", () => {
  const onlinePlayers = Array.from({ length: 10 }, (_, index) => ({
    id: `user-${index}`,
    name: `玩家${index + 1}`
  }));
  const tenPlayerState = Engine.createGame({
    seed: 1001,
    mode: "online",
    playerCount: 10,
    onlinePlayers
  });
  Engine.startNextHand(tenPlayerState);
  assert.equal(tenPlayerState.players.length, 10);
  assert.equal(tenPlayerState.deck.length, 74);
  assert.equal(tenPlayerState.players.every((player) => player.isHuman), true);

  const partialState = Engine.createGame({
    seed: 1002,
    mode: "online",
    playerCount: 4,
    onlinePlayers: [
      { id: "a", name: "甲" },
      null,
      { id: "b", name: "乙" },
      null
    ]
  });
  Engine.startNextHand(partialState);
  assert.equal(partialState.deck.length, 90);
  assert.equal(partialState.players[1].eliminated, true);
  assert.equal(partialState.players[2].upCard !== null, true);
});

test("online seat synchronization preserves chips and seats new players fresh", () => {
  const state = Engine.createGame({
    seed: 1003,
    mode: "online",
    playerCount: 4,
    onlinePlayers: [
      { id: "a", name: "甲" },
      { id: "b", name: "乙" },
      null,
      null
    ]
  });
  Engine.startNextHand(state);
  state.players[0].stack = 777;
  state.phase = "complete";
  Engine.syncOnlineSeats(state, [
    { id: "a", name: "甲改名" },
    { id: "b", name: "乙" },
    { id: "c", name: "丙" },
    null
  ]);
  assert.equal(state.players[0].name, "甲改名");
  assert.equal(state.players[0].stack, 777);
  assert.equal(state.players[2].id, "c");
  assert.equal(state.players[2].stack, 1000);
  assert.equal(state.players[3].eliminated, true);
});

test("wildcards are skipped when choosing the first bettor", () => {
  const state = Engine.createGame({ seed: 1101, playerCount: 4 });
  const wild = card("L", null, "A");
  const ace = card("A", "D", "A");
  state.dealerIndex = 0;
  state.players.forEach((player) => {
    player.upCard = card("5", "D", "A");
  });
  state.players[1].upCard = wild;
  state.players[2].upCard = ace;
  state.players[3].upCard = card("K", "S", "A");
  assert.equal(Engine.findOpeningPlayer(state, [1, 2, 3, 0]), 2);
  assert.equal(state.openingFallback, false);
});

test("all-wild opening falls back to the player after the dealer", () => {
  const state = Engine.createGame({
    seed: 1102,
    mode: "online",
    playerCount: 2,
    onlinePlayers: [
      { id: "a", name: "甲" },
      { id: "b", name: "乙" }
    ]
  });
  state.dealerIndex = 0;
  state.players.forEach((player) => {
    player.upCard = card("5", "D", "A");
  });
  state.players[0].upCard = card("L", null, "A");
  state.players[1].upCard = card("L", null, "B");
  assert.equal(Engine.findOpeningPlayer(state, [1, 0]), 1);
  assert.equal(state.openingFallback, true);
});

test("the third card determines the second betting opener and skips wildcards", () => {
  const state = Engine.createGame({
    seed: 1104,
    mode: "online",
    playerCount: 4,
    onlinePlayers: [
      { id: "a", name: "甲" },
      { id: "b", name: "乙" },
      { id: "c", name: "丙" },
      { id: "d", name: "丁" }
    ]
  });
  state.dealerIndex = 0;
  state.players[0].drawCard = card("L", null, "A");
  state.players[1].drawCard = card("A", "H", "A");
  state.players[2].drawCard = card("A", "S", "B");
  state.players[3].drawCard = card("K", "S", "A");
  assert.equal(Engine.findSecondOpeningPlayer(state, [0, 1, 2, 3]), 2);
  assert.equal(state.secondOpeningFallback, false);

  state.players.forEach((player, index) => {
    player.drawCard = card("L", null, index % 2 ? "B" : "A");
  });
  assert.equal(Engine.findSecondOpeningPlayer(state, [0, 1, 2, 3]), 1);
  assert.equal(state.secondOpeningFallback, true);
});

test("a first-round raise triggers a real reshuffle before the third card", () => {
  const raised = Engine.createGame({
    seed: 1105,
    playerCount: 4,
    startingChips: 100000
  });
  Engine.startNextHand(raised);
  const opener = raised.actorIndex;
  let legal = Engine.getLegalActions(raised, opener);
  Engine.performAction(raised, { type: "raise", amount: legal.raise.min });
  legal = Engine.getLegalActions(raised, raised.actorIndex);
  Engine.performAction(raised, {
    type: "raise",
    amount: legal.raise.min
  });
  while (raised.phase === "bet1") {
    Engine.performAction(raised, { type: "call" });
  }
  assert.equal(raised.firstRoundRaised, true);
  assert.equal(raised.midHandReshuffle, true);
  assert.ok(Number.isInteger(raised.secondOpenerIndex));

  const called = Engine.createGame({
    seed: 1106,
    playerCount: 4,
    startingChips: 100000
  });
  Engine.startNextHand(called);
  legal = Engine.getLegalActions(called, called.actorIndex);
  Engine.performAction(called, { type: "raise", amount: legal.raise.min });
  while (called.phase === "bet1") {
    Engine.performAction(called, { type: "call" });
  }
  assert.equal(called.firstRoundRaised, false);
  assert.equal(called.midHandReshuffle, false);
});

test("a unique winner collects the carried pot and resets it", () => {
  const state = Engine.createGame({
    seed: 1107,
    mode: "online",
    playerCount: 2,
    onlinePlayers: [
      { id: "a", name: "甲" },
      { id: "b", name: "乙" }
    ]
  });
  Engine.startNextHand(state);
  state.carryPot = 75;
  state.phase = "bet2";
  state.actorIndex = 0;
  state.currentBet = 10;
  state.minRaise = 10;
  state.actedThisRound = [];
  state.players.forEach((player) => {
    player.stack = 1000;
    player.handContribution = 100;
    player.roundContribution = 0;
    player.folded = false;
    player.allIn = false;
  });
  state.players[0].holeCard = card("A", "S", "A");
  state.players[0].upCard = card("A", "H", "A");
  state.players[0].drawCard = card("A", "C", "B");
  state.players[1].holeCard = card("K", "S", "A");
  state.players[1].upCard = card("Q", "S", "A");
  state.players[1].drawCard = card("J", "S", "A");
  Engine.performAction(state, { type: "call" });
  Engine.performAction(state, { type: "call" });
  assert.equal(state.summary.outrightWinner, 0);
  assert.equal(state.carryPot, 0);
  assert.equal(state.summary.carryPotIn, 75);
  assert.equal(state.summary.awards[0].amount, 295);
});

test("a tied showdown includes the legacy pot and splits immediately", () => {
  const state = Engine.createGame({
    seed: 1108,
    mode: "online",
    playerCount: 2,
    onlinePlayers: [
      { id: "a", name: "甲" },
      { id: "b", name: "乙" }
    ]
  });
  Engine.startNextHand(state);
  state.carryPot = 75;
  state.phase = "bet2";
  state.actorIndex = 0;
  state.currentBet = 10;
  state.minRaise = 10;
  state.actedThisRound = [];
  state.players.forEach((player) => {
    player.stack = 1000;
    player.handContribution = 100;
    player.roundContribution = 0;
    player.folded = false;
    player.allIn = false;
  });
  state.players[0].holeCard = card("A", "S", "A");
  state.players[0].upCard = card("K", "H", "A");
  state.players[0].drawCard = card("Q", "D", "A");
  state.players[1].holeCard = card("A", "H", "B");
  state.players[1].upCard = card("K", "C", "B");
  state.players[1].drawCard = card("Q", "S", "B");
  Engine.performAction(state, { type: "call" });
  Engine.performAction(state, { type: "call" });
  assert.equal(state.summary.outrightWinner, null);
  assert.equal(state.summary.tiedShowdown, true);
  assert.equal(state.summary.awards.length, 2);
  assert.equal(
    state.summary.awards.reduce((sum, award) => sum + award.amount, 0),
    295
  );
  assert.deepEqual(
    state.summary.awards.map((award) => award.amount).sort((a, b) => a - b),
    [147, 148]
  );
  assert.equal(state.carryPot, 0);
  assert.equal(state.summary.carryPotOut, 0);
});

test("public-information equity sums to 100 without peeking at opponent holes", () => {
  const state = Engine.createGame({
    seed: 1103,
    mode: "online",
    playerCount: 4,
    onlinePlayers: [
      { id: "self", name: "我" },
      { id: "b", name: "乙" },
      { id: "c", name: "丙" },
      { id: "d", name: "丁" }
    ]
  });
  Engine.startNextHand(state);
  const equity = Engine.estimateEquityByPlayer(state, 0, 180);
  assert.ok(equity);
  assert.equal(
    equity.players.reduce((sum, player) => sum + player.equity, 0),
    100
  );

  const swapped = Engine.clone(state);
  const firstOpponentHole = swapped.players[1].holeCard;
  swapped.players[1].holeCard = swapped.players[2].holeCard;
  swapped.players[2].holeCard = firstOpponentHole;
  const equityAfterSwap = Engine.estimateEquityByPlayer(swapped, 0, 180);
  assert.deepEqual(
    equityAfterSwap.players.map((entry) => [entry.playerId, entry.equity]),
    equity.players.map((entry) => [entry.playerId, entry.equity])
  );
});

test("configured bet cap limits raises without forcing an invalid all-in", () => {
  const state = Engine.createGame({
    seed: 1201,
    playerCount: 4,
    ante: 20,
    betCap: 60
  });
  Engine.startNextHand(state);
  const opener = state.actorIndex;
  const legal = Engine.getLegalActions(state, opener);
  assert.ok(legal.raise);
  assert.equal(legal.raise.max, 60);
  assert.equal(legal.allIn, null);
  Engine.performAction(state, { type: "raise", amount: 60 });
  const responder = state.actorIndex;
  const response = Engine.getLegalActions(state, responder);
  assert.equal(response.call.amount, 60);
  assert.equal(response.raise, null);
  assert.equal(response.allIn, null);
});

test("players can fold early before their betting turn but not after acting", () => {
  const state = Engine.createGame({ seed: 1301, playerCount: 5 });
  Engine.startNextHand(state);
  const opener = state.actorIndex;
  const earlyPlayer = [0, 1, 2, 3, 4].find((index) => index !== opener);
  assert.equal(Engine.getEarlyFoldEligibility(state, earlyPlayer), true);
  Engine.performEarlyFold(state, earlyPlayer);
  assert.equal(state.players[earlyPlayer].folded, true);
  assert.equal(state.players[earlyPlayer].lastAction, "提前弃牌");
  assert.equal(Engine.getEarlyFoldEligibility(state, earlyPlayer), false);

  const legal = Engine.getLegalActions(state, state.actorIndex);
  Engine.performAction(
    state,
    legal.call ? { type: "call" } : { type: "raise", amount: legal.raise.min }
  );
  const actedPlayer = state.players.find(
    (player) =>
      !player.folded &&
      !player.eliminated &&
      state.actedThisRound.includes(player.seat) &&
      player.seat !== state.actorIndex
  );
  if (actedPlayer) {
    assert.equal(
      Engine.getEarlyFoldEligibility(state, actedPlayer.seat),
      false
    );
  }
});
