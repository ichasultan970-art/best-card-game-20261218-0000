// Verification suite: engine simulation, determinism, reference hygiene, and byte-exact main.ts output.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { RULES, RIVAL_ORDER } from '../game/src/config.js';
import { beginMatch, canPlayHandCard, canUndoLastPlay, PHASE, playPlayerCard, resolveClashRound, undoLastPlay } from '../game/src/engine.js';
import { stageShotScene } from '../game/src/shots.js';
import { createGameState } from '../game/src/engine.js';
import { createFxSystem } from '../game/src/anim.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function testEngineSimulation() {
  for (const rivalId of RIVAL_ORDER) {
    let wins = 0;
    let losses = 0;
    for (let s = 1; s <= 12; s += 1) {
      const state = createGameState(rivalId, s * 17);
      beginMatch(state, rivalId, s * 17);
      assert(state.player.hand.length === RULES.handSize, 'player starts with 5 cards');
      assert(state.rivalPlan.committed !== null, 'rival telegraphs a card');
      for (let round = 0; round < 25 && state.phase === PHASE.PLAYER_TURN; round += 1) {
        let safety = 0;
        while (safety < RULES.maxTrayCards) {
          const idx = state.player.hand.findIndex((_, i) => canPlayHandCard(state, i));
          if (idx === -1) break;
          playPlayerCard(state, idx);
          safety += 1;
        }
        resolveClashRound(state);
      }
      if (state.phase === PHASE.VICTORY) wins += 1;
      if (state.phase === PHASE.DEFEAT) losses += 1;
    }
    assert(wins + losses > 0, `rival ${rivalId} finishes matches`);
  }

  // Verify undo works on non-draw plays.
  const undoState = createGameState('rowan', 11);
  beginMatch(undoState, 'rowan', 11);
  const nonDrawIdx = undoState.player.hand.findIndex((c, i) => canPlayHandCard(undoState, i) && !c.draw);
  if (nonDrawIdx >= 0) {
    const handBefore = undoState.player.hand.length;
    const fluxBefore = undoState.player.flux;
    playPlayerCard(undoState, nonDrawIdx);
    if (canUndoLastPlay(undoState)) {
      undoLastPlay(undoState);
      assert(undoState.player.hand.length === handBefore && undoState.player.flux === fluxBefore, 'undo restores hand and flux');
    }
  }

  // Verify every shot scene resolves to the expected phase.
  const shotCases = [
    ['title', PHASE.TITLE],
    ['table', PHASE.PLAYER_TURN],
    ['win', PHASE.VICTORY],
    ['loss', PHASE.DEFEAT],
  ];
  for (const [shotName, expectedPhase] of shotCases) {
    const state = createGameState('rowan', 7);
    const fx = createFxSystem(7);
    stageShotScene(shotName, 7, state, fx);
    assert(state.phase === expectedPhase, `shot=${shotName} expected ${expectedPhase}, got ${state.phase}`);
  }
  console.log('Engine simulation & shot staging tests passed.');
}

function testStaticHygiene() {
  const gameDir = join(ROOT, 'game');
  const forbidden = [/https?:\/\//i, /\beval\s*\(/, /new\s+Function\b/, /document\.cookie/, /serviceWorker/];
  const stack = [gameDir];
  const jsFiles = [];

  while (stack.length > 0) {
    const cur = stack.pop();
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      const full = join(cur, entry.name);
      assert(!entry.isSymbolicLink(), `symlink forbidden: ${full}`);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        if (/\.(html|js|mjs|css)$/i.test(entry.name)) {
          const txt = readFileSync(full, 'utf8');
          for (const pat of forbidden) {
            assert(!pat.test(txt), `forbidden pattern ${pat} in ${relative(ROOT, full)}`);
          }
        }
        if (/\.(js|mjs)$/i.test(entry.name)) jsFiles.push(full);
      }
    }
  }

  for (const file of jsFiles) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
  console.log(`Static hygiene & syntax check passed (${jsFiles.length} JS modules).`);
}

function hashTree(dir) {
  const entries = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop();
    const abs = rel ? join(dir, rel) : dir;
    const items = readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      const nextRel = rel ? `${rel}/${item.name}` : item.name;
      const nextAbs = join(dir, nextRel);
      if (item.isDirectory()) {
        entries.push(`D:${nextRel}`);
        stack.push(nextRel);
      } else {
        const digest = createHash('sha256').update(readFileSync(nextAbs)).digest('hex');
        entries.push(`F:${nextRel}:${digest}`);
      }
    }
  }
  return entries.sort().join('\n');
}

function testDeterminismAndCaps() {
  const shotsDir = join(ROOT, 'screenshots');
  const shotFiles = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  assert(shotFiles.length >= 3 && shotFiles.length <= 4, `expected 3-4 screenshots, got ${shotFiles.length}`);
  for (const s of shotFiles) {
    const sz = statSync(join(shotsDir, s)).size;
    assert(sz <= 262144, `screenshot ${s} exceeds 256 KiB (${sz})`);
  }

  const runA = mkdtempSync(join(tmpdir(), 'fourfold-a-'));
  const runB = mkdtempSync(join(tmpdir(), 'fourfold-b-'));
  try {
    execFileSync(process.execPath, [join(ROOT, 'main.ts')], {
      env: { ...process.env, MAKEFUN_OUTPUT_DIR: runA },
      stdio: 'inherit',
    });
    execFileSync(process.execPath, [join(ROOT, 'main.ts')], {
      env: { ...process.env, MAKEFUN_OUTPUT_DIR: runB },
      stdio: 'inherit',
    });

    const manifestA = hashTree(runA);
    const manifestB = hashTree(runB);
    assert(manifestA === manifestB, 'main.ts output is not deterministic across two runs');

    const dossierPath = join(runA, 'dossier.json');
    assert(existsSync(dossierPath), 'dossier.json missing');
    const dossierBytes = statSync(dossierPath).size;
    assert(dossierBytes <= 1572864, `dossier.json exceeds 1.5 MiB (${dossierBytes})`);
    console.log(`Determinism & gate caps passed (dossier.json: ${dossierBytes} bytes).`);
  } finally {
    rmSync(runA, { recursive: true, force: true });
    rmSync(runB, { recursive: true, force: true });
  }
}

testEngineSimulation();
testStaticHygiene();
testDeterminismAndCaps();
