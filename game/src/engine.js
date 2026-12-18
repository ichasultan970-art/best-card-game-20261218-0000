// Core state machine, deterministic turn rules, combat projection, and resolution.

import { RULES, RIVALS, SUITS } from './config.js';
import { createRng, shuffleInPlace } from './random.js';
import { buildDeck } from './cards.js';
import { evaluateTurnCombos, previewNewCombosWithCard } from './combos.js';
import { planRivalTurn } from './ai.js';

export const PHASE = {
  TITLE: 'title',
  PLAYER_TURN: 'player_turn',
  CLASH: 'clash',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
};

function createFighter(name, hp, deck) {
  return {
    name,
    hp,
    maxHp: hp,
    ward: 0,
    flux: RULES.startFlux,
    maxFlux: RULES.startFlux,
    fluxUsed: 0,
    deck,
    hand: [],
    discard: [],
    tray: [],
    pendingEcho: 0,
    shatterIncoming: 0,
    score: 0,
  };
}

export function drawCards(fighter, count, rng) {
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    if (fighter.hand.length >= RULES.maxHand) break;
    if (fighter.deck.length === 0) {
      if (fighter.discard.length === 0) break;
      fighter.deck.push(...fighter.discard.splice(0, fighter.discard.length));
      shuffleInPlace(fighter.deck, rng);
    }
    const card = fighter.deck.pop();
    if (card) {
      card.echoApplied = 0;
      card.weakenedBy = 0;
      fighter.hand.push(card);
      drawn.push(card);
    }
  }
  return drawn;
}

export function createGameState(rivalId = 'rowan', seed = 7) {
  const rng = createRng(seed);
  const rivalCfg = RIVALS[rivalId] ?? RIVALS.rowan;
  const playerDeck = buildDeck(rng, null, 'p');
  const rivalDeck = buildDeck(rng, rivalCfg.suitBias, 'r');

  return {
    phase: PHASE.TITLE,
    seed,
    rng,
    rivalId: rivalCfg.id,
    round: 1,
    selectedHandIndex: 0,
    hoveredHandIndex: -1,
    cycleMode: false,
    cyclesLeft: RULES.cyclesPerTurn,
    showRulesModal: false,
    muted: false,
    combosLanded: 0,
    totalDamageDealt: 0,
    totalBlocked: 0,
    player: createFighter('Challenger', RULES.baseHp, playerDeck),
    rival: createFighter(rivalCfg.name, rivalCfg.hp, rivalDeck),
    rivalPlan: {
      committed: null,
      reserve: null,
      reserveRevealed: false,
      shatterPenalty: 0,
    },
    lastEvents: [],
    undoSnapshot: null,
    outcomeReason: '',
  };
}

export function beginMatch(state, rivalId = state.rivalId, seed = state.seed) {
  const fresh = createGameState(rivalId, seed);
  Object.assign(state, fresh);
  state.phase = PHASE.PLAYER_TURN;
  drawCards(state.player, RULES.handSize, state.rng);
  drawCards(state.rival, RULES.handSize, state.rng);
  planRivalTurn(state);
  state.lastEvents = [`Round 1: ${state.rival.name} telegraphs ${state.rivalPlan.committed ? state.rivalPlan.committed.name : 'Hold'}.`];
  return state;
}

export function canPlayHandCard(state, handIndex) {
  if (state.phase !== PHASE.PLAYER_TURN) return false;
  const card = state.player.hand[handIndex];
  if (!card) return false;
  if (state.player.tray.length >= RULES.maxTrayCards) return false;
  return card.cost <= state.player.flux;
}

function cloneUndoSnapshot(state) {
  return {
    playerHand: state.player.hand.map((c) => ({ ...c })),
    playerTray: state.player.tray.map((c) => ({ ...c })),
    playerFlux: state.player.flux,
    playerPendingEcho: state.player.pendingEcho,
    rivalWard: state.rival.ward,
    rivalCommitted: state.rivalPlan.committed ? { ...state.rivalPlan.committed } : null,
    rivalShatterPenalty: state.rivalPlan.shatterPenalty || 0,
    combosLanded: state.combosLanded,
    lastEvents: [...state.lastEvents],
  };
}

export function canUndoLastPlay(state) {
  return state.phase === PHASE.PLAYER_TURN && state.undoSnapshot !== null;
}

