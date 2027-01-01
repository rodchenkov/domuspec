import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from './config.js';
import { locationsRegistry } from './locations.js';
import { HomeError, type Home, type Module } from './types.js';
import { isMapping, readYaml } from './yaml.js';

export function loadHome(root: string, modules: Module[]): Home {
  const { config, findings } = loadConfig(root, modules.map(m => m.id));
  if (!config) throw new HomeError(findings);

  const present = modules.filter(m => config.modules[m.id] !== 'absent');
  const home: Home = {
    root,
    config,
    records: [],
    registries: [locationsRegistry, ...present.flatMap(m => m.registries)],
    documents: {},
    findings: [],
    unreadable: [],
    unchecked: [],
  };

  for (const registry of home.registries) {
    const path = join(root, registry.file);
    if (!existsSync(path)) continue;
    let document: Record<string, unknown>;
    try {
      document = readYaml(path);
    } catch (error) {
      home.unreadable.push(registry.file);
      home.findings.push({ level: 'error', rule: 'parse', file: registry.file, message: (error as Error).message });
      continue;
    }
    for (const { name } of registry.lists) {
      document[name] ??= [];
      const items = document[name];
      // Anything malformed is left for the schema rule.
      if (!Array.isArray(items)) continue;
      for (const data of items.filter(isMapping)) {
        home.records.push({ list: name, file: registry.file, id: typeof data.id === 'string' ? data.id : '', data });
      }
    }
    home.documents[registry.file] = document;
  }

  const inventory = join(root, 'inventory');
  const known = new Set(home.registries.map(r => r.file));
  if (existsSync(inventory)) {
    home.unchecked = readdirSync(inventory)
      .filter(file => /\.ya?ml$/.test(file))
      .map(file => `inventory/${file}`)
      .filter(file => !known.has(file))
      .sort();
  }
  return home;
}
