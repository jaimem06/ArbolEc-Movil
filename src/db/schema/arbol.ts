import { sqliteTable, integer, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { tb_especie } from "./especie";
import { tb_sitio } from "./sitio";
import { tb_usuario } from "./usuario";

export const tb_arbol = sqliteTable("tb_arbol", {
  idInterno: integer("idInterno").primaryKey({ autoIncrement: true }),
  id_a: text("id_a", { length: 36 }).notNull(),
  codigo: text("codigo", { length: 20 }).notNull(),
  colectorRegistro: text("colectorRegistro", { length: 75 }).notNull(),
  idEspecie: integer("idEspecie").notNull().references(() => tb_especie.id_e),
  idSitio: integer("idSitio").notNull().references(() => tb_sitio.id_s),
  comentario: text("comentario"),
  foto: text("foto"),
  idUsuarioHabilito: text("idUsuarioHabilito", { length: 36 }).notNull().references(() => tb_usuario.id_u),
  fechaRegistro: integer("fechaRegistro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  vivo: integer("vivo", { mode: "boolean" }).default(true),
  arbolVerificado: integer("arbolVerificado", { mode: "boolean" }).default(false),
  fecha_actualizo: integer("fecha_actualizo", { mode: "timestamp" }),
  reason_deleted: text("reason_deleted", { length: 300 }),
  deleted_at: text("deleted_at"), // MySQL DATE -> SQLite TEXT
  idAdminDeshabilito: text("idAdminDeshabilito", { length: 36 }).references(() => tb_usuario.id_u),
}, (table) => ([
  uniqueIndex("id_a_UNIQUE").on(table.id_a),
  uniqueIndex("codigo_UNIQUE").on(table.codigo),
  index("idEspecie").on(table.idEspecie),
  index("idSitio").on(table.idSitio),
  index("idUsuarioHabilito").on(table.idUsuarioHabilito),
  index("idAdminDeshabilito").on(table.idAdminDeshabilito),
]));