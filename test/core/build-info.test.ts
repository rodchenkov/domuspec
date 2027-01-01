import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { describeBuild } from '../../src/core/build-info.js';
import { makeHome } from '../helpers.js';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();

/** A package with one commit. */
function repository(files: Record<string, string> = {}) {
  const root = makeHome({ 'code.txt': 'one', ...files });
  git(root, 'init', '-q');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'one');
  return { root, commit: git(root, 'rev-parse', 'HEAD').slice(0, 7) };
}
afterEach(() => { vi.unstubAllEnvs(); });

test('a commit with the tag of the version is the release', () => {
  const { root } = repository();
  git(root, 'tag', '-a', 'v0.2.0', '-m', 'release');
  expect(describeBuild(root, '0.2.0')).toBe('0.2.0');
});

test('any other commit is a build before the release', () => {
  const { root, commit } = repository();
  expect(describeBuild(root, '0.2.0')).toBe(`0.2.0-dev+${commit}`);
  git(root, 'tag', 'v0.1.1');
  expect(describeBuild(root, '0.2.0')).toBe(`0.2.0-dev+${commit}`);
});

test('changes that are not committed are never called a release', () => {
  const { root, commit } = repository();
  git(root, 'tag', 'v0.2.0');
  writeFileSync(join(root, 'code.txt'), 'two');
  expect(describeBuild(root, '0.2.0')).toBe(`0.2.0-dev+${commit}.modified`);
});

test('a new file is a change too', () => {
  const { root, commit } = repository();
  writeFileSync(join(root, 'new.txt'), 'new');
  expect(describeBuild(root, '0.2.0')).toBe(`0.2.0-dev+${commit}.modified`);
});

test('does not take the commit of a repository around the package', () => {
  const { root } = repository();
  const inner = join(root, 'node_modules/domuspec');
  mkdirSync(inner, { recursive: true });
  expect(describeBuild(inner, '0.2.0')).toBe('0.2.0-dev');
});

const COMMIT = '828f4f1c8d0bcfb90f649754a7767cad4719137f';
test.each([
  ['a release', `commit: ${COMMIT}\ntag: v0.2.0\n`, '0.2.0'],
  ['a commit after a release', `commit: ${COMMIT}\ntag: v0.1.1-5-g828f4f1\n`, '0.2.0-dev+828f4f1'],
  ['a commit without any tag', `commit: ${COMMIT}\ntag: \n`, '0.2.0-dev+828f4f1'],
  ['a file that nobody filled in', 'commit: $Format:%H$\ntag: $Format:%(describe:tags=true)$\n', '0.2.0-dev'],
])('reads the archive of %s', (_, source, expected) => {
  expect(describeBuild(makeHome({ 'build-source.txt': source }), '0.2.0')).toBe(expected);
});

test('works without Git', () => {
  const { root } = repository();
  vi.stubEnv('PATH', '');
  expect(describeBuild(root, '0.2.0')).toBe('0.2.0-dev');
});

test('Git fills in the file of this repository when it makes an archive', () => {
  const archive = execFileSync('git', ['archive', '--worktree-attributes', 'HEAD', 'build-source.txt'], { encoding: 'utf8' });
  expect(archive).toMatch(/commit: [0-9a-f]{40}\n/);
  expect(archive).not.toContain('$Format');
});
