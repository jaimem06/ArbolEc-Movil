// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');
config.resolver.sourceExts.push('geojson');
config.resolver.assetExts = config.resolver.assetExts.filter(ext => ext !== 'geojson');
config.transformer.babelTransformerPath = require.resolve('./geojson_trf');
config.resolver.assetExts.push('glb');
module.exports = config;