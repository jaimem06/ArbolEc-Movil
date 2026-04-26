import { sqliteTable, integer, text, real, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const tb_sitio_local = sqliteTable("tb_sitio_local", {
  id_s: integer("id_s").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol").notNull(),
  nombre: text("nombre").notNull(),
  tipo: text("tipo"),
  acronimoSitio: text("acronimoSitio").notNull(),
  seccion: text("seccion"),
  idParroquia: integer("idParroquia"),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
}, (table) => ([
  index("idx_sitio_local_idArbol").on(table.idArbol),
]));

export const tb_arbol_local = sqliteTable("tb_arbol_local", {
  idInterno: integer("idInterno").primaryKey({ autoIncrement: true }),
  id_a: text("id_a").notNull(),
  codigo: text("codigo").notNull(),
  colectorRegistro: text("colectorRegistro").notNull(),
  idEspecie: integer("idEspecie").notNull(),
  idSitio: integer("idSitio").notNull(),
  comentario: text("comentario"),
  foto: text("foto"),
  idUsuarioHabilito: text("idUsuarioHabilito").notNull().default('local-user'),
  fechaRegistro: text("fechaRegistro").default(sql`(datetime('now', 'localtime'))`),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
  vivo: integer("vivo", { mode: 'boolean' }).default(true),
  arbolVerificado: integer("arbolVerificado", { mode: 'boolean' }).default(false),
  // Columnas extra solicitadas
  nombre_comun: text("nombre_comun"),
  sincronizado: integer("sincronizado", { mode: 'boolean' }).default(false),
  fechaSincronizacion: text("fechaSincronizacion"),
  fechaActualizacion: text("fechaActualizacion").default(sql`(datetime('now', 'localtime'))`),
  totalSincronizaciones: integer("totalSincronizaciones").default(0),
  // Columnas para soportar familia/especie nuevas (agregadas por runtime migration)
  familia_nombre: text("familia_nombre"),
  especie_nombre: text("especie_nombre"),
  // Columnas v2 backend (PLUS_CODE, register-complete)
  referencia_ubicacion: text("referencia_ubicacion"),
  prioridadAtencion: text("prioridadAtencion"),
  modoCodigoPlusCode: integer("modoCodigoPlusCode", { mode: "boolean" }).default(true),
  tenantId: integer("tenantId"),
}, (table) => ([
  index("idx_arbol_local_id_a").on(table.id_a),
  index("idx_arbol_local_codigo").on(table.codigo),
  index("idx_arbol_local_sincronizado").on(table.sincronizado),
  index("idx_arbol_local_tenant").on(table.tenantId),
]));

export const tb_caracteristica_local = sqliteTable("tb_caracteristica_local", {
  id_c: integer("id_c").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol").notNull(),
  contenido: text("contenido").notNull(), // JSON string
  fecha_registro: text("fecha_registro").default(sql`(datetime('now', 'localtime'))`),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
}, (table) => ([
  index("idx_caract_local_idArbol").on(table.idArbol),
]));

export const tb_inconveniente_local = sqliteTable("tb_inconveniente_local", {
  id_i: integer("id_i").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol").notNull(),
  contenido: text("contenido").notNull(), // JSON string
  fecha_registro: text("fecha_registro").default(sql`(datetime('now', 'localtime'))`),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
}, (table) => ([
  index("idx_inconv_local_idArbol").on(table.idArbol),
]));
