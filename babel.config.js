module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      'react-native-reanimated/plugin' // DEBE ser el último plugin
    ],
    babelrcRoots: ['.', 'packages/*'], // Para monorepo
  };
};
};
