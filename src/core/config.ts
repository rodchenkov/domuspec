import { existsSync } from 'node:fs';
import { join, posix, win32 } from 'node:path';
import type { Finding, HomeConfig } from './types.js';
import { isMapping, readYaml } from './yaml.js';

export const SUPPORTED_FORMAT = 1;
const FILE = 'home.yaml';

export function loadConfig(root: string, moduleIds: string[]): { config?: HomeConfig; findings: Finding[] } {
  const findings: Finding[] = [];
  const report = (message: string) => { findings.push({ level: 'error', rule: 'config', file: FILE, message }); };

  const path = join(root, FILE);
  if (!existsSync(path)) {
    report("There is no home.yaml in this folder. Start a new home with the command 'init'.");
    return { findings };
  }
  let data: Record<string, unknown>;
  try {
    data = readYaml(path);
  } catch (error) {
    report((error as Error).message);
    return { findings };
  }

  const { format, name } = data;
  if (typeof format !== 'number') report("'format' is missing. The current format is 1.");
  else if (format > SUPPORTED_FORMAT) {
    report(`This home uses format ${format}, but this tool supports format ${SUPPORTED_FORMAT}. Update the tool.`);
  } else if (format !== SUPPORTED_FORMAT) report(`'format' must be ${SUPPORTED_FORMAT}.`);
  if (typeof name !== 'string' || name === '') report("'name' is missing.");

  const modules: HomeConfig['modules'] = {};
  if (data.modules !== undefined && data.modules !== null && !isMapping(data.modules)) report("'modules' must be a list of 'name: settings'.");
  for (const [id, settings] of Object.entries(isMapping(data.modules) ? data.modules : {})) {
    if (!moduleIds.includes(id)) report(`Unknown module '${id}'. Known modules: ${moduleIds.join(', ')}.`);
    else if (settings === 'absent') modules[id] = 'absent';
    else if (settings === null) modules[id] = {};
    else if (isMapping(settings)) modules[id] = settings;
    else report(`Module '${id}' must be 'absent' or have settings.`);
  }
  checkFloors(modules.plan, report);

  return findings.length > 0 ? { findings } : { config: { format: format as number, name: name as string, modules }, findings };
}

function checkFloors(plan: HomeConfig['modules'][string] | undefined, report: (message: string) => void): void {
  if (!isMapping(plan)) return;
  const floors = plan.floors ?? [];
  if (!Array.isArray(floors)) {
    report("'floors' of the module 'plan' must be a list.");
    return;
  }
  floors.forEach((floor: unknown, index) => {
    const label = `Floor ${index + 1} of the module 'plan'`;
    if (!isMapping(floor)) {
      report(`${label} must have 'location', 'file' and 'verification'.`);
      return;
    }
    for (const field of ['location', 'file', 'verification']) {
      if (typeof floor[field] !== 'string') report(`${label}: '${field}' is missing.`);
    }
    if (typeof floor.file === 'string' && !isInside(floor.file)) report(`${label}: 'file' must be a path inside the home.`);
  });
}

function isInside(file: string): boolean {
  if (posix.isAbsolute(file) || win32.isAbsolute(file) || /^[a-z]:/i.test(file)) return false;
  return posix.normalize(file.replaceAll('\\', '/')).split('/')[0] !== '..';
}
