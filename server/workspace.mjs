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
      if (!entry.isFile() || EXCLUDED_FILES.has(entry.name) || /^\.env(?:\.|$)/i.test(entry.name)) continue;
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
