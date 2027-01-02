// Shows a home with the code from src/: builds and serves again after each change. For work on the tool itself.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, watch } from 'node:fs';
import { join, resolve } from 'node:path';

const [folder, ...options] = process.argv.slice(2);
// npm starts scripts in the folder of the package, but the path is meant from where the person is.
const home = folder && resolve(process.env.INIT_CWD ?? process.cwd(), folder);
if (!home || !existsSync(join(home, 'home.yaml'))) {
  console.error(home ? `There is no home.yaml in ${home}.` : 'Usage: npm run dev -- <folder of a home> [--port 4280]');
  process.exit(1);
}

let server;
let timer;
let queue = Promise.resolve();

async function restart() {
  // One string, because npm is a .cmd file on Windows, which needs a shell.
  const { status } = spawnSync('npm run build --silent', { shell: true, stdio: 'inherit' });
  if (status !== 0) {
    console.error(server ? 'The build failed. The site is still the old one.' : 'The build failed.');
    return;
  }
  await stop();
  const started = spawn(process.execPath, [resolve('dist/bin.js'), 'serve', ...options], { cwd: home, stdio: 'inherit' });
  server = started;
  started.on('exit', () => {
    if (server !== started) return;
    server = undefined;
    console.error('The server stopped. It starts again after the next change in src/.');
  });
}

/** Resolves when the port is free again. */
function stop() {
  const old = server;
  server = undefined;
  if (!old) return Promise.resolve();
  return new Promise(done => {
    old.once('exit', done);
    old.kill();
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop().then(() => process.exit(0)));

// Editors write a file in several steps, so wait for the last one.
watch('src', { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(() => { queue = queue.then(restart); }, 200);
});
queue = queue.then(restart);
