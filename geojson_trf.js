/* Transforma archivos .geojson en módulos de JavaScript que exportan el contenido
del archivo como un objeto. Esto permite importar archivos .geojson directamente
en el código JavaScript/TypeScript sin necesidad de realizar una lectura de
archivos en tiempo de ejecución, lo que es especialmente útil en entornos como
React Native donde el acceso al sistema de archivos puede ser limitado o no deseado. */

const upstreamTransformer = require('@expo/metro-config/babel-transformer');

module.exports.transform = async ({ src, filename, options }) => {
  if (filename.endsWith('.geojson')) {
    src = `module.exports = ${src}`;
  }
  return upstreamTransformer.transform({ src, filename, options });
};
