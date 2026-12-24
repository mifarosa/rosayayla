// Metro configuration. Expo's defaults already handle the pnpm monorepo.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The Colyseus SDK imports the Node-only `ws` package and only uses it when there is no
// global WebSocket. React Native always has one, so `ws` is replaced by an empty module
// on iOS and Android (the web build already picks the SDK's browser entry).
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'ws' && platform !== 'web') return { type: 'empty' };
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
