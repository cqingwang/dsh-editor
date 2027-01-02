import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { loadTypeScriptModule } from './ts-source.mjs';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const modelSource = await read('src/client/components/ui/idea-file-icon-model.ts');
const iconSource = await read('src/client/components/ui/IdeaFileIcon.tsx');
const entryIconSource = await read('src/client/components/ui/EntryIcon.tsx');
const styleModel = await read('src/client/components/editor/editor-style-model.ts');
const uiStyles = await read('src/client/ui/styles.ts');
const inlineStyles = await read('src/client/inline-styles.ts');
const { ideaFileIconForPath } = loadTypeScriptModule(modelSource, ['ideaFileIconForPath']);

test('Project file icons resolve the IDEA reference file types', () => {
  const expected = new Map([
    ['.clang-format', 'text'],
    ['.gitignore', 'ignore'],
    ['.gitmodules', 'text'],
    ['.think_plan.md', 'markdown'],
    ['.zcodeignore', 'text'],
    ['build.gradle', 'gradle'],
    ['build.rs', 'rustBuild'],
    ['Cargo.lock', 'cargoLock'],
    ['cargo.sh', 'shell'],
    ['Cargo.toml', 'cargo'],
    ['chrome_plan.md', 'markdown'],
    ['DEBUG.ts', 'typescript'],
    ['deno.json', 'json'],
    ['deno.lock', 'text'],
    ['gradle.properties', 'properties'],
    ['gradlew', 'shell'],
    ['gradlew.bat', 'windows'],
    ['launch.sh', 'shell'],
    ['local.properties', 'properties'],
    ['ppkit.json', 'json'],
    ['ppkit_apps.json', 'json'],
    ['prepare.sh', 'shell'],
    ['README.md', 'markdown'],
    ['rollup.config.mjs', 'javascript'],
    ['save_diffed.py', 'python'],
    ['settings.gradle', 'gradle'],
    ['tsconfig.json', 'json'],
  ]);
  for (const [path, kind] of expected) {
    assert.equal(ideaFileIconForPath(path), kind, `${path} should use the IDEA ${kind} icon`);
  }
  assert.equal(ideaFileIconForPath('src\\nested\\main.py'), 'python');
  assert.equal(ideaFileIconForPath('component.tsx'), 'tsx');
  assert.equal(ideaFileIconForPath('component.jsx'), 'jsx');
  assert.equal(ideaFileIconForPath('config.yaml'), 'yaml');
  assert.equal(ideaFileIconForPath('layout.xml'), 'xml');
  assert.equal(ideaFileIconForPath('logo.png'), 'image');
  assert.equal(ideaFileIconForPath('release.zip'), 'archive');
  assert.equal(ideaFileIconForPath('notes.unknown'), null);
  assert.equal(ideaFileIconForPath(''), null);
});

test('EntryIcon prefers IDEA artwork and keeps the host and badge fallbacks', () => {
  assert.match(entryIconSource, /ideaFileIconForPath\(entry\.path\)/u);
  assert.ok(
    entryIconSource.indexOf('ideaFileIconForPath(entry.path)') < entryIconSource.indexOf('const HostFileTypeIcon'),
    'IDEA artwork must resolve before the host FileTypeIcon fallback',
  );
  assert.match(entryIconSource, /<IdeaFileIcon\s+kind=\{ideaKind\}\s+size=\{16\}/u);
  assert.match(entryIconSource, /<HostFileTypeIcon\s+path=\{entry\.path\}\s+size=\{16\}/u);
  assert.match(entryIconSource, /const badge = fileBadge\(entry\.path\);/u);
});

test('IDEA file artwork keeps the 16px SVG cell and named artwork', () => {
  assert.match(iconSource, /viewBox='0 0 16 16'/u);
  assert.match(iconSource, /data-dsh-idea-file-icon=\{kind\}/u);
  assert.match(iconSource, /display: 'block', flex: 'none'/u);
  for (const kind of ['text', 'ignore', 'markdown', 'json', 'typescript', 'javascript', 'python', 'rustBuild']) {
    assert.match(iconSource, new RegExp(`\\b${kind}:`, 'u'));
  }
});

test('Project tree text is one size below the 14px editor code font', () => {
  assert.match(styleModel, /export const EDITOR_CODE_FONT_SIZE = 14;/u);
  assert.match(styleModel, /body: 13,/u);
  for (const source of [uiStyles, inlineStyles]) {
    const treeRow = source.slice(source.indexOf('treeRow: {'), source.indexOf('treeRowSelected: {'));
    assert.match(treeRow, /fontSize: EDITOR_FONT_SIZE_SCALE\.body/u);
    assert.doesNotMatch(treeRow, /fontSize: EDITOR_FONT_SIZE_SCALE\.control/u);
  }
});
