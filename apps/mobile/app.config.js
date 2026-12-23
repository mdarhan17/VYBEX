// Adds iPhone Google sign-in to app.json when GOOGLE_IOS_CLIENT_ID is set at build time. Android needs nothing here.
module.exports = ({ config }) => {
  const id = process.env.GOOGLE_IOS_CLIENT_ID;
  if (!id) return config;
  const iosUrlScheme = `com.googleusercontent.apps.${id.replace(/\.apps\.googleusercontent\.com$/, '')}`;
  return { ...config, extra: { ...config.extra, googleIosClientId: id }, plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]] };
};
