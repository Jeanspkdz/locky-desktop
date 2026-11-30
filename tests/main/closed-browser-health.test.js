import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as browserHealthRules from '../../src/domain/browser-health.js';
import { createRequire } from 'node:module';

const { selectProtectedBrowserFamilies } = createRequire(import.meta.url)('../../src/domain/protected-browser-families.cjs');

class Element {
  children = [];
  append(...children) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
  setAttribute() {}
}

test('detection publishes the closed-browser label after a failed integration and reconnects on reopening', async () => {
  const source = readFileSync(new URL('../../src/main.cjs', import.meta.url), 'utf8');
  const renderer = readFileSync(new URL('../../src/renderer/renderer.js', import.meta.url), 'utf8');
  const detection = source.slice(source.indexOf('async function checkTimers()'), source.indexOf('async function handleBrowserWatcherFailure'));
  const render = renderer.slice(renderer.indexOf('function renderBrowserHealth('), renderer.indexOf('async function refresh()'));
  const context = vm.createContext({
    browserHealthRules, selectProtectedBrowserFamilies,
    browserRuntime: new Map(), browserWatcherFailed: false, lastBrowserFamilies: [],
    timerCheckInProgress: false, sessionClock: null, performance: { now: () => 20_000 },
    state: { rules: [{}], pendingRules: [], browserHealth: {}, desktopLock: null },
    enforceUnhealthyBrowsers: true, remainingLockMs: () => 0,
    browserHealth: new Element(), document: { createElement: () => new Element() },
    BROWSER_NAMES: { chrome: 'Chrome', edge: 'Edge', brave: 'Brave' },
    console: { error: (...args) => { throw new Error(args.join(' ')); } },
  });
  let windows = [{ family: 'chrome' }];
  context.browserWatcher = { snapshot: () => ({ families: ['chrome'], windows }) };
  context.closeBrowserFamily = async () => { windows = []; };
  context.saveAndPublish = async next => {
    context.state = next;
    vm.runInContext('renderBrowserHealth(state.browserHealth, true, true)', context);
  };
  vm.runInContext(`${detection}\n${render}`, context);
  context.browserRuntime.set('chrome', browserHealthRules.createBrowserRuntime(0));
  await context.checkTimers();
  assert.equal(context.state.browserHealth.chrome.status, 'repair');
  await context.checkTimers();
  assert.equal(context.browserHealth.children[0].children[1].children[1].textContent, 'Se comprobará al abrirlo');
  await context.checkTimers();
  assert.equal(context.state.browserHealth.chrome.status, 'idle');
  windows = [{ family: 'chrome' }];
  await context.checkTimers();
  assert.equal(context.state.browserHealth.chrome.status, 'checking');
  context.browserRuntime.get('chrome').lastHealthyAt = 20_000;
  await context.saveAndPublish({ ...context.state, browserHealth: { chrome: { status: 'healthy' } } });
  assert.equal(context.browserHealth.children[0].children[1].children[1].textContent, 'Integración conectada');
  windows = [];
  await context.checkTimers();
  assert.equal(context.browserHealth.children[0].children[1].children[1].textContent, 'Se comprobará al abrirlo');
});

// Exercise the actual detection-cycle cleanup, including a second poll after
// the runtime has been removed.
test('closing a browser clears repair health and leaves it idle on later polls', async () => {
  const source = readFileSync(new URL('../../src/main.cjs', import.meta.url), 'utf8');
  const cleanup = source.slice(source.indexOf('    const nowMono = performance.now();'), source.indexOf('    for (const family of detectedFamilies)'));
  assert.ok(cleanup.length > 0);
  for (const reason of ['extension', 'missing', 'stale', 'overlay']) {
    for (const hasRuntime of [true, false]) {
      const context = vm.createContext({
        browserRuntime: new Map(hasRuntime ? [['chrome', {}]] : []),
        performance: { now: () => 0 },
        detectedFamilies: [],
        state: { browserHealth: { chrome: { status: 'repair', reason } } },
      });
      context.saveAndPublish = async next => { context.state = next; };
      for (let poll = 0; poll < 2; poll++) {
        await vm.runInContext(`(async () => { ${cleanup} })()`, context);
        assert.equal(context.state.browserHealth.chrome.status, 'idle', reason);
        assert.equal(context.browserRuntime.has('chrome'), false);
      }
    }
  }
});
