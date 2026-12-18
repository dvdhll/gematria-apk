// CDP-based phone screenshot capture using true mobile device-metrics emulation
// (avoids headless Chrome's ~500px minimum window-size clipping the layout).
// Node v24, no npm deps (uses global WebSocket + fetch).

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP_PORT = 9333;
const SCRATCH = 'C:/Users/User/AppData/Local/Temp/claude/D---------------/e803503b-5221-471b-aaad-87277d0af0e7/scratchpad';
const DEST = 'D:/קלוד פרויקטים/gematria-apk/play-assets';

const SHOTS = [
  { name: 'phone-1-values', url: 'http://localhost:8196/?g=15HXqNeQ16nXmdeq#values', extraWait: 5000 },
  { name: 'phone-2-expression', url: 'http://localhost:8196/?g=15PXldeTK9eU15zXnA#values', extraWait: 5000 },
  { name: 'phone-3-primes', url: 'http://localhost:8196/?g=15DXkdeo15TXnQ#primes', extraWait: 5000 },
  { name: 'phone-4-figurate', url: 'http://localhost:8196/?q=36#figurate', extraWait: 5000 },
  { name: 'phone-5-search', url: 'http://localhost:8196/?g=16nXnNeV150#search', extraWait: 20000 },
  { name: 'phone-6-series', url: 'http://localhost:8196/?g=157XqdeZ15c#series', extraWait: 5000 },
];

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForPageTarget(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page');
        if (page && page.webSocketDebuggerUrl) return page;
      }
    } catch (_e) {
      // chrome not up yet
    }
    await sleep(200);
  }
  throw new Error('Timed out waiting for a page target on CDP port ' + port);
}

function cdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const eventListeners = new Map(); // method -> [resolve fns waiting once]

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve());
    ws.addEventListener('error', (e) => reject(e));
  });

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method) {
      const waiters = eventListeners.get(msg.method);
      if (waiters && waiters.length) {
        const w = waiters.shift();
        w(msg.params);
      }
    }
  });

  async function send(method, params = {}) {
    await ready;
    const thisId = ++id;
    return new Promise((resolve, reject) => {
      pending.set(thisId, { resolve, reject });
      ws.send(JSON.stringify({ id: thisId, method, params }));
    });
  }

  function once(method, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const arr = eventListeners.get(method) || [];
      const timer = setTimeout(() => {
        const idx = arr.indexOf(wrapped);
        if (idx >= 0) arr.splice(idx, 1);
        reject(new Error('Timed out waiting for event ' + method));
      }, timeoutMs);
      const wrapped = (params) => {
        clearTimeout(timer);
        resolve(params);
      };
      arr.push(wrapped);
      eventListeners.set(method, arr);
    });
  }

  function close() {
    try { ws.close(); } catch (_e) { /* ignore */ }
  }

  return { send, once, close, ready };
}

async function shootOne(shot, index) {
  const udir = path.join(SCRATCH, `ud-cdp-${index}-${shot.name}`);
  fs.rmSync(udir, { recursive: true, force: true });
  fs.mkdirSync(udir, { recursive: true });

  const port = CDP_PORT + index; // avoid collisions if any leftover process lingers
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${udir}`,
    'about:blank',
  ];

  console.log(`[${shot.name}] launching chrome on port ${port}`);
  const child = spawn(CHROME, args, { stdio: 'ignore' });

  try {
    const page = await waitForPageTarget(port);
    const client = cdpClient(page.webSocketDebuggerUrl);
    await client.ready;

    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 640,
      deviceScaleFactor: 3,
      mobile: true,
    });
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await client.send('Page.enable');

    const loadEvent = client.once('Page.loadEventFired', 30000);
    await client.send('Page.navigate', { url: shot.url });
    await loadEvent;

    console.log(`[${shot.name}] loaded, waiting extra ${shot.extraWait}ms`);
    await sleep(shot.extraWait);

    const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(data, 'base64');

    const tmpOut = path.join(SCRATCH, 'shots', `${shot.name}.cdp.png`);
    fs.mkdirSync(path.dirname(tmpOut), { recursive: true });
    fs.writeFileSync(tmpOut, buf);

    const finalOut = path.join(DEST, `${shot.name}.png`);
    fs.copyFileSync(tmpOut, finalOut);
    console.log(`[${shot.name}] saved -> ${finalOut} (${buf.length} bytes)`);

    client.close();
  } finally {
    child.kill('SIGKILL');
  }
}

async function main() {
  for (let i = 0; i < SHOTS.length; i++) {
    await shootOne(SHOTS[i], i);
  }
  console.log('All shots complete.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
