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
  // Estado de registro (3 estados) autoría móvil (admin): estadoRegistro = enum snake_case,
  // observacionesRevision = JSON. Complementan arbolVerificado (compat). El backend ya los acepta.
  estadoRegistro: text("estadoRegistro").default("no_verificado"),
  observacionesRevision: text("observacionesRevision"),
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
  // URI (estable, post-persist) de la foto marcada como principal. Fuente de verdad durable para
  // el sync; la UI deriva el índice con resolvePrincipalIndex. Sobrevive a que `foto` se reduzca a
  // pendientes en pending_photos (un índice al array reducido no podría).
  principalPhotoUri: text("principalPhotoUri"),
  // JSON { expectedPhotoCount, pendingPhotoUris } para el pre-check de idempotencia al reintentar
  // subida en pending_photos (evita re-subir si el server ya tiene la cantidad esperada).
  photoUploadState: text("photoUploadState"),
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
  // Checkbox "Correcciones aplicadas" del técnico no-admin: confirma que aplicó las observaciones de
  // revisión antes de reenviar (gate del ciclo "Por Corregir"). runtimeMigration la crea con afinidad
  // INTEGER vía el mapper SQLiteBoolean→INTEGER; Drizzle la lee/escribe como boolean.
  correccionRealizada: integer("correccionRealizada", { mode: 'boolean' }).default(false),
  // ── Resiliencia de envío (política de reintentos) ───────────────────────────────────────────
  // Evitan el reintento infinito de un árbol que el backend rechaza y dan salida al usuario
  // (reintento manual → exportar JSON → descartar). Las agrega runtime migration con ALTER TABLE
  // ADD COLUMN; integer() plano → afinidad INTEGER (SQLiteInteger), text → TEXT. NO usar
  // mode:'timestamp' (SQLiteTimestamp) aquí: nextRetryAt es epoch ms numérico y se compara con CAST.
  // Reintentos automáticos consecutivos fallidos. NULL en filas viejas = 0 (usar COALESCE al leer).
  retryCount: integer("retryCount").default(0),
  // JSON { status, code, kind, message, at }: último error de sync para clasificar y mostrar motivo.
  lastSyncError: text("lastSyncError"),
  // epoch ms: no reintentar automáticamente antes de este instante (backoff). Un centinela muy
  // grande marca "sin auto-retry" (terminal o reintentos agotados); el reintento manual lo limpia.
  nextRetryAt: integer("nextRetryAt"),
  // ISO: marca de última exportación JSON. Habilita el descarte manual (nunca automático).
  exportedAt: text("exportedAt"),
  // Evento publico al que pertenece el arbol si se registro/adopto en modo prueba (null en modo
  // normal). Se estampa desde StorageService.getEventId() al insertar. integer() plano => afinidad
  // INTEGER en la runtime migration, que la agrega con ALTER TABLE ADD COLUMN.
  eventId: integer("eventId"),
}, (table) => [
  // (tenantId, syncStatus) es EXACTAMENTE el predicado de getLocalTrees/getLocalTreeCount/
  // myRecordsCount y del barrido de la cola de sync: sin el compuesto, cada apertura de
  // "Mis Registros" y cada ciclo de sync hacían full-scan de la tabla.
  index("idx_arbol_local_tenant_sync").on(table.tenantId, table.syncStatus),
]);

// Cache de DETALLE COMPLETO de un árbol sincronizado, descargado bajo demanda desde
// el backend (GET /feature/:id + /tree-photos) para poder editarlo offline sin perder
// datos. Es SOLO LECTURA: no es la fila editable (esa es tb_arbol_local). Un árbol está
// "listo para editar" únicamente si existe aquí una fila fresca (detailUpdatedAt >=
// tb_arbol.fecha_actualizo). Scope por tenant.
export const tb_arbol_detalle_local = sqliteTable("tb_arbol_detalle_local", {
  id_a: text("id_a").primaryKey(),                 // UUID remoto (36 chars) → globalmente único
  tenantId: integer("tenantId"),
  detalleForm: text("detalleForm").notNull(),      // JSON RegisterTreeForm (salida de transformServerToForm)
  photoUris: text("photoUris"),                    // JSON string[] de URLs del servidor
  // true solo si getTreePhotos respondió con éxito (lista vacía válida). Si la llamada
  // falló, NO se persiste la fila → el árbol no queda "listo" (evita que el sync borre
  // fotos remotas vía reconcileTreePhotos con una lista no autoritativa).
  photosLoaded: integer("photosLoaded", { mode: 'boolean' }).default(false),
  // true solo si /feature devolvió la forma COMPLETA (attributes + inconveniences + especie/sitio).
  // Distingue una descarga estructuralmente completa de una respuesta parcial; sin esto el árbol
  // no queda "listo" para editar (evita abrir el formulario con datos incompletos).
  detailComplete: integer("detailComplete", { mode: 'boolean' }).default(false),
  detailUpdatedAt: integer("detailUpdatedAt"),     // epoch ms: snapshot de tb_arbol.fecha_actualizo al descargar
  fetchedAt: integer("fetchedAt"),                 // epoch ms: cuándo se descargó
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

// Cola durable de cambios de estado (deshabilitar/rehabilitar) de árboles del servidor.
// Offline-first: la UI encola la acción aquí; el sync la envía al backend
// (PUT /tree/delete | /tree/enable), actualiza el espejo (tb_arbol) y borra la entrada al confirmar.
// PK por treeId (id_a del servidor): una sola acción pendiente por árbol (last-wins).
export const tb_tree_status_change_local = sqliteTable("tb_tree_status_change_local", {
  treeId: text("treeId").primaryKey(),             // id_a del servidor
  tenantId: integer("tenantId"),
  action: text("action").notNull(),                // 'disable' | 'enable'
  reason: text("reason"),                          // motivo del eliminado lógico (nullable)
  createdAt: integer("createdAt"),                 // epoch ms
});
