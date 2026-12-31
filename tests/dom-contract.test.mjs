import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_CONFIG,
  buildSnippets,
  buildScripts,
} from '../labs/rocky-image/templates.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LAB_HTML_PATH = resolve(__dirname, '../labs/rocky-image/index.html');

function collectAttrValues(html, attrName) {
  const re = new RegExp(`${attrName}="([^"]+)"`, 'g');
  const values = [];
  let match;
  while ((match = re.exec(html)) !== null) {
    values.push(match[1]);
  }
  return values;
}

test('every snippet key is bound in labs/rocky-image/index.html and no unknown keys exist', () => {
  const html = readFileSync(LAB_HTML_PATH, 'utf8');
  const expectedKeys = new Set(Object.keys(buildSnippets(DEFAULT_CONFIG)));
  const foundKeys = new Set(collectAttrValues(html, 'data-snippet'));

  for (const key of expectedKeys) {
    assert.ok(foundKeys.has(key), `Missing data-snippet="${key}" in index.html`);
  }
  for (const key of foundKeys) {
    assert.ok(expectedKeys.has(key), `Unknown data-snippet="${key}" in index.html`);
  }
});

test('every script filename has both preview and download bindings', () => {
  const html = readFileSync(LAB_HTML_PATH, 'utf8');
  const expectedScripts = Object.keys(buildScripts(DEFAULT_CONFIG));
  const previewScripts = new Set(collectAttrValues(html, 'data-script'));
  const downloadScripts = new Set(collectAttrValues(html, 'data-download'));

  for (const scriptName of expectedScripts) {
    assert.ok(previewScripts.has(scriptName), `Missing data-script="${scriptName}"`);
    assert.ok(downloadScripts.has(scriptName), `Missing data-download="${scriptName}"`);
  }
});

test('all 12 DEFAULT_CONFIG keys have matching customizer input fields', () => {
  const html = readFileSync(LAB_HTML_PATH, 'utf8');
  const inputNames = new Set();
  const inputRe = /<input\b[^>]*\bname="([^"]+)"[^>]*>/g;
  let match;
  while ((match = inputRe.exec(html)) !== null) {
    inputNames.add(match[1]);
  }

  for (const key of Object.keys(DEFAULT_CONFIG)) {
    assert.ok(inputNames.has(key), `Missing <input name="${key}"> in customizer form`);
  }
});

test('3 WAI-ARIA tabs pair 1:1 with 3 tabpanels', () => {
  const html = readFileSync(LAB_HTML_PATH, 'utf8');
  const tabRe = /<button\b[^>]*role="tab"[^>]*>/g;
  const panelRe = /<section\b[^>]*role="tabpanel"[^>]*>/g;

  const tabs = html.match(tabRe) || [];
  const panels = html.match(panelRe) || [];
  assert.equal(tabs.length, 3, 'Expected exactly 3 WAI-ARIA tabs');
  assert.equal(panels.length, 3, 'Expected exactly 3 WAI-ARIA tabpanels');

  const controls = tabs.map((t) => {
    const m = t.match(/aria-controls="([^"]+)"/);
    assert.ok(m, `Tab missing aria-controls: ${t}`);
    return m[1];
  });
  const panelIds = panels.map((p) => {
    const m = p.match(/id="([^"]+)"/);
    assert.ok(m, `Tabpanel missing id: ${p}`);
    return m[1];
  });

  assert.deepEqual(controls, panelIds);
});

test('inline SVG topology diagram and -cpu host spec notice exist', () => {
  const html = readFileSync(LAB_HTML_PATH, 'utf8');
  const svgMatch = html.match(/<svg\b[\s\S]*?<\/svg>/);
  assert.ok(svgMatch, 'Expected inline <svg> topology diagram');

  const svg = svgMatch[0];
  assert.match(svg, /GNS3 VM/);
  assert.match(svg, /Cloud/);
  assert.match(svg, /Ethernet Hub/);
  assert.match(svg, /Rocky Linux 10/);
  assert.match(html, /-cpu host/);
});

test('HTML does not contain hardcoded original PDF sample password', () => {
  const html = readFileSync(LAB_HTML_PATH, 'utf8');
  assert.equal(html.includes('asd' + '123!@'), false);
});
