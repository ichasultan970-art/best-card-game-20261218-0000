// Real-engine deterministic screenshot stager for ?shot=table|title|win|loss&seed=7.

import { RULES, SUITS } from './config.js';
import { evaluateTurnCombos } from './combos.js';
import { beginMatch, canPlayHandCard, computeTrayStats, PHASE, playPlayerCard, resolveClashRound } from './engine.js';
import { spawnArc, spawnBurst, spawnDefeatEmbers, spawnFloatingText, spawnVictoryFlourish, stepFx } from './anim.js';

function pickGreedyPlayerCardIndex(state) {
  let bestIdx = -1;
  let bestVal = -Infinity;
  for (let i = 0; i < state.player.hand.length; i += 1) {
    if (!canPlayHandCard(state, i)) continue;
    const card = state.player.hand[i];
    const nextTray = [...state.player.tray, card];
    const combos = evaluateTurnCombos(nextTray);
    const stats = computeTrayStats(nextTray, combos);
    const value = stats.strike * 1.4 + stats.pierce * 1.7 + stats.ward * 1.1 + stats.heal * 1.3 + (card.draw || 0) * 2.5 + (card.flux || 0) * 3.0 + (card.weaken || 0) * 1.5 + combos.chips.length * 4;
    if (value > bestVal) {
      bestVal = value;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function playOptimalPlayerTurn(state, maxCards = RULES.maxTrayCards) {
  let played = 0;
  while (state.phase === PHASE.PLAYER_TURN && played < maxCards) {
    const idx = pickGreedyPlayerCardIndex(state);
    if (idx === -1) break;
    playPlayerCard(state, idx);
    played += 1;
  }
}

export function stageShotScene(shotName, seed, state, fx) {
  if (shotName === 'title') {
    beginMatch(state, 'sol', seed);
    state.phase = PHASE.TITLE;
    return;
  }

  if (shotName === 'table') {
    beginMatch(state, 'sol', seed);
    for (let r = 0; r < 2 && state.phase === PHASE.PLAYER_TURN; r += 1) {
      playOptimalPlayerTurn(state, 3);
      resolveClashRound(state);
    }
    if (state.phase === PHASE.PLAYER_TURN) {
      // Play cards that leave >= 1 Flux and 3+ cards in hand while triggering a real combo.
      let played = 0;
      while (state.phase === PHASE.PLAYER_TURN && played < 2 && state.player.hand.length > 3) {
        const idx = state.player.hand.findIndex((c, i) => canPlayHandCard(state, i) && state.player.flux - c.cost >= 1);
        if (idx === -1) break;
        playPlayerCard(state, idx);
        played += 1;
      }
      state.hoveredHandIndex = Math.min(1, Math.max(0, state.player.hand.length - 1));
      state.selectedHandIndex = state.hoveredHandIndex;
      const last = state.player.tray[state.player.tray.length - 1];
      const accent = last ? SUITS[last.suit].accent : '#fbbf24';
      spawnBurst(fx, 640, 395, accent, 22, 200);
      spawnArc(fx, 635, 345, 760, 212, '#34d399');
      const combos = evaluateTurnCombos(state.player.tray);
      if (combos.chips.length > 0) {
        spawnFloatingText(fx, 430, 232, `${combos.chips[0].name.toUpperCase()}!`, combos.chips[0].color);
      }
      stepFx(fx, 0.14);
    }
    return;
  }

  if (shotName === 'win') {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      beginMatch(state, 'rowan', seed + attempt);
      for (let r = 0; r < 18 && state.phase === PHASE.PLAYER_TURN; r += 1) {
        playOptimalPlayerTurn(state, RULES.maxTrayCards);
        resolveClashRound(state);
      }
      if (state.phase === PHASE.VICTORY) break;
    }
    spawnVictoryFlourish(fx);
    stepFx(fx, 0.22);
    return;
  }

  if (shotName === 'loss') {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      beginMatch(state, 'sol', seed + attempt);
      for (let r = 0; r < 18 && state.phase === PHASE.PLAYER_TURN; r += 1) {
        // Play only non-ward low cards so the rival's real AI claims a genuine victory.
        const idx = state.player.hand.findIndex((c, i) => canPlayHandCard(state, i) && !c.ward && !c.heal);
        if (idx >= 0) playPlayerCard(state, idx);
        resolveClashRound(state);
      }
      if (state.phase === PHASE.DEFEAT) break;
    }
    spawnDefeatEmbers(fx);
    stepFx(fx, 0.24);
  }
}
