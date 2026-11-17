// Capa dinámica sobre app.json (Expo la aplica sobre el JSON). Solo resuelve la ruta de
// google-services.json: en EAS llega como secreto de archivo en GOOGLE_SERVICES_JSON y en local es el
// archivo no versionado junto a app.json. El resto de la configuración sigue en app.json.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON || config.android?.googleServicesFile || './google-services.json',
  },
});
