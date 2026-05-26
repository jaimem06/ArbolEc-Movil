// Para que TypeScript reconozca las variables de entorno definidas en el archivo .env
declare module '@env' {
  export const BASE_URL: string;
  export const RNMAPBOX_MAPS_DOWNLOAD_TOKEN: string;
  export const INITIAL_LNG: string;
  export const INITIAL_LAT: string;
  export const DATABASE_URL: string;
  export const DATABASE_NAME: string;
  export const QR_URL_PREFIXES: string;
}
declare module 'open-location-code' {
  export class OpenLocationCode {
    encode(latitude: number, longitude: number, codeLength?: number): string;
  }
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
