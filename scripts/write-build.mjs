// Writes down which code this build was made from. Runs after tsc.
import { readFileSync, writeFileSync } from 'node:fs';
import { describeBuild } from '../dist/core/build-info.js';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const build = { number: describeBuild(process.cwd(), version), builtAt: new Date().toISOString() };
writeFileSync('dist/build.json', `${JSON.stringify(build)}\n`);
console.log(`Built DomuSpec ${build.number}`);