export function undoLastPlay(state) {
  if (!canUndoLastPlay(state)) return false;
  const snap = state.undoSnapshot;
  state.player.hand = snap.playerHand;
  state.player.tray = snap.playerTray;
  state.player.flux = snap.playerFlux;
  state.player.pendingEcho = snap.playerPendingEcho;
  state.rival.ward = snap.rivalWard;
  state.rivalPlan.committed = snap.rivalCommitted;
  state.rivalPlan.shatterPenalty = snap.rivalShatterPenalty;
  state.combosLanded = snap.combosLanded;
  state.lastEvents = snap.lastEvents;
  state.undoSnapshot = null;
  state.selectedHandIndex = Math.min(state.selectedHandIndex, Math.max(0, state.player.hand.length - 1));
  return true;
}

export function playPlayerCard(state, handIndex) {
  if (!canPlayHandCard(state, handIndex)) return null;
  const candidate = state.player.hand[handIndex];
  const prevComboInfo = evaluateTurnCombos(state.player.tray);
  const simulatedTray = [...state.player.tray, candidate];
  const simulatedCombos = evaluateTurnCombos(simulatedTray);
  const totalDrawEstimate = (candidate.draw || 0) + (simulatedCombos.bonus.draw - prevComboInfo.bonus.draw);
  state.undoSnapshot = totalDrawEstimate === 0 ? cloneUndoSnapshot(state) : null;

  const [card] = state.player.hand.splice(handIndex, 1);
  state.player.flux -= card.cost;
  card.echoApplied = state.player.pendingEcho;
  state.player.pendingEcho = 0;

  if (card.echo) {
    state.player.pendingEcho += card.echo;
  }

  state.player.tray.push(card);
  const nextComboInfo = evaluateTurnCombos(state.player.tray);

  const triggered = [];
  const prevNames = new Set(prevComboInfo.chips.map((c) => `${c.kind}:${c.name}`));
  for (const chip of nextComboInfo.chips) {
    if (!prevNames.has(`${chip.kind}:${chip.name}`)) {
      triggered.push(chip);
      state.combosLanded += 1;
    }
  }

  const bonusFluxDelta = nextComboInfo.bonus.flux - prevComboInfo.bonus.flux;
  const bonusDrawDelta = nextComboInfo.bonus.draw - prevComboInfo.bonus.draw;

  const totalFluxGain = (card.flux || 0) + bonusFluxDelta;
  if (totalFluxGain > 0) state.player.flux += totalFluxGain;

  const totalDraw = (card.draw || 0) + bonusDrawDelta;
  if (totalDraw > 0) drawCards(state.player, totalDraw, state.rng);

  if (card.weaken && state.rivalPlan.committed) {
    state.rivalPlan.committed.weakenedBy = (state.rivalPlan.committed.weakenedBy || 0) + card.weaken;
  }

  if (card.shatter) {
    let rem = card.shatter;
    if (state.rival.ward > 0) {
      const stripped = Math.min(state.rival.ward, rem);
      state.rival.ward -= stripped;
      rem -= stripped;
    }
    state.rivalPlan.shatterPenalty = (state.rivalPlan.shatterPenalty || 0) + rem;
  }

  if (state.selectedHandIndex >= state.player.hand.length) {
    state.selectedHandIndex = Math.max(0, state.player.hand.length - 1);
  }
  state.cycleMode = false;

  const note = triggered.length > 0
    ? `${card.name} triggers ${triggered.map((t) => t.name).join(' + ')}!`
    : `Played ${card.name} (${SUITS[card.suit].label} ${card.rank}).`;
  state.lastEvents.unshift(note);
  if (state.lastEvents.length > 4) state.lastEvents.length = 4;

  return { card, triggered, totalFluxGain, totalDraw };
}

