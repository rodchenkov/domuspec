import type { Module } from '../core/types.js';
import { planModule } from './plan/index.js';

/** Every module of the tool, in the order in which a home is filled in. */
export const modules: Module[] = [planModule];
