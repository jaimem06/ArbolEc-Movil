module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      ['module:react-native-dotenv', {
        moduleName: '@env',
        path: '.env',
        safe: false,
        allowUndefined: false
      }],
      ['module-resolver', {
        root: ['./src'],
        alias: {
          '@components': './src/components',
          '@modules': './src/modules',
          '@navigation': './src/navigation',
          '@store': './src/store',
          '@styles': './src/styles',
          '@utils': './src/utils'
        }
      }],
      'react-native-reanimated/plugin' // DEBE ser el último plugin
    ]
  };
};