export function cyclePlayerCard(state, handIndex) {
  if (state.phase !== PHASE.PLAYER_TURN) return false;
  if (state.cyclesLeft <= 0) return false;
  if (handIndex < 0 || handIndex >= state.player.hand.length) return false;
  if (state.player.deck.length === 0 && state.player.discard.length === 0) return false;

  const [discarded] = state.player.hand.splice(handIndex, 1);
  state.player.discard.push(discarded);
  drawCards(state.player, 1, state.rng);
  state.cyclesLeft -= 1;
  state.cycleMode = false;
  state.undoSnapshot = null;
  if (state.selectedHandIndex >= state.player.hand.length) {
    state.selectedHandIndex = Math.max(0, state.player.hand.length - 1);
  }
  state.lastEvents.unshift(`Cycled ${discarded.name} for a fresh draw.`);
  if (state.lastEvents.length > 4) state.lastEvents.length = 4;
  return true;
}

export function computeTrayStats(cards, combos) {
  const hasAether = cards.some((c) => c.suit === 'aether');
  let strike = 0;
  let pierce = 0;
  let ward = 0;
  let riposte = 0;
  let heal = 0;
  let weaken = 0;
  let shatter = 0;

  for (const card of cards) {
    const boost = card.echoApplied || 0;
    const weak = card.weakenedBy || 0;
    if (card.strike) strike += Math.max(0, card.strike + boost - weak);
    if (card.aetherPierce && hasAether) pierce += card.aetherPierce;
    if (card.drain) pierce += card.drain + boost;
    if (card.ward) ward += card.ward + (card.strike || card.drain ? 0 : boost);
    if (card.riposte) riposte += card.riposte;
    if (card.heal) heal += card.heal;
    if (card.weaken) weaken += card.weaken;
    if (card.shatter) shatter += card.shatter;
  }

  strike += combos.bonus.strike;
  pierce += combos.bonus.pierce;
  ward += combos.bonus.ward;
  riposte += combos.bonus.riposte;
  heal += combos.bonus.heal;

  return {
    strike,
    pierce,
    ward,
    riposte,
    reflect: combos.bonus.reflect,
    heal,
    weaken,
    shatter,
  };
}

export function getLivePreview(state) {
  const pCombos = evaluateTurnCombos(state.player.tray);
  const pStats = computeTrayStats(state.player.tray, pCombos);

  const visibleRival = state.rivalPlan.committed ? [state.rivalPlan.committed] : [];
  const rCombos = evaluateTurnCombos(visibleRival);
  const rVisible = computeTrayStats(visibleRival, rCombos);

  const rEffectiveWard = Math.max(
    0,
    state.rival.ward + Math.max(0, rVisible.ward - (state.rivalPlan.shatterPenalty || 0))
  );
  const pEffectiveWard = Math.max(0, state.player.ward + pStats.ward - rVisible.shatter);

  const pBlocked = Math.min(rEffectiveWard, pStats.strike);
  const pToRivalHp = (pStats.strike - pBlocked) + pStats.pierce;

  const rEffectiveStrike = Math.max(0, rVisible.strike);
  const rBlocked = Math.min(pEffectiveWard, rEffectiveStrike);
  const rToPlayerHp = (rEffectiveStrike - rBlocked) + rVisible.pierce;

  const hoverCard =
    state.hoveredHandIndex >= 0 && state.hoveredHandIndex < state.player.hand.length
      ? state.player.hand[state.hoveredHandIndex]
      : null;
  const hoverCombos =
    hoverCard && canPlayHandCard(state, state.hoveredHandIndex)
      ? previewNewCombosWithCard(state.player.tray, hoverCard)
      : [];

  return {
    playerCombos: pCombos,
    playerStats: pStats,
    rivalVisibleStats: rVisible,
    playerEffectiveWard: pEffectiveWard,
    rivalEffectiveWard: rEffectiveWard,
    projectedDamageToRival: pToRivalHp,
    projectedDamageToPlayer: rToPlayerHp,
    hoverCombos,
  };
}

