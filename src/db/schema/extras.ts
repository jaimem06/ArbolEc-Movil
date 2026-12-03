import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { tb_arbol } from "./arbol";
import { tb_especie } from "./especie";
import { tb_tipo_categoria } from "./categorias";

export const tb_inconveniente = sqliteTable("tb_inconveniente", {
  id_i: integer("id_i").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol", { length: 36 }).notNull().references(() => tb_arbol.id_a),
  idTipoCategoria: integer("idTipoCategoria").notNull().references(() => tb_tipo_categoria.id_ctgT),
  inforExtra: text("inforExtra", { length: 75 }),
  fecha_registro: integer("fecha_registro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idx_inconveniente_idArbol").on(table.idArbol),
  index("idTipoCategoria").on(table.idTipoCategoria),
]));

export const tb_pseudonimo = sqliteTable("tb_pseudonimo", {
  id_ps: integer("id_ps").primaryKey({ autoIncrement: true }),
  nombre_comun: text("nombre_comun", { length: 30 }).notNull(),
  idEspecie: integer("idEspecie").notNull().references(() => tb_especie.id_e),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  estado_validacion: text("estado_validacion").default("verificado"),
}, (table) => ([
  index("idx_pseudonimo_idEspecie").on(table.idEspecie),
]));
