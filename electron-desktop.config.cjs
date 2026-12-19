/**
 * Unified Desktop Electron — Online (cloud) or Offline (on-prem) chosen once at first launch.
 * ~180MB installer (includes embedded Postgres for Offline path).
 */
module.exports = {
  appId: 'in.dhandho.desktop',
  productName: 'Dhandho',
  directories: { output: 'dist-electron/desktop' },
  files: [
    'dist/**',
    'apps/api/**',
    'packages/domain/**',
    'shared/**', // server imports tabPresets / mobileFeatures / etc.
    'electron/desktop/**',
    'electron/cloud/**',
    'electron/onprem/**',
    'electron/shared/**',
    'node_modules/**',
    '!node_modules/.cache/**',
    '!node_modules/electron/dist/**',
  ],
  extraMetadata: {
    main: 'electron/desktop/main.js',
    type: 'commonjs',
    productName: 'Dhandho',
  },
  asarUnpack: [
    'node_modules/embedded-postgres/**',
    'node_modules/@embedded-postgres/**',
  ],
  // Stable evergreen names for /download
  artifactName: 'dhandho-desktop-${os}-${arch}.${ext}',
  ...require('./apps/desktop/windows/packaging.cjs'),
  ...require('./apps/desktop/macos/packaging.cjs'),
  publish: [{ provider: 'github', owner: 'prathame', repo: 'DG-ERP' }],
};
