import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'lib/client.js'), 'utf8');
const iconSource = readFileSync(join(root, 'src/client/components/ui/Icon.tsx'), 'utf8');
const entryIconSource = readFileSync(join(root, 'src/client/components/ui/EntryIcon.tsx'), 'utf8');

function styleBlock(name) {
  const start = source.indexOf(`      ${name}: {`);
  assert.notEqual(start, -1, `${name} is missing`);
  let index = source.indexOf('{', start);
  let depth = 0;
  for (; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`unbalanced braces in ${name}`);
}

test('the folder icon cannot be squashed by flex', () => {
  /* The root row's folder svg measured 10x16 instead of 16x16: a flex child with an
     intrinsic aspect ratio gets its WIDTH squeezed. `flex: none` on the svg pins it. */
  const folder = iconSource.slice(iconSource.indexOf("case 'folder':"), iconSource.indexOf("case 'file':"));
  assert.match(folder, /flex: 'none'|flexShrink: 0/);
});

test('folder icons are one step larger than file icons', () => {
  assert.match(
    entryIconSource,
    /name=\{entry\.root \? 'folderOpen' : expanded \? 'folderOpen' : 'folder'\}[\s\S]*?size=\{18\}/,
  );
  assert.match(entryIconSource, /name='file'[\s\S]*?size=\{16\}/);
});

test('IDEA-excluded folder icons use the screenshot orange through the SVG paths', () => {
  const injectedCss = readFileSync(join(root, 'src/client/injected-css.ts'), 'utf8');
  const styleModel = readFileSync(
    join(root, 'src/client/components/editor/editor-style-model.ts'),
    'utf8',
  );
  assert.match(styleModel, /excludedIcon: '#ff9d65'/u);
  assert.match(
    injectedCss,
    /\.dsh-editor-tree-row-idea-excluded \.dsh-editor-tree-icon-idea-excluded svg path:first-child \{ fill: var\(--dsh-editor-tree-excluded-icon, #ff9d65\) !important; \}/u,
  );
  assert.match(
    injectedCss,
    /\.dsh-editor-tree-row-idea-excluded \.dsh-editor-tree-icon-idea-excluded svg path \+ path \{ stroke: var\(--dsh-editor-tree-excluded-icon, #ff9d65\) !important; \}/u,
  );
  assert.match(
    injectedCss,
    /\.dsh-editor-tree-row-idea-excluded \.dsh-editor-tree-name-idea-excluded \{ color: var\(--dsh-editor-tree-ignored-text, #727238\); \}/u,
  );
});

test('normal folders use IDEA grey-blue and Git-ignored rows keep white with olive text', () => {
  assert.match(iconSource, /case 'folder':[\s\S]*?fill='#b0b7c6'[\s\S]*?case 'folderOpen':/u);
  assert.match(iconSource, /case 'folderOpen':[\s\S]*?fill='#b0b7c6'[\s\S]*?case 'file':/u);
  const injectedCss = readFileSync(join(root, 'src/client/injected-css.ts'), 'utf8');
  assert.doesNotMatch(
    injectedCss,
    /\.dsh-editor-tree-row-git-ignored[^{]*\{[^}]*background:/u,
  );
  assert.doesNotMatch(injectedCss, /dsh-editor-tree-icon-git-ignored/u);
  assert.match(
    injectedCss,
    /\.dsh-editor-tree-row-git-ignored \.dsh-editor-tree-name-git-ignored \{ color: var\(--dsh-editor-tree-ignored-text, #727238\); \}/u,
  );
  assert.match(injectedCss, /--dsh-editor-tree-text: \$\{IDEA_LIGHT_EDITOR_CHROME\.treeText\};/u);
  assert.match(injectedCss, /--dsh-editor-tree-ignored-text: \$\{IDEA_LIGHT_EDITOR_CHROME\.ignoredText\};/u);
});

test('the Project tree label stays one size below the editor code font', () => {
  const row = styleBlock('treeRow');
  assert.match(row, /fontSize: EDITOR_FONT_SIZE_SCALE\.body/u);
  const typography = readFileSync(
    new URL('../src/client/components/editor/editor-style-model.ts', import.meta.url),
    'utf8',
  );
  assert.match(typography, /body: 13/u);
  assert.match(typography, /export const EDITOR_CODE_FONT_SIZE = 14;/u);
});
