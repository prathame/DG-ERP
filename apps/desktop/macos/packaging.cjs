function hasDeveloperId() {
  return Boolean(process.env.CSC_LINK || process.env.CSC_NAME);
}

function hasNotaryCredentials() {
  const apiKey = process.env.APPLE_API_KEY && process.env.APPLE_API_KEY_ID && process.env.APPLE_API_ISSUER;
  const appleId = process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID;
  const keychain = process.env.APPLE_KEYCHAIN_PROFILE;
  return Boolean(apiKey || appleId || keychain);
}

const developerId = hasDeveloperId();

module.exports = {
  mac: {
    target: [{ target: 'dmg', arch: ['x64', 'arm64'] }],
    icon: 'public/icons/icon.icns',
    category: 'public.app-category.business',
    // macOS 27 Gatekeeper reports a Chrome download with no notarization
    // ticket as damaged ("Dhandho.app is damaged and can't be opened").
    // Ad-hoc signing is only for a local build that has no Developer ID.
    hardenedRuntime: developerId,
    notarize: developerId && hasNotaryCredentials(),
    ...(developerId ? {} : { identity: '-' }),
  },
};
