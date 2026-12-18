// Installing ScienceVG as an app from the browser (Chrome, Edge: "Install app"). Only when the page comes from a web
// server: the single ScienceVG.html file opened from disk works as before. The installed app also works offline and
// opens drawings from the computer's Open with menu.
export function setUpInstall(app, titleBar) {
  if (!/^https?:$/.test(location.protocol)) return;
  document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'manifest.webmanifest?v=' + (typeof __WEB_VERSION__ === 'string' ? __WEB_VERSION__ : '') }));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // offline use is a bonus

  // The browser offers installing; a button in the title bar asks it to.
  let offer = null;
  const button = Object.assign(document.createElement('button'), { className: 'install', textContent: 'Install app', title: 'Install ScienceVG as an app on this computer', hidden: true });
  button.onclick = async () => {
    if (!offer) return;
    offer.prompt();
    await offer.userChoice;
    offer = null;
    button.hidden = true;
  };
  titleBar.prepend(button);
  addEventListener('beforeinstallprompt', event => { event.preventDefault(); offer = event; button.hidden = false; });
  addEventListener('appinstalled', () => { offer = null; button.hidden = true; app.ui.toast('ScienceVG is installed. Open it from the Start menu or the desktop.'); });

  // Files opened with the installed app
  if ('launchQueue' in window) window.launchQueue.setConsumer(async ({ files }) => {
    for (const handle of files || []) app.files.read(await handle.getFile(), handle);
  });
}
