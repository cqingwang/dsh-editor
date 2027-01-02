/**
 * Resolve the IDEA-aligned file artwork for the paths shown by Project, tabs,
 * Commit and search. Filename-specific mappings take precedence over suffix
 * mappings so Cargo.toml / Cargo.lock / build.rs and gradlew retain IDEA's
 * project-file icons even when a generic extension rule also exists.
 */
export type IdeaFileIconKind =
  | 'archive'
  | 'cargo'
  | 'cargoLock'
  | 'css'
  | 'gradle'
  | 'html'
  | 'ignore'
  | 'image'
  | 'javascript'
  | 'jsx'
  | 'json'
  | 'markdown'
  | 'properties'
  | 'python'
  | 'rust'
  | 'rustBuild'
  | 'shell'
  | 'text'
  | 'tsx'
  | 'typescript'
  | 'windows'
  | 'xml'
  | 'yaml';

const FILE_NAME_ICONS = new Map<string, IdeaFileIconKind>([
  ['.clang-format', 'text'],
  ['.gitignore', 'ignore'],
  ['.gitmodules', 'text'],
  ['.zcodeignore', 'text'],
  ['build.rs', 'rustBuild'],
  ['cargo.lock', 'cargoLock'],
  ['cargo.toml', 'cargo'],
  ['gradlew', 'shell'],
  ['gradlew.bat', 'windows'],
]);

const FILE_EXTENSION_ICONS = new Map<string, IdeaFileIconKind>([
  ['7z', 'archive'],
  ['avif', 'image'],
  ['bash', 'shell'],
  ['bat', 'windows'],
  ['bmp', 'image'],
  ['bz2', 'archive'],
  ['cfg', 'text'],
  ['cjs', 'javascript'],
  ['cmd', 'windows'],
  ['conf', 'text'],
  ['css', 'css'],
  ['csh', 'shell'],
  ['cts', 'typescript'],
  ['dtd', 'xml'],
  ['env', 'text'],
  ['fish', 'shell'],
  ['gif', 'image'],
  ['gradle', 'gradle'],
  ['gz', 'archive'],
  ['heic', 'image'],
  ['heif', 'image'],
  ['htm', 'html'],
  ['html', 'html'],
  ['ico', 'image'],
  ['ini', 'text'],
  ['jar', 'archive'],
  ['jpeg', 'image'],
  ['jpg', 'image'],
  ['js', 'javascript'],
  ['json', 'json'],
  ['json5', 'json'],
  ['jsonc', 'json'],
  ['jsonl', 'json'],
  ['jsx', 'jsx'],
  ['ksh', 'shell'],
  ['less', 'css'],
  ['lock', 'text'],
  ['log', 'text'],
  ['markdown', 'markdown'],
  ['md', 'markdown'],
  ['mdx', 'markdown'],
  ['mjs', 'javascript'],
  ['mts', 'typescript'],
  ['plist', 'xml'],
  ['png', 'image'],
  ['properties', 'properties'],
  ['py', 'python'],
  ['pyi', 'python'],
  ['pyw', 'python'],
  ['pyx', 'python'],
  ['rar', 'archive'],
  ['rs', 'rust'],
  ['sass', 'css'],
  ['scss', 'css'],
  ['sh', 'shell'],
  ['svg', 'image'],
  ['tar', 'archive'],
  ['tcsh', 'shell'],
  ['tgz', 'archive'],
  ['tif', 'image'],
  ['tiff', 'image'],
  ['ts', 'typescript'],
  ['tsx', 'tsx'],
  ['txt', 'text'],
  ['war', 'archive'],
  ['webp', 'image'],
  ['xhtml', 'html'],
  ['xml', 'xml'],
  ['xsd', 'xml'],
  ['xsl', 'xml'],
  ['xslt', 'xml'],
  ['xz', 'archive'],
  ['yaml', 'yaml'],
  ['yml', 'yaml'],
  ['zip', 'archive'],
  ['zsh', 'shell'],
]);

export function ideaFileIconForPath(path?: string): IdeaFileIconKind | null {
  const normalized = typeof path === 'string' ? path.replaceAll('\\', '/') : '';
  const name = normalized.slice(normalized.lastIndexOf('/') + 1).toLowerCase();
  if (name === '') return null;
  const byName = FILE_NAME_ICONS.get(name);
  if (byName !== undefined) return byName;
  const dot = name.lastIndexOf('.');
  if (dot < 0 || dot === name.length - 1) return null;
  return FILE_EXTENSION_ICONS.get(name.slice(dot + 1)) ?? null;
}
