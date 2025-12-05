import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from '../src/db/schema';

const SQL_SOURCE = path.join(__dirname, '../src/assets/bd/noviembre_20.sql');
const DB_OUTPUT = path.join(__dirname, '../assets/arbolec.db');
const MIGRATIONS_FOLDER = path.join(__dirname, '../src/db/migrations');

const sqlite = new Database(DB_OUTPUT);
const db = drizzle(sqlite, { schema });

async function main() {
  console.log('✉︎ Iniciando generación de base de datos...');

  // 1. Limpiar DB anterior (Recrear archivo)
  if (fs.existsSync(DB_OUTPUT)) {
    sqlite.close();
    fs.unlinkSync(DB_OUTPUT);
    console.log('🗑️  Base de datos anterior eliminada.');
  }

  // Re-abrir
  const sqliteNew = new Database(DB_OUTPUT);
  const dbNew = drizzle(sqliteNew, { schema });

  // 2. Ejecutar Migraciones Drizzle (Crea tablas)
  console.log('🏗️  Ejecutando migraciones...');
  try {
    migrate(dbNew, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log('✔ Tablas creadas correctamente.');
  } catch (e) {
    console.error('❌ Error en migraciones:', e);
    process.exit(1);
  }

  // 3. Leer y transformar dump MySQL
  console.log('✉︎ Leyendo y transformando dump MySQL...');
  let sqlContent = fs.readFileSync(SQL_SOURCE, 'utf8');

  // --- TRANSICIÓN DE SINTAXIS (MySQL -> SQLite) ---

  // 1. Reemplazos para binarios (CRÍTICO)
  sqlContent = sqlContent.replace(/_binary '([^']*)'/g, (match, content) => {
    if (content === '\\0' || content === '\0') return '0';
    return '1';
  });
  sqlContent = sqlContent.replace(/b'0'/g, '0');
  sqlContent = sqlContent.replace(/b'1'/g, '1');

  // 2. Escapes de comillas
  sqlContent = sqlContent.replace(/\\'/g, "''");

  // 3. Eliminar sentencias incompatibles o ya manejadas
  // Eliminar CREATE TABLE (ya creadas por Drizzle)
  // Usamos un regex que asume que CREATE TABLE termina en ; y no contiene ; dentro (riesgo aceptable para dumps estándar)
  sqlContent = sqlContent.replace(/CREATE TABLE [\s\S]+?;/g, '');

  // Eliminar tablas no existentes en schema (tb_proyecto)
  sqlContent = sqlContent.replace(/INSERT INTO `tb_proyecto` [\s\S]+?;/g, '');
  sqlContent = sqlContent.replace(/DROP TABLE IF EXISTS `\w+`;/g, '');

  // Limpieza general
  sqlContent = sqlContent.replace(/ENGINE=InnoDB/g, '');
  sqlContent = sqlContent.replace(/DEFAULT CHARSET=\w+/g, '');
  sqlContent = sqlContent.replace(/LOCK TABLES `\w+` WRITE;/g, '');
  sqlContent = sqlContent.replace(/UNLOCK TABLES;/g, '');
  sqlContent = sqlContent.replace(/\/\*!40000 ALTER TABLE `\w+` DISABLE KEYS \*\/;/g, '');
  sqlContent = sqlContent.replace(/\/\*!40000 ALTER TABLE `\w+` ENABLE KEYS \*\/;/g, '');

  // Eliminar comentarios de bloque MySQL
  sqlContent = sqlContent.replace(/\/\*![\s\S]+?\*\//g, '');

  // Eliminar SET statements (variables de sesión MySQL)
  sqlContent = sqlContent.replace(/^SET .*?;/gm, '');


  console.log(`🚀 Ejecutando inserción de datos...`);

  sqliteNew.exec("PRAGMA foreign_keys = OFF;");
  sqliteNew.exec("BEGIN TRANSACTION;");

  try {
    // Ejecutar todo el contenido restante como un script
    // better-sqlite3.exec() maneja múltiples sentencias
    sqliteNew.exec(sqlContent);

    sqliteNew.exec("COMMIT;");
    sqliteNew.exec("PRAGMA foreign_keys = ON;");
    console.log('✉︎ Base de datos generada exitosamente en: assets/arbolec.db');

  } catch (error) {
    sqliteNew.exec("ROLLBACK;");
    console.error('❌ Error en la transacción:', error);
    // Intentar mostrar contexto del error
    if (error instanceof Error) {
      console.error('Contexto (primeros 200 chars):', error.message);
    } else {
      console.error('Contexto (primeros 200 chars):', String(error));
    }
    process.exit(1);
  }
}

main();
