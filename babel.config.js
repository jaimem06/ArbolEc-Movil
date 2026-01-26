module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      ['module:react-native-dotenv', {
        moduleName: '@env',
        path: '.env',
        safe: false,
        allowUndefined: true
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
          '@assets': './src/assets'
        }
      }],
      ['inline-import', { extensions: ['.sql'] }],
      'react-native-reanimated/plugin'
    ]
  };
};
