// Real headless Chromium CDP screenshot capture, interactive playtest, and contact sheet preview.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PORT = 18421;
const WIDTH = 1280;
const HEIGHT = 800;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (msg) => {
      const data = JSON.parse(String(msg.data));
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
      } else if (data.method) {
        this.events.push(data);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    const p = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
    this.ws.send(JSON.stringify({ id, method, params }));
    return p;
  }

  close() {
    this.ws.close();
  }
}

async function captureAll() {
  const shotsManifest = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
  const server = spawn(process.execPath, [join(ROOT, 'serve.ts'), '--port', String(PORT)], {
    stdio: 'ignore',
  });

  const userDataDir = mkdtempSync(join(tmpdir(), 'fourfold-chrome-'));
  let chrome = null;
  let cdp = null;

  try {
    await waitForHttp(`http://127.0.0.1:${PORT}/`);
    chrome = spawn('chromium', [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const devToolsFile = join(userDataDir, 'DevToolsActivePort');
    const deadline = Date.now() + 10000;
    while (!existsSync(devToolsFile) && Date.now() < deadline) {
      await sleep(100);
    }
    if (!existsSync(devToolsFile)) throw new Error('Chromium DevToolsActivePort not created');
    const [portLine] = readFileSync(devToolsFile, 'utf8').trim().split('\n');
    const debugPort = Number(portLine);

    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget) throw new Error('No page target found in Chromium');

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // 1. Capture each shot from shots.json
    for (const shot of shotsManifest) {
      const targetUrl = `http://127.0.0.1:${PORT}/${shot.query}`;
      await cdp.send('Page.navigate', { url: targetUrl });
      await sleep(550);

      const errCheck = await cdp.send('Runtime.evaluate', {
        expression: `document.querySelector('#ui-root').children.length`,
        returnByValue: true,
      });
      if (!errCheck.result || errCheck.result.value < 1) {
        throw new Error(`UI failed to mount for ${shot.name}`);
      }

      const shotRes = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 86,
        fromSurface: true,
      });
      const outPath = join(ROOT, 'screenshots', shot.name);
      const buf = Buffer.from(shotRes.data, 'base64');
      writeFileSync(outPath, buf);
      console.log(`Captured ${shot.name}: ${buf.length} bytes`);
      if (buf.length > 262144) {
        throw new Error(`Screenshot ${shot.name} exceeded 256 KiB (${buf.length})`);
      }
    }

    // 2. Interactive live playtest (no ?shot query)
    cdp.events.length = 0;
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    await sleep(300);

    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        document.querySelector('[data-rival="sol"]').click();
        document.querySelector('[data-action="start-match"]').click();
        return document.querySelectorAll('.player-hand-fan .game-card').length;
      })()`,
      returnByValue: true,
    });
    await sleep(250);

    // Play card [1] via keyboard, check tray, test Undo [Z] if enabled, re-play, then Space to Clash
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '1', code: 'Digit1' });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '1', code: 'Digit1' });
    await sleep(180);

    const trayCount = await cdp.send('Runtime.evaluate', {
      expression: `document.querySelectorAll('.tray-cards-row .game-card').length`,
      returnByValue: true,
    });

    const undoEnabled = await cdp.send('Runtime.evaluate', {
      expression: `!document.querySelector('[data-action="undo-play"]')?.disabled`,
      returnByValue: true,
    });
    if (undoEnabled.result.value) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ' });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ' });
      await sleep(120);
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '1', code: 'Digit1' });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '1', code: 'Digit1' });
      await sleep(120);
    }

    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space' });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space' });
    await sleep(220);

    const roundText = await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('.round-badge')?.textContent || ''`,
      returnByValue: true,
    });

    const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
    if (exceptions.length > 0) {
      throw new Error(`Uncaught browser exception: ${JSON.stringify(exceptions[0])}`);
    }
    console.log(`Interactive playtest passed: tray=${trayCount.result.value}, afterClash=${roundText.result.value}`);

    // 3. Render simulated dossier-view/v1 contact sheet to /tmp/fourfold-contact-sheet.jpg
    const shotDataUrls = shotsManifest.map((s) => {
      const b64 = readFileSync(join(ROOT, 'screenshots', s.name)).toString('base64');
      return `data:image/jpeg;base64,${b64}`;
    });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 788,
      height: 676,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const urls = ${JSON.stringify(shotDataUrls)};
        document.body.innerHTML = '';
        document.body.style.cssText = 'margin:0;padding:10px;background:#111;display:flex;flex-direction:column;gap:8px;width:788px;box-sizing:border-box;';
        const cover = document.createElement('img');
        cover.src = urls[0];
        cover.style.cssText = 'width:768px;height:480px;object-fit:contain;display:block;border:1px solid #333;';
        document.body.appendChild(cover);
        const row = document.createElement('div');
        row.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;';
        for (let i = 1; i < urls.length; i++) {
          const im = document.createElement('img');
          im.src = urls[i];
          im.style.cssText = 'width:100%;height:158px;object-fit:contain;display:block;border:1px solid #333;';
          row.appendChild(im);
        }
        document.body.appendChild(row);
      })()`,
    });
    await sleep(250);
    const sheetShot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    writeFileSync('/tmp/fourfold-contact-sheet.jpg', Buffer.from(sheetShot.data, 'base64'));
    console.log('Contact sheet preview saved to /tmp/fourfold-contact-sheet.jpg');
  } finally {
    if (cdp) cdp.close();
    if (chrome) chrome.kill('SIGKILL');
    server.kill('SIGKILL');
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

captureAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
