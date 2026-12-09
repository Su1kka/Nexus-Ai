import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative, extname, basename, sep } from 'node:path';

const DEFAULT_EXTENSIONS = new Set([
  '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json', '.css', '.html',
  '.md', '.yml', '.yaml', '.toml', '.txt', '.svg'
]);
const EXCLUDED_DIRS = new Set([
  '.git', 'node_modules', 'data', 'dist', 'coverage', '.next', '.cache',
  'vendor', 'build'
]);
const EXCLUDED_FILES = new Set([
  '.env', '.env.local', '.env.production', '.npmrc', 'package-lock.json',
  'pnpm-lock.yaml', 'yarn.lock'
]);

export async function readWorkspaceSnapshot(root, options = {}) {
  const maxFiles = Math.max(1, Math.min(Number(options.maxFiles) || 120, 200));
  const maxTotalChars = Math.max(1000, Math.min(Number(options.maxTotalChars) || 36000, 60000));
  const maxFileChars = Math.max(1000, Math.min(Number(options.maxFileChars) || 10000, 20000));
  const rootPath = resolve(root);
  const files = [];
  let totalChars = 0;
  let truncated = false;

  async function walk(directory) {
    if (files.length >= maxFiles || totalChars >= maxTotalChars) {
      truncated = true;
      return;
    }
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= maxFiles || totalChars >= maxTotalChars) {
        truncated = true;
        break;
      }
      const fullPath = resolve(directory, entry.name);
      const rel = relative(rootPath, fullPath).split(sep).join('/');
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        await walk(fullPath);
        continue;
      }
      if (!entry.isFile() || EXCLUDED_FILES.has(entry.name) || /^\\.env(?:\\.|$)/i.test(entry.name) || !isSafeWorkspacePath(rel)) continue;
      if (!DEFAULT_EXTENSIONS.has(extname(entry.name).toLowerCase()) && basename(entry.name) !== 'Dockerfile' && entry.name !== '.gitignore') continue;
      try {
        const content = await readFile(fullPath, 'utf8');
        if (content.includes('\u0000')) continue;
        const remaining = maxTotalChars - totalChars;
        const clipped = content.length > Math.min(maxFileChars, remaining);
        const text = content.slice(0, Math.min(maxFileChars, remaining));
        files.push({ path: rel, content: text, truncated: clipped });
        totalChars += text.length;
        if (clipped) truncated = true;
      } catch {
        // Unreadable files are skipped; the snapshot remains read-only.
      }
    }
  }

  await walk(rootPath);
  return { files, fileCount: files.length, totalChars, truncated };
}

export function createUnifiedDiff(path, oldContent, newContent) {
  const oldText = typeof oldContent === 'string' ? oldContent : '';
  const oldLines = oldText.split('\n');
  const newLines = String(newContent ?? '').split('\n');
  if (oldLines.length * newLines.length > 250000) {
    return '--- ' + (oldText ? 'a/' + path : '/dev/null') + '\n+++ b/' + path + '\n[Diff omitted: file is too large for an inline comparison.]';
  }
  const rows = Array.from({ length: oldLines.length + 1 }, () => new Uint32Array(newLines.length + 1));
  for (let i = oldLines.length - 1; i >= 0; i--) {
    for (let j = newLines.length - 1; j >= 0; j--) {
      rows[i][j] = oldLines[i] === newLines[j]
        ? rows[i + 1][j + 1] + 1
        : Math.max(rows[i + 1][j], rows[i][j + 1]);
    }
  }
  const changes = [];
  let i = 0;
  let j = 0;
  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      changes.push(' ' + oldLines[i]); i++; j++;
    } else if (i < oldLines.length && (j >= newLines.length || rows[i + 1][j] >= rows[i][j + 1])) {
      changes.push('-' + oldLines[i]); i++;
    } else {
      changes.push('+' + newLines[j]); j++;
    }
  }
  return [
    '--- ' + (oldText ? 'a/' + path : '/dev/null'),
    '+++ b/' + path,
    ...changes
  ].join('\n');
}

export function isSafeWorkspacePath(value) {
  const path = typeof value === 'string' ? value.trim() : '';
  if (!path || path.length > 240 || path.startsWith('/') || path.includes('\\') || path.includes('\u0000')) return false;
  const segments = path.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) return false;
  const blockedDirs = new Set(['.git', 'node_modules', 'data', 'dist', 'coverage', '.next', '.cache', 'vendor', 'build']);
  if (segments.some(segment => blockedDirs.has(segment))) return false;
  if (segments.some(segment => /^\.env(?:\.|$)/i.test(segment) || segment === '.npmrc')) return false;
  if (segments.some((segment, index) => segment.startsWith('.') && !(index === 0 && segment === '.github') && !(segments.length === 1 && segment === '.gitignore'))) return false;
  const filename = segments[segments.length - 1].toLowerCase();
  if (/^(?:id_rsa|id_ed25519|secrets?(?:\..*)?|credentials?(?:\..*)?)$/.test(filename)) return false;
  if (/\.(?:pem|key|p12|pfx|keystore|secret)$/i.test(filename)) return false;
  return segments.every(segment => /^[A-Za-z0-9._-]+$/.test(segment));
}
