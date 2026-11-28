(() => {
  const api = globalThis.browser ?? chrome;
  const policy = globalThis.LockyXPolicy;
  let config;
  let covered = true;
  let lastUrl = '';
  let blockedUntil = 0;
  let generation = 0;
  const style = document.createElement('style');
  style.textContent = 'html[data-locky-gate] body{visibility:hidden!important}html[data-locky-gate] #locky-x-gate{visibility:visible!important}';
  const gate = document.createElement('div');
  gate.id = 'locky-x-gate';
  const shadow = gate.attachShadow({mode:'closed'});
  const sheet = document.createElement('style');
  sheet.textContent = ':host{position:fixed!important;inset:0!important;z-index:2147483647!important;display:grid!important;place-items:center!important;background:#101923!important;color:white!important;font:18px system-ui!important;visibility:visible!important}main{max-width:650px;padding:40px}p{line-height:1.6}';
  const main = document.createElement('main');
  const title = document.createElement('h1');
  const message = document.createElement('p');
  const countdown = document.createElement('p');
  const back = document.createElement('a');
  title.textContent = 'Locky Desktop';
  back.href = 'https://x.com/JeanCarloChuaA1'; back.textContent = 'Volver a mi perfil';
  back.style.color = '#5de1ed';
  main.append(title,message,countdown); shadow.append(sheet, main);
  function mount() {
    if (!document.documentElement) return;
    if (!style.isConnected) document.documentElement.append(style);
    if (covered && !gate.isConnected) document.documentElement.append(gate);
    if (covered) document.documentElement.setAttribute('data-locky-gate', '');
  }
  function cover(text) {
    covered = true;
    mount();
    document.documentElement?.setAttribute('data-locky-gate','');
    gate.hidden = false;
    message.textContent = text;
  }
  function reveal() {
    covered = false;
    document.documentElement?.removeAttribute('data-locky-gate');
    gate.remove();
  }
  function inspect() {
    lastUrl = location.href;
    if (blockedUntil > Date.now()) return;
    if (!config?.ready) { cover('Comprobando los permisos de X…'); return; }
    const result = policy.evaluate(location.href, config.profiles, config.searches);
    if (result?.allowed) { reveal(); return; }
    blockedUntil = result?.search ? Date.now() + 15000 : 0;
    const text = result?.search && result.suggestions.length
      ? 'Esta búsqueda no está permitida. Prueba: ' + result.suggestions.join(', ')
      : result?.search ? 'No puedes acceder a esta búsqueda.' : 'No puedes acceder a esta página de X.';
    cover(text);
    if (result?.search) back.remove();
    else if (!back.isConnected) main.append(back);
  }
  async function refresh() {
    const request = ++generation;
    try {
      const next = await api.runtime.sendMessage({type:'x-policy'});
      if (request !== generation) return;
      config = next;
    } catch { config = null; }
    inspect();
  }
  // Cover before X renders; never reveal while the native connection is unavailable.
  cover('Comprobando los permisos de X…');
  new MutationObserver(mount).observe(document,{childList:true,subtree:true});
  document.addEventListener('click', event => {
    const link = event.composedPath().find(node => node?.tagName === 'A');
    if (!link?.href || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const decision = policy.evaluate(link.href, config?.profiles, config?.searches);
    if (decision && !decision.allowed) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!blockedUntil) { history.pushState(null,'',link.href); inspect(); }
    }
  }, true);
  api.runtime.onMessage.addListener(message => {
    if (message?.type === 'x-route-changed' && !blockedUntil) { cover('Comprobando los permisos de X…'); inspect(); }
  });
  setInterval(() => {
    if (blockedUntil) {
      const remaining = Math.ceil((blockedUntil - Date.now()) / 1000);
      countdown.textContent = remaining > 0 ? `Podrás continuar en ${remaining} segundos.` : 'Volviendo a tu perfil…';
      if (remaining <= 0) location.replace('https://x.com/JeanCarloChuaA1');
    } else if (location.href !== lastUrl) { cover('Comprobando los permisos de X…'); inspect(); }
  },100);
  setInterval(refresh,3000);
  void refresh();
})();
