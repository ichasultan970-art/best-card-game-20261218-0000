// Entrypoint for Fourfold Crown (make.fun program/v1, Node 22 standard library only).
// Copies static game files and screenshots into MAKEFUN_OUTPUT_DIR (or /output) and builds dossier.json.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const GATE_DOSSIER_MAX_BYTES = 1572864;

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function packageEntry(): void {
  const rootDir = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const gameSrc = join(rootDir, 'game');
  const shotsSrc = join(rootDir, 'screenshots');
  const gameOut = join(outDir, 'game');
  const shotsOut = join(outDir, 'screenshots');

  mkdirSync(outDir, { recursive: true });
  if (existsSync(gameOut)) rmSync(gameOut, { recursive: true, force: true });
  if (existsSync(shotsOut)) rmSync(shotsOut, { recursive: true, force: true });

  cpSync(gameSrc, gameOut, { recursive: true });
  mkdirSync(shotsOut, { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsOut, { recursive: true });
  }

  let dossierBytes: string;
  try {
    dossierBytes = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Dossier build refused (${err.limit ?? 'gate'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }

  const byteLen = Buffer.byteLength(dossierBytes, 'utf8');
  const hardLimit = Math.min(GATE_DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (byteLen > hardLimit) {
    console.error(`Dossier exceeds byte cap: ${byteLen} > ${hardLimit}`);
    process.exitCode = 1;
    return;
  }

  writeFileSync(join(outDir, 'dossier.json'), dossierBytes, 'utf8');
}

packageEntry();
