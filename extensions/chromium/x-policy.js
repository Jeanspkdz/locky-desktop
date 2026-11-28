(function () {
  function normalizeSearch(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  }
  function evaluate(input, profiles = [], searches = []) {
    let url;
    try { url = new URL(input); } catch { return null; }
    if (!['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'].includes(url.hostname)) return null;
    if (!['http:', 'https:'].includes(url.protocol)) return { allowed: false };
    let path;
    try { path = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/'; }
    catch { return { allowed: false }; }
    if (path === '/search') return { allowed: false, search: true, suggestions: [] };
    if (path === '/compose/post' && /^\d+$/.test(url.searchParams.get('in_reply_to') ?? '')) return { allowed: true };
    if (path === '/' || path === '/home') return { allowed: true };
    if (/^\/(notifications|settings|login|logout|account|help|about|privacy|tos|terms)(\/|$)/.test(path)
      || /^\/i\/(flow\/(login|signup)|jf\/onboarding\/web|bookmarks|lists)(\/|$)/.test(path)) return { allowed: true };
    const username = path.split('/')[1]?.toLowerCase();
    const reserved = ['home', 'explore', 'search', 'messages', 'compose', 'intent', 'hashtag', 'i'];
    return { allowed: !reserved.includes(username) && profiles.includes(username) };
  }
  const policy = { normalizeSearch, evaluate };
  if (typeof module !== 'undefined') module.exports = policy;
  else globalThis.LockyXPolicy = policy;
})();
