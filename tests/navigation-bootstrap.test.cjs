const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'js/mobile-nav.js'), 'utf8');

test('navigation capability is set by executable script, not unconditional HTML', () => {
  const dom = new JSDOM('<html><head></head><body></body></html>', { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  assert.equal(dom.window.document.documentElement.classList.contains('nav-js'), false);
  dom.window.eval(script);
  assert.equal(dom.window.document.documentElement.classList.contains('nav-js'), true);
  dom.window.close();
});

test('initialization failure restores visible, non-inert navigation fallback', () => {
  const dom = new JSDOM('<nav class="site-nav nav-ready"><div id="mainmenu" inert><div class="dropdown-menu" inert>Links</div></div></nav>', { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  dom.window.eval(script);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  assert.equal(dom.window.document.documentElement.classList.contains('nav-js'), false);
  assert.equal(dom.window.document.querySelector('.nav-ready'), null);
  assert.equal(dom.window.document.querySelector('[inert]'), null);
  dom.window.close();
});

test('navigation bootstrap is head-loaded once and fallback is capability-gated', () => {
  const head = fs.readFileSync(path.join(root, '_includes/head.html'), 'utf8');
  const footer = fs.readFileSync(path.join(root, '_includes/footer-scripts.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'assets/css/mobile-nav.scss'), 'utf8');
  assert.match(head, /<script[^>]+mobile-nav\.js[^>]*><\/script>/);
  assert.doesNotMatch(head.match(/<script[^>]+mobile-nav\.js[^>]*>/)[0], /\b(?:defer|async)\b(?:\s|=|>)/);
  assert.doesNotMatch(footer, /mobile-nav\.js/);
  assert.match(css, /html:not\(\.nav-js\) \.site-nav #mainmenu/);
});
