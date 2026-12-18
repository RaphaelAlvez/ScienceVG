// Data sent to other websites. Before ScienceVG or a plugin sends anything to another site for the first time, the
// user is told who gets it and can say no. "Don't ask again" remembers the site in Settings > Online services.
//
// It works by wrapping the browser's fetch, so it covers every plugin that asks the internet with fetch,
// including plugins installed later. Requests to ScienceVG's own address are not asked about.

/** Friendly names of the services ScienceVG's own plugins use. Other sites are shown by their address. */
export const SERVICES = {
  'pubchem.ncbi.nlm.nih.gov': 'PubChem',
};
export const serviceName = host => SERVICES[host] || host;

/** The error a request gets when the user said no. Plugins can tell it apart by `declined`. */
export class Declined extends Error {
  constructor(host) {
    super(`Nothing was sent to ${serviceName(host)}.`);
    this.name = 'Declined';
    this.declined = true;
    this.host = host;
  }
}

/** The other site a request goes to, or null when it stays on ScienceVG's own address (or is not http). */
export function outsideHost(input, here) {
  let url;
  try { url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, here); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  try { if (url.origin === new URL(here).origin) return null; } catch { /* a file:// page: every http address is outside */ }
  return url.host;
}

/**
 * Wrap a fetch so that requests to other sites ask first.
 * settings: the Settings object (section 'online': { allowed: [host] });
 * ask(host): resolves with 'once', 'always' or 'no'.
 */
export function guardFetch(fetch, { settings, ask, here }) {
  const asking = new Map(); // host -> the open question, so several requests at once share one dialog
  const allowed = host => (settings.get('online').allowed || []).includes(host);
  const permitted = new Set(); // allowed for this session only
  return async function guardedFetch(input, init) {
    const host = outsideHost(input, typeof here === 'function' ? here() : here);
    if (host && !allowed(host) && !permitted.has(host)) {
      if (!asking.has(host)) asking.set(host, Promise.resolve(ask(host)).finally(() => asking.delete(host)));
      const answer = await asking.get(host);
      if (answer === 'always') settings.set('online', { allowed: [...new Set([...(settings.get('online').allowed || []), host])] });
      else if (answer === 'once') permitted.add(host);
      else throw new Declined(host);
    }
    return fetch(input, init);
  };
}

/** Install the guard on the page, with ScienceVG's dialog. */
export function setUpOutsideGuard(app) {
  const { h, openDialog } = app.ui;
  const ask = async host => {
    const always = h('input', { type: 'checkbox' });
    const dialog = h('dialog', { className: 'narrow' },
      h('h2', { textContent: 'Send data to an outside service?' }),
      h('p', { textContent: `This needs to send data to ${serviceName(host)} (${host}), outside ScienceVG.` }),
      h('p', { textContent: 'What is sent depends on the command: usually the structure, name or formula you look up. The service also sees your internet address. Do not send unpublished or confidential structures unless you are allowed to.' }),
      h('label', { className: 'check' }, always, h('span', {}, 'Don’t ask again for this service', h('small', { textContent: 'You can change this in Settings > Online services.' }))),
      h('div', { className: 'actions' },
        h('button', { className: 'btn', textContent: 'Don’t send', onclick: () => dialog.close('no') }),
        h('button', { className: 'btn primary', textContent: 'Send', onclick: () => dialog.close(always.checked ? 'always' : 'once') })));
    return await openDialog(dialog) || 'no';
  };
  window.fetch = guardFetch(window.fetch.bind(window), { settings: app.settings, ask, here: () => location.href });
}
