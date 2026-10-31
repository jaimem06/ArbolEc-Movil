// Variables públicas que react-native-dotenv escribe en el bundle (entorno del build o .env).
// Deben coincidir con la allowlist de babel.config.js: importar cualquier otra rompe el build.
declare module '@env' {
  export const BASE_URL: string;
  export const QR_URL_PREFIXES: string;
  export const MAPBOX_PUBLIC_TOKEN: string;
}
declare module '@navigation/*';
declare module '@components/*';
declare module '@modules/*';
declare module '@store/*';
declare module '@styles/*';
declare module '@utils/*';
declare module '*.geojson' {
  const value: any;
  export default value;
}
