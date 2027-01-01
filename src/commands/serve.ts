import { readFileSync, statSync, watch } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { BUILD_LABEL } from '../core/version.js';
import { buildSite } from '../site/build.js';

const IGNORED = new Set(['site', '.git', 'node_modules']);
const QUIET_MS = 200;

export interface ServeOptions {
  /** Whether other devices in the network can open the site. */
  lan: boolean;
  port: number;
  log(line: string): void;
}

/** Builds and serves the site, and builds it again when a file of the home changes. */
export async function startServer(root: string, { lan, port, log }: ServeOptions): Promise<{ url: string; close(): Promise<void> }> {
  log(BUILD_LABEL);
  let pages: string[] = [];
  const build = () => {
    const { files, findings } = buildSite(root);
    pages = files;
    const errors = findings.filter(f => f.level === 'error').length;
    log(`Built the site${errors > 0 ? ` with ${errors} error${errors === 1 ? '' : 's'}, see 'npx domuspec check'` : ''}.`);
  };
  build();

  const server = createServer((request, response) => {
    const answer = (status: number, body: string) => {
      response.writeHead(status, {
        'Content-Type': status === 200 ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      }).end(body);
    };
    // Without this, another website could reach the site under its own host name.
    const host = (request.headers.host ?? '').replace(/:\d+$/, '');
    if (!lan && host !== 'localhost' && host !== '127.0.0.1') return answer(403, 'Forbidden');
    // Only the pages that were built have a name here, so no path leads out of the folder.
    const path = (request.url ?? '/').split('?')[0];
    const page = path === '/' ? 'index.html' : pages.find(name => path === `/${name}`);
    if (!page) return answer(404, 'Not found');
    try {
      answer(200, readFileSync(join(root, 'site', page), 'utf8'));
    } catch {
      answer(404, 'Not found');
    }
  });
  const address = await listen(server, port, lan ? '0.0.0.0' : '127.0.0.1');

  let timer: NodeJS.Timeout | undefined;
  const watcher = watch(root, { recursive: true }, (event, file) => {
    if (file && IGNORED.has(file.split(/[\\/]/)[0] ?? '')) return;
    // Windows also reports the folder of a changed file, sometimes much later. The file has its own event.
    if (file && event === 'change' && isFolder(join(root, file))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        build();
      } catch (error) {
        log(`Kept the last site. home.yaml or another file has a problem: ${(error as Error).message}`);
      }
    }, QUIET_MS);
  });
  watcher.on('error', error => log(`Changes are no longer noticed: ${error.message}`));

  const url = `http://127.0.0.1:${address.port}/`;
  log(`The site is at ${url}`);
  if (lan) {
    for (const other of networkAddresses()) log(`From other devices: http://${other}:${address.port}/`);
    log('Everyone in this network can open the site.');
  }
  return {
    url,
    close: async () => {
      clearTimeout(timer);
      watcher.close();
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function listen(server: Server, port: number, host: string): Promise<AddressInfo> {
  return new Promise((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      reject(error.code === 'EADDRINUSE' ? new Error(`Port ${port} is in use. Choose another one with --port.`) : error);
    });
    server.listen(port, host, () => resolve(server.address() as AddressInfo));
  });
}

function networkAddresses(): string[] {
  return Object.values(networkInterfaces()).flatMap(list => list ?? [])
    .filter(a => a.family === 'IPv4' && !a.internal)
    .map(a => a.address);
}
