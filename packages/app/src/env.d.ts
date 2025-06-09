// Para que TypeScript reconozca las variables de entorno definidas en el archivo .env
declare module '@env' {
  export const BASE_URL: string;
}
declare module '@navigation/*';
declare module '@components/*';
declare module '@modules/*';
declare module '@store/*';
declare module '@styles/*';
declare module '@utils/*';
