import { sqliteTable, integer, text, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const tb_sitio_local = sqliteTable("tb_sitio_local", {
  id_s: integer("id_s").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol").notNull(),
  nombre: text("nombre").notNull(),
  tipo: text("tipo"),
  acronimoSitio: text("acronimoSitio").notNull(),
  seccion: text("seccion"),
  idParroquia: integer("idParroquia"),
  // Clasificación de sitio para edición offline-first (eje verde / emplazamiento).
  // Nullable: las agrega runtime migration con ALTER TABLE ADD COLUMN (sin default NOT NULL).
  idTipoZona: integer("idTipoZona"),
  idTipoSitio: integer("idTipoSitio"),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
});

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
  codigoTemporal: text("codigoTemporal"),
  codigoFinal: text("codigoFinal"),
  googleCode: text("googleCode"),
  googleCodeSuffix: text("googleCodeSuffix"),
  codeMode: text("codeMode").default("PLUS_CODE"),
  tenantId: integer("tenantId"),
  remoteTreeId: text("remoteTreeId"),
  syncStatus: text("syncStatus").default("pending_full"),
  codigoAnterior: text("codigoAnterior"),
  duracionRegistroSeg: integer("duracionRegistroSeg"),
  syncedPhotoUris: text("syncedPhotoUris"),  // JSON array de URIs de fotos ya confirmadas en servidor
  photoOnlyUpdate: integer("photoOnlyUpdate", { mode: 'boolean' }).default(false),
  // Fila adoptada desde "Por Corregir" (árbol en_revision de tb_arbol). Preserva el estado en el
  // push y excluye la fila de "Mis Registros"/badge.
  fromCorrection: integer("fromCorrection", { mode: 'boolean' }).default(false),
  // Fila adoptada desde "Árboles" para editar un árbol remoto sincronizado con el editor completo.
  // Comparte con fromCorrection el "ocultar hasta guardar" y la reconciliación de fotos, pero NO
  // preserva el estado de verificación en el push (edición normal lo envía).
  adoptedForEdit: integer("adoptedForEdit", { mode: 'boolean' }).default(false),
  // Marcador de "adopción enviada": se setea al presionar Registrar sobre una corrección o una
  // edición adoptada. Su presencia saca el árbol de su origen oculto y lo muestra en "Mis Registros".
  correccionGuardadaAt: text("correccionGuardadaAt"),
  // Snapshot del CONTENIDO de observacionesRevision (JSON) al corregir. Si el servidor luego trae
  // observaciones distintas (re-rechazo del revisor, incluido borrar+agregar), el contenido difiere
  // y el árbol reaparece en "Por Corregir". Se usa contenido y no conteo: un borrar+agregar deja el
  // conteo igual pero cambia el texto.
  correccionObsSnapshot: text("correccionObsSnapshot"),
});

export const tb_caracteristica_local = sqliteTable("tb_caracteristica_local", {
  id_c: integer("id_c").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol").notNull(),
  contenido: text("contenido").notNull(), // JSON string
  fecha_registro: text("fecha_registro").default(sql`(datetime('now', 'localtime'))`),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
});

export const tb_inconveniente_local = sqliteTable("tb_inconveniente_local", {
  id_i: integer("id_i").primaryKey({ autoIncrement: true }),
  idArbol: text("idArbol").notNull(),
  contenido: text("contenido").notNull(), // JSON string
  fecha_registro: text("fecha_registro").default(sql`(datetime('now', 'localtime'))`),
  habilitado: integer("habilitado", { mode: 'boolean' }).default(true),
});
