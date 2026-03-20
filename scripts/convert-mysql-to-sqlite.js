/**
 * convert-mysql-to-sqlite.js
 *
 * Convierte el dump MySQL (bd_desarrollo.sql) a SQLite-compatible data_sqlite.sql
 * Solo incluye las tablas relevantes para el app React Native.
 *
 * Uso: node scripts/convert-mysql-to-sqlite.js
 */

const fs = require('fs');
const path = require('path');

const INPUT_FILE = path.resolve(
  'C:/Users/D4v1D/Desktop/Pasantias/BD/bd_desarrollo.sql'
);
const OUTPUT_FILE = path.resolve(__dirname, '../src/assets/bd/arbolec_prod.sql');

const INCLUDED_TABLES = new Set([
  // Catálogos
  'tb_familia', 'tb_especie', 'tb_pseudonimo',
  'tb_categoria', 'tb_tipo_categoria',
  'tb_meta_caracteristica', 'tb_grupo_medicion',
  'tb_conservacion_uicn', 'tb_procedencia', 'tb_habito_crecimiento', 'tb_descripcion_especie',
  'tb_formula',
  'tb_rol', 'tb_tipo_solicitado',
  // Geografía
  'tb_provincia', 'tb_canton', 'tb_parroquia',
  'tb_sitio', 'tb_tipo_sitio', 'tb_tipo_zona',
  'tb_canton_tenant', 'tb_sitio_tenant', 'tb_sitio_seccion',
  // Multi-tenant
  'tb_tenant',
  // Árboles
  'tb_arbol', 'tb_caracteristica', 'tb_inconveniente', 'tb_servicio_ecosistemico',
  'tb_tree_photos',
]);

// Orden de inserción respetando FKs
const TABLE_ORDER = [
  'tb_provincia', 'tb_canton', 'tb_parroquia',
  'tb_rol', 'tb_tipo_solicitado',
  'tb_familia', 'tb_especie', 'tb_pseudonimo',
  'tb_conservacion_uicn', 'tb_procedencia', 'tb_habito_crecimiento', 'tb_descripcion_especie',
  'tb_categoria', 'tb_tipo_categoria',
  'tb_meta_caracteristica', 'tb_grupo_medicion',
  'tb_formula',
  'tb_tenant',
  'tb_canton_tenant',
  'tb_tipo_sitio', 'tb_tipo_zona',
  'tb_sitio',
  'tb_sitio_tenant',
  'tb_sitio_seccion',
  'tb_arbol',
  'tb_caracteristica',
  'tb_inconveniente',
  'tb_servicio_ecosistemico',
  'tb_tree_photos',
];

// ─── Conversiones de tipo ─────────────────────────────────────────────────────

