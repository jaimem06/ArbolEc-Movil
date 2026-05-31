const { withSettingsGradle } = require('expo/config-plugins');

module.exports = function withFixFoojay(config) {
  return withSettingsGradle(config, (config) => {
    const pluginStr = 'id("org.gradle.toolchains.foojay-resolver-convention") version("1.0.0")';
    if (!config.modResults.contents.includes('foojay-resolver-convention')) {
      config.modResults.contents = config.modResults.contents.replace(
        /plugins\s*\{/,
        `plugins {\n  ${pluginStr}`
      );
    } else {
      config.modResults.contents = config.modResults.contents.replace(
        /id\("org\.gradle\.toolchains\.foojay-resolver-convention"\)\s*version\(".*?"\)/g,
        pluginStr
      );
    }
    return config;
  });
};
