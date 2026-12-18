// Suit Resonance, Cross-Suit Conjunctions, and Rank Escalation rules.

import { SUITS } from './config.js';

const CONJUNCTIONS = [
  {
    id: 'solar_flare',
    suits: ['ember', 'aether'],
    name: 'Solar Flare',
    detail: '+4 Pierce',
    pierce: 4,
    color: '#fb923c',
  },
  {
    id: 'windwall',
    suits: ['aegis', 'zephyr'],
    name: 'Windwall',
    detail: 'Reflect 4',
    reflect: 4,
    color: '#34d399',
  },
  {
    id: 'tempered_edge',
    suits: ['ember', 'aegis'],
    name: 'Tempered Edge',
    detail: '+3 Atk · +3 Ward',
    strike: 3,
    ward: 3,
    color: '#60a5fa',
  },
  {
    id: 'chrono_pulse',
    suits: ['zephyr', 'aether'],
    name: 'Chrono Pulse',
    detail: '+1 Flux · +2 HP',
    flux: 1,
    heal: 2,
    color: '#c084fc',
  },
];

export function evaluateTurnCombos(playedCards) {
  const counts = { ember: 0, aegis: 0, zephyr: 0, aether: 0 };
  for (const card of playedCards) {
    counts[card.suit] = (counts[card.suit] || 0) + 1;
  }

  const resonances = [];
  const conjunctions = [];
  let escalationSteps = 0;
  let twinSeals = 0;

  for (let i = 1; i < playedCards.length; i += 1) {
    if (playedCards[i].rank > playedCards[i - 1].rank) escalationSteps += 1;
    else if (playedCards[i].rank === playedCards[i - 1].rank) twinSeals += 1;
  }

  const bonus = {
    strike: 0,
    pierce: 0,
    ward: 0,
    riposte: 0,
    reflect: 0,
    heal: 0,
    draw: 0,
    flux: 0,
    scoreMult: 1,
  };

  for (const suitId of Object.keys(counts)) {
    if (counts[suitId] >= 2) {
      const suit = SUITS[suitId];
      resonances.push({
        id: `res_${suitId}`,
        name: suit.resonanceName,
        detail: suit.resonanceText,
        suit: suitId,
        color: suit.accent,
      });
      if (suitId === 'ember') bonus.strike += 4;
      if (suitId === 'aegis') {
        bonus.ward += 4;
        bonus.riposte += 2;
      }
      if (suitId === 'zephyr') {
        bonus.flux += 1;
        bonus.draw += 1;
      }
      if (suitId === 'aether') {
        bonus.pierce += 3;
        bonus.heal += 3;
      }
    }
  }

  for (const pair of CONJUNCTIONS) {
    if (counts[pair.suits[0]] >= 1 && counts[pair.suits[1]] >= 1) {
      conjunctions.push(pair);
      bonus.strike += pair.strike || 0;
      bonus.pierce += pair.pierce || 0;
      bonus.ward += pair.ward || 0;
      bonus.reflect += pair.reflect || 0;
      bonus.heal += pair.heal || 0;
      bonus.flux += pair.flux || 0;
    }
  }

  if (escalationSteps > 0) {
    bonus.strike += escalationSteps * 2;
    bonus.ward += escalationSteps * 1;
  }
  if (twinSeals > 0) {
    bonus.pierce += twinSeals * 3;
  }

  const totalTags = resonances.length + conjunctions.length + escalationSteps + twinSeals;
  bonus.scoreMult = 1 + totalTags * 0.25;

  const chips = [
    ...conjunctions.map((c) => ({ kind: 'conjunction', name: c.name, detail: c.detail, color: c.color })),
    ...resonances.map((r) => ({ kind: 'resonance', name: r.name, detail: r.detail, color: r.color })),
  ];
  if (escalationSteps > 0) {
    chips.push({
      kind: 'escalation',
      name: escalationSteps > 1 ? `Ascension x${escalationSteps}` : 'Ascension',
      detail: `+${escalationSteps * 2} Atk · +${escalationSteps} Wrd`,
      color: '#fbbf24',
    });
  }
  if (twinSeals > 0) {
    chips.push({
      kind: 'twin',
      name: 'Twin Seal',
      detail: `+${twinSeals * 3} Pierce`,
      color: '#f472b6',
    });
  }

  return { counts, resonances, conjunctions, escalationSteps, twinSeals, bonus, chips };
}

export function previewNewCombosWithCard(playedCards, candidateCard) {
  if (!candidateCard) return [];
  const before = evaluateTurnCombos(playedCards);
  const after = evaluateTurnCombos([...playedCards, candidateCard]);
  const prevKeys = new Set(before.chips.map((c) => `${c.kind}:${c.name}`));
  return after.chips.filter((c) => !prevKeys.has(`${c.kind}:${c.name}`));
}
