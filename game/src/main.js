// Application bootstrap, render synchronization, responsive viewport scaling, and FX loop.

import { TABLE_HEIGHT, TABLE_WIDTH } from './config.js';
import { createGameState } from './engine.js';
import { createFxSystem, renderFx, stepFx } from './anim.js';
import { renderGame } from './render.js';
import { bindInput } from './input.js';
import { stageShotScene } from './shots.js';

function boot() {
  const stageEl = document.getElementById('stage');
  const uiRoot = document.getElementById('ui-root');
  const fxCanvas = document.getElementById('fx-canvas');
  if (!stageEl || !uiRoot || !(fxCanvas instanceof HTMLCanvasElement)) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  fxCanvas.width = TABLE_WIDTH * dpr;
  fxCanvas.height = TABLE_HEIGHT * dpr;
  const ctx = fxCanvas.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed')) || 7;
  const shot = params.get('shot');

  const state = createGameState('rowan', seed);
  const fx = createFxSystem(seed + 101);

  if (shot) {
    stageShotScene(shot, seed, state, fx);
  }

  let dirty = true;
  function requestRender() {
    dirty = true;
  }

  function applyScale() {
    const scale = Math.min(window.innerWidth / TABLE_WIDTH, window.innerHeight / TABLE_HEIGHT);
    stageEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
  }

  bindInput({ root: uiRoot, state, fx, requestRender });
  window.addEventListener('resize', applyScale);
  applyScale();

  // Render initial frame immediately so first paint and screenshots are synchronous.
  renderGame(uiRoot, state);
  dirty = false;
  if (ctx) renderFx(fx, ctx);

  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (dirty) {
      renderGame(uiRoot, state);
      dirty = false;
    }

    if (!shot) {
      stepFx(fx, dt);
    }

    if (fx.shakeTime > 0) {
      const dx = (Math.sin(now * 0.08) * fx.shakePower).toFixed(1);
      const dy = (Math.cos(now * 0.09) * fx.shakePower).toFixed(1);
      uiRoot.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (uiRoot.style.transform !== '') {
      uiRoot.style.transform = '';
    }

    if (ctx) renderFx(fx, ctx);
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
}

boot();
