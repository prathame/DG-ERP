import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const mac = require('../../apps/desktop/macos/packaging.cjs') as {
  mac: { identity?: string | null; hardenedRuntime?: boolean };
};

describe('mac desktop packaging', () => {
  it('ad-hoc signs so Gatekeeper does not treat the app as damaged', () => {
    expect(mac.mac.identity).toBe('-');
    expect(mac.mac.hardenedRuntime).toBe(false);
  });
});
