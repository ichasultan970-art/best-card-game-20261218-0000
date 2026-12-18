// Opponent AI planner: picks an optimal 1-2 card sequence within Flux, sets Telegraph + Reserve.

import { RIVALS } from './config.js';
import { evaluateTurnCombos } from './combos.js';

function scorePlan(cards, state, rivalCfg) {
  if (cards.length === 0) return -100;
  let totalCost = 0;
  let echoPending = 0;
  let strike = 0;
  let pierce = 0;
  let ward = 0;
  let heal = 0;
  let riposte = 0;
  let shatter = 0;
  let weaken = 0;
  let draw = 0;
  let bonusFlux = 0;

  const hasAether = cards.some((c) => c.suit === 'aether');
  for (const card of cards) {
    totalCost += card.cost;
    const boost = echoPending;
    echoPending = 0;
    if (card.strike) strike += card.strike + boost;
    if (card.aetherPierce && hasAether) pierce += card.aetherPierce;
    if (card.drain) pierce += card.drain + boost;
    if (card.ward) ward += card.ward + (card.strike || card.drain ? 0 : boost);
    if (card.echo) echoPending += card.echo;
    if (card.heal) heal += card.heal;
    if (card.riposte) riposte += card.riposte;
    if (card.shatter) shatter += card.shatter;
    if (card.weaken) weaken += card.weaken;
    if (card.draw) draw += card.draw;
    if (card.flux) bonusFlux += card.flux;
  }

  if (totalCost > state.rival.flux + bonusFlux) return -999;

  const combos = evaluateTurnCombos(cards);
  strike += combos.bonus.strike;
  pierce += combos.bonus.pierce;
  ward += combos.bonus.ward;
  heal += combos.bonus.heal;
  riposte += combos.bonus.riposte;

  const playerWardAfterShatter = Math.max(0, state.player.ward - shatter);
  const blocked = Math.min(playerWardAfterShatter, strike);
  const expectedHpDmg = (strike - blocked) + pierce;
  const lethalBonus = expectedHpDmg >= state.player.hp ? 45 : 0;

  const hpUrgency = state.rival.hp <= 12 ? 1.35 : 1.0;
  const attackScore = expectedHpDmg * 2.1 * rivalCfg.aggro + blocked * 0.65;
  const defenseScore = (ward * 1.35 + riposte * 1.2 + heal * 1.7 * hpUrgency) * rivalCfg.guard;
  const disruptScore = (weaken * 1.4 + shatter * 0.8 + draw * 1.8) * rivalCfg.disrupt;
  const comboScore = combos.chips.length * 3.5;

  return lethalBonus + attackScore + defenseScore + disruptScore + comboScore;
}

export function planRivalTurn(state) {
  const rivalCfg = RIVALS[state.rivalId] ?? RIVALS.rowan;
  const hand = state.rival.hand;
  let bestScore = -Infinity;
  let bestSeq = [];

  for (let i = 0; i < hand.length; i += 1) {
    const first = hand[i];
    if (first.cost <= state.rival.flux) {
      const s1 = scorePlan([first], state, rivalCfg);
      if (s1 > bestScore) {
        bestScore = s1;
        bestSeq = [i];
      }
      const availFlux = state.rival.flux - first.cost + (first.flux || 0);
      for (let j = 0; j < hand.length; j += 1) {
        if (i === j) continue;
        const second = hand[j];
        if (second.cost <= availFlux) {
          const s2 = scorePlan([first, second], state, rivalCfg);
          if (s2 > bestScore) {
            bestScore = s2;
            bestSeq = [i, j];
          }
        }
      }
    }
  }

  if (bestSeq.length === 0) {
    state.rivalPlan = {
      committed: null,
      reserve: null,
      extraDraw: 0,
      shatterPenalty: 0,
    };
    return state.rivalPlan;
  }

  const pickedCards = bestSeq.map((idx) => ({ ...hand[idx], echoApplied: 0, weakenedBy: 0 }));
  const removeIndices = [...bestSeq].sort((a, b) => b - a);
  for (const idx of removeIndices) {
    hand.splice(idx, 1);
  }

  const committed = pickedCards[0];
  const reserve = pickedCards[1] ?? null;

  let spent = committed.cost + (reserve ? reserve.cost : 0);
  spent = Math.min(state.rival.flux, spent);
  state.rival.fluxUsed = spent;

  state.rivalPlan = {
    committed,
    reserve,
    reserveRevealed: false,
    shatterPenalty: 0,
  };
  return state.rivalPlan;
}