function convertTypes(sql) {
  return sql
    // Eliminar directivas MySQL
    .replace(/\/\*!.*?\*\/;?/gs, '')
    .replace(/ENGINE\s*=\s*\w+[^,;\n]*/gi, '')
    .replace(/AUTO_INCREMENT\s*=?\s*\d*/gi, '')
    .replace(/DEFAULT CHARSET\s*=\s*\S+/gi, '')
    .replace(/COLLATE\s*=?\s*[\w_]+/gi, '')
    .replace(/CHARACTER SET\s+[\w_]+/gi, '')
    .replace(/COMMENT\s+'[^']*'/gi, '')
    // Tipos
    .replace(/\btinyint\s*\(\s*1\s*\)/gi, 'INTEGER')
    .replace(/\btinyint\s*(?:unsigned\s*)?\(\s*\d+\s*\)/gi, 'INTEGER')
    .replace(/\btinyint\s*(?:unsigned)?/gi, 'INTEGER')
    .replace(/\bsmallint\s*(?:unsigned\s*)?\(\s*\d+\s*\)/gi, 'INTEGER')
    .replace(/\bmediumint\s*(?:unsigned\s*)?\(\s*\d+\s*\)/gi, 'INTEGER')
    .replace(/\bint\s*unsigned\s*NOT NULL/gi, 'INTEGER NOT NULL')
    .replace(/\bint\s*unsigned/gi, 'INTEGER')
    .replace(/\bint\s*\(\s*\d+\s*\)/gi, 'INTEGER')
    .replace(/\bint\b/gi, 'INTEGER')
    .replace(/\bbit\s*\(\s*1\s*\)\s+DEFAULT\s+b'1'/gi, "INTEGER DEFAULT 1")
    .replace(/\bbit\s*\(\s*1\s*\)\s+DEFAULT\s+b'0'/gi, "INTEGER DEFAULT 0")
    .replace(/\bbit\s*\(\s*1\s*\)/gi, 'INTEGER')
    .replace(/\bvarchar\s*\(\s*\d+\s*\)/gi, 'TEXT')
    .replace(/\bchar\s*\(\s*\d+\s*\)/gi, 'TEXT')
    .replace(/\benum\s*\([^)]+\)/gi, 'TEXT')
    .replace(/\blongtext\b/gi, 'TEXT')
    .replace(/\bmediumtext\b/gi, 'TEXT')
    .replace(/\btext\b/gi, 'TEXT')
    .replace(/\bdatetime\b/gi, 'TEXT')
    .replace(/\btimestamp\b/gi, 'TEXT')
    .replace(/\bdate\b/gi, 'TEXT')
    .replace(/\bfloat\b/gi, 'REAL')
    .replace(/\bdouble\b/gi, 'REAL')
    .replace(/\bdecimal\s*\(\s*\d+\s*,\s*\d+\s*\)/gi, 'REAL')
    // DEFAULT b'1' / b'0'
    .replace(/DEFAULT\s+b'1'/gi, 'DEFAULT 1')
    .replace(/DEFAULT\s+b'0'/gi, 'DEFAULT 0')
    // Backticks → comillas dobles (estándar SQLite para escapar identificadores reservados)
    .replace(/`([^`]+)`/g, '"$1"')
    // LOCK/UNLOCK
    .replace(/^LOCK TABLES.*$/gm, '')
    .replace(/^UNLOCK TABLES.*$/gm, '')
    // Líneas de SET MySQL
    .replace(/^\/\*.*\*\/;?\s*$/gm, '')
    // Líneas vacías múltiples
    .replace(/\n{3,}/g, '\n\n');
}

// ─── Limpieza del CREATE TABLE ─────────────────────────────────────────────────

function cleanCreateTable(createSql) {
  const lines = createSql.split('\n');
  const cleanLines = [];
  let foundClosing = false;

  for (let line of lines) {
    if (foundClosing) continue;
    const trimmed = line.trim();

    // Después de convertTypes, los identificadores están entre comillas dobles ("col").
    // Las líneas de constraints/índices MySQL empiezan con KEY, INDEX o CONSTRAINT
    // (nunca con " que es como empiezan las definiciones de columnas).
    // PRIMARY KEY es la excepción: se conserva.
    if (
      /^\s*(CONSTRAINT\b|(?:UNIQUE\s+)?KEY\b|(?:UNIQUE\s+)?INDEX\b)/i.test(trimmed) &&
      !/^\s*PRIMARY\s+KEY\b/i.test(trimmed)
    ) {
      continue; // Saltar constraints/índices MySQL
    }

    // Detectar cierre del CREATE TABLE: línea que empieza con ) seguido de ENGINE, ; o fin
    // (ENGINE puede haber quedado residual si convertTypes no lo capturó en esa línea)
    if (/^\s*\)\s*(ENGINE\b|;|$)/i.test(trimmed)) {
      cleanLines.push(');');
      foundClosing = true;
      continue;
    }

    cleanLines.push(line);
  }

  if (!foundClosing) {
    cleanLines.push(');');
  }

  // Limpiar coma antes de cierre de paréntesis
  let result = cleanLines.join('\n');
  result = result.replace(/,(\s*\n\s*\))/g, '$1');

  return result;
}

// ─── División de INSERT multi-fila en INSERTs individuales ────────────────────

/**
 * Divide un INSERT multi-fila en INSERTs individuales de una fila cada uno.
 * Esto evita límites de tamaño y facilita depuración de errores por fila.
 */
function splitMultiRowInsert(insertSql) {
  const headerMatch = insertSql.match(/^(INSERT\s+OR\s+IGNORE\s+INTO\s+\S+\s+VALUES\s*)/i);
  if (!headerMatch) return [insertSql];

  const prefix = headerMatch[1].trimEnd();
  // Todo lo que sigue al header (los VALUES)
  const valuesPart = insertSql.slice(headerMatch[0].length).replace(/;\s*$/, '').trim();

  const rows = [];
  let depth = 0;
  let inString = false;
  let stringChar = '';
  let rowStart = -1;

  for (let i = 0; i < valuesPart.length; i++) {
    const ch = valuesPart[i];
    const prevCh = i > 0 ? valuesPart[i - 1] : '';

    if (inString) {
      if (ch === stringChar && prevCh !== '\\') inString = false;
    } else if (ch === "'" || ch === '"') {
      inString = true;
      stringChar = ch;
    } else if (ch === '(') {
      depth++;
      if (depth === 1) rowStart = i; // inicio de una fila
    } else if (ch === ')') {
      depth--;
      if (depth === 0 && rowStart >= 0) {
        const rowContent = valuesPart.slice(rowStart + 1, i);
        rows.push(`${prefix} (${rowContent});`);
        rowStart = -1;
      }
    }
  }

  return rows.length > 0 ? rows : [insertSql];
}

// ─── Conversión de INSERT ──────────────────────────────────────────────────────

function convertInserts(insertSql, _tableName) {
  const converted = insertSql
    // INSERT OR IGNORE
    .replace(/INSERT INTO/gi, 'INSERT OR IGNORE INTO')
    // _binary con cualquier contenido: vacío o null byte → 0, cualquier otro → 1
    .replace(/_binary\s+'([^']*)'/g, (_match, content) => {
      if (content === '' || content === '\x00' || content === '\\0') return '0';
      return '1';
    })
    // Literales de bit
    .replace(/\bb'1'/g, '1')
    .replace(/\bb'0'/g, '0')
    // Convertir escapes MySQL \' → '' (estándar SQL)
    .replace(/\\'/g, "''");

  // Dividir multi-fila en INSERTs individuales
  return splitMultiRowInsert(converted);
}

// ─── Parser principal ──────────────────────────────────────────────────────────

function parseMySQL(content) {
  const tables = {};

  // Extraer bloques por tabla usando la cabecera de comentario
  const tableBlocks = content.split(/(?=--\n-- Table structure for table)/);

  for (const block of tableBlocks) {
    const nameMatch = block.match(/-- Table structure for table `([^`]+)`/);
    if (!nameMatch) continue;

    const tableName = nameMatch[1];
    if (!INCLUDED_TABLES.has(tableName)) continue;

    // Extraer CREATE TABLE
    const createMatch = block.match(/CREATE TABLE `[^`]+`\s*\(([\s\S]*?)\)\s*ENGINE[^;]*;/i)
      || block.match(/CREATE TABLE `[^`]+`\s*\(([\s\S]*?)\);/i);

    let createSql = '';
    if (createMatch) {
      createSql = createMatch[0];
    } else {
      // Fallback: buscar entre CREATE TABLE y el primer ;
      const startIdx = block.indexOf('CREATE TABLE');
      if (startIdx === -1) continue;
      const endIdx = block.indexOf(';', startIdx);
      if (endIdx === -1) continue;
      createSql = block.substring(startIdx, endIdx + 1);
    }

    // Extraer INSERT(s) - cada INSERT está en su propia línea en MySQL dumps
    // NO usar regex [^;]+ porque falla si hay ';' dentro de strings (ej: direcciones)
    const insertMatches = [];
    for (const line of block.split('\n')) {
      const trimmed = line.trim();
      if (/^INSERT INTO `/i.test(trimmed)) {
        insertMatches.push(trimmed);
      }
    }

    tables[tableName] = {
      create: createSql,
      inserts: insertMatches,
    };
  }

  return tables;
}

// ─── Generador de SQL SQLite ───────────────────────────────────────────────────

function generateSQLite(tables) {
  const lines = [
    '-- SQLite seed generado automáticamente desde bd_desarrollo.sql',
    `-- Generado: ${new Date().toISOString()}`,
    '-- No editar manualmente. Re-generar con: node scripts/convert-mysql-to-sqlite.js',
    '',
    'PRAGMA foreign_keys = OFF;',
    '',
  ];

  // Procesar en orden FK
  const ordered = TABLE_ORDER.filter(t => tables[t]);
  const remaining = Object.keys(tables).filter(t => !TABLE_ORDER.includes(t));
  const allTables = [...ordered, ...remaining];

  for (const tableName of allTables) {
    const { create, inserts } = tables[tableName];

    lines.push(`-- ─── ${tableName} ───`);
    lines.push(`DROP TABLE IF EXISTS ${tableName};`);

    // Convertir CREATE TABLE
    let convertedCreate = convertTypes(create);
    convertedCreate = cleanCreateTable(convertedCreate);
    // Asegurar IF NOT EXISTS (funciona con nombres sin comillas y con "comillas dobles")
    convertedCreate = convertedCreate.replace(
      /CREATE TABLE\s+/i,
      'CREATE TABLE IF NOT EXISTS '
    );
    lines.push(convertedCreate.trim());
    lines.push('');

    // Convertir INSERTs (pueden resultar en múltiples sentencias individuales)
    for (const insert of inserts) {
      const convertedInserts = convertInserts(convertTypes(insert), tableName);
      for (const singleInsert of convertedInserts) {
        lines.push(singleInsert.trim());
      }
    }
    lines.push('');
  }

  lines.push('PRAGMA foreign_keys = ON;');
  lines.push('');

  return lines.join('\n');
}

// ─── Main ──────────────────────────────────────────────────────────────────────

function main() {
  console.log(`[convert] Leyendo: ${INPUT_FILE}`);
  if (!fs.existsSync(INPUT_FILE)) {
    console.error(`[ERROR] No se encontró el archivo: ${INPUT_FILE}`);
    process.exit(1);
  }

  const content = fs.readFileSync(INPUT_FILE, 'utf8');
  console.log(`[convert] Archivo leído (${(content.length / 1024 / 1024).toFixed(1)} MB)`);

  const tables = parseMySQL(content);
  console.log(`[convert] Tablas encontradas: ${Object.keys(tables).join(', ')}`);

  const missing = TABLE_ORDER.filter(t => !tables[t]);
  if (missing.length > 0) {
    console.warn(`[WARN] Tablas no encontradas en el dump: ${missing.join(', ')}`);
  }

  const output = generateSQLite(tables);

  // Asegurar que el directorio existe
  const outDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  // Eliminar caracteres de control residuales dentro de literales de string
  const cleanOutput = output.replace(/'([^']*)'/g, (_match, inner) => {
    // Reemplazar bytes de control (0x00-0x1F, excepto tab/newline) por su valor numérico representable
    const cleaned = inner.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
    return `'${cleaned}'`;
  });
  fs.writeFileSync(OUTPUT_FILE, cleanOutput, 'utf-8');
  const sizeMB = (output.length / 1024 / 1024).toFixed(2);
  console.log(`[convert] ✓ Generado: ${OUTPUT_FILE} (${sizeMB} MB)`);
  console.log(`[convert] Tablas incluidas: ${Object.keys(tables).length}`);
}

main();
