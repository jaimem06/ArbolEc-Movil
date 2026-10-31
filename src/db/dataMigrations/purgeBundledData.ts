import * as FileSystem from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';
import { LocalVersionStore, VersionMap } from '@sync/LocalVersionStore';
import { StorageService } from '@utils/storage';

const MIGRATION_ID = 'f0_bundled_data_v1';

const IDENTITY_TABLES = ['tb_usuario', 'tb_rol', 'tb_tipo_solicitado'];
const FAVORITES_TABLE = 'tb_favorito_arbol';
const UNUSED_TABLES = [
  FAVORITES_TABLE,
  'tb_formula',
  'tb_grupo_medicion',
  'tb_servicio_ecosistemico',
  'tb_tree_photos',
  'tb_descripcion_especie',
  'tb_conservacion_uicn',
  'tb_procedencia',
  'tb_habito_crecimiento',
];
const SEED_ONLY_TABLES = ['tb_inconveniente', 'tb_parroquia', 'tb_canton', 'tb_provincia', 'tb_canton_tenant'];
// Las únicas metas que trae el sync (TenantTreeRepository): las demás solo pudieron venir del seed.
const SYNCED_META_IDS = [2, 3, 5, 6];
const TENANT_VERSION_KEY_PATTERN = /^(trees|site_tenants|site_sections):tenant:(\d+)$/;
const CACHED_SEED_FILE_NAME = 'data_sqlite.sql';

interface TableReference {
  tableName: string;
  target: string;
}

const hasTable = (db: SQLiteDatabase, tableName: string): boolean =>
  db.getAllSync<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${tableName}'`,
  ).length > 0;

const isAlreadyApplied = (db: SQLiteDatabase): boolean => {
  db.execSync('CREATE TABLE IF NOT EXISTS _data_migration (id TEXT PRIMARY KEY, applied_at TEXT);');
  return db.getAllSync(`SELECT id FROM _data_migration WHERE id = '${MIGRATION_ID}'`).length > 0;
};

const markApplied = (db: SQLiteDatabase): void => {
  db.execSync(
    `INSERT OR REPLACE INTO _data_migration (id, applied_at) VALUES ('${MIGRATION_ID}', datetime('now'));`,
  );
};

/** Sin esto, lo borrado seguiría legible en las páginas libres del archivo. */
const enableSecureDelete = (db: SQLiteDatabase): void => {
  const [setting] = db.getAllSync<{ secure_delete: number }>('PRAGMA secure_delete = ON');
  if (Number(setting?.secure_delete) !== 1) {
    throw new Error('SQLite no activó secure_delete');
  }
};

const inTransaction = (db: SQLiteDatabase, runStatements: () => void): void => {
  db.execSync('BEGIN;');
  try {
    runStatements();
    db.execSync('COMMIT;');
  } catch (error) {
    db.execSync('ROLLBACK;');
    throw error;
  }
};

/** Tablas que siguen apuntando a la identidad, aparte de las que se borran con ella. */
const findForeignIdentityReferences = (db: SQLiteDatabase): TableReference[] => {
  const ownTables = new Set([...IDENTITY_TABLES, FAVORITES_TABLE]);
  return db
    .getAllSync<TableReference>(
      `SELECT m.name AS tableName, fk."table" AS target
         FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) fk
        WHERE m.type = 'table'`,
    )
    .filter(({ tableName, target }) => IDENTITY_TABLES.includes(target) && !ownTables.has(tableName));
};

const anonymizeUsers = (db: SQLiteDatabase): void => {
  if (!hasTable(db, 'tb_usuario')) return;
  db.execSync(`UPDATE tb_usuario SET nombre = '', apellido = '', email = id_u, celular = NULL, contrasena = '', foto = NULL;`);
};

