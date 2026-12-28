const { createRequire } = require('node:module');

const requireFromExpo = createRequire(require.resolve('expo/package.json'));
const { ExpoGoManifestHandlerMiddleware } = requireFromExpo(
  '@expo/cli/build/src/start/server/middleware/ExpoGoManifestHandlerMiddleware',
);
const { getParsedHeaders } = ExpoGoManifestHandlerMiddleware.prototype;

// SDK 55's CLI uses x-forwarded-proto verbatim. Multiple proxies can send a list,
// which would otherwise produce invalid bundle and asset URLs in the manifest.
ExpoGoManifestHandlerMiddleware.prototype.getParsedHeaders = function (request) {
  const headers = getParsedHeaders.call(this, request);
  headers.protocol = headers.protocol?.split(',')
    .map((value) => value.trim().toLowerCase())
    .find((value) => value === 'http' || value === 'https');
  return headers;
};

// Send the QR code directly to Expo Go even when expo-dev-client is installed.
process.env.EXPO_NO_REDIRECT_PAGE = '1';
process.argv.splice(2, 0, 'start', '--go');
require('expo/bin/cli');
