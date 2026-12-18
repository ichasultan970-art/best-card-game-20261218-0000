// Mouse, drag-and-drop, and keyboard input handling for Fourfold Crown.

import { SUITS, TABLE_HEIGHT, TABLE_WIDTH } from './config.js';
import { beginMatch, cyclePlayerCard, PHASE, playPlayerCard, resolveClashRound, undoLastPlay } from './engine.js';
import { playSound } from './audio.js';
import { spawnArc, spawnBurst, spawnDefeatEmbers, spawnFloatingText, spawnVictoryFlourish, triggerShake } from './anim.js';

export function bindInput({ root, state, fx, requestRender }) {
  let dragHandIdx = -1;

  function triggerPlayCard(idx) {
    if (state.phase !== PHASE.PLAYER_TURN) return;
    if (state.cycleMode) {
      if (cyclePlayerCard(state, idx)) {
        playSound('cycle', state.muted);
        spawnBurst(fx, 640, 640, '#6ee7b7', 16, 170);
        spawnFloatingText(fx, 640, 560, 'CYCLED CARD', '#6ee7b7');
        requestRender();
      }
      return;
    }

    const res = playPlayerCard(state, idx);
    if (!res) return;
    const suit = SUITS[res.card.suit];
    playSound(res.triggered.length > 0 ? 'combo' : 'play', state.muted);
    spawnBurst(fx, 640, 385, suit.accent, 20, 210);
    if (res.card.weaken) {
      spawnArc(fx, 640, 390, 820, 130, '#34d399');
      spawnFloatingText(fx, 820, 130, `-${res.card.weaken} FOE ATK`, '#6ee7b7');
    }
    if (res.card.shatter) {
      spawnArc(fx, 640, 390, 150, 95, '#fb923c');
      spawnFloatingText(fx, 150, 95, `SHATTER ${res.card.shatter}`, '#fb923c');
    }
    if (res.triggered.length > 0) {
      spawnFloatingText(fx, 640, 300, res.triggered[0].name.toUpperCase() + '!', res.triggered[0].color);
    }
    requestRender();
  }

  function triggerClash() {
    if (state.phase !== PHASE.PLAYER_TURN) return;
    const summary = resolveClashRound(state);
    if (!summary) return;

    playSound('clash', state.muted);
    triggerShake(fx, summary.dmgToRival >= 8 || summary.dmgToPlayer >= 8 ? 8 : 4, 0.24);

    if (summary.dmgToRival > 0) {
      spawnArc(fx, 620, 410, 160, 85, '#fb923c');
      spawnBurst(fx, 160, 85, '#ef4444', 24, 240);
      spawnFloatingText(fx, 170, 72, `-${summary.dmgToRival} HP`, '#fca5a5');
    }
    if (summary.dmgToPlayer > 0) {
      spawnArc(fx, 820, 140, 150, 620, '#f43f5e');
      spawnBurst(fx, 150, 620, '#f43f5e', 20, 220);
      spawnFloatingText(fx, 160, 595, `-${summary.dmgToPlayer} HP`, '#fda4af');
    } else if (summary.playerBlocked > 0) {
      playSound('block', state.muted);
      spawnBurst(fx, 160, 635, '#60a5fa', 18, 170);
      spawnFloatingText(fx, 165, 595, `BLOCKED ${summary.playerBlocked}`, '#93c5fd');
    }

    if (state.phase === PHASE.VICTORY) {
      playSound('victory', state.muted);
      spawnVictoryFlourish(fx);
    } else if (state.phase === PHASE.DEFEAT) {
      playSound('defeat', state.muted);
      spawnDefeatEmbers(fx);
    } else {
      playSound('deal', state.muted);
    }
    requestRender();
  }

  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action], [data-hand-index]');
    if (!target) return;

    const handAttr = target.getAttribute('data-hand-index');
    if (handAttr !== null) {
      triggerPlayCard(Number(handAttr));
      return;
    }

    const action = target.getAttribute('data-action');
    if (action === 'select-rival') {
      state.rivalId = target.getAttribute('data-rival') || 'rowan';
      playSound('play', state.muted);
      requestRender();
    } else if (action === 'start-match') {
      beginMatch(state, state.rivalId, (state.seed % 997) + 1);
      playSound('deal', state.muted);
      spawnBurst(fx, TABLE_WIDTH / 2, TABLE_HEIGHT / 2, '#fbbf24', 22, 200);
      requestRender();
    } else if (action === 'rematch') {
      beginMatch(state, state.rivalId, state.seed + 13);
      playSound('deal', state.muted);
      requestRender();
    } else if (action === 'to-title') {
      state.phase = PHASE.TITLE;
      requestRender();
    } else if (action === 'clash') {
      triggerClash();
    } else if (action === 'toggle-cycle') {
      if (state.cyclesLeft > 0) {
        state.cycleMode = !state.cycleMode;
        requestRender();
      }
    } else if (action === 'undo-play') {
      if (undoLastPlay(state)) {
        playSound('cycle', state.muted);
        requestRender();
      }
    } else if (action === 'toggle-mute') {
      state.muted = !state.muted;
      requestRender();
    } else if (action === 'toggle-rules' || action === 'open-rules') {
      state.showRulesModal = !state.showRulesModal;
      requestRender();
    } else if (action === 'close-rules') {
      state.showRulesModal = false;
      requestRender();
    }
  });

  root.addEventListener('contextmenu', (event) => {
    const cardBtn = event.target.closest('[data-hand-index]');
    if (!cardBtn || state.phase !== PHASE.PLAYER_TURN) return;
    event.preventDefault();
    const idx = Number(cardBtn.getAttribute('data-hand-index'));
    if (cyclePlayerCard(state, idx)) {
      playSound('cycle', state.muted);
      spawnFloatingText(fx, 640, 560, 'CYCLED CARD', '#6ee7b7');
      requestRender();
    }
  });

  root.addEventListener('mouseover', (event) => {
    const cardBtn = event.target.closest('[data-hand-index]');
    const nextIdx = cardBtn ? Number(cardBtn.getAttribute('data-hand-index')) : -1;
    if (nextIdx !== state.hoveredHandIndex) {
      state.hoveredHandIndex = nextIdx;
      requestRender();
    }
  });

  root.addEventListener('dragstart', (event) => {
    const cardBtn = event.target.closest('[data-hand-index]');
    if (!cardBtn) return;
    dragHandIdx = Number(cardBtn.getAttribute('data-hand-index'));
  });

  root.addEventListener('dragover', (event) => {
    if (event.target.closest('#drop-tray') && dragHandIdx >= 0) {
      event.preventDefault();
    }
  });

  root.addEventListener('drop', (event) => {
    if (event.target.closest('#drop-tray') && dragHandIdx >= 0) {
      event.preventDefault();
      const idx = dragHandIdx;
      dragHandIdx = -1;
      triggerPlayCard(idx);
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'h' || event.key === 'H') {
      state.showRulesModal = !state.showRulesModal;
      requestRender();
      return;
    }
    if (state.showRulesModal && event.key === 'Escape') {
      state.showRulesModal = false;
      requestRender();
      return;
    }
    if (event.key === 'm' || event.key === 'M') {
      state.muted = !state.muted;
      requestRender();
      return;
    }

    if (state.phase === PHASE.TITLE) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        beginMatch(state, state.rivalId, state.seed);
        playSound('deal', state.muted);
        requestRender();
      }
      return;
    }

    if (state.phase === PHASE.VICTORY || state.phase === PHASE.DEFEAT) {
      if (event.key === 'r' || event.key === 'R' || event.key === 'Enter') {
        event.preventDefault();
        beginMatch(state, state.rivalId, state.seed + 13);
        playSound('deal', state.muted);
        requestRender();
      }
      return;
    }

    if (state.phase !== PHASE.PLAYER_TURN) return;

    if (event.key >= '1' && event.key <= '7') {
      const idx = Number(event.key) - 1;
      if (idx < state.player.hand.length) {
        state.selectedHandIndex = idx;
        triggerPlayCard(idx);
      }
    } else if (event.key === 'ArrowLeft') {
      if (state.player.hand.length > 0) {
        state.selectedHandIndex = (state.selectedHandIndex - 1 + state.player.hand.length) % state.player.hand.length;
        state.hoveredHandIndex = state.selectedHandIndex;
        requestRender();
      }
    } else if (event.key === 'ArrowRight') {
      if (state.player.hand.length > 0) {
        state.selectedHandIndex = (state.selectedHandIndex + 1) % state.player.hand.length;
        state.hoveredHandIndex = state.selectedHandIndex;
        requestRender();
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (state.selectedHandIndex >= 0 && state.selectedHandIndex < state.player.hand.length) {
        triggerPlayCard(state.selectedHandIndex);
      }
    } else if (event.key === ' ') {
      event.preventDefault();
      triggerClash();
    } else if (event.key === 'c' || event.key === 'C') {
      if (state.cyclesLeft > 0) {
        state.cycleMode = !state.cycleMode;
        requestRender();
      }
    } else if (event.key === 'z' || event.key === 'Z') {
      if (undoLastPlay(state)) {
        playSound('cycle', state.muted);
        requestRender();
      }
    } else if (event.key === 'r' || event.key === 'R') {
      beginMatch(state, state.rivalId, state.seed + 13);
      playSound('deal', state.muted);
      requestRender();
    }
  });
}
