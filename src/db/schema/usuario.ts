import { sqliteTable, integer, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const tb_tipo_solicitado = sqliteTable("tb_tipo_solicitado", {
  id_ts: text("id_ts", { length: 36 }).primaryKey(),
  nombre: text("nombre", { length: 50 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).notNull(),
});

export const tb_rol = sqliteTable("tb_rol", {
  id_r: text("id_r", { length: 36 }).primaryKey(),
  tipo: text("tipo", { length: 20 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

export const tb_usuario = sqliteTable("tb_usuario", {
  id_u: text("id_u", { length: 36 }).primaryKey(),
  nombre: text("nombre", { length: 50 }).notNull(),
  apellido: text("apellido", { length: 50 }).notNull(),
  email: text("email", { length: 60 }).notNull(),
  celular: text("celular", { length: 15 }),
  contrasena: text("contrasena").notNull(),
  estado_solicitud: text("estado_solicitud", { enum: ["pendiente", "aprobado", "rechazado"] }).notNull().default("pendiente"),
  habilitado: integer("habilitado", { mode: "boolean" }).default(false),
  fecha_registro: integer("fecha_registro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  fecha_actualizo: integer("fecha_actualizo", { mode: "timestamp" }),
  foto: text("foto"),
  idTipoSolicitado: text("idTipoSolicitado", { length: 36 }).references(() => tb_tipo_solicitado.id_ts),
  idRol: text("idRol", { length: 36 }).notNull().references(() => tb_rol.id_r),
}, (table) => ([
  uniqueIndex("email").on(table.email),
  index("idRol").on(table.idRol),
  index("fk_usuario_tipoSolicitado").on(table.idTipoSolicitado),
]));