export function resolveClashRound(state) {
  if (state.phase !== PHASE.PLAYER_TURN) return null;

  const pCombos = evaluateTurnCombos(state.player.tray);
  const pStats = computeTrayStats(state.player.tray, pCombos);

  const rivalCards = [];
  if (state.rivalPlan.committed) rivalCards.push(state.rivalPlan.committed);
  if (state.rivalPlan.reserve) {
    rivalCards.push(state.rivalPlan.reserve);
    state.rivalPlan.reserveRevealed = true;
  }

  let rEcho = 0;
  for (const rc of rivalCards) {
    rc.echoApplied = rEcho;
    rEcho = rc.echo || 0;
  }
  const rCombos = evaluateTurnCombos(rivalCards);
  const rStats = computeTrayStats(rivalCards, rCombos);

  if (rStats.draw > 0) drawCards(state.rival, rStats.draw, state.rng);
  if (rStats.weaken > 0 && state.player.tray.length > 0) {
    pStats.strike = Math.max(0, pStats.strike - rStats.weaken);
  }

  const playerWardTotal = Math.max(0, state.player.ward + pStats.ward - rStats.shatter);
  const rivalWardTotal = Math.max(0, state.rival.ward + Math.max(0, rStats.ward - (state.rivalPlan.shatterPenalty || 0)));

  const playerBlocked = Math.min(playerWardTotal, rStats.strike);
  const rivalBlocked = Math.min(rivalWardTotal, pStats.strike);

  let dmgToRival = (pStats.strike - rivalBlocked) + pStats.pierce;
  let dmgToPlayer = (rStats.strike - playerBlocked) + rStats.pierce;

  if (rStats.strike > 0) {
    dmgToRival += pStats.riposte + (playerBlocked > 0 ? pStats.reflect : 0);
  }
  if (pStats.strike > 0 && rStats.riposte > 0) {
    dmgToPlayer += rStats.riposte;
  }

  state.rival.ward = Math.max(0, rivalWardTotal - pStats.strike);
  state.player.ward = Math.max(0, playerWardTotal - rStats.strike);

  state.rival.hp = Math.max(0, state.rival.hp - dmgToRival);
  state.player.hp = Math.max(0, state.player.hp - dmgToPlayer);

  if (pStats.heal > 0 && state.player.hp > 0) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + pStats.heal);
  }
  if (rStats.heal > 0 && state.rival.hp > 0) {
    state.rival.hp = Math.min(state.rival.maxHp, state.rival.hp + rStats.heal);
  }

  state.totalDamageDealt += dmgToRival;
  state.totalBlocked += playerBlocked;

  const roundScore = Math.round(
    (dmgToRival * 45 + playerBlocked * 25 + pStats.heal * 20 + pCombos.chips.length * 60) * pCombos.bonus.scoreMult
  );
  state.player.score += roundScore;
  state.rival.score += Math.round(dmgToPlayer * 35 + rivalBlocked * 20);

  // Move played cards to discard piles
  state.player.discard.push(...state.player.tray.splice(0, state.player.tray.length));
  state.rival.discard.push(...rivalCards);

  const summary = {
    dmgToRival,
    dmgToPlayer,
    playerBlocked,
    rivalBlocked,
    roundScore,
    playerCombos: pCombos.chips,
    rivalCards,
    rivalCombos: rCombos.chips,
  };

  if (state.rival.hp <= 0 && (state.player.hp > 0 || dmgToRival >= dmgToPlayer)) {
    state.player.score += state.player.hp * 40 + 350;
    state.phase = PHASE.VICTORY;
    state.outcomeReason = `Defeated ${state.rival.name} in Round ${state.round} with ${state.combosLanded} combos!`;
    return summary;
  }

  if (state.player.hp <= 0) {
    state.phase = PHASE.DEFEAT;
    state.outcomeReason = `${state.rival.name} overwhelmed your defenses in Round ${state.round}.`;
    return summary;
  }

  // Advance to next round
  state.round += 1;
  const nextFlux = Math.min(RULES.maxFlux, RULES.startFlux + state.round - 1);
  state.player.maxFlux = nextFlux;
  state.player.flux = nextFlux;
  state.player.pendingEcho = 0;
  state.cyclesLeft = RULES.cyclesPerTurn;
  state.undoSnapshot = null;

  state.rival.maxFlux = nextFlux;
  state.rival.flux = nextFlux;
  state.rival.fluxUsed = 0;

  drawCards(state.player, RULES.handSize - state.player.hand.length, state.rng);
  drawCards(state.rival, RULES.handSize - state.rival.hand.length, state.rng);
  planRivalTurn(state);

  state.selectedHandIndex = Math.min(state.selectedHandIndex, Math.max(0, state.player.hand.length - 1));
  state.lastEvents.unshift(`Clash: Dealt ${dmgToRival} DMG, Blocked ${playerBlocked}.`);
  if (state.lastEvents.length > 4) state.lastEvents.length = 4;

  return summary;
}
