// react-native-dotenv escribe cada valor importado de '@env' como literal en el bundle. Solo estas
// variables públicas pueden importarse; cualquier otra rompe el build (ver src/env.d.ts).
const PUBLIC_ENV_ALLOWLIST = ['BASE_URL', 'QR_URL_PREFIXES', 'MAPBOX_PUBLIC_TOKEN'];
// Secretos que nunca pueden llegar al bundle aunque alguien los añada a la allowlist.
const SECRET_ENV_BLOCKLIST = ['RNMAPBOX_MAPS_DOWNLOAD_TOKEN'];

module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      ['module:react-native-dotenv', {
        moduleName: '@env',
        path: '.env',
        safe: false,
        allowUndefined: true,
        allowlist: PUBLIC_ENV_ALLOWLIST,
        blocklist: SECRET_ENV_BLOCKLIST
      }],
      ['module-resolver', {
        root: ['./src'],
        alias: {
          '@components': './src/components',
          '@modules': './src/modules',
          '@navigation': './src/navigation',
          '@store': './src/store',
          '@styles': './src/styles',
          '@utils': './src/utils',
          '@assets': './src/assets',
          '@config': './src/config',
          '@db': './src/db',
          '@sync': './src/sync',
          '@services': './src/services'
        }
      }],
      ['inline-import', { extensions: ['.sql'] }],
      'react-native-reanimated/plugin'
    ]
  };
};
