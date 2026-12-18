// DOM and SVG table renderer for Fourfold Crown: cards, suit crests, table zones, and overlays.

import { RIVAL_ORDER, RIVALS, SUIT_ORDER, SUITS } from './config.js';
import { CARD_TEMPLATES, formatCardBadges } from './cards.js';
import { previewNewCombosWithCard } from './combos.js';
import { canPlayHandCard, canUndoLastPlay, getLivePreview, PHASE } from './engine.js';

function uiIconSvg(kind, size = 14) {
  if (kind === 'shield') {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-icon" aria-hidden="true"><path d="M12 2 L20 5 V12 C20 17.5 16 21 12 22.5 C8 21 4 17.5 4 12 V5 Z" fill="#60a5fa" stroke="#eff6ff" stroke-width="1.8"/></svg>`;
  }
  if (kind === 'sword') {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-icon" aria-hidden="true"><path d="M19 3 L21 5 L10 16 L12 18 L10.5 19.5 L8 17 L5 20 L4 19 L7 16 L4.5 13.5 L6 12 L8 14 Z" fill="#fb923c" stroke="#fef3c7" stroke-width="1.2"/></svg>`;
  }
  if (kind === 'sound-on') {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-icon" aria-hidden="true"><path d="M4 9 H8 L14 4 V20 L8 15 H4 Z" fill="#e2e8f0"/><path d="M17 8 C18.8 10 18.8 14 17 16 M19.5 5.5 C22.5 9 22.5 15 19.5 18.5" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-icon" aria-hidden="true"><path d="M4 9 H8 L14 4 V20 L8 15 H4 Z" fill="#64748b"/><path d="M17 9 L21 15 M21 9 L17 15" stroke="#f87171" stroke-width="2.2" stroke-linecap="round"/></svg>`;
}

function suitIconSvg(suitId, size = 24) {
  const s = SUITS[suitId];
  if (suitId === 'ember') {
    return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
      <path d="M16 2 L27 16 L16 30 L5 16 Z" fill="${s.color}" stroke="#fde68a" stroke-width="1.8"/>
      <path d="M16 8 C19 13 22 15 20 21 C19 24 16 25 16 25 C16 25 13 24 12 20 C11 16 14 13 16 8 Z" fill="#fef08a"/>
    </svg>`;
  }
  if (suitId === 'aegis') {
    return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
      <path d="M16 3 L27 7 V16 C27 23 21 28 16 30 C11 28 5 23 5 16 V7 Z" fill="${s.color}" stroke="#dbeafe" stroke-width="1.8"/>
      <path d="M16 7 V25 M9 14 H23" stroke="#eff6ff" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`;
  }
  if (suitId === 'zephyr') {
    return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="rgba(16,185,129,0.22)" stroke="#6ee7b7" stroke-width="1.6"/>
      <path d="M6 19 C11 9 20 6 27 8 C22 12 21 15 25 20 C18 18 13 21 8 25 Z" fill="${s.color}" stroke="#d1fae5" stroke-width="1.5"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
    <path d="M16 2 L19.5 12.5 L30 16 L19.5 19.5 L16 30 L12.5 19.5 L2 16 L12.5 12.5 Z" fill="${s.color}" stroke="#fde68a" stroke-width="1.6"/>
    <circle cx="16" cy="16" r="4" fill="#fef08a"/>
  </svg>`;
}

function cardCenterArtSvg(card) {
  const s = SUITS[card.suit];
  const shapes = {
    dart: `<polygon points="32,8 50,24 38,32 45,52 19,36 27,26" fill="${s.accent}" stroke="#fef3c7" stroke-width="2"/>`,
    lance: `<path d="M16 50 L46 10 L50 18 L24 52 Z" fill="${s.color}" stroke="#fde68a" stroke-width="2"/><circle cx="44" cy="14" r="6" fill="#fef08a"/>`,
    surge: `<path d="M10 48 L22 14 L32 28 L42 10 L54 48 Z" fill="${s.color}" stroke="#fed7aa" stroke-width="2"/><circle cx="32" cy="36" r="8" fill="#fde047"/>`,
    buckler: `<circle cx="32" cy="32" r="21" fill="${s.color}" stroke="#e0f2fe" stroke-width="2.5"/><circle cx="32" cy="32" r="10" fill="#1e3a8a" stroke="#93c5fd" stroke-width="2"/>`,
    spire: `<path d="M18 52 L22 18 L32 8 L42 18 L46 52 Z" fill="${s.color}" stroke="#dbeafe" stroke-width="2"/><rect x="28" y="28" width="8" height="24" fill="#eff6ff"/>`,
    citadel: `<path d="M12 52 V24 H20 V14 L32 8 L44 14 V24 H52 V52 Z" fill="${s.color}" stroke="#fef08a" stroke-width="2"/><path d="M26 52 V34 H38 V52 Z" fill="#172554"/>`,
    slipstream: `<path d="M8 38 Q26 10 54 18 Q36 28 50 42 Q26 32 8 38 Z" fill="${s.color}" stroke="#d1fae5" stroke-width="2"/>`,
    gust: `<path d="M12 22 H46 A6 6 0 1 0 40 14 M10 34 H50 A6 6 0 1 1 44 44 M18 44 H36" fill="none" stroke="#6ee7b7" stroke-width="3.5" stroke-linecap="round"/>`,
    feint: `<path d="M12 46 L48 14 M22 14 L50 14 L46 42" fill="none" stroke="#34d399" stroke-width="3.5" stroke-linecap="round"/><circle cx="24" cy="36" r="8" fill="rgba(16,185,129,0.35)" stroke="#d1fae5" stroke-width="2"/>`,
    echo: `<circle cx="32" cy="32" r="19" fill="none" stroke="#c084fc" stroke-width="2.5" stroke-dasharray="6 4"/><circle cx="32" cy="32" r="10" fill="${s.color}" stroke="#fde68a" stroke-width="2"/>`,
    leech: `<path d="M32 10 C45 18 48 36 32 52 C16 36 19 18 32 10 Z" fill="${s.color}" stroke="#f5d0fe" stroke-width="2"/><circle cx="32" cy="31" r="7" fill="#fbbf24"/>`,
    decree: `<path d="M14 44 L18 18 L28 28 L32 12 L36 28 L46 18 L50 44 Z" fill="${s.color}" stroke="#fde68a" stroke-width="2.2"/><rect x="14" y="45" width="36" height="6" rx="2" fill="#fbbf24"/>`,
  };
  return `<svg viewBox="0 0 64 64" class="card-art-svg" aria-hidden="true">
    <defs>
      <radialGradient id="glow-${card.art}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${s.accent}" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="${s.color}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="28" fill="url(#glow-${card.art})"/>
    ${shapes[card.art] || ''}
  </svg>`;
}

function renderCardHtml(card, options = {}) {
  const {
    handIndex = -1,
    playable = true,
    selected = false,
    comboReady = false,
    compact = false,
    keyHint = '',
    angleDeg = 0,
    liftPx = 0,
    isRival = false,
  } = options;

  const s = SUITS[card.suit];
  const badges = formatCardBadges(card);
  const badgeHtml = badges
    .map((b) => `<span class="effect-chip chip-${b.kind}">${b.text}</span>`)
    .join('');

  const weakenTag = card.weakenedBy > 0
    ? `<span class="card-debuff">-${card.weakenedBy}</span>`
    : '';
  const echoTag = card.echoApplied > 0
    ? `<span class="card-buff">+${card.echoApplied}</span>`
    : '';

  const classes = [
    'game-card',
    `suit-${card.suit}`,
    compact ? 'card-compact' : 'card-hand',
    playable ? 'is-playable' : 'is-locked',
    selected ? 'is-selected' : '',
    comboReady ? 'is-combo-ready' : '',
    isRival ? 'is-rival-card' : '',
  ].filter(Boolean).join(' ');

  const styleAttr = compact
    ? ''
    : `style="--fan-angle:${angleDeg.toFixed(2)}deg;--fan-lift:${liftPx.toFixed(1)}px;--card-idx:${Math.max(0, handIndex)}"`;

  const dataAttrs = handIndex >= 0
    ? `data-hand-index="${handIndex}" draggable="${playable ? 'true' : 'false'}"`
    : '';

  return `<button type="button" class="${classes}" ${dataAttrs} ${styleAttr} aria-label="${card.name}, ${s.label} suit, cost ${card.cost}, rank ${card.rank}, ${card.hint}">
    <span class="card-top-row">
      <span class="cost-orb" title="Flux Cost">${card.cost}</span>
      <span class="suit-emblem" title="${s.label}">${suitIconSvg(card.suit, compact ? 20 : 24)}</span>
      <span class="rank-pill" title="Card Rank">${card.rank}${echoTag}${weakenTag}</span>
    </span>
    <span class="card-art-frame">
      ${cardCenterArtSvg(card)}
      <span class="card-art-suit-mark">${suitIconSvg(card.suit, compact ? 15 : 18)}</span>
    </span>
    <span class="card-name">${card.name}</span>
    <span class="card-badges">${badgeHtml}</span>
    ${comboReady ? '<span class="combo-tag">COMBO</span>' : ''}
    ${keyHint ? `<span class="key-badge">${keyHint}</span>` : ''}
  </button>`;
}

function renderCardBackHtml(index = 0, mini = false, label = '') {
  const angle = mini ? 0 : (index - 2) * 3.5;
  return `<div class="card-back ${mini ? 'card-back-mini' : ''}" style="--back-angle:${angle}deg">
    <div class="card-back-inner">
      <svg viewBox="0 0 40 40" width="${mini ? 24 : 28}" height="${mini ? 24 : 28}" aria-hidden="true">
        <path d="M20 4 L24 16 L36 20 L24 24 L20 36 L16 24 L4 20 L16 16 Z" fill="none" stroke="#e2b857" stroke-width="2"/>
        <circle cx="20" cy="20" r="5" fill="#e2b857" opacity="0.8"/>
      </svg>
      ${label ? `<span class="back-label">${label}</span>` : ''}
    </div>
  </div>`;
}

function renderFluxPips(current, max) {
  const pips = [];
  for (let i = 0; i < max; i += 1) {
    const active = i < current;
    pips.push(`<span class="flux-pip ${active ? 'pip-on' : 'pip-off'}"></span>`);
  }
  return pips.join('');
}

function renderRulesModal(show) {
  if (!show) return '';
  return `<div class="modal-backdrop" id="rules-modal" role="dialog" aria-modal="true" aria-label="Fourfold Crown Rules">
    <div class="modal-panel">
      <div class="modal-header">
        <h2>Fourfold Crown — Tactician's Guide</h2>
        <button type="button" class="btn-secondary" data-action="close-rules">Close [H]</button>
      </div>
      <div class="rules-grid">
        <div class="rules-block">
          <h3>Turn Flow & Counter-Play</h3>
          <p>Each round, your Rival places a <strong>face-up Telegraphed Card</strong> (plus up to 1 hidden Reserve). Spend <strong>Flux</strong> to sequence up to 4 cards, trigger Combos, then press <strong>CLASH [Space]</strong>.</p>
          <p>Use <strong>Cycle [C]</strong> once per turn to swap a dead card. Use <strong>Quell Gust</strong> to weaken Rival attacks or <strong>Tempest Feint</strong> to shatter Rival Ward.</p>
        </div>
        <div class="rules-block">
          <h3>Three Ways Cards Combine</h3>
          <ul>
            <li><strong>Ascension:</strong> Play cards in strictly rising <strong>Rank</strong> for <strong>+2 Atk, +1 Ward</strong> per step!</li>
            <li><strong>Suit Resonance (2+ same suit):</strong> Ember = <em>Wildfire +4 Atk</em> · Aegis = <em>Phalanx +4 Wrd/+2 Riposte</em> · Zephyr = <em>Tailwind +1 Flux/+1 Card</em> · Aether = <em>Convergence +3 Drain</em>.</li>
            <li><strong>Conjunctions (cross-suit):</strong> Ember+Aether = <em>Solar Flare +4 Pierce</em> · Aegis+Zephyr = <em>Windwall Reflect 4</em> · Ember+Aegis = <em>Tempered Edge +3/+3</em> · Zephyr+Aether = <em>Chrono Pulse +1 Flx/+2 HP</em>.</li>
          </ul>
        </div>
      </div>
    </div>
  </div>`;
}

function renderTitleOverlay(state) {
  const rivalCardsHtml = RIVAL_ORDER.map((id) => {
    const r = RIVALS[id];
    const active = state.rivalId === id;
    return `<button type="button" class="rival-choice ${active ? 'is-active' : ''}" data-action="select-rival" data-rival="${id}">
      <span class="rival-choice-name">${r.name}</span>
      <span class="rival-choice-epithet">${r.epithet} · ${r.hp} HP</span>
    </button>`;
  }).join('');

  const suitLegendHtml = SUIT_ORDER.map((id) => {
    const s = SUITS[id];
    return `<div class="suit-legend-pill suit-pill-${id}">
      ${suitIconSvg(id, 26)}
      <div>
        <strong>${s.label}</strong>
        <span>${s.role}</span>
      </div>
    </div>`;
  }).join('');

  const leftSample = renderCardHtml(CARD_TEMPLATES[1], { compact: false, playable: true, angleDeg: -10, liftPx: 6 });
  const rightSample = renderCardHtml(CARD_TEMPLATES[11], { compact: false, playable: true, angleDeg: 10, liftPx: 6 });

  return `<div class="overlay-screen title-screen" id="title-screen">
    <div class="title-showcase-left">${leftSample}</div>
    <div class="title-showcase-right">${rightSample}</div>
    <div class="title-card">
      <div class="crown-crest" aria-hidden="true">
        <svg viewBox="0 0 64 42" width="64" height="42">
          <path d="M6 34 L10 10 L22 22 L32 4 L42 22 L54 10 L58 34 Z" fill="#f59e0b" stroke="#fef08a" stroke-width="2.5"/>
          <rect x="6" y="34" width="52" height="6" rx="2" fill="#d97706" stroke="#fef08a" stroke-width="1.5"/>
        </svg>
      </div>
      <h1 class="game-title">FOURFOLD CROWN</h1>
      <p class="game-subtitle">Read your rival's telegraph. Sequence suits &amp; ranks. Forge decisive combos.</p>
      <div class="suit-legend-row">${suitLegendHtml}</div>
      <div class="rival-picker-row">${rivalCardsHtml}</div>
      <div class="title-cta-row">
        <button type="button" class="btn-primary btn-deal" data-action="start-match">DEAL &amp; PLAY [Enter]</button>
        <button type="button" class="btn-secondary" data-action="open-rules">How to Play [H]</button>
      </div>
    </div>
  </div>`;
}

function renderEndOverlay(state) {
  const win = state.phase === PHASE.VICTORY;
  const heading = win ? 'VICTORY' : 'DEFEAT';
  const crestSvg = win
    ? `<svg viewBox="0 0 64 48" width="62" height="46" aria-hidden="true">
         <path d="M8 38 L12 12 L24 24 L32 6 L40 24 L52 12 L56 38 Z" fill="#fbbf24" stroke="#fef9c3" stroke-width="2.5"/>
         <rect x="8" y="39" width="48" height="6" rx="3" fill="#f59e0b"/>
       </svg>`
    : `<svg viewBox="0 0 64 48" width="62" height="46" aria-hidden="true">
         <path d="M18 6 L46 6 L50 22 L32 44 L14 22 Z" fill="#dc2626" stroke="#fecaca" stroke-width="2.5"/>
         <path d="M35 8 L28 22 L36 26 L26 40" fill="none" stroke="#fef2f2" stroke-width="3" stroke-linecap="round"/>
       </svg>`;

  return `<div class="overlay-screen ${win ? 'victory-screen' : 'defeat-screen'}" id="${win ? 'victory-screen' : 'defeat-screen'}">
    <div class="end-panel ${win ? 'end-win' : 'end-loss'}">
      <div class="end-crest">${crestSvg}</div>
      <h1 class="end-title">${heading}</h1>
      <p class="end-reason">${state.outcomeReason}</p>
      <div class="end-stats-grid">
        <div class="stat-box"><span>RENOWN SCORE</span><strong>${state.player.score.toLocaleString('en-US')}</strong></div>
        <div class="stat-box"><span>YOUR HP</span><strong>${state.player.hp} / ${state.player.maxHp}</strong></div>
        <div class="stat-box"><span>RIVAL HP</span><strong>${state.rival.hp} / ${state.rival.maxHp}</strong></div>
        <div class="stat-box"><span>COMBOS</span><strong>${state.combosLanded}</strong></div>
      </div>
      <div class="title-cta-row">
        <button type="button" class="btn-primary" data-action="rematch">${win ? 'PLAY AGAIN [R]' : 'REMATCH [R]'}</button>
        <button type="button" class="btn-secondary" data-action="to-title">Change Rival</button>
      </div>
    </div>
  </div>`;
}

export function renderGame(root, state) {
  const rivalCfg = RIVALS[state.rivalId] ?? RIVALS.rowan;
  const preview = getLivePreview(state);

  const rHpPct = Math.max(0, Math.min(100, (state.rival.hp / state.rival.maxHp) * 100));
  const pHpPct = Math.max(0, Math.min(100, (state.player.hp / state.player.maxHp) * 100));

  const rivalHandCount = state.rival.hand.length;
  const rivalBacks = Array.from({ length: Math.max(0, rivalHandCount) }, (_, idx) => renderCardBackHtml(idx, false)).join('');

  const telegraphCardHtml = state.rivalPlan.committed
    ? renderCardHtml(state.rivalPlan.committed, { compact: true, playable: true, isRival: true })
    : '<div class="empty-slot">Rival Holds</div>';

  const reserveSlotHtml = state.rivalPlan.reserve
    ? (state.rivalPlan.reserveRevealed
      ? renderCardHtml(state.rivalPlan.reserve, { compact: true, playable: true, isRival: true })
      : renderCardBackHtml(0, true, 'RESERVE'))
    : '<div class="empty-slot slot-muted">No Reserve</div>';

  const trayCardsHtml = state.player.tray.length > 0
    ? state.player.tray
        .map((c, idx) => `${idx > 0 ? '<span class="tray-link" aria-hidden="true">→</span>' : ''}${renderCardHtml(c, { compact: true, playable: true })}`)
        .join('')
    : '<div class="tray-placeholder">Play cards from your hand [1–5] or drag here to build your Clash sequence</div>';

  const handLen = state.player.hand.length;
  const handHtml = state.player.hand.map((card, idx) => {
    const playable = state.cycleMode ? true : canPlayHandCard(state, idx);
    const offset = idx - (handLen - 1) / 2;
    const angleDeg = offset * 2.4;
    const liftPx = Math.abs(offset) * 3.2;
    const cardCombos = playable && !state.cycleMode
      ? previewNewCombosWithCard(state.player.tray, card)
      : [];
    const comboReady = cardCombos.length > 0;
    return renderCardHtml(card, {
      handIndex: idx,
      playable,
      selected: idx === state.selectedHandIndex,
      comboReady,
      keyHint: String(idx + 1),
      angleDeg,
      liftPx,
    });
  }).join('');

  const activeComboChips = preview.playerCombos.chips.length > 0
    ? preview.playerCombos.chips
        .map((c) => `<span class="combo-pill" style="--pill-color:${c.color}">${c.name} <em>${c.detail}</em></span>`)
        .join('')
    : '<span class="combo-hint">Chain suits (Resonance / Conjunction) or climb Ranks (Ascension) for bonus power</span>';

  const hoverSynergyBar = preview.hoverCombos.length > 0
    ? `<span class="synergy-callout">+ Triggers: ${preview.hoverCombos.map((c) => `${c.name} (${c.detail})`).join(' · ')}</span>`
    : '';

  const pIncoming = preview.rivalVisibleStats.strike;
  const pAttackTotal = preview.playerStats.strike + preview.playerStats.pierce;
  const canUndo = canUndoLastPlay(state);
  const counterBadge = pIncoming === 0 && preview.playerStats.weaken > 0
    ? 'Threat Nullified!'
    : preview.playerEffectiveWard >= pIncoming && pIncoming > 0
      ? 'Full Block Ready'
      : preview.projectedDamageToRival > 0
        ? `Deals ${preview.projectedDamageToRival} HP`
        : 'Build Sequence';

  const eventsHtml = state.lastEvents.slice(0, 2).map((e) => `<li>${e}</li>`).join('');

  const overlayHtml = state.phase === PHASE.TITLE
    ? renderTitleOverlay(state)
    : (state.phase === PHASE.VICTORY || state.phase === PHASE.DEFEAT)
      ? renderEndOverlay(state)
      : '';

  root.innerHTML = `
    <div class="table-felt">
      <div class="table-inlay-ring" aria-hidden="true"></div>

      <header class="rival-zone">
        <div class="fighter-panel rival-panel">
          <div class="fighter-header">
            <span class="fighter-name">${rivalCfg.name}</span>
            <span class="fighter-sub">${rivalCfg.epithet}</span>
          </div>
          <div class="hp-bar-wrap">
            <div class="hp-bar-fill rival-hp-fill" style="width:${rHpPct}%"></div>
            <span class="hp-label">HP ${state.rival.hp} / ${state.rival.maxHp}</span>
          </div>
          <div class="fighter-meta-row">
            <span class="ward-badge" title="Current Ward">${uiIconSvg('shield', 14)} ${state.rival.ward} WRD</span>
            <span class="pile-badge">Deck ${state.rival.deck.length} · Disc ${state.rival.discard.length}</span>
          </div>
        </div>

        <div class="rival-hand-zone" aria-label="Opponent Hand">
          <span class="zone-caption">RIVAL HAND (${rivalHandCount})</span>
          <div class="rival-hand-fan">${rivalBacks || '<span class="empty-hand-msg">Hand Empty</span>'}</div>
        </div>

        <div class="telegraph-zone" aria-label="Opponent Committed Play">
          <span class="zone-caption">RIVAL TELEGRAPH · ${pIncoming > 0 ? `${uiIconSvg('sword', 13)} ${pIncoming} ATK` : preview.rivalVisibleStats.ward > 0 ? `${uiIconSvg('shield', 13)} +${preview.rivalVisibleStats.ward} WRD` : 'PLAN'}</span>
          <div class="telegraph-cards">
            ${telegraphCardHtml}
            ${reserveSlotHtml}
          </div>
        </div>

        <div class="top-utility-col">
          <div class="round-badge">ROUND ${state.round}</div>
          <div class="utility-btns">
            <button type="button" class="btn-icon" data-action="toggle-rules" title="Rules [H]">?</button>
            <button type="button" class="btn-icon" data-action="toggle-mute" title="Sound [M]">${uiIconSvg(state.muted ? 'sound-off' : 'sound-on', 17)}</button>
            <button type="button" class="btn-icon" data-action="rematch" title="Restart [R]">↻</button>
          </div>
        </div>
      </header>

      <main class="arena-zone">
        <aside class="forecast-panel">
          <div class="forecast-title">CLASH FORECAST</div>
          <div class="forecast-row"><span>Your Strike</span><strong class="clr-atk">${pAttackTotal}</strong></div>
          <div class="forecast-row"><span>Your Ward</span><strong class="clr-wrd">${preview.playerEffectiveWard}</strong></div>
          <div class="forecast-row"><span>Rival Strike</span><strong class="clr-foe">${pIncoming}</strong></div>
          <div class="forecast-row"><span>Est. Rival HP Dmg</span><strong class="clr-gold">${preview.projectedDamageToRival}</strong></div>
          <div class="forecast-status">${counterBadge}</div>
          <ul class="event-feed">${eventsHtml}</ul>
        </aside>

        <section class="clash-tray-panel" id="drop-tray">
          <div class="combo-strip">
            ${activeComboChips}
            ${hoverSynergyBar}
          </div>
          <div class="tray-cards-row">
            ${trayCardsHtml}
          </div>
        </section>

        <aside class="action-panel">
          <div class="flux-box">
            <div class="flux-label">FLUX ENERGY</div>
            <div class="flux-value">${state.player.flux} / ${state.player.maxFlux}</div>
            <div class="flux-pips">${renderFluxPips(state.player.flux, state.player.maxFlux)}</div>
          </div>
          <button type="button" class="btn-clash" data-action="clash">CLASH! <span>[Space]</span></button>
          <div class="action-sub-row">
            <button type="button" class="btn-cycle ${state.cycleMode ? 'is-active' : ''}" data-action="toggle-cycle" ${state.cyclesLeft <= 0 ? 'disabled' : ''}>
              ${state.cycleMode ? 'Pick Card' : `Cycle (${state.cyclesLeft}) [C]`}
            </button>
            <button type="button" class="btn-undo" data-action="undo-play" ${canUndo ? '' : 'disabled'} title="Undo last non-draw card [Z]">Undo [Z]</button>
          </div>
        </aside>
      </main>

      <footer class="player-zone">
        <div class="fighter-panel player-panel">
          <div class="fighter-header">
            <span class="fighter-name">CHALLENGER</span>
            <span class="score-pill">SCORE ${state.player.score.toLocaleString('en-US')}</span>
          </div>
          <div class="hp-bar-wrap">
            <div class="hp-bar-fill player-hp-fill" style="width:${pHpPct}%"></div>
            <span class="hp-label">HP ${state.player.hp} / ${state.player.maxHp}</span>
          </div>
          <div class="fighter-meta-row">
            <span class="ward-badge player-ward">${uiIconSvg('shield', 14)} ${state.player.ward} WRD</span>
            <span class="pile-badge">Deck ${state.player.deck.length} · Disc ${state.player.discard.length}</span>
          </div>
        </div>

        <div class="player-hand-zone ${state.cycleMode ? 'cycle-cursor' : ''}" aria-label="Your Hand">
          <div class="player-hand-fan">${handHtml}</div>
        </div>
      </footer>

      ${overlayHtml}
      ${renderRulesModal(state.showRulesModal)}
    </div>
  `;
}