const dropBundledTables = (db: SQLiteDatabase): void => {
  const identityStaysReferenced = findForeignIdentityReferences(db).length > 0;
  const tablesToDrop = [
    ...UNUSED_TABLES,
    '__drizzle_migrations',
    ...(identityStaysReferenced ? [] : IDENTITY_TABLES),
  ];
  db.execSync('PRAGMA foreign_keys = OFF;');
  try {
    db.execSync('DROP VIEW IF EXISTS vw_location;');
    for (const tableName of tablesToDrop) {
      db.execSync(`DROP TABLE IF EXISTS ${tableName};`);
    }
    if (identityStaysReferenced) anonymizeUsers(db);
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
};

const parseTenantVersionKey = (versionKey: string) => {
  const match = TENANT_VERSION_KEY_PATTERN.exec(versionKey);
  return match ? { resource: match[1], tenantId: Number(match[2]) } : null;
};

/** Tenants cuyo espejo se conserva: sincronizados, con trabajo local, asignados o el seleccionado. */
const collectTenantsInScope = (
  db: SQLiteDatabase,
  versions: VersionMap,
  selectedTenantId: number | null,
): number[] => {
  const tenantIds = new Set<number>(selectedTenantId == null ? [] : [selectedTenantId]);
  for (const versionKey of Object.keys(versions)) {
    const parsedKey = parseTenantVersionKey(versionKey);
    if (parsedKey?.resource === 'trees') tenantIds.add(parsedKey.tenantId);
  }
  const rows = db.getAllSync<{ tenantId: number }>(
    `SELECT tenantId FROM tb_arbol_local WHERE tenantId IS NOT NULL
     UNION SELECT tenantId FROM tb_tree_status_change_local WHERE tenantId IS NOT NULL
     UNION SELECT tenantId FROM tb_arbol_detalle_local WHERE tenantId IS NOT NULL
     UNION SELECT tenantId FROM tb_user_tenant_local`,
  );
  for (const { tenantId } of rows) tenantIds.add(Number(tenantId));
  return [...tenantIds].filter(Number.isInteger);
};

const purgeOutOfScopeTrees = (db: SQLiteDatabase, tenantsInScope: number[]): void => {
  const tenantList = tenantsInScope.join(', ');
  // Un árbol con trabajo local se conserva aunque su tenant quede fuera: la edición depende de él.
  const outOfScopeTrees = `SELECT id_a FROM tb_arbol
    WHERE (tenantId IS NULL OR tenantId NOT IN (${tenantList}))
      AND id_a NOT IN (SELECT id_a FROM tb_arbol_local)
      AND id_a NOT IN (SELECT remoteTreeId FROM tb_arbol_local WHERE remoteTreeId IS NOT NULL)
      AND id_a NOT IN (SELECT treeId FROM tb_tree_status_change_local)
      AND id_a NOT IN (SELECT id_a FROM tb_arbol_detalle_local)`;
  const outOfScopeSiteTenants = `SELECT id_st FROM tb_sitio_tenant WHERE tenantId NOT IN (${tenantList})`;

  db.execSync(`DELETE FROM tb_caracteristica WHERE idArbol IN (${outOfScopeTrees});`);
  db.execSync(`DELETE FROM tb_arbol WHERE id_a IN (${outOfScopeTrees});`);
  db.execSync(`DELETE FROM tb_sitio_seccion
    WHERE idSitioTenant IN (${outOfScopeSiteTenants})
      AND id_ss NOT IN (SELECT idSitioSeccion FROM tb_arbol WHERE idSitioSeccion IS NOT NULL);`);
  db.execSync(`DELETE FROM tb_sitio_tenant
    WHERE id_st IN (${outOfScopeSiteTenants})
      AND id_st NOT IN (SELECT idSitioTenant FROM tb_sitio_seccion);`);
};

/** Solo el seed escribió estas filas: la app no las actualiza y quedarían desfasadas para siempre. */
const clearSeedLeftovers = (db: SQLiteDatabase): void => {
  for (const tableName of SEED_ONLY_TABLES) {
    db.execSync(`DELETE FROM ${tableName};`);
  }
  db.execSync(`DELETE FROM tb_caracteristica WHERE idMetaCaracteristica NOT IN (${SYNCED_META_IDS.join(', ')});`);
  // prioridadAtencion se conserva: el sync no la trae y una edición sin red la reenvía al servidor.
  db.execSync('UPDATE tb_arbol SET idParroquia = NULL WHERE idParroquia IS NOT NULL;');
};

/** Sin borrar sus versiones, el sync incremental creería que esos datos siguen en el teléfono. */
const findStaleVersionKeys = (versions: VersionMap, tenantsInScope: number[]): string[] => {
  const keptTenants = new Set(tenantsInScope);
  return Object.keys(versions).filter((versionKey) => {
    const parsedKey = parseTenantVersionKey(versionKey);
    return parsedKey !== null && !keptTenants.has(parsedKey.tenantId);
  });
};

const deleteCachedSeedFile = async (): Promise<void> => {
  if (!FileSystem.cacheDirectory) return;
  await FileSystem.deleteAsync(FileSystem.cacheDirectory + CACHED_SEED_FILE_NAME, { idempotent: true });
};

/** Lo borrado también vive en el WAL hasta volcarlo. */
const flushWriteAheadLog = (db: SQLiteDatabase): void => {
  const [mode] = db.getAllSync<{ journal_mode: string }>('PRAGMA journal_mode');
  if (mode?.journal_mode?.toLowerCase() === 'wal') {
    db.getAllSync('PRAGMA wal_checkpoint(TRUNCATE)');
  }
};

/**
 * Quita de una instalación existente lo que llegó en el APK: usuarios, tablas sin uso, árboles de
 * tenants ajenos y restos del seed. No toca `_local`, la cola de estado, tb_arbol_sync_skip,
 * tb_user_tenant_local, _schema_version, tb_tenant, las fotos ni los paquetes de mapa.
 *
 * Corre tras la migración runtime, con todas las tablas creadas. Cada paso se puede repetir: si
 * algo falla no se escribe la marca y el siguiente arranque reintenta. Nunca impide abrir la app.
 */
export const purgeBundledData = async (db: SQLiteDatabase): Promise<void> => {
  try {
    if (isAlreadyApplied(db)) return;
    enableSecureDelete(db);
    // Si no se pueden leer las versiones se aborta: sin ellas se borrarían tenants sincronizados.
    const versions = await LocalVersionStore.peekAll();
    const selectedTenantId = await StorageService.getSelectedTenantId();

    dropBundledTables(db);
    const tenantsInScope = collectTenantsInScope(db, versions, selectedTenantId);
    inTransaction(db, () => {
      purgeOutOfScopeTrees(db, tenantsInScope);
      clearSeedLeftovers(db);
    });
    await LocalVersionStore.removeKeys(findStaleVersionKeys(versions, tenantsInScope));
    await deleteCachedSeedFile();
    flushWriteAheadLog(db);
    markApplied(db);
  } catch (error) {
    console.warn('[purgeBundledData] Purga pendiente; se reintenta en el próximo arranque:', error);
  }
};
