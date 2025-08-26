// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Add resolution for Mapbox files
config.resolver.sourceExts = [...config.resolver.sourceExts, 'jsx', 'js', 'ts', 'tsx', 'json'];
config.resolver.assetExts = [...config.resolver.assetExts, 'pbf', 'png', 'jpg'];

// Ensure we resolve Mapbox modules correctly
config.resolver.extraNodeModules = {
  '@rnmapbox/maps': __dirname + '/node_modules/@rnmapbox/maps',
};

module.exports = config;
