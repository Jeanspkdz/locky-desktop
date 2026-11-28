import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import policy from '../../src/domain/x-policy.cjs';
import access from '../../src/domain/x-profile-access.cjs';
import { consolidateExpiredRules } from '../../src/domain/locky-state.js';
import '../../extensions/chromium/rule-builder.js';

const profiles = ['reactjs', 'jeancarlochuaa1'];
const searches = ['reactjs', 'programación', 'caída de ChatGPT'];
const decide = url => policy.evaluate(url, profiles, searches);

test('X permits account pages and exact approved profiles, including posts', () => {
  for (const path of ['/home', '/reactjs', '/reactjs/status/123', '/JeanCarloChuaA1', '/notifications', '/settings/account', '/i/bookmarks', '/i/lists', '/i/flow/login']) {
    assert.equal(decide('https://x.com' + path).allowed, true, path);
  }
  for (const path of ['/explore', '/messages', '/i/anything', '/reactjs_other', '/someone']) {
    assert.equal(decide('https://x.com' + path).allowed, false, path);
  }
});

test('all searches are blocked even when an old approved list is supplied', () => {
  for (const query of ['REACTJS', ' PROGRAMACION  ', 'Caida  de CHATGPT']) {
    assert.equal(decide('https://x.com/search?q=' + encodeURIComponent(query)).allowed, false);
  }
  for (const query of ['fegalvao', 'reactjs fegalvao', '', 'from:reactjs', 'reactjs OR fegalvao']) {
    assert.equal(decide('https://x.com/search?q=' + encodeURIComponent(query)).allowed, false);
  }
  assert.equal(decide('https://x.com/search?q=reactjs&q=fegalvao').allowed, false);
  assert.deepEqual(decide('https://x.com/search?q=tutorial%20reactjs').suggestions, []);
  assert.deepEqual(decide('https://x.com/search?q=fegalvao').suggestions, []);
});

test('legacy Twitter aliases follow the same policy; lookalikes never qualify', () => {
  assert.equal(decide('https://twitter.com/reactjs').allowed, true);
  assert.equal(decide('https://mobile.twitter.com/reactjs').allowed, true);
  assert.equal(decide('https://x.com.evil.example/reactjs'), null);
  assert.equal(decide('https://x.com/%ZZ').allowed, false);
});

test('profile import validates handles and deduplicates the input', () => {
  assert.deepEqual(access.parseXProfileInputs('@ReactJS https://x.com/reactjs'), ['reactjs']);
  assert.throws(() => access.parseXProfileInputs('https://evil.example/reactjs'));
  assert.throws(() => access.parseXProfileInputs('@search'));
});

test('consolidating ordinary rules preserves X permissions and pending additions', () => {
  const state = { allowedXProfiles: profiles, pendingXAccess: [{ kind: 'search', value: 'rust' }], browserHealth: {}, rules: [], pendingRules: [{ id: 'one', consolidatesAt: 10 }] };
  const result = consolidateExpiredRules(state, 10);
  assert.equal(result.allowedXProfiles, profiles);
  assert.equal(result.pendingXAccess, state.pendingXAccess);
  assert.equal(result.browserHealth, state.browserHealth);
});

test('both browser extensions ship exactly the same X policy as the desktop app', () => {
  const source = fs.readFileSync(new URL('../../src/domain/x-policy.cjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const browser of ['chromium', 'firefox']) {
    assert.equal(fs.readFileSync(new URL(`../../extensions/${browser}/x-policy.js`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), source);
  }
  const dnr = globalThis.LockyRules.toBrowserRules([{ type: 'domain', host: 'x.com' }], profiles);
  assert.equal(dnr.at(-1).action.type, 'allow');
  assert.equal(dnr.at(-1).priority, 3);
});
