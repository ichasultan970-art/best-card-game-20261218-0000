// Core constants, suit definitions, and AI rival personas for Fourfold Crown.

export const TABLE_WIDTH = 1280;
export const TABLE_HEIGHT = 800;

export const RULES = {
  baseHp: 28,
  startFlux: 3,
  maxFlux: 5,
  handSize: 5,
  maxHand: 7,
  maxTrayCards: 4,
  cyclesPerTurn: 1,
};

export const SUITS = {
  ember: {
    id: 'ember',
    label: 'Ember',
    role: 'Strike & Shatter',
    color: '#ef4444',
    accent: '#fb923c',
    tint: 'rgba(239, 68, 68, 0.16)',
    resonanceName: 'Wildfire',
    resonanceText: '+4 Strike',
  },
  aegis: {
    id: 'aegis',
    label: 'Aegis',
    role: 'Ward & Riposte',
    color: '#3b82f6',
    accent: '#93c5fd',
    tint: 'rgba(59, 130, 246, 0.16)',
    resonanceName: 'Phalanx',
    resonanceText: '+4 Ward, +2 Riposte',
  },
  zephyr: {
    id: 'zephyr',
    label: 'Zephyr',
    role: 'Draw, Flux & Disrupt',
    color: '#10b981',
    accent: '#6ee7b7',
    tint: 'rgba(16, 185, 129, 0.16)',
    resonanceName: 'Tailwind',
    resonanceText: '+1 Flux & Draw 1',
  },
  aether: {
    id: 'aether',
    label: 'Aether',
    role: 'Drain & Echo',
    color: '#a855f7',
    accent: '#f59e0b',
    tint: 'rgba(168, 85, 247, 0.16)',
    resonanceName: 'Convergence',
    resonanceText: '+3 Pierce Drain',
  },
};

export const SUIT_ORDER = ['ember', 'aegis', 'zephyr', 'aether'];

export const RIVALS = {
  rowan: {
    id: 'rowan',
    name: 'Rowan the Herald',
    epithet: 'Balanced Tactician',
    hp: 26,
    aggro: 1.0,
    guard: 1.0,
    disrupt: 1.0,
    suitBias: { ember: 0, aegis: 0, zephyr: 0, aether: 0 },
    crest: 'herald',
    accent: '#e2b857',
  },
  vesper: {
    id: 'vesper',
    name: 'Vesper of the Vault',
    epithet: 'Bastion Strategist',
    hp: 30,
    aggro: 0.78,
    guard: 1.45,
    disrupt: 1.15,
    suitBias: { ember: -1, aegis: 2, zephyr: 1, aether: 0 },
    crest: 'vault',
    accent: '#60a5fa',
  },
  sol: {
    id: 'sol',
    name: 'Sol of the Ash',
    epithet: 'Pyromancer Duelist',
    hp: 26,
    aggro: 1.45,
    guard: 0.75,
    disrupt: 0.9,
    suitBias: { ember: 2, aegis: -1, zephyr: 0, aether: 2 },
    crest: 'ash',
    accent: '#fb7185',
  },
};

export const RIVAL_ORDER = ['rowan', 'vesper', 'sol'];
