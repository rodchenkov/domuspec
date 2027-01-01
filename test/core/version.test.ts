import { expect, test } from 'vitest';
import { labelOf } from '../../src/core/version.js';

test('the label has the time of the build, in the time zone of the reader', () => {
  const builtAt = new Date(2027, 0, 2, 9, 5).toISOString();
  expect(labelOf({ number: '0.2.0', builtAt })).toBe('DomuSpec 0.2.0, built 2027-01-02 09:05');
  expect(labelOf({ number: '0.2.0-dev' })).toBe('DomuSpec 0.2.0-dev');
});
