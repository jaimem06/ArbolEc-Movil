import type { SQLiteDatabase } from 'expo-sqlite';
import { LocalVersionStore } from '@sync/LocalVersionStore';

// Espejo, catálogos, geografía y tenants de un APK anterior a idSitioSeccion. Nunca incluye tablas
// `_local` ni tb_user_tenant_local: ahí están los pendientes y los borradores.
const LEGACY_TABLES = [
  'tb_servicio_ecosistemico', 'tb_inconveniente', 'tb_caracteristica', 'tb_tree_photos',
  'tb_arbol', 'tb_sitio_seccion', 'tb_sitio_tenant', 'tb_canton_tenant',
  'tb_sitio', 'tb_tipo_sitio', 'tb_tipo_zona', 'tb_tenant',
  'tb_descripcion_especie', 'tb_formula', 'tb_pseudonimo', 'tb_especie', 'tb_familia',
  'tb_tipo_categoria', 'tb_categoria', 'tb_meta_caracteristica', 'tb_grupo_medicion',
  'tb_conservacion_uicn', 'tb_procedencia', 'tb_habito_crecimiento',
  'tb_parroquia', 'tb_canton', 'tb_provincia',
  'tb_rol', 'tb_tipo_solicitado',
];

/**
 * Un tb_arbol con idSitio y sin idSitioSeccion no se puede actualizar con ALTER: se borra lo
 * reconstruible y se fuerza una descarga completa. La migración runtime recrea las tablas vacías.
 */
export const runLegacySchemaGuard = async (db: SQLiteDatabase): Promise<void> => {
  const treeColumns = new Set(
    db.getAllSync<{ name: string }>('PRAGMA table_info(tb_arbol)').map((column) => column.name),
  );
  if (!treeColumns.has('idSitio') || treeColumns.has('idSitioSeccion')) return;

  db.execSync('PRAGMA foreign_keys = OFF;');
  try {
    for (const tableName of LEGACY_TABLES) {
      db.execSync(`DROP TABLE IF EXISTS ${tableName};`);
    }
    db.execSync('DROP TABLE IF EXISTS _schema_version;');
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
  await LocalVersionStore.clear();
};
