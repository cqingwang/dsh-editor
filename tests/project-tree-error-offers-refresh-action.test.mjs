import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../src/client/components/project/ProjectPanel.tsx', import.meta.url), 'utf8');

test('Project tree errors expose a direct refresh action that returns focus to the tree', () => {
  const start = source.indexOf("id: 'tree-error'");
  assert.notEqual(start, -1);
  const block = source.slice(start, start + 700);

  assert.match(block, /tone: 'error'/u);
  assert.match(block, /onClick: \(\) => \{[\s\S]*?onRefresh\(\);[\s\S]*?treeRef\.current\?\.focus\(\)/u);
  assert.match(block, /t\('editor\.refresh'\)/u);
  assert.match(source, /function ProjectNoticeBar\(/u);
  assert.match(source, /<ProjectNoticeBar notices=\{projectNotices\} \/>/u);
});
