import { sqliteTable, integer, text, real, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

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
  // mapVersion con la que se descargó el límite. Solo se reemplaza cuando la descarga nueva termina bien.
  boundaryVersion: text("boundaryVersion"),
  orden: integer("orden").default(0),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  fecha_registro: text("fecha_registro"),
  fecha_actualizo: text("fecha_actualizo"),
});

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
  boundaryVersion: text("boundaryVersion"),
  mapVersion: text("mapVersion"),
  // Permisos efectivos de la asignación (`canRegister` / `canUpdate` de /user-tenants/me e is-verify).
  // NULL = backend sin permisos por asignación: se trata como true. Las agrega config.ts con ALTER TABLE.
  canRegister: integer("canRegister", { mode: "boolean" }),
  canUpdate: integer("canUpdate", { mode: "boolean" }),
  lastSyncedAt: text("lastSyncedAt").notNull().default(sql`(datetime('now', 'localtime'))`),
}, (table) => ([
  uniqueIndex("uk_user_tenant_local_user_tenant").on(table.userId, table.tenantId),
  index("idx_user_tenant_local_user").on(table.userId),
  index("idx_user_tenant_local_canton").on(table.cantonSlug),
]));
