import { sqliteTable, integer, text, real, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { tb_arbol } from "./arbol";
import { tb_usuario } from "./usuario";
import { tb_especie } from "./especie";
import { tb_tipo_categoria } from "./categorias";

export const tb_favorito_arbol = sqliteTable("tb_favorito_arbol", {
  id_fv: integer("id_fv").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol", { length: 36 }).notNull().references(() => tb_arbol.id_a),
  idUsuario: text("idUsuario", { length: 36 }).notNull().references(() => tb_usuario.id_u),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  fecha_actualizacion: integer("fecha_actualizacion", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
}, (table) => ([
  index("idArbol").on(table.idArbol),
  index("idUsuario").on(table.idUsuario),
]));

export const tb_formula = sqliteTable("tb_formula", {
  id_formula: integer("id_formula").primaryKey({ autoIncrement: true }),
  idEspecie: integer("idEspecie").notNull().references(() => tb_especie.id_e, { onDelete: "cascade", onUpdate: "cascade" }),
  nombre: text("nombre", { length: 100 }).notNull(),
  expresion: text("expresion", { length: 255 }).notNull(),
  variables: text("variables", { length: 50 }).notNull(),
  unidad: text("unidad", { length: 30 }),
  densidad: real("densidad"),
  rango_inicio: real("rango_inicio").notNull().default(0),
  rango_fin: real("rango_fin"),
}, (table) => ([
  index("fk_formula_especie").on(table.idEspecie),
]));

export const tb_grupo_medicion = sqliteTable("tb_grupo_medicion", {
  id_gm: integer("id_gm").primaryKey({ autoIncrement: true }),
  nombre: text("nombre").notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

export const tb_inconveniente = sqliteTable("tb_inconveniente", {
  id_i: integer("id_i").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol", { length: 36 }).notNull().references(() => tb_arbol.id_a),
  idTipoCategoria: integer("idTipoCategoria").notNull().references(() => tb_tipo_categoria.id_ctgT),
  inforExtra: text("inforExtra", { length: 75 }),
  fecha_registro: integer("fecha_registro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idArbol").on(table.idArbol),
  index("idTipoCategoria").on(table.idTipoCategoria),
]));

export const tb_pseudonimo = sqliteTable("tb_pseudonimo", {
  id_ps: integer("id_ps").primaryKey({ autoIncrement: true }),
  nombre_comun: text("nombre_comun", { length: 30 }).notNull(),
  idEspecie: integer("idEspecie").notNull().references(() => tb_especie.id_e),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  estado_validacion: text("estado_validacion").default("verificado"),
}, (table) => ([
  index("idEspecie").on(table.idEspecie),
]));

export const tb_servicio_ecosistemico = sqliteTable("tb_servicio_ecosistemico", {
  id_se: integer("id_se").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol", { length: 36 }).notNull().references(() => tb_arbol.id_a),
  almac_carbono: real("almac_carbono").notNull(),
  sum_carbono: real("sum_carbono").notNull(),
  bell_escenica: text("bell_escenica").notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idArbol").on(table.idArbol),
]));

// Fotos múltiples por árbol (hasta 4, indexadas por order 0-3)
export const tb_tree_photos = sqliteTable("tb_tree_photos", {
  id_tp: integer("id_tp").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol", { length: 36 }).notNull(),
  filename: text("filename", { length: 255 }).notNull(),
  url: text("url", { length: 512 }),
  originalName: text("originalName", { length: 255 }),
  size: integer("size"),
  order: integer("order").default(0),
  createdAt: text("createdAt"),
});