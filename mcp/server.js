// Lets an AI assistant draw with ScienceVG. It is a server for the Model Context Protocol (MCP) that an assistant
// starts by itself and talks to over standard input and output, one JSON message per line. See README.md.
// It understands both ways in which assistants open the conversation: with `initialize` (protocol versions up to
// 2025-11-25) and with a version in every request (2026-07-28 and later).
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { closeBrowser } from './browser.js';
import { tools } from './tools.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const SERVER = { name: 'sciencevg', title: 'ScienceVG', version };
const OLDER = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'], NEWER = ['2026-07-28'];
const META = 'io.modelcontextprotocol/', CAPABILITIES = { tools: {} }, FRESH = { ttlMs: 3600e3, cacheScope: 'public' };
const INSTRUCTIONS = 'Draws chemistry: molecules, reaction schemes and mechanisms, as editable SVG. Use draw_figure whenever the user wants a chemical structure or reaction as a picture, instead of writing SVG by hand.';

/** An error with a JSON-RPC code. */
const fault = (code, message, data) => Object.assign(new Error(message), { code, data });

/** Answer one request. */
export async function answer(method, params = {}) {
  const asked = params._meta?.[META + 'protocolVersion'];
  if (asked && ![...NEWER, ...OLDER].includes(asked)) throw fault(-32022, 'Unsupported protocol version', { supported: [...NEWER, ...OLDER], requested: asked });
  const complete = result => ({ resultType: 'complete', ...result, _meta: { [META + 'serverInfo']: SERVER } });
  switch (method) {
    case 'initialize': return { protocolVersion: OLDER.includes(params.protocolVersion) ? params.protocolVersion : OLDER[0], capabilities: CAPABILITIES, serverInfo: SERVER, instructions: INSTRUCTIONS };
    case 'ping': return {};
    case 'server/discover': return complete({ supportedVersions: [...NEWER, ...OLDER], capabilities: CAPABILITIES, instructions: INSTRUCTIONS, ...FRESH });
    case 'tools/list': return complete({ tools: tools.map(({ run, ...tool }) => tool), ...FRESH });
    case 'tools/call': {
      const tool = tools.find(t => t.name === params.name);
      if (!tool) throw fault(-32602, `Unknown tool: ${params.name}`);
      try { return complete({ content: await tool.run(params.arguments || {}) }); } catch (e) { // the assistant reads this and can try again
        return complete({ content: [{ type: 'text', text: e.message }], isError: true });
      }
    }
    default: throw fault(-32601, `Unknown method: ${method}`);
  }
}

const send = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
const busy = new Set();
const lines = createInterface({ input: process.stdin });
lines.on('line', line => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'This is not JSON.' } }); }
  if (message?.id === undefined || !message.method) return; // a notification needs no answer
  const work = answer(message.method, message.params).then(result => send({ id: message.id, result }),
    e => send({ id: message.id, error: { code: e.code || -32603, message: e.message, ...(e.data && { data: e.data }) } })).finally(() => busy.delete(work));
  busy.add(work);
});
lines.on('close', async () => { await Promise.all(busy); await closeBrowser(); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await closeBrowser(); process.exit(0); });
