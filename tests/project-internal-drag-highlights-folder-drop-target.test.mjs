import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const panel = await readFile(new URL('../src/client/components/project/ProjectPanel.tsx', import.meta.url), 'utf8');
const tree = await readFile(new URL('../src/client/components/project/FileTreeView.tsx', import.meta.url), 'utf8');

test('dragging a Project row over a folder highlights that folder as the move target', () => {
  assert.match(panel, /const \[internalDropPath, setInternalDropPath\] = React\.useState<string \| null>\(null\)/u);

  const start = panel.indexOf('if (!dataTransferIncludesProjectTreePaths(event.dataTransfer)) return;');
  assert.notEqual(start, -1);
  const block = panel.slice(start, panel.indexOf('onDragLeave: (event) => {', start));

  assert.match(
    block,
    /if \(!state\.isDirectory\) \{\s+event\.stopPropagation\(\);\s+setInternalDropPath\(null\);\s+return;\s+\}/u,
  );
  assert.match(
    block,
    /event\.preventDefault\(\);\s+event\.stopPropagation\(\);\s+event\.dataTransfer\.dropEffect = 'move';\s+setRootDropActive\(false\);\s+setExternalDropPath\(null\);\s+setInternalDropPath\(row\.path\);/u,
  );
});

test('the internal drop target reuses the OS-drop accent line and clears on leave or drop', () => {
  assert.match(panel, /externalDropPath === row\.path \|\| internalDropPath === row\.path/u);
  assert.match(panel, /data-dsh-project-file-drop-line=\{row\.path\}/u);
  assert.match(
    panel,
    /onDragEnd: \(\) => \{\s+setManualDrop\(null\);\s+setRootDropActive\(false\);\s+setExternalDropPath\(null\);\s+setInternalDropPath\(null\);/u,
  );
  assert.match(
    panel,
    /onTreeDragLeave=\{\(event\) => \{\s+if \(event\.relatedTarget instanceof Node && event\.currentTarget\.contains\(event\.relatedTarget\)\) return;\s+setRootDropActive\(false\);\s+setExternalDropPath\(null\);\s+setInternalDropPath\(null\);/u,
  );
});

test('Project rows use a compact drag image so the folder drop line stays visible', () => {
  assert.match(tree, /data-dsh-tree-entry-icon=''/u);
  assert.match(
    panel,
    /const dragImage = event\.currentTarget\.querySelector\('\[data-dsh-tree-entry-icon\]'\);\s+if \(dragImage instanceof Element\) event\.dataTransfer\?\.setDragImage\(dragImage, 9, 9\);/u,
  );
});
