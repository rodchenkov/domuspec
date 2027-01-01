import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Source {
  commit: string;
  tags: string[];
  modified: boolean;
}

/** The number of a build from this folder: "0.2.0" for a release, "0.2.0-dev+828f4f1" for everything else. */
export function describeBuild(root: string, version: string): string {
  const source = fromGit(root) ?? fromArchive(root);
  if (!source) return `${version}-dev`;
  if (!source.modified && source.tags.includes(`v${version}`)) return version;
  return `${version}-dev+${source.commit.slice(0, 7)}${source.modified ? '.modified' : ''}`;
}

function fromGit(root: string): Source | undefined {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    // Not empty: the folder is a part of another repository, such as a home that has the tool installed.
    if (git('rev-parse', '--show-prefix') !== '') return undefined;
    return {
      commit: git('rev-parse', 'HEAD'),
      tags: git('tag', '--points-at', 'HEAD').split(/\r?\n/),
      modified: git('status', '--porcelain') !== '',
    };
  } catch {
    return undefined;
  }
}

/** GitHub writes the commit and the tag into this file when somebody downloads the code without its history. */
function fromArchive(root: string): Source | undefined {
  const file = join(root, 'build-source.txt');
  if (!existsSync(file)) return undefined;
  const text = readFileSync(file, 'utf8');
  const commit = /^commit: ([0-9a-f]{40})\s*$/m.exec(text)?.[1];
  const tag = /^tag: (\S+)\s*$/m.exec(text)?.[1];
  return commit ? { commit, tags: tag ? [tag] : [], modified: false } : undefined;
}
