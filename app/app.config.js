module.exports = ({ config }) => {
  const release = process.env.CLARIBUDDY_RELEASE === '1' || process.env.EAS_BUILD_PROFILE === 'production';
  const api = process.env.EXPO_PUBLIC_API_URL;
  const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  const bundleId = process.env.IOS_BUNDLE_IDENTIFIER || 'com.claribuddy';
  const androidPackage = process.env.ANDROID_PACKAGE_NAME || 'com.claribuddy';
  const platform = process.env.EAS_BUILD_PLATFORM || process.env.CLARIBUDDY_TARGET_PLATFORM || 'android';
  if (release) {
    if (!api || !/^https:\/\//.test(api) || /localhost|127\.0\.0\.1|example\.(com|org)/.test(api)) throw Error('Set EXPO_PUBLIC_API_URL to your deployed HTTPS server.');
    if (!support || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(support) || support.endsWith('@example.com')) throw Error('Set EXPO_PUBLIC_SUPPORT_EMAIL to your real support address.');
    if (platform === 'ios' && (!/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/.test(bundleId) || /^(com\.anonymous|com\.example)\./.test(bundleId))) throw Error('Set IOS_BUNDLE_IDENTIFIER to the identifier registered for your app.');
    if (platform === 'android' && (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(androidPackage) || /^(com\.anonymous|com\.example)\./.test(androidPackage))) throw Error('Set ANDROID_PACKAGE_NAME to the permanent Google Play application ID.');
  }
  return {
    ...config,
    extra: { ...config.extra, ...(process.env.EAS_PROJECT_ID ? { eas: { ...config.extra?.eas, projectId: process.env.EAS_PROJECT_ID } } : {}) },
    ios: { ...config.ios, ...(bundleId ? { bundleIdentifier:bundleId } : {}) },
    android: { ...config.android, package: androidPackage },
  };
};
