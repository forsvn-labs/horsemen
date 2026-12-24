import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0',
  GIT_AUTHOR_DATE: '2025-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2025-01-01T00:00:00Z',
  PYTHONPATH: resolve(import.meta.dir, '..'), HORSEMEN_TODAY: '2025-01-02',
};
const python = process.env.PYTHON || 'python3';
export const fixture = () => mkdtempSync(join(tmpdir(), 'horsemen-tear-'));
export const read = (path: string) => readFileSync(path, 'utf8');
export function write(path: string, body: string) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, body);
}
export function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', ...args],
    {cwd, env, encoding: 'utf8'});
}

// Hash names, bytes and symlinks separately. Include empty directories and Git state.
export function digest(root: string, skipGit = false, skipMasterIgnore = false) {
  const hash = createHash('sha256');
  function visit(dir: string) {
    for (const entry of readdirSync(join(root, dir), {withFileTypes: true}).sort((a,b) => a.name.localeCompare(b.name))) {
      if (skipGit && entry.name === '.git') continue;
      const path = join(dir, entry.name), file = join(root, path);
      if (skipMasterIgnore && ['.gitignore', '.horsemen/.gitignore'].includes(path)) continue;
      hash.update(path + '\0');
      if (entry.isDirectory()) { hash.update('d'); visit(path); }
      else if (entry.isSymbolicLink()) hash.update('l' + readlinkSync(file));
      else hash.update('f').update(readFileSync(file));
      hash.update('\0');
    }
  }
  visit('');
  return hash.digest('hex');
}

export function cli(cwd: string, args: string[], expected = 0): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(python, ['-B', '-m', 'horsemen_core', ...args], {cwd, env, timeout: 15000},
      (error, stdout, stderr) => {
        if ((error?.code ?? 0) !== expected) reject(new Error(`${args.join(' ')}: ${stderr || stdout}`));
        else resolve(stdout);
      });
    child.stdin?.end();
  });
}
