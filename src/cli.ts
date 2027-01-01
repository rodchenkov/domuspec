import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { init } from './commands/init.js';
import { startServer } from './commands/serve.js';
import { loadHome } from './core/load.js';
import { checkHome } from './core/rules.js';
import { type Finding, HomeError } from './core/types.js';
import { BUILD, INSTALL_SOURCE } from './core/version.js';
import { modules } from './modules/index.js';
import { draftPlan } from './modules/plan/draft.js';
import { buildSite } from './site/build.js';

const USAGE = `DomuSpec describes a home in files and shows it as a website. It does not control the home.

Commands. In the folder of a home, write 'npx' before them.

  domuspec init --kind apartment|house   Create the files of a new home
  domuspec status                        What is filled in, and what comes next
  domuspec guide <module>                How to fill in a module, for an AI assistant
  domuspec plan draft <file> [--force]   Create the first plan from the corners of the rooms
  domuspec check                         Look for mistakes in the files
  domuspec build                         Write the website to the folder 'site'
  domuspec serve [--lan] [--port 4280]   Show the website and update it after each change
                                         --lan: also for other devices in the network
  domuspec --version                     Which build of the tool this is`;

export interface Io {
  cwd: string;
  out(line: string): void;
  err(line: string): void;
}

/** Runs a command and returns the exit code. */
export async function main(args: string[], io: Io): Promise<number> {
  try {
    return await run(args, io);
  } catch (error) {
    if (error instanceof HomeError) error.findings.forEach(f => io.err(format(f)));
    else io.err((error as Error).message);
    return 1;
  }
}

async function run(args: string[], io: Io): Promise<number> {
  const { values, positionals: [command, ...rest] } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      kind: { type: 'string' },
      force: { type: 'boolean' },
      lan: { type: 'boolean' },
      port: { type: 'string' },
    },
  });
  if (values.version) return print(io, BUILD.number);
  if (values.help) return print(io, USAGE);

  switch (command) {
    case 'init': return start(io, values.kind);
    case 'check': return check(io);
    case 'status': return status(io);
    case 'guide': return guide(io, rest[0]);
    case 'build': return build(io);
    case 'serve': return serve(io, values.lan ?? false, values.port);
    case 'plan':
      if (rest[0] === 'draft' && rest[1]) {
        const file = draftPlan(loadHome(io.cwd, modules), resolve(io.cwd, rest[1]), values.force ?? false);
        return print(io, `Created ${file}. Correct it in draw.io; from now on it is your drawing.`);
      }
      throw new Error('Usage: domuspec plan draft <file> [--force]');
    case undefined: throw new Error(USAGE);
    default: throw new Error(`Unknown command '${command}'.\n\n${USAGE}`);
  }
}

function print(io: Io, text: string): number {
  io.out(text);
  return 0;
}

const format = ({ level, file, id, message }: Finding) => `${level.toUpperCase()} ${[file, id].filter(Boolean).join(' ')}: ${message}`;
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const errorsIn = (findings: Finding[]) => findings.filter(f => f.level === 'error').length;

function start(io: Io, kind: string | undefined): number {
  if (kind !== 'apartment' && kind !== 'house') {
    throw new Error("What is the home? Add '--kind apartment' or '--kind house'.");
  }
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const { created, kept } = init(io.cwd, kind, today);
  created.forEach(file => io.out(`Created ${file}`));
  kept.forEach(file => io.out(`Kept ${file}, because it was already there`));
  if (!hasTool(io.cwd)) io.out(`Add the tool to package.json: npm install --save-dev ${INSTALL_SOURCE}`);
  return print(io, "\nKeep this folder private. Next: 'npm install', then 'npx domuspec status', or ask your AI assistant to go on.");
}

function hasTool(root: string): boolean {
  try {
    const { dependencies, devDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    return Boolean(dependencies?.domuspec ?? devDependencies?.domuspec);
  } catch {
    return false;
  }
}

function check(io: Io): number {
  const findings = checkHome(loadHome(io.cwd, modules), modules);
  findings.forEach(f => io.out(format(f)));
  const errors = errorsIn(findings);
  io.out(`${count(errors, 'error')}, ${count(findings.length - errors, 'warning')}`);
  return errors > 0 ? 1 : 0;
}

function status(io: Io): number {
  const home = loadHome(io.cwd, modules);
  const present = modules.filter(m => home.config.modules[m.id] !== 'absent').map(module => ({ module, progress: module.progress(home) }));
  for (const { module, progress: { state, total, verified, missing } } of present) {
    io.out(`${module.title}: ${state.replace('-', ' ')}${total > 0 ? `, ${verified} of ${total} verified` : ''}`);
    missing.forEach(m => io.out(`  - ${m}`));
  }
  const absent = modules.filter(m => !present.some(p => p.module === m)).map(m => m.title);
  if (absent.length > 0) io.out(`Not in this home: ${absent.join(', ')}`);
  home.unchecked.forEach(file => io.out(`${file}: not checked by this tool`));

  const errors = errorsIn(checkHome(home, modules));
  const open = present.find(p => p.progress.state === 'not-started' || p.progress.state === 'in-progress');
  const unverified = present.find(p => p.progress.state === 'filled');
  if (errors > 0) return print(io, `Next: fix ${count(errors, 'error')}, see 'npx domuspec check'`);
  if (open) return print(io, `Next: npx domuspec guide ${open.module.id}`);
  if (unverified) return print(io, `Next: verify the rest of '${unverified.module.title}', see 'npx domuspec guide ${unverified.module.id}'`);
  return print(io, 'Everything is filled in and verified.');
}

function guide(io: Io, id: string | undefined): number {
  const module = modules.find(m => m.id === id);
  if (!module) throw new Error(`Which module? There are: ${modules.map(m => m.id).join(', ')}.`);
  return print(io, readFileSync(module.guide, 'utf8'));
}

function build(io: Io): number {
  const { files, findings } = buildSite(io.cwd);
  files.forEach(file => io.out(`Wrote site/${file}`));
  const errors = errorsIn(findings);
  return errors > 0 ? print(io, `The files have ${count(errors, 'error')}, see 'npx domuspec check'`) : 0;
}

async function serve(io: Io, lan: boolean, portText = '4280'): Promise<number> {
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a number from 1 to 65535.');
  const server = await startServer(io.cwd, { lan, port, log: io.out });
  io.out('Press Ctrl+C to stop.');
  await new Promise(done => process.once('SIGINT', done));
  await server.close();
  return 0;
}
