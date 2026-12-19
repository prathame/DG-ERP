module.exports = {
  mac: {
    target: [{ target: 'dmg', arch: ['x64', 'arm64'] }],
    icon: 'public/icons/icon.icns',
    category: 'public.app-category.business',
    // CI has no Developer ID. Leaving identity unset skips signing and keeps
    // Electron's linker signature, which macOS rejects as a damaged app
    // ("code has no resources but signature indicates they must be present").
    identity: '-',
    hardenedRuntime: false,
  },
};
