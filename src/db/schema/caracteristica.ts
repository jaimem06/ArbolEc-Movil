import { sqliteTable, integer, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { tb_arbol } from "./arbol";
import { tb_usuario } from "./usuario";

export const tb_meta_caracteristica = sqliteTable("tb_meta_caracteristica", {
  id_mc: integer("id_mc").primaryKey({ autoIncrement: true }),
  key: text("key", { length: 15 }).notNull(),
  nombre: text("nombre", { length: 100 }).notNull(),
  tipo_dato: text("tipo_dato", { length: 20 }).notNull(),
  u_medida: text("u_medida", { length: 200 }),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  uniqueIndex("key").on(table.key),
]));

export const tb_caracteristica = sqliteTable("tb_caracteristica", {
  id_c: integer("id_c").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol", { length: 36 }).notNull().references(() => tb_arbol.id_a),
  idMetaCaracteristica: integer("idMetaCaracteristica").notNull().references(() => tb_meta_caracteristica.id_mc),
  valor: text("valor", { length: 50 }).notNull(),
  colectorRegistro: text("colectorRegistro", { length: 75 }),
  fecha_registro: integer("fecha_registro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  verificado: integer("verificado", { mode: "boolean" }).default(false),
  idUsuarioVerifico: text("idUsuarioVerifico", { length: 36 }).references(() => tb_usuario.id_u),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idArbol").on(table.idArbol),
  index("idMetaCaracteristica").on(table.idMetaCaracteristica),
  index("idUsuarioVerifico").on(table.idUsuarioVerifico),
  index("idx_caracteristica_arbol_meta_habilitado").on(
    table.idArbol,
    table.idMetaCaracteristica,
    table.habilitado,
  ),
]));
