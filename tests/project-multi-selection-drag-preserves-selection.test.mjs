import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { loadTypeScriptFunction } from './ts-source.mjs';

const model = await readFile(
  new URL('../src/client/components/project/project-selection-model.ts', import.meta.url),
  'utf8',
);
const panel = await readFile(new URL('../src/client/components/project/ProjectPanel.tsx', import.meta.url), 'utf8');

test('pointerdown on a selected row in a multi-selection keeps the full selection for dragstart', () => {
  const preserves = loadTypeScriptFunction(model, 'projectTreePointerPreservesMultiSelection');
  const selected = new Set(['src/a.ts', 'src/b.ts']);
  assert.equal(preserves({ selection: selected, path: 'src/a.ts' }), true);
  assert.equal(preserves({ selection: selected, path: 'src/b.ts' }), true);
  assert.equal(preserves({ selection: new Set(['src/a.ts']), path: 'src/a.ts' }), false);
  assert.equal(preserves({ selection: selected, path: 'README.md' }), false);
  assert.equal(preserves({ selection: selected, path: 'src/a.ts', metaKey: true }), false);
  assert.equal(preserves({ selection: selected, path: 'src/a.ts', ctrlKey: true }), false);
  assert.equal(preserves({ selection: selected, path: 'src/a.ts', shiftKey: true }), false);
  assert.equal(preserves(null), false);
});

test('Project pointerdown defers collapse while a plain click still collapses the multi-selection', () => {
  const pointerStart = panel.indexOf('onRowPointerDown={(state, event) => {');
  const clickStart = panel.indexOf('onRowClick={(state, event) => {', pointerStart);
  const doubleClickStart = panel.indexOf('onRowDoubleClick={(state, event) => {', clickStart);
  assert.ok(pointerStart >= 0 && clickStart > pointerStart && doubleClickStart > clickStart);

  const pointerBlock = panel.slice(pointerStart, clickStart);
  assert.match(
    pointerBlock,
    /if \(\s*!projectTreePointerPreservesMultiSelection\(\{[\s\S]*?\}\)\s*\)\s*\{\s*selectVisibleRow\(row, event\);\s*\}/u,
  );

  const clickBlock = panel.slice(clickStart, doubleClickStart);
  assert.match(clickBlock, /if \(selection\.size > 1 && selection\.has\(row\.path\)\) selectVisibleRow\(row, \{\}\);/u);
});
