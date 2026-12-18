// Original card catalog, deck builder, and concise card effect labels.

import { shuffleInPlace } from './random.js';

export const CARD_TEMPLATES = [
  {
    key: 'cinder_dart',
    name: 'Cinder Dart',
    suit: 'ember',
    cost: 1,
    rank: 3,
    strike: 4,
    art: 'dart',
    hint: '4 Strike',
  },
  {
    key: 'pyre_lance',
    name: 'Pyre Lance',
    suit: 'ember',
    cost: 2,
    rank: 6,
    strike: 7,
    aetherPierce: 2,
    art: 'lance',
    hint: '7 Strike · +2 if Aether',
  },
  {
    key: 'magma_surge',
    name: 'Magma Surge',
    suit: 'ember',
    cost: 3,
    rank: 9,
    strike: 10,
    shatter: 3,
    art: 'surge',
    hint: 'Shatter 3 · 10 Strike',
  },
  {
    key: 'iron_buckler',
    name: 'Iron Buckler',
    suit: 'aegis',
    cost: 1,
    rank: 2,
    ward: 5,
    art: 'buckler',
    hint: '+5 Ward',
  },
  {
    key: 'spire_bulwark',
    name: 'Spire Bulwark',
    suit: 'aegis',
    cost: 2,
    rank: 5,
    ward: 7,
    riposte: 3,
    art: 'spire',
    hint: '+7 Ward · 3 Riposte',
  },
  {
    key: 'citadel_vow',
    name: 'Citadel Vow',
    suit: 'aegis',
    cost: 3,
    rank: 8,
    ward: 10,
    heal: 2,
    art: 'citadel',
    hint: '+10 Ward · +2 HP',
  },
  {
    key: 'slipstream',
    name: 'Slipstream',
    suit: 'zephyr',
    cost: 0,
    rank: 2,
    draw: 1,
    flux: 1,
    art: 'slipstream',
    hint: 'Draw 1 · +1 Flux',
  },
  {
    key: 'quell_gust',
    name: 'Quell Gust',
    suit: 'zephyr',
    cost: 1,
    rank: 4,
    weaken: 3,
    draw: 1,
    art: 'gust',
    hint: 'Rival -3 Atk · Draw 1',
  },
  {
    key: 'tempest_feint',
    name: 'Tempest Feint',
    suit: 'zephyr',
    cost: 2,
    rank: 7,
    strike: 4,
    shatter: 4,
    draw: 1,
    art: 'feint',
    hint: 'Shatter 4 · 4 Atk · Draw',
  },
  {
    key: 'starlight_echo',
    name: 'Starlight Echo',
    suit: 'aether',
    cost: 1,
    rank: 4,
    echo: 3,
    ward: 2,
    art: 'echo',
    hint: 'Next +3 Power · +2 Ward',
  },
  {
    key: 'umbral_leech',
    name: 'Umbral Leech',
    suit: 'aether',
    cost: 2,
    rank: 6,
    drain: 4,
    heal: 3,
    art: 'leech',
    hint: '4 Pierce · +3 HP',
  },
  {
    key: 'astral_decree',
    name: 'Astral Decree',
    suit: 'aether',
    cost: 3,
    rank: 9,
    strike: 6,
    ward: 6,
    draw: 1,
    art: 'decree',
    hint: '6 Atk · +6 Ward · Draw',
  },
];

export function getCardTemplate(key) {
  return CARD_TEMPLATES.find((c) => c.key === key) ?? CARD_TEMPLATES[0];
}

export function buildDeck(rng, suitBias = null, prefix = 'p') {
  const deck = [];
  let seq = 1;
  for (const tpl of CARD_TEMPLATES) {
    const bias = suitBias ? (suitBias[tpl.suit] ?? 0) : 0;
    const copies = Math.max(1, 2 + (bias > 0 && tpl.cost <= 2 ? 1 : bias < 0 && tpl.cost >= 2 ? -1 : 0));
    for (let c = 0; c < copies; c += 1) {
      deck.push({
        ...tpl,
        uid: `${prefix}-${seq}`,
        echoApplied: 0,
        weakenedBy: 0,
      });
      seq += 1;
    }
  }
  while (deck.length < 24) {
    const extra = CARD_TEMPLATES[deck.length % CARD_TEMPLATES.length];
    deck.push({
      ...extra,
      uid: `${prefix}-${seq}`,
      echoApplied: 0,
      weakenedBy: 0,
    });
    seq += 1;
  }
  if (deck.length > 24) deck.length = 24;
  return shuffleInPlace(deck, rng);
}

export function formatCardBadges(card) {
  const badges = [];
  const boost = card.echoApplied || 0;
  const weak = card.weakenedBy || 0;
  if (card.strike) {
    const val = Math.max(0, card.strike + boost - weak);
    badges.push({ kind: 'strike', text: `${val} ATK` });
  }
  if (card.drain) {
    badges.push({ kind: 'pierce', text: `${card.drain + boost} PRC` });
  }
  if (card.ward) {
    const val = card.ward + (card.strike || card.drain ? 0 : boost);
    badges.push({ kind: 'ward', text: `+${val} WRD` });
  }
  if (card.shatter) badges.push({ kind: 'shatter', text: `-${card.shatter} WRD` });
  if (card.weaken) badges.push({ kind: 'disrupt', text: `-${card.weaken} FOE` });
  if (card.riposte) badges.push({ kind: 'riposte', text: `${card.riposte} RIP` });
  if (card.echo) badges.push({ kind: 'echo', text: `+${card.echo} ECHO` });
  if (card.heal) badges.push({ kind: 'heal', text: `+${card.heal} HP` });
  if (card.draw) badges.push({ kind: 'draw', text: `+${card.draw} CRD` });
  if (card.flux) badges.push({ kind: 'flux', text: `+${card.flux} FLX` });
  return badges;
}
