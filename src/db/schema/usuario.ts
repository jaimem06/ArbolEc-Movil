import { sqliteTable, integer, text, real, uniqueIndex, index } from "drizzle-orm/sqlite-core";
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

// Tenant (ciudad/organización que usa el sistema)
export const tb_tenant = sqliteTable("tb_tenant", {
  id_t: integer("id_t").primaryKey({ autoIncrement: true }),
  slug: text("slug", { length: 50 }).notNull(),
  nombre: text("nombre", { length: 100 }).notNull(),
  nombre_completo: text("nombre_completo", { length: 150 }),
  codigo: text("codigo", { length: 50 }),
  center_lng: real("center_lng").notNull(),
  center_lat: real("center_lat").notNull(),
  zoom: integer("zoom").default(12),
  bounds_sw_lng: real("bounds_sw_lng").notNull(),
  bounds_sw_lat: real("bounds_sw_lat").notNull(),
  bounds_ne_lng: real("bounds_ne_lng").notNull(),
  bounds_ne_lat: real("bounds_ne_lat").notNull(),
  boundary_geojson: text("boundary_geojson"),
  orden: integer("orden").default(0),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  fecha_registro: text("fecha_registro"),
  fecha_actualizo: text("fecha_actualizo"),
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
  tenantId: integer("tenantId"),
  aprobado_por: text("aprobado_por", { length: 36 }),
}, (table) => ([
  uniqueIndex("email").on(table.email),
  index("idRol").on(table.idRol),
  index("fk_usuario_tipoSolicitado").on(table.idTipoSolicitado),
]));

// Snapshot local de tenants asignados al usuario autenticado.
export const tb_user_tenant_local = sqliteTable("tb_user_tenant_local", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("userId", { length: 64 }).notNull(),
  tenantId: integer("tenantId").notNull(),
  tenantSlug: text("tenantSlug", { length: 80 }).notNull(),
  tenantName: text("tenantName", { length: 160 }).notNull(),
  cantonId: integer("cantonId"),
  cantonSlug: text("cantonSlug", { length: 80 }),
  cantonName: text("cantonName", { length: 120 }),
  countryId: integer("countryId"),
  isPrimary: integer("isPrimary", { mode: "boolean" }).notNull().default(false),
  center_lng: real("center_lng"),
  center_lat: real("center_lat"),
  zoom: integer("zoom"),
  bounds_sw_lng: real("bounds_sw_lng"),
  bounds_sw_lat: real("bounds_sw_lat"),
  bounds_ne_lng: real("bounds_ne_lng"),
  bounds_ne_lat: real("bounds_ne_lat"),
  boundary_geojson: text("boundary_geojson"),
  mapVersion: text("mapVersion"),
  lastSyncedAt: text("lastSyncedAt").notNull().default(sql`(datetime('now', 'localtime'))`),
}, (table) => ([
  uniqueIndex("uk_user_tenant_local_user_tenant").on(table.userId, table.tenantId),
  index("idx_user_tenant_local_user").on(table.userId),
  index("idx_user_tenant_local_canton").on(table.cantonSlug),
]));
