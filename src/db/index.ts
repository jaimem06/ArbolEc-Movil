import * as SQLite from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { DATABASE_NAME } from '@env';

export const expoDb = SQLite.openDatabaseSync(DATABASE_NAME || "arbolec.db");
export const db = drizzle(expoDb);