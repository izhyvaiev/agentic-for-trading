import { describe, expect, it } from 'vitest';

import { healthcheck } from '../src/index.js';

describe('smoke', () => {
  it('returns ok from healthcheck', () => {
    expect(healthcheck()).toBe('ok');
  });
});
