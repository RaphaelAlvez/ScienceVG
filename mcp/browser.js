// Runs page.js in a browser that is already on this computer, without a window. The browser is started at the first
// drawing, talks to this program only, and closes when it is not used for a while.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { delimiter, join, normalize, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { generateContents } from '../src/generate-contents.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVED = ['mcp', 'src', 'importers', 'plugins', 'tools']; // the folders page.js loads its modules from
const IDLE = 10 * 60e3, PATIENCE = 60e3;

/** The browser to use: SCIENCEVG_BROWSER, or the first Chrome, Edge or Chromium found in the usual places. */
export function findBrowser(env = process.env, platform = process.platform) {
  if (env.SCIENCEVG_BROWSER) {
    if (existsSync(env.SCIENCEVG_BROWSER)) return env.SCIENCEVG_BROWSER;
    throw new Error(`SCIENCEVG_BROWSER is set to ${env.SCIENCEVG_BROWSER}, but there is no such file.`);
  }
  const places = platform === 'win32'
    ? [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(d => ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe'].map(p => `${d}\\${p}`))
    : platform === 'darwin'
      ? ['Google Chrome', 'Microsoft Edge', 'Chromium'].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`)
      : [...(env.PATH || '').split(delimiter).flatMap(d => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(n => join(d, n))), '/opt/pw-browsers/chromium'];
  const found = places.find(p => existsSync(p));
  if (!found) throw new Error('No Chrome, Edge or Chromium was found. Install one, or set SCIENCEVG_BROWSER to the path of its program file.');
  return found;
}

/** A web server for this computer only, with nothing but ScienceVG's own scripts on it. */
async function serveScripts() {
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://x').pathname;
    if (path === '/') return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<!DOCTYPE html><title>ScienceVG</title>');
    const file = normalize(join(ROOT, path));
    if (!file.endsWith('.js') || !SERVED.some(f => file.startsWith(join(ROOT, f) + sep))) return response.writeHead(404).end();
    try { response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(await readFile(file)); } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return server;
}

/** Start the browser and load page.js. Returns { call(name, args), close() }. */
async function start() {
  generateContents();
  const server = await serveScripts(), profile = mkdtempSync(join(tmpdir(), 'sciencevg-'));
  const args = ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--no-proxy-server'];
  if (process.getuid?.() === 0) args.push('--no-sandbox'); // browsers refuse to run as root otherwise, as in containers
  const child = spawn(findBrowser(), [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  const [, , errors, toBrowser, fromBrowser] = child.stdio; // it quits by itself when these pipes close, also if this program is killed
  toBrowser.on('error', () => {});
  fromBrowser.on('error', () => {});
  let closed = false;
  const waiting = new Map();
  const close = (why = 'The browser was closed.') => {
    if (closed) return;
    closed = true;
    for (const w of waiting.values()) w.reject(new Error(why));
    server.close();
    server.closeAllConnections();
    toBrowser.end();
    child.kill();
    const clear = () => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system clears its temporary folder */ } };
    if (child.exitCode !== null || child.signalCode) clear(); else child.once('exit', () => setTimeout(clear, 300)); // its helpers need a moment to let go of the files
  };
  try {
    let said = '', text = '', next = 1, session;
    errors.on('data', d => { said = (said + d).slice(-2000); });
    child.once('error', e => close(`The browser could not be started: ${e.message}`));
    child.once('exit', () => close(`The browser stopped. ${said.trim()}`));
    fromBrowser.setEncoding('utf8').on('data', d => { // messages end with a zero byte
      const parts = (text + d).split('\0');
      text = parts.pop();
      for (const part of parts) {
        const m = JSON.parse(part), w = waiting.get(m.id);
        if (!w) continue;
        waiting.delete(m.id);
        if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = next++, late = setTimeout(() => { waiting.delete(id); reject(new Error('Drawing took too long.')); }, PATIENCE);
      const end = f => v => { clearTimeout(late); f(v); };
      waiting.set(id, { resolve: end(resolve), reject: end(reject) });
      if (closed) return waiting.get(id).reject(new Error('The browser stopped.'));
      toBrowser.write(JSON.stringify({ id, method, params, ...(session && { sessionId: session }) }) + '\0');
    });
    const run = async expression => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).split('\n')[0].replace(/^(Uncaught )?(\w*Error: )?/, ''));
      return r.result.value;
    };
    const { targetId } = await send('Target.createTarget', { url: `http://127.0.0.1:${server.address().port}/` });
    ({ sessionId: session } = await send('Target.attachToTarget', { targetId, flatten: true }));
    // The page may still be on its way; try again until its address is right, but show errors in the scripts at once.
    for (let i = 0; i < 200 && !(await run('location.host && document.readyState === "complete"')); i++) await new Promise(r => setTimeout(r, 25));
    await run('import("/mcp/page.js").then(() => true)');
    return { call: (name, list) => run(`window.scvg.${name}(...${JSON.stringify(list)})`), close, get closed() { return closed; } };
  } catch (e) { close(); throw e; }
}

let current = null, timer;
/** Call a function of page.js, starting the browser when needed. */
export async function inBrowser(name, ...args) {
  clearTimeout(timer);
  let page = current && await current.catch(() => null);
  if (!page || page.closed) page = await (current = start());
  try { return await page.call(name, args); } finally {
    clearTimeout(timer);
    timer = setTimeout(closeBrowser, IDLE);
    timer.unref();
  }
}
export async function closeBrowser() {
  const page = current && await current.catch(() => null);
  current = null;
  page?.close();
}
