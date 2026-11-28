import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import policy from '../../src/domain/x-policy.cjs';

async function openGuard(url) {
  let now = 1000;
  let replaced;
  let mutation;
  const intervals = [];
  class Element {
    constructor() { this.children = []; this.attributes = new Set(); this.isConnected = false; this.style = {}; }
    append(...children) { for (const child of children) { child.isConnected = true; this.children.push(child); } }
    attachShadow() { return new Element(); }
    setAttribute(name) { this.attributes.add(name); }
    removeAttribute(name) { this.attributes.delete(name); }
    remove() { this.isConnected = false; }
  }
  const html = new Element();
  const context = {
    URL, Date: { now: () => now },
    document: { documentElement: html, createElement: () => new Element(), addEventListener() {} },
    location: { href: url, replace: value => { replaced = value; } },
    MutationObserver: class { constructor(callback) { mutation = callback; } observe() {} },
    setInterval: (callback, period) => intervals.push({ callback, period }),
    chrome: { runtime: {
      sendMessage: async () => ({ ready: true, profiles: ['reactjs'], searches: ['reactjs'] }),
      onMessage: { addListener() {} },
    } },
    LockyXPolicy: policy,
  };
  vm.runInNewContext(fs.readFileSync(new URL('../../extensions/chromium/x-guard.js', import.meta.url), 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  return {
    html, mutation,
    advance(ms) { now += ms; intervals.find(item => item.period === 100).callback(); },
    destination: () => replaced,
  };
}

test('a rejected search holds this document for fifteen seconds then returns to the permitted profile', async () => {
  const guard = await openGuard('https://x.com/search?q=fegalvao');
  assert.equal(guard.html.attributes.has('data-locky-gate'), true);
  guard.advance(14999);
  assert.equal(guard.destination(), undefined);
  guard.advance(1);
  assert.equal(guard.destination(), 'https://x.com/JeanCarloChuaA1');
});

test('a Twitter search uses the same fifteen-second restriction', async () => {
  const guard = await openGuard('https://twitter.com/search?q=anything');
  guard.advance(14999);
  assert.equal(guard.destination(), undefined);
  guard.advance(1);
  assert.equal(guard.destination(), 'https://x.com/JeanCarloChuaA1');
});

test('a blocked profile does not start the search timer or its automatic return', async () => {
  const guard = await openGuard('https://x.com/someone');
  guard.advance(15000);
  assert.equal(guard.html.attributes.has('data-locky-gate'), true);
  assert.equal(guard.destination(), undefined);
});

test('approved pages remain visible when X modifies its DOM', async () => {
  const guard = await openGuard('https://x.com/reactjs');
  assert.equal(guard.html.attributes.has('data-locky-gate'), false);
  guard.mutation();
  assert.equal(guard.html.attributes.has('data-locky-gate'), false);
  const gate = guard.html.children.find(child => child.id === 'locky-x-gate');
  assert.equal(gate.isConnected, false);
});
