// Copies the files that tsc does not: guides, templates, the style sheet and the browser script.
import { cpSync } from 'node:fs';

cpSync('src', 'dist', { recursive: true, filter: source => !source.endsWith('.ts') });
