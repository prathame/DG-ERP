import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const packagingPath = require.resolve('../../apps/desktop/macos/packaging.cjs');

const SIGNING_ENV = [
  'CSC_LINK',
  'CSC_NAME',
  'APPLE_API_KEY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
  'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD',
  'APPLE_TEAM_ID',
  'APPLE_KEYCHAIN_PROFILE',
] as const;

function loadPackaging(env: Partial<Record<(typeof SIGNING_ENV)[number], string>>) {
  const previous = Object.fromEntries(SIGNING_ENV.map(key => [key, process.env[key]]));
  for (const key of SIGNING_ENV) delete process.env[key];
  Object.assign(process.env, env);
  delete require.cache[packagingPath];
  const loaded = require(packagingPath) as {
    mac: { identity?: string; hardenedRuntime?: boolean; notarize?: boolean };
  };
  for (const key of SIGNING_ENV) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
  return loaded.mac;
}

describe('mac desktop packaging', () => {
  it('ad-hoc signs local builds that have no Developer ID', () => {
    const mac = loadPackaging({});
    expect(mac.identity).toBe('-');
    expect(mac.hardenedRuntime).toBe(false);
    expect(mac.notarize).toBe(false);
  });

  it('notarizes when a Developer ID and App Store Connect key are present', () => {
    const mac = loadPackaging({
      CSC_LINK: 'cert',
      APPLE_API_KEY: 'key',
      APPLE_API_KEY_ID: 'id',
      APPLE_API_ISSUER: 'issuer',
    });
    expect(mac.identity).toBeUndefined();
    expect(mac.hardenedRuntime).toBe(true);
    expect(mac.notarize).toBe(true);
  });
});
