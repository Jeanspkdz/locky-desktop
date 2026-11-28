const X_HOSTS = ['x.com', 'twitter.com'];
const RESERVED_PATHS = new Set([
  'about', 'account', 'ads', 'bookmarks', 'compose', 'explore', 'hashtag', 'home',
  'i', 'intent', 'jobs', 'login', 'logout', 'messages', 'notifications', 'privacy',
  'search', 'settings', 'share', 'tos', 'terms', 'welcome',
]);
const MAX_ALLOWED_PROFILES = 1000;

function normalizeXProfile(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new TypeError('Ingresa un usuario de X o una URL de perfil.');
  }

  const value = input.trim();
  let username;
  if (value.startsWith('@') || /^[a-zA-Z0-9_]{1,15}$/.test(value)) {
    username = value.replace(/^@/, '');
  } else {
    let url;
    try { url = new URL(value); }
    catch { throw new TypeError(`No reconozco el perfil «${value}». Usa @usuario o una URL de X.`); }
    const host = url.hostname.toLowerCase();
    if (!X_HOSTS.some(domain => host === domain || host.endsWith(`.${domain}`))) {
      throw new TypeError(`La URL «${value}» no pertenece a X.`);
    }
    try { username = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] ?? '').replace(/^@/, ''); }
    catch { throw new TypeError('La URL del perfil tiene una codificación inválida.'); }
  }

  if (!/^[a-zA-Z0-9_]{1,15}$/.test(username) || RESERVED_PATHS.has(username.toLowerCase())) {
    throw new TypeError(`«${value}» no parece ser una cuenta de X válida.`);
  }
  return username.toLowerCase();
}

function parseXProfileInputs(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new TypeError('Pega al menos un usuario o URL de perfil.');
  }

  const value = input.trim();
  let entries;
  if (value.startsWith('[')) {
    let parsed;
    try { parsed = JSON.parse(value); }
    catch { throw new TypeError('El array pegado no es JSON válido.'); }
    if (!Array.isArray(parsed)) throw new TypeError('Pega un array JSON de perfiles o una URL por línea.');
    entries = parsed.map(entry => entry?.url ?? entry?.username ?? '');
  } else {
    entries = value.split(/[\s,]+/).filter(Boolean);
  }

  const profiles = [...new Set(entries.map(normalizeXProfile))];
  if (!profiles.length) throw new TypeError('No encontré perfiles válidos.');
  return profiles;
}

function initializeXProfileAccess(state, defaults) {
  const existing = Array.isArray(state.allowedXProfiles) ? state.allowedXProfiles : [];
  const profiles = [...new Set([...existing, ...defaults].map(normalizeXProfile))];
  if (state.xProfileAllowlistInitialized && profiles.length === existing.length) return state;
  if (profiles.length > MAX_ALLOWED_PROFILES) throw new RangeError('La lista de perfiles permitidos superó el límite de Locky.');
  return { ...state, allowedXProfiles: profiles, xProfileAllowlistInitialized: true };
}

function addXProfiles(state, input) {
  const additions = parseXProfileInputs(input);
  const existing = Array.isArray(state.allowedXProfiles) ? state.allowedXProfiles : [];
  const profiles = [...new Set([...existing, ...additions].map(normalizeXProfile))];
  if (profiles.length > MAX_ALLOWED_PROFILES) throw new RangeError(`Locky admite hasta ${MAX_ALLOWED_PROFILES} perfiles permitidos.`);
  return {
    state: profiles.length === existing.length ? state : { ...state, allowedXProfiles: profiles },
    addedCount: profiles.length - existing.length,
  };
}

function isAllowedXProfile(input, allowedProfiles = []) {
  let url;
  try { url = new URL(input); } catch { return false; }
  const host = url.hostname.toLowerCase();
  if (!X_HOSTS.some(domain => host === domain || host.endsWith(`.${domain}`))) return false;
  const username = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] ?? '').toLowerCase();
  return allowedProfiles.includes(username);
}

module.exports = {
  MAX_ALLOWED_PROFILES,
  addXProfiles,
  initializeXProfileAccess,
  isAllowedXProfile,
  normalizeXProfile,
  parseXProfileInputs,
};
