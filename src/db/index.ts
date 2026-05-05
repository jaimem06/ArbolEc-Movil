import { expoDb, db } from '../modules/database/config';
import { runSchemaSyncMigrations } from './runtimeMigration';

// Re-export the single managed connection from config.ts (live bindings).
// config.ts's initializeDatabase() closes the module-load handle (invalid on
// Android new arch) and reopens it inside an async function where the JSI
// bridge is fully ready. Re-exporting here avoids a second openDatabaseSync
// at module-evaluation time, which was the second invalid handle that could
// corrupt expo-sqlite's native state and cause NullPointerException in
// subsequent prepareSync calls on even the valid connection.
export { expoDb, db };

export const runRuntimeMigrations = (): void => {
  // expoDb is a live binding: it reads config.ts's current value at call time,
  // which is the valid reopened connection after initializeDatabase() completes.
  runSchemaSyncMigrations(expoDb);
};
