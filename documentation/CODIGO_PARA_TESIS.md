# Fragmentos de código para el capítulo de Resultados

Selección de las secciones del código de **Árbol Ec** (app móvil) que conviene mostrar en el documento de tesis. Cada fragmento demuestra un resultado concreto del trabajo: persistencia *offline-first*, sincronización bidireccional, aislamiento *multi-tenant*, trabajo colaborativo entre teléfonos y reporte ciudadano.

## Cómo usar este archivo

- **Prioridad.** ★★★ = imprescindible (10 fragmentos). ★★ = recomendado si hay espacio. ★ = opcional.
- **Formato sugerido en el documento.** Numerar cada uno como *Fragmento N* (o *Listado N*), con título, una línea de fuente (`ruta/del/archivo.ts`) y un párrafo explicativo antes o después. Fuente monoespaciada de 8 a 9 pt. No incluir más de 40 líneas por fragmento; los fragmentos de abajo ya están recortados a ese tamaño y las omisiones se marcan con `// …`.
- **Relación con los diagramas.** Cada fragmento indica qué diagrama de `documentation/diagrams/` lo acompaña, para que el texto, la figura y el código se refuercen.
- **Qué se dejó fuera a propósito.** Pantallas React, estilos, navegación, hooks y configuración: no demuestran resultados del diseño y ocupan espacio. Los fragmentos elegidos son lógica de dominio e infraestructura.
- **Texto para el documento.** La sección *Qué demuestra* de cada fragmento está redactada para que la adaptes directamente como párrafo explicativo.

Orden sugerido: sigue el flujo de la app (guardar local → bajar catálogos → subir registros → tenant → colaborativo → reporte ciudadano).

---

## A. Persistencia local (*offline-first*)

### Fragmento 1 ★★★ — Esquema de la tabla de borradores locales

**Fuente:** `src/db/schema/local_drafts.ts` (definición de `tb_arbol_local`, recortada a las columnas relevantes).
**Diagrama relacionado:** modelo de dominio (bloque *Inventario del árbol*) y diagrama de clases («entity» ArbolLocal).

**Qué demuestra.** La app no depende del servidor para registrar: cada árbol se guarda en SQLite con un identificador UUID generado en el teléfono (`id_a`), el tenant al que pertenece, el estado de sincronización (`syncStatus`) y la metadata de reintentos (`retryCount`, `lastSyncError`, `nextRetryAt`). El índice compuesto por tenant y estado es el que usan las consultas de "Mis registros" y de la cola de envío.

```ts
export const tb_arbol_local = sqliteTable("tb_arbol_local", {
  idInterno: integer("idInterno").primaryKey({ autoIncrement: true }),
  id_a: text("id_a").notNull(),                 // UUID generado en el móvil (clave de idempotencia)
  codigo: text("codigo").notNull(),
  colectorRegistro: text("colectorRegistro").notNull(),
  idEspecie: integer("idEspecie").notNull(),
  idSitio: integer("idSitio").notNull(),
  comentario: text("comentario"),
  foto: text("foto"),
  fechaRegistro: text("fechaRegistro").default(sql`(datetime('now', 'localtime'))`),
  vivo: integer("vivo", { mode: 'boolean' }).default(true),
  estadoRegistro: text("estadoRegistro").default("no_verificado"),
  sincronizado: integer("sincronizado", { mode: 'boolean' }).default(false),
  fechaSincronizacion: text("fechaSincronizacion"),
  totalSincronizaciones: integer("totalSincronizaciones").default(0),
  // Códigos Plus Code propuestos por el móvil y confirmados por el servidor
  googleCode: text("googleCode"),
  googleCodeSuffix: text("googleCodeSuffix"),
  codigoFinal: text("codigoFinal"),
  // Multi-tenant y sincronización
  tenantId: integer("tenantId"),
  remoteTreeId: text("remoteTreeId"),
  syncStatus: text("syncStatus").default("pending_full"),
  syncedPhotoUris: text("syncedPhotoUris"),
  principalPhotoUri: text("principalPhotoUri"),
  // Resiliencia de envío (política de reintentos)
  retryCount: integer("retryCount").default(0),
  lastSyncError: text("lastSyncError"),       // JSON { status, code, kind, message, at }
  nextRetryAt: integer("nextRetryAt"),        // epoch ms: no reintentar antes de este instante
  exportedAt: text("exportedAt"),
  eventId: integer("eventId"),                // modo prueba (null = árbol real)
  // …
}, (table) => [
  index("idx_arbol_local_tenant_sync").on(table.tenantId, table.syncStatus),
]);
```

### Fragmento 2 ★★ — Migración del esquema por reflexión

**Fuente:** `src/db/runtimeMigration.ts` (funciones `calculateSchemaDiff` y `applyMissingColumns`, recortadas).
**Diagrama relacionado:** diagrama de paquetes (capa *Infraestructura → Base de datos local*).

**Qué demuestra.** Al actualizar la app, el esquema en el dispositivo se alinea con las definiciones de Drizzle sin perder datos: se leen las columnas reales con `PRAGMA table_info`, se calculan las faltantes y se aplican solo `ALTER TABLE ADD COLUMN`. Nunca se hace `DROP` de tablas con datos del usuario.

```ts
const getActualColumns = (db: SQLite.SQLiteDatabase, tableName: string): string[] => {
  try {
    const result = db.getAllSync<ColumnInfo>(`PRAGMA table_info(${tableName})`);
    return result.map(col => col.name);
  } catch {
    return [];
  }
};

const calculateSchemaDiff = (db: SQLite.SQLiteDatabase): SchemaInspection => {
  const diffs: SchemaDiff[] = [];
  for (const table of SCHEMA_TABLES) {
    const tableName = getTableConfig(table).name;
    const expectedColumns = getExpectedColumns(table);
    const actualColumnNames = getActualColumns(db, tableName);

    if (actualColumnNames.length === 0) {
      // La tabla no existe: se crea a partir del esquema Drizzle
      const createCols = expectedColumns.map(c => `${c.name} ${c.sqlType}` /* … PK, NOT NULL, DEFAULT */).join(', ');
      db.execSync(`CREATE TABLE IF NOT EXISTS ${tableName} (${createCols})`);
      continue;
    }

    const missingColumns = expectedColumns.filter(col => !actualColumnNames.includes(col.name));
    if (missingColumns.length > 0) diffs.push({ tableName, missingColumns });
  }
  return { diffs /* … */ };
};

const applyMissingColumns = (db: SQLite.SQLiteDatabase, diffs: SchemaDiff[]): ApplyResult => {
  for (const diff of diffs) {
    for (const column of diff.missingColumns) {
      try {
        db.execSync(`ALTER TABLE ${diff.tableName} ADD COLUMN ${column.name} ${column.sqlType}`);
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) { /* registrar fallo */ }
      }
    }
  }
  // …
};
```

### Fragmento 3 ★★★ — Guardado local de un árbol con tenant obligatorio

**Fuente:** `src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts` (clase `MissingActiveTenantError` e inicio de `saveLocalTreeWithSyncStatus`).
**Diagrama relacionado:** secuencia 2 (registro sin Internet) y diagrama de clases (LocalTreeService).

**Qué demuestra.** El registro se persiste en una sola transacción SQLite (sitio, árbol, características e inconvenientes) y queda con estado `pending_full` a la espera de red. Un árbol nunca se guarda sin tenant activo: se lanza una excepción propia para evitar filas huérfanas invisibles. El UUID generado aquí viaja luego al servidor como clave de idempotencia.

```ts
export class MissingActiveTenantError extends Error {
  constructor() {
    super('No hay un tenant activo. Selecciona o activa un tenant antes de registrar.');
    this.name = 'MissingActiveTenantError';
  }
}

const saveLocalTreeWithSyncStatus = async (
  form: RegisterTreeForm,
  syncStatus: LocalTreeSyncStatus,
  remoteTreeId?: string | null,
  codePayload?: Partial<TreeCodePayload> | null,
  options?: { fromCorrection?: boolean; adoptedForEdit?: boolean; forcedTreeId?: string },
): Promise<number> => {
  const resolvedCodes = resolveTreeCodes(form, codePayload);
  const [persistedPhotoUris, tenantId, publicMode] = await Promise.all([
    persistLocalPhotoUris(form.photoUris),
    StorageService.getSelectedTenantId(),
    StorageService.getPublicMode(),
  ]);
  // Sin tenant activo NO se persiste: una fila con tenantId=null queda invisible en "Mis Registros".
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) {
    throw new MissingActiveTenantError();
  }
  const sessionEventId = publicMode ? await StorageService.getEventId() : null;

  const newTreeId = await getDb().transaction(async (tx) => {
    // forcedTreeId reutiliza el id_a (clave de idempotencia) cuando el alta online falló con
    // resultado ambiguo: el reintento envía la MISMA clave y el backend deduplica.
    const treeUUID = options?.forcedTreeId ?? generateUUID();
    const mappedFeatures = mapFormToFeatures(form);
    const mappedInconveniences = mapFormToInconveniences(form);

    const [site] = await tx.insert(tb_sitio_local).values({
      idArbol: treeUUID, nombre: form.sitio, acronimoSitio: 'GPS',
      idTipoZona: form.ejeVerdeId ?? null, idTipoSitio: form.emplazamientoId ?? null, habilitado: true,
    }).returning({ id: tb_sitio_local.id_s });

    const [newTree] = await tx.insert(tb_arbol_local).values({
      id_a: treeUUID,
      // … resto de columnas del formulario, tenantId, syncStatus, eventId: sessionEventId
    }).returning({ id: tb_arbol_local.idInterno });
    // … inserción de tb_caracteristica_local y tb_inconveniente_local (contenido JSON)
    return newTree.id;
  });
  return newTreeId;
};
```

---

## B. Sincronización descendente (servidor → teléfono)

### Fragmento 4 ★★★ — Contrato de repositorio sincronizable

**Fuente:** `src/sync/SyncableRepository.ts` (clase abstracta, método `sync` recortado).
**Diagrama relacionado:** diagrama de clases (SyncableRepository y sus subclases).

**Qué demuestra.** Todos los catálogos (familias, especies, sitios, secciones, árboles del tenant, etc.) comparten un único algoritmo de sincronización incremental. Cada recurso solo implementa cómo descargar (`fetchRemote`) y cómo persistir (`upsertAll`); la clase base decide si está vencido comparando versiones y pide solo los cambios desde la última fecha (`since`).

```ts
export abstract class SyncableRepository<TRemote, TLocal> {
  abstract readonly resourceName: string
  abstract readonly remoteEndpoint: string

  protected abstract fetchRemote(since?: string, options?: SyncRepositoryOptions): Promise<TRemote[]>
  protected abstract upsertAll(records: TRemote[], options?: SyncRepositoryOptions): Promise<void>

  async getVersionKey(): Promise<string> {
    return this.resourceName
  }

  /** Sincroniza este recurso si la versión remota difiere de la local. Lo invoca SyncCoordinator. */
  async sync(
    remoteVersion: ResourceVersion,
    localVersion?: ResourceVersion | null,
    options: SyncRepositoryOptions = {},
  ): Promise<SyncResult> {
    const resolvedLocalVersion =
      localVersion === undefined
        ? await LocalVersionStore.get(await this.getVersionKey())
        : localVersion
    const isStale = !resolvedLocalVersion || resolvedLocalVersion.version !== remoteVersion.version

    if (!isStale) {
      return { resource: this.resourceName, synced: 0, skipped: true }
    }

    try {
      const since = resolvedLocalVersion?.updatedAt      // sin fecha previa → descarga completa
      const isFullSync = !since
      const records = await this.fetchRemote(since, { ...options, isFullSync })
      await this.upsertAll(records, { ...options, isFullSync })

      SyncEventBus.emit('sync:item-done', { resource: this.resourceName, count: records.length })
      return { resource: this.resourceName, synced: records.length, skipped: false }
    } catch (err: any) {
      SyncEventBus.emit('sync:error', { resource: this.resourceName, error: err.message ?? 'Unknown error' })
      return { resource: this.resourceName, synced: 0, skipped: false, error: err.message }
    }
  }
}
```

### Fragmento 5 ★★★ — Orquestación del pull con dependencias entre recursos

**Fuente:** `src/sync/SyncCoordinator.ts` (`RESOURCE_DEPENDENCIES`, `SyncCoordinator.sync` y dos tramos de `runSync`).
**Diagrama relacionado:** diagrama de clases (SyncCoordinator) y secuencia 2.

**Qué demuestra.** El coordinador consulta un manifiesto de versiones del servidor, decide qué recursos están vencidos y los sincroniza respetando la cadena de claves foráneas (familias antes que especies, especies antes que árboles). Corre en una cola en serie y aborta si el tenant cambió mientras esperaba, lo que evita que dos sincronizaciones escriban las mismas tablas a la vez.

```ts
const RESOURCE_DEPENDENCIES: Record<string, string[]> = {
  species:        ['families'],
  pseudonyms:     ['species'],
  site_tenants:   ['sites', 'zone_types', 'site_types'],
  site_sections:  ['site_tenants'],
  category_types: ['categories'],
  trees:          ['species', 'sites', 'site_tenants', 'site_sections'],
}

export const SyncCoordinator = {
  sync(scope?: string[], options: SyncCoordinatorOptions = {}): Promise<SyncResult[]> {
    const requestedRevision = getTenantContextRevision()
    const requestedWhileChanging = isTenantChangeActive()
    return enqueueSync(async () => {
      if (requestedWhileChanging || requestedRevision !== getTenantContextRevision()) {
        throw new TenantContextBusyError('El tenant cambió mientras la sincronización esperaba.')
      }
      const releaseContext = tryAcquireTenantDataAccess()
      if (!releaseContext) throw new TenantContextBusyError()
      try {
        return await runSync(scope, options)
      } finally {
        releaseContext()
      }
    })
  },
}

async function runSync(scope?: string[], options: SyncCoordinatorOptions = {}): Promise<SyncResult[]> {
  // … comprobación de red y descarga del manifiesto (GET /sync/manifest)
  const localVersions = await LocalVersionStore.getAll()
  const targets: SyncTarget[] = []
  for (const repo of repositories) {                       // el orden del arreglo respeta la cadena FK
    if (scope && !scope.includes(repo.resourceName)) continue
    const remote = manifest.resources[repo.resourceName]
    if (!remote) continue
    const versionKey = await repo.getVersionKey()
    const local = localVersions[versionKey] ?? null
    if (!local || local.version !== remote.version) {
      targets.push({ repo, versionKey, remote, local })
    }
  }
  // …
  for (const target of targets) {
    // Bloqueo de prerrequisitos: no ejecutar si una dependencia falló
    const deps = RESOURCE_DEPENDENCIES[target.repo.resourceName] ?? []
    const failedDep = deps.map(dep => syncResults.find(r => r.resource === dep)).find(r => r?.error)
    if (failedDep) {
      syncResults.push({ resource: target.repo.resourceName, synced: 0, skipped: false,
        error: `Prereq fallido: ${failedDep.resource} — ${failedDep.error}` })
      continue
    }
    const result = await target.repo.sync(target.remote, target.local, { /* … */ })
    syncResults.push(result)
    // …
  }
  return syncResults
}
```

### Fragmento 6 ★★ — Versiones locales con alcance por tenant y contrato de datos

**Fuente:** `src/sync/LocalVersionStore.ts` (constantes y `getAll`) y `src/sync/repositories/TenantTreeRepository.ts` (`getVersionKey`).
**Diagrama relacionado:** diagrama de clases (LocalVersionStore, TenantTreeRepository).

**Qué demuestra.** Las versiones descargadas se guardan por recurso y, para los árboles, por tenant (`trees:tenant:<id>`), de modo que cambiar de municipio no reutiliza datos de otro. El *contrato* `TREE_CONTRACT_VERSION` fuerza una descarga completa única cuando cambia la forma del payload, resolviendo el problema de instalaciones antiguas que nunca volverían a bajar los campos nuevos.

```ts
const STORAGE_KEY = '@arbolec:sync_versions'
const TREE_CONTRACT_KEY = '@arbolec:sync_contract:trees'
// v13: fotos del árbol en el espejo. Fuerza una descarga completa para recuperar
// también fotos de registros antiguos.
const TREE_CONTRACT_VERSION = 'tenant_locations_v13'

export interface ResourceVersion {
  version: string
  updatedAt: string
  count: number
}

export const LocalVersionStore = {
  async getAll(): Promise<VersionMap> {
    const [[, raw], [, treeContract]] = await AsyncStorage.multiGet([STORAGE_KEY, TREE_CONTRACT_KEY])
    const versions = raw ? (JSON.parse(raw) as VersionMap) : {}

    if (treeContract !== TREE_CONTRACT_VERSION) {
      deleteResourceVersions(versions, 'trees')          // invalida 'trees' y 'trees:tenant:*'
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(versions))
      await AsyncStorage.setItem(TREE_CONTRACT_KEY, TREE_CONTRACT_VERSION)
    }
    return versions
  },
  // … get, setAll, invalidate, clear
}

// TenantTreeRepository.ts
export class TenantTreeRepository extends SyncableRepository<RemoteTree, typeof tb_arbol.$inferInsert> {
  readonly resourceName = 'trees'
  readonly remoteEndpoint = API_CONFIG.TREE.TENANT_LOCATIONS

  async getVersionKey(): Promise<string> {
    const tenantId = await StorageService.getSelectedTenantId()
    return tenantId ? `${this.resourceName}:tenant:${tenantId}` : this.resourceName
  }
  // …
}
```

### Fragmento 7 ★★ — Guardia de integridad referencial al bajar árboles

**Fuente:** `src/sync/repositories/TenantTreeRepository.ts` (`upsertAll`, tramo de la guardia FK, recortado).
**Diagrama relacionado:** diagrama de clases (TenantTreeRepository, SyncSkipService).

**Qué demuestra.** Un árbol cuya especie o sección aún no existe en el catálogo local no aborta toda la preparación del tenant: se omite, se registra en `tb_arbol_sync_skip` para diagnóstico y aterriza en una sincronización posterior. Esto resolvió fallos de preparación en campo por catálogos incompletos.

```ts
await getDb().transaction(async (tx) => {
  const skippedOrphanIds = new Set<string>()
  const activeRecords = records.filter(r => r.habilitado && !r.deleted_at)
  if (activeRecords.length > 0) {
    const uniqueSectionIds = [...new Set(activeRecords.map(r => r.idSitioSeccion))]
    const uniqueSpeciesIds = [...new Set(activeRecords.map(r => r.idEspecie))]

    const existingSections = await tx.select({ id_ss: tb_sitio_seccion.id_ss })
      .from(tb_sitio_seccion).where(inArray(tb_sitio_seccion.id_ss, uniqueSectionIds))
    const existingSpecies = await tx.select({ id_e: tb_especie.id_e })
      .from(tb_especie).where(inArray(tb_especie.id_e, uniqueSpeciesIds))

    const missingSectionSet = new Set(uniqueSectionIds.filter(id => !existingSections.some(s => s.id_ss === id)))
    const missingSpeciesSet = new Set(uniqueSpeciesIds.filter(id => !existingSpecies.some(s => s.id_e === id)))

    if (missingSectionSet.size > 0 || missingSpeciesSet.size > 0) {
      const isOrphan = (r: RemoteTree): boolean =>
        Boolean(r.habilitado) && !r.deleted_at &&
        (missingSectionSet.has(r.idSitioSeccion) || missingSpeciesSet.has(r.idEspecie))

      const skipped = records.filter(isOrphan)
      skipped.forEach(r => skippedOrphanIds.add(r.id_a))

      // Persistir los omitidos para medir cobertura y distinguir la causa
      const orphansToRecord: SyncSkipOrphan[] = skipped.map(r => ({
        id_a: r.id_a, idEspecie: r.idEspecie, idSitioSeccion: r.idSitioSeccion,
        reason: missingSpeciesSet.has(r.idEspecie) ? 'missingSpecies' : 'missingSection',
      }))
      await SyncSkipService.recordSkips(tx, { tenantId: selectedTenantId, orphans: orphansToRecord })

      records = records.filter(r => !isOrphan(r))
    }
  }
  // … upsert de los árboles válidos y reconciliación de los que ya no vienen del servidor
})
```

---

## C. Sincronización ascendente (teléfono → servidor)

### Fragmento 8 ★★★ — Gestor de envío de registros pendientes

**Fuente:** `src/services/SyncManager.ts` (`syncPendingTrees` y `performPendingSync`) y `localTreeService.ts` (`getPendingLocalTreeIdsByTenant`).
**Diagrama relacionado:** secuencia 2 y diagrama de clases (SyncManager «singleton»).

**Qué demuestra.** El envío es un singleton con exclusión mutua reservada antes del primer `await`, así nunca hay dos envíos simultáneos del mismo árbol. Verifica que el JWT tenga tenant y que coincida con el tenant seleccionado localmente, y la consulta de pendientes aplica en SQL el filtro de tenant, los estados pendientes y la ventana de *backoff* (`nextRetryAt`).

```ts
class SyncManagerClass {
  private _syncClaimed = false;   // reserva previa al primer await: evita envíos duplicados
  private _isSyncing = false;
  // …

  async syncPendingTrees(): Promise<number> {
    if (this._syncClaimed) return 0;
    const releaseContext = tryAcquireTenantDataAccess();
    if (!releaseContext) {
      this.emit({ type: 'syncInfo', info: 'tenantContextChanging' });
      return 0;
    }
    this._syncClaimed = true;
    try {
      return await this.performPendingSync();
    } finally {
      this._syncClaimed = false;
      releaseContext();
    }
  }

  private async performPendingSync(): Promise<number> {
    const isOnline = await hasInternetConnection();
    if (!isOnline) return 0;

    const tenantId = await getTenantIdFromToken();          // el JWT debe traer tenant
    if (!tenantId) { this.emit({ type: 'syncError', error: 'tenantRequired' }); return 0; }

    const selectedTenantId = await StorageService.getSelectedTenantId();
    if (selectedTenantId && selectedTenantId !== tenantId) {   // evita cruces de contexto
      this.emit({ type: 'syncInfo', info: 'tenantContextMismatch', activeTenantId: tenantId, selectedTenantId });
      return 0;
    }

    const pendingIds = await getPendingLocalTreeIdsByTenant(tenantId);
    // … por cada id: syncLocalTree(id) → recordSyncSuccess / recordSyncFailure
  }
}
export const SyncManager = new SyncManagerClass();

// localTreeService.ts
export const getPendingLocalTreeIdsByTenant = async (tenantId: number): Promise<number[]> => {
  const now = Date.now();
  const rows = await getDb().select({ id: tb_arbol_local.idInterno })
    .from(tb_arbol_local)
    .where(and(
      eq(tb_arbol_local.sincronizado, false),
      eq(tb_arbol_local.tenantId, tenantId),
      or(
        isNull(tb_arbol_local.syncStatus),
        eq(tb_arbol_local.syncStatus, 'pending_full'),
        eq(tb_arbol_local.syncStatus, 'pending_photos'),
        eq(tb_arbol_local.syncStatus, 'pending_update'),
      ),
      // Backoff: excluir los que aún no vencen su próxima ventana de reintento
      sql`CAST(COALESCE(${tb_arbol_local.nextRetryAt}, 0) AS INTEGER) <= ${now}`,
    ))
    .orderBy(
      sql`CASE WHEN ${tb_arbol_local.syncStatus} = 'pending_full' THEN 0
               WHEN ${tb_arbol_local.syncStatus} = 'pending_update' THEN 1 ELSE 2 END`,
      tb_arbol_local.fechaRegistro,
    );
  return rows.map((row) => row.id);
};
```

### Fragmento 9 ★★ — Envío completo de un registro al servidor

**Fuente:** `src/modules/drawer/presentation/screens/RegisterTree/data/registerService.ts` (`submitFullRegistration`, recortado).
**Diagrama relacionado:** secuencia 2 (desenlaces *aceptado* y *fotos pendientes*).

**Qué demuestra.** El alta en el servidor se hace con una sola llamada `register-complete` que lleva el código Plus Code propuesto por el móvil y la clave de idempotencia `clientRequestId` (el UUID local), de modo que un reenvío tras un corte de red no duplica el árbol. Si el árbol se creó pero las fotos no subieron, se lanza `PendingPhotoUploadError` y el registro queda en estado `pending_photos` en lugar de reintentarse completo.

```ts
export const submitFullRegistration = async (
  formData: RegisterTreeForm,
  freshCode: ResolvedTreeCode,
  options?: { requirePhotoUpload?: boolean; clientRequestId?: string }
): Promise<SubmitFullRegistrationResult> => {
  const headers = await getAuthHeaders();
  const uploadablePhotoUris = getUploadablePhotoUris(formData.photoUris).slice(0, MAX_TREE_PHOTOS);

  const categoryTypes = (await fetchCategoryTypes(headers)).res;
  const { specieId } = await resolveServerTaxonomy(formData, headers);   // crea familia/especie si son locales
  const inconveniencesBody = buildInconveniencesBody(formData, categoryTypes);

  const completeBody = {
    lat: formData.lat, lng: formData.lng, specieId,
    sitio: formData.sitio, acronimoSitio: 'GPS', seccion: 'S1',
    colector: formData.colector, comentario: formData.comentario,
    vivo: formData.estadoActual === 'Vivo',
    inconveniences: Object.keys(inconveniencesBody).length > 0 ? inconveniencesBody : undefined,
    dap: formData.diametro, ht: formData.alturaTotal, cap: formData.circunferencia,
    // … resto de variables dasométricas y fitosanitarias
    // Código propuesto por el móvil: el backend valida y confirma
    googleCode: freshCode.googleCode,
    googleCodeSuffix: freshCode.googleCodeSuffix ?? undefined,
    codigoFinal: freshCode.codigoFinal,
    // Clave de idempotencia (id_a estable del borrador): el backend deduplica reenvíos
    ...(options?.clientRequestId ? { clientRequestId: options.clientRequestId } : {}),
  };

  const completeResponse = await apiFetch<RegisterCompleteApiResponse>(
    API_CONFIG.TREE.REGISTER_COMPLETE,
    { method: 'POST', body: JSON.stringify(completeBody) },
    headers,
  );
  const registrationCodes = parseRegisterCompleteTree(completeResponse.tree, freshCode.googleCode);
  const treeId = registrationCodes.treeId;
  if (!treeId) throw new Error('No se pudo obtener el ID del árbol.');

  await registerNewPseudonymIfNeeded(formData, specieId, headers);

  let photoUpload: TreePhotosUploadResponse | null = null;
  if (uploadablePhotoUris.length > 0) {
    try {
      photoUpload = await registerTreePhotos(treeId, uploadablePhotoUris, { principalUri });
    } catch (photoError) {
      if (options?.requirePhotoUpload) {
        // El árbol ya existe en el servidor: estado intermedio reintentable solo para las fotos
        throw new PendingPhotoUploadError({ treeId, ...registrationCodePayload,
          expectedPhotoCount: uploadablePhotoUris.length, confirmedPhotoCount: 0,
          pendingPhotoUris: uploadablePhotoUris, cause: photoError });
      }
    }
  }
  return { treeId, /* … códigos confirmados */ photoUpload };
};
```

### Fragmento 10 ★★★ — Clasificación de errores y reintentos con *backoff* exponencial

**Fuente:** `src/utils/classifySyncError.ts` (`classifySyncError`, recortado) y `src/services/treeSyncRetryService.ts` (`recordSyncFailure`).
**Diagrama relacionado:** secuencia 2 (desenlaces *reintento* y *rechazo definitivo*) y diagrama de clases (enum SyncErrorKind).

**Qué demuestra.** Cada fallo de envío se clasifica en transitorio (red, 5xx), terminal por conflicto (400/422/409), terminal por eliminación o terminal por tenant (403). Solo los transitorios se reintentan automáticamente, con espera de 1, 2, 4, 8 y 16 minutos; al quinto fallo o ante un error terminal el árbol pasa a "necesita atención" y el técnico decide (reintento manual, exportar JSON o descartar). Así ningún registro se pierde ni se reintenta para siempre.

```ts
export type SyncErrorKind = 'transient' | 'terminal_conflict' | 'terminal_deleted' | 'terminal_tenant';

export const classifySyncError = (error: unknown): ClassifiedSyncError => {
  if (errorName(error) === 'CrossTenantTreeError') {
    return { kind: 'terminal_tenant', autoRetry: false, status: 403, code: 'crossTenant', message: errorMessage(error, '…') };
  }
  if (errorName(error) === 'PendingPhotoUploadError') {
    return { kind: 'transient', autoRetry: true, status: null, code: 'pendingPhotos', message: errorMessage(error, '…') };
  }
  if (isApiError(error)) {
    const status = error.status ?? null;
    const code = error.body?.error ?? null;
    const message = error.body?.userMessage ?? errorMessage(error, 'Error al sincronizar el árbol.');
    if (error.retryable) return { kind: 'transient', autoRetry: true, status, code, message };   // timeout / red / 5xx
    if (status === 403) return { kind: 'terminal_tenant', autoRetry: false, status, code, message };
    if (status === 409 && code === 'treeDeleted') return { kind: 'terminal_deleted', autoRetry: false, status, code, message };
    return { kind: 'terminal_conflict', autoRetry: false, status, code, message };   // 400, 422, otros 409
  }
  // Error local/desconocido: transitorio para no descartar datos por un fallo temporal
  return { kind: 'transient', autoRetry: true, status: null, code: null, message: errorMessage(error, '…') };
};

// treeSyncRetryService.ts
export const MAX_AUTO_RETRIES = 5;
const BACKOFF_BASE_MS = 60_000;          // 1 min
const BACKOFF_MAX_MS = 16 * 60_000;      // 16 min (1→2→4→8→16)
export const RETRY_SENTINEL_NEXT_AT = 9_999_999_999_999;   // excluye del auto-retry hasta reintento manual

export const recordSyncFailure = async (idInterno: number, error: unknown): Promise<void> => {
  const classified = classifySyncError(error);
  const now = Date.now();
  const lastSyncError = JSON.stringify({ status: classified.status, code: classified.code,
    kind: classified.kind, message: classified.message, at: now });

  if (classified.kind === 'terminal_tenant') {   // no es error de datos: no penaliza
    await getDb().update(tb_arbol_local).set({ lastSyncError, nextRetryAt: now + BACKOFF_BASE_MS }).where(where(idInterno));
    return;
  }
  if (!classified.autoRetry) {                   // terminal duro: "necesita atención" inmediato
    await getDb().update(tb_arbol_local)
      .set({ retryCount: MAX_AUTO_RETRIES, lastSyncError, nextRetryAt: RETRY_SENTINEL_NEXT_AT }).where(where(idInterno));
    return;
  }
  // Transitorio: contar y reprogramar con backoff exponencial
  const [row] = await getDb().select({ retryCount: tb_arbol_local.retryCount }).from(tb_arbol_local).where(where(idInterno));
  const nextCount = Math.max(0, Number(row?.retryCount ?? 0)) + 1;
  const exhausted = nextCount >= MAX_AUTO_RETRIES;
  const delay = Math.min(BACKOFF_BASE_MS * 2 ** (nextCount - 1), BACKOFF_MAX_MS);
  await getDb().update(tb_arbol_local)
    .set({ retryCount: nextCount, lastSyncError, nextRetryAt: exhausted ? RETRY_SENTINEL_NEXT_AT : now + delay })
    .where(where(idInterno));
};
```

### Fragmento 11 ★★ — Disparadores automáticos del envío (red y segundo plano)

**Fuente:** `src/services/SyncProvider.tsx` (escucha de NetInfo) y `src/services/backgroundSyncTask.ts` (tarea de sistema).
**Diagrama relacionado:** secuencia 2 ("horas después vuelve Internet") y diagrama de despliegue.

**Qué demuestra.** La sincronización no requiere acción del usuario: al recuperarse la conexión o al volver la app a primer plano se dispara el envío, y una tarea registrada en el sistema operativo lo ejecuta cada 15 minutos aun con la app cerrada, solo por Wi-Fi para no consumir datos móviles.

```tsx
// SyncProvider.tsx — reacción al cambio de red (sin polling)
useEffect(() => {
  const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      void processTreeStatusChangeQueue();           // cola de deshabilitar/rehabilitar
      if (autoSyncRef.current && !SyncManager.isSyncing) {
        SyncManager.runFullSyncCycle();
      }
    }
  });
  return unsubscribe;
}, [flushFeedbackIfNeeded]);

// backgroundSyncTask.ts — tarea del sistema operativo
export const BACKGROUND_SYNC_TASK = 'ARBOLEC_BACKGROUND_SYNC';

TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    const autoSyncValue = await AsyncStorage.getItem('autoSyncEnabled');
    if (autoSyncValue !== 'true') return BackgroundTask.BackgroundTaskResult.Success;

    const netState = await NetInfo.fetch();          // solo por Wi-Fi en segundo plano
    if (!netState.isConnected || netState.type !== 'wifi') return BackgroundTask.BackgroundTaskResult.Success;

    await SyncManager.initialize();
    await SyncManager.syncPendingTrees();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundSync(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK)) return;
  await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, {
    minimumInterval: 15 * 60,                        // mínimo del SO en ambas plataformas
  });
}
```

### Fragmento 12 ★ — Subida de fotos por `multipart/form-data`

**Fuente:** `src/utils/multipartUpload.ts` (`postMultipart`).
**Diagrama relacionado:** diagrama de clases («utility» MultipartUpload).

**Qué demuestra.** Las fotos se suben desde su URI con `XMLHttpRequest` nativo, sin cargarlas en memoria JavaScript, con progreso y tiempo de espera. Resuelve una limitación concreta de Expo, cuyo `fetch` rechaza archivos por URI. Útil si el documento discute el manejo de memoria con fotos de hasta 6 por árbol.

```ts
export const postMultipart = (url: string, formData: FormData, options: MultipartOptions = {}): Promise<MultipartResponse> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;        // 120 s
    request.setRequestHeader('Accept', 'application/json');
    Object.entries(options.headers ?? {}).forEach(([name, value]) => {
      if (name.toLowerCase() !== 'content-type') request.setRequestHeader(name, value);   // RN genera el boundary
    });
    if (options.onProgress && request.upload) {
      request.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) options.onProgress?.(Math.min(1, event.loaded / event.total));
      };
    }
    request.onload = () => {
      const text = request.responseText ?? '';
      let body: any = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = null; }
      resolve({ status: request.status, ok: request.status >= 200 && request.status < 300, text, body });
    };
    request.onerror = () => reject(new ApiError(0, { retryable: true }, 'No se pudo conectar con el servidor'));
    request.ontimeout = () => reject(new ApiError(0, { retryable: true }, 'Tiempo de espera agotado', true));
    request.send(formData);
  });
```

---

## D. Multi-tenant

### Fragmento 13 ★★★ — Activación del tenant y lectura del tenant desde el JWT

**Fuente:** `src/modules/auth/data/authService.ts` (`activateTenant`, `getTenantIdFromToken`).
**Diagrama relacionado:** diagrama de clases (AuthService, Tenant) y casos de uso (Técnico → seleccionar tenant).

**Qué demuestra.** El inicio de sesión entrega un JWT sin tenant; al elegir el municipio, el servidor emite un nuevo JWT con `tenantId` embebido, que se guarda en almacenamiento seguro. Todo el código posterior (sincronización, guardado, consultas) lee el tenant del token, de modo que el servidor y el teléfono siempre coinciden sobre a qué municipio pertenecen los datos.

```ts
export const activateTenant = async (
  tenantId: number,
  options: { signal?: AbortSignal } = {},
): Promise<{ token: string } | null> => {
  try {
    const token = await SecureStorage.getToken();
    if (!token) return null;

    const response = await fetch(API_CONFIG.AUTH.ACTIVATE_TENANT, {
      signal: options.signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tenantId }),
    });
    if (!response.ok) return null;

    const data = await response.json();
    if (data.token) {
      await SecureStorage.setToken(data.token);           // JWT con tenantId embebido
      await StorageService.saveToken(data.token);
      await StorageService.saveSelectedTenantId(tenantId);
    }
    return data;
  } catch {
    return null;
  }
};

export const getTenantIdFromToken = async (): Promise<number | null> => {
  try {
    const token = await SecureStorage.getToken();
    if (!token) return null;
    const decoded = decodeJWT(token);
    return decoded?.user?.tenantId ?? null;
  } catch {
    return null;
  }
};
```

### Fragmento 14 ★★ — Exclusión mutua entre cambio de tenant y acceso a datos

**Fuente:** `src/services/tenantContextLock.ts` (archivo completo, sin la clase de error).
**Diagrama relacionado:** diagrama de clases («utility» TenantContextLock).

**Qué demuestra.** Un cerrojo de lectores y escritor en el runtime JavaScript impide que una sincronización (pull o push) empiece mientras se cambia de tenant, y viceversa. Resolvió errores de "adopción cruzada" en los que registros de un municipio quedaban asociados a otro. Es corto y se explica bien en el texto.

```ts
/** Exclusión en el runtime JS entre activar otro tenant y acceder a datos de la sesión actual. */
let dataReaders = 0;
let changingTenant = false;
let contextRevision = 0;

type Release = () => void;

export const isTenantChangeActive = (): boolean => changingTenant;
export const getTenantContextRevision = (): number => contextRevision;

/** Reserva exclusiva, síncrona y sin espera. El caller conserva el release hasta terminar. */
export function tryAcquireTenantChange(): Release | null {
  if (changingTenant || dataReaders > 0) return null;
  changingTenant = true;
  contextRevision += 1;          // invalida pulls encolados antes de empezar el cambio
  let released = false;
  return () => {
    if (released) return;
    released = true;
    changingTenant = false;
  };
}

/** Los pushes y pulls pueden coexistir; ninguno comienza durante un cambio de contexto. */
export function tryAcquireTenantDataAccess(): Release | null {
  if (changingTenant) return null;
  dataReaders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    dataReaders -= 1;
  };
}
```

---

## E. Trabajo colaborativo entre teléfonos (P2P)

### Fragmento 15 ★★★ — Transporte TCP: delimitación de mensajes y relé del líder

**Fuente:** `src/modules/collab/CollabManager.ts` (constantes, manejador de datos del servidor dentro de `startMasterSession`, `handleIncomingMessage` y `broadcast`; recortado).
**Diagrama relacionado:** secuencia 1 (colaboración entre teléfonos), despliegue (red local TCP) y diagrama de clases (CollabManager «singleton»).

**Qué demuestra.** La comunicación entre teléfonos se hace sin Internet, por TCP en el hotspot del líder (puerto 8888). Como TCP es un flujo, cada mensaje JSON se termina con el delimitador `###EOM###` y cada conexión mantiene un búfer con tope para rearmar mensajes partidos. El teléfono líder actúa como relé: reenvía a los demás colaboradores los mensajes de estado para que todos vean el mismo formulario.

```ts
const DELIMITER = '###EOM###';

/** Mensajes de un par que el líder reenvía al resto. */
const RELAYED_TYPES = new Set<CollabMessage['type']>([
  'STATE_UPDATE', 'OBS_SYNC', 'QUEUE_PUSH', 'QUEUE_UPDATE',
  'QUEUE_SECTION_DONE', 'QUEUE_EDIT_START', 'QUEUE_EDIT_END',
]);
const DEFAULT_MAX_BUFFER_CHARS = 64 * 1024 * 1024;   // búfer máximo por conexión
const HEARTBEAT_MS = 10000;
const PEER_TIMEOUT_MS = 25000;

// Dentro de startMasterSession: por cada socket cliente
socket.on('data', (data: any) => {
  this.clientLastSeen.set(clientId, Date.now());
  const buffer = (this.buffers.get(clientId) || '') + data.toString();
  const messages = buffer.split(DELIMITER);
  const rest = messages.pop() || '';                   // fragmento incompleto: espera más datos
  if (rest.length > this.maxBufferChars) {
    this.cleanupClient(clientId, true);                // protege la memoria
    return;
  }
  this.buffers.set(clientId, rest);
  messages.forEach(rawMsg => {
    if (!rawMsg.trim()) return;
    try { this.handleIncomingMessage(JSON.parse(rawMsg), clientId); }
    catch (e) { console.warn('[Collab] Error parsing master chunk:', e); }
  });
});

private handleIncomingMessage(msg: CollabMessage, clientId?: string) {
  if (!msg || typeof msg.type !== 'string') return;
  if (clientId) {
    this.clientLastSeen.set(clientId, Date.now());
    if (msg.type === 'JOIN' || msg.type === 'RECONNECT') msg.senderId = clientId;
  } else {
    this.lastMasterSeen = Date.now();
  }
  if (msg.type === 'HEARTBEAT') return;
  if (msg.type === 'FINISH_SESSION' && this.role === 'worker') this.stopSession();

  if (this.role === 'master' && clientId && RELAYED_TYPES.has(msg.type)) {
    this.broadcast(msg, clientId);                     // relé a los demás colaboradores
  }
  this.onMessageReceived?.(msg);
}

private broadcast(msg: CollabMessage, excludeClientId?: string) {
  const data = JSON.stringify(msg) + DELIMITER;
  Array.from(this.clients.entries()).forEach(([id, socket]) => {
    if (id !== excludeClientId) {
      try { socket.write(data); }
      catch { this.cleanupClient(id, true); }
    }
  });
}
```

### Fragmento 16 ★★★ — Sincronización del formulario por secciones y roles

**Fuente:** `src/modules/collab/collabSession.ts` (`buildOutgoing`, `onLocalFormChange`, `sendJob` y `handleStateUpdate`; recortado) y `collabConstants.ts` (`SYNC_DEBOUNCE_MS`).
**Diagrama relacionado:** secuencia 1 ("ambos editan el mismo árbol en paralelo") y diagrama de clases (CollabSession, RoleLock).

**Qué demuestra.** Cada teléfono envía únicamente los campos de la sección que su rol tiene asignada (georreferencial, dasométrica o fitosanitaria), con un retardo de 400 ms para agrupar cambios y sin reenviar deltas idénticos. Al recibir, se aceptan solo los campos permitidos para el rol del emisor y se descartan actualizaciones de un árbol ya guardado (`roundId`). Así dos personas editan el mismo árbol sin pisarse.

```ts
export const SYNC_DEBOUNCE_MS = 400;          // collabConstants.ts

const buildOutgoing = (form: RegisterTreeForm): PendingSend | null => {
  const s = store();
  if (s.networkRole === 'none' || !s.sessionActive) return null;
  const fields = getAllowedFields(s.roleLocks, s.myName, s.specializedRole);   // solo mi sección
  if (fields.length === 0) return null;
  if (s.pipelineMode && !s.activeQueueId) return null;
  return {
    delta: pickFields(form, fields),
    queueId: s.pipelineMode ? s.activeQueueId : null,    // destino fijado AL CAMBIAR, no al enviar
    pipeline: s.pipelineMode,
    roundId,
  };
};

const onLocalFormChange = (form: RegisterTreeForm, previous?: RegisterTreeForm) => {
  if (applyingRemote > 0) return;                        // un cambio remoto no se reenvía
  const next = buildOutgoing(form);
  if (!next) return;
  if (pending && (pending.queueId !== next.queueId || pending.roundId !== next.roundId)) {
    void flushPendingSync();                             // cambió el árbol destino: enviar lo anterior ya
  }
  pending = next;
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = setTimeout(() => { void flushPendingSync(); }, SYNC_DEBOUNCE_MS);
};

const sendJob = async (job: PendingSend) => {
  const current = store();
  const outgoing: Record<string, any> = { ...job.delta };
  const key = `${job.queueId ?? ''}|${JSON.stringify(outgoing)}`;
  if (key === lastSentKey) return;                       // delta idéntico: no reenviar
  if (current.networkRole === 'worker' && !current.isConnected) return;   // sin red: se repite al reconectar
  lastSentKey = key;
  const meta = { senderSpecializedRole: current.specializedRole, senderName: current.myName, version: current.stateVersion };
  if (job.pipeline) {
    CollabManager.sendMessage({ type: 'QUEUE_UPDATE', data: { queueId: job.queueId, formDelta: outgoing }, ...meta });
  } else {
    CollabManager.sendMessage({ type: 'STATE_UPDATE', data: outgoing, ...meta, roundId: job.roundId || undefined });
  }
};

const handleStateUpdate = async (msg: CollabMessage) => {
  if (!msg.data || typeof msg.data !== 'object') return;
  if (roundId && msg.roundId && msg.roundId !== roundId) return;   // de un árbol ya guardado
  const fields = allowedFieldsFor(msg);                  // solo campos del rol del emisor
  if (fields.length === 0) return;
  const delta = pickFields(msg.data, fields);
  applyRemoteChange(() => applyDeltaToForm(delta));
};
```

---

## F. Reporte ciudadano

### Fragmento 17 ★★★ — Reglas de negocio del reporte ciudadano

**Fuente:** `src/modules/citizenReport/domain/reportRules.ts` (`REPORT_LIMITS`, transiciones de estado, `getReportActions`, `validateCitizenForm`, `checkLocalEligibility`; recortado).
**Diagrama relacionado:** secuencia 3 (reporte ciudadano), modelo de dominio (bloque *Reporte ciudadano*) y diagrama de clases («utility» ReportRules).

**Qué demuestra.** Toda la lógica del reporte es un módulo puro, sin red ni interfaz, por lo que es verificable con pruebas unitarias: límites del formulario (3 a 5 fotos, máximo 20 problemas), máquina de estados del reporte (pendiente → asignado → en atención → resuelto, o descartado), permisos por rol y control antispam en el teléfono (un reporte por árbol cada 24 h, cinco por día) que evita subir fotos para recibir un rechazo.

```ts
export type ReportEstado = 'pendiente' | 'asignado' | 'en_atencion' | 'resuelto' | 'descartado';

export const REPORT_LIMITS = {
  minPhotos: 3, maxPhotos: 5, maxPhotoBytes: 5 * 1024 * 1024,
  maxProblems: 20, descripcion: 1000, minDescripcionSinProblemas: 10,
  nombre: 100, contacto: 100,
} as const;

const STATUS_TRANSITIONS: Partial<Record<ReportEstado, StatusTarget[]>> = {
  asignado: ['en_atencion', 'resuelto'],
  en_atencion: ['resuelto'],
};
export const allowedStatusTargets = (estado: ReportEstado): StatusTarget[] => STATUS_TRANSITIONS[estado] ?? [];

export const getReportActions = ({ estado, isAdmin, isAssignee }: { estado: ReportEstado; isAdmin: boolean; isAssignee: boolean }): ReportActions => {
  const targets = allowedStatusTargets(estado);
  const canManage = isAdmin || isAssignee;
  const open = !isClosed(estado);
  return {
    canStart: canManage && targets.includes('en_atencion'),
    canResolve: canManage && targets.includes('resuelto'),
    canAssign: isAdmin && open,
    isReassign: isAdmin && open && estado !== 'pendiente',
    canDiscard: isAdmin && open,
  };
};

export const validateCitizenForm = (input: CitizenFormInput): CitizenFormValidation => {
  const errors: Partial<Record<CitizenFormField, string>> = {};
  const descripcion = input.descripcion.trim();
  if (input.problemIds.length === 0 && descripcion.length < REPORT_LIMITS.minDescripcionSinProblemas) {
    errors.problemas = 'Marca al menos un problema o describe lo que observas (mínimo 10 caracteres).';
  }
  if (input.problemIds.length > REPORT_LIMITS.maxProblems) errors.problemas = `Puedes marcar hasta ${REPORT_LIMITS.maxProblems} problemas.`;
  if (descripcion.length > REPORT_LIMITS.descripcion) errors.descripcion = `La descripción no debe superar los ${REPORT_LIMITS.descripcion} caracteres.`;
  const contactError = validateContact(input.contacto);
  if (contactError) errors.contacto = contactError;
  if (input.photoCount < REPORT_LIMITS.minPhotos || input.photoCount > REPORT_LIMITS.maxPhotos) {
    errors.fotos = `Adjunta entre ${REPORT_LIMITS.minPhotos} y ${REPORT_LIMITS.maxPhotos} fotos del problema.`;
  }
  const order: CitizenFormField[] = ['problemas', 'descripcion', 'fotos', 'nombre', 'contacto'];
  const firstField = order.find((field) => errors[field]);
  return { ok: !firstField, errors, firstError: firstField ? errors[firstField]! : null };
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_REPORTS_PER_DAY = 5;

/** Antispam en el teléfono (24 h por árbol y 5 por día). El servidor sigue siendo la autoridad. */
export const checkLocalEligibility = (history: SentReportEntry[], treeId: string, now = Date.now()) => {
  const recent = history.filter((entry) => now - entry.createdAt < DAY_MS);
  if (recent.some((entry) => entry.treeId === treeId)) return { ok: false, message: FRIENDLY_MESSAGES.treeCooldown.message };
  if (recent.length >= MAX_REPORTS_PER_DAY) return { ok: false, message: FRIENDLY_MESSAGES.deviceRateLimitExceeded.message };
  return { ok: true };
};
```

---

## Resumen de la selección

| N | Fragmento | Prioridad | Resultado que respalda |
|---|-----------|-----------|------------------------|
| 1 | Esquema `tb_arbol_local` | ★★★ | Persistencia offline con estado de sync y tenant |
| 2 | Migración por reflexión | ★★ | Actualizaciones sin pérdida de datos |
| 3 | Guardado local con tenant obligatorio | ★★★ | Transacción local e idempotencia |
| 4 | `SyncableRepository` | ★★★ | Sync incremental reutilizable (11 recursos) |
| 5 | `SyncCoordinator` y dependencias | ★★★ | Orden por claves foráneas y cola en serie |
| 6 | Versiones por tenant y contrato | ★★ | Aislamiento de datos entre municipios |
| 7 | Guardia FK en árboles | ★★ | Robustez ante catálogos incompletos |
| 8 | `SyncManager` y consulta de pendientes | ★★★ | Push con exclusión mutua y backoff en SQL |
| 9 | `submitFullRegistration` | ★★ | Alta idempotente y fotos pendientes |
| 10 | Clasificación de errores y reintentos | ★★★ | Ningún registro se pierde ni se reintenta sin fin |
| 11 | Disparadores de red y segundo plano | ★★ | Sincronización sin intervención del usuario |
| 12 | `postMultipart` | ★ | Subida de fotos sin cargar memoria |
| 13 | Activación de tenant y JWT | ★★★ | Multi-tenant basado en el token |
| 14 | Cerrojo de contexto de tenant | ★★ | Prevención de adopción cruzada |
| 15 | Transporte TCP y relé | ★★★ | Colaboración sin Internet |
| 16 | Sincronización por secciones y roles | ★★★ | Edición concurrente sin conflictos |
| 17 | Reglas del reporte ciudadano | ★★★ | Dominio puro, validable, antispam |

Si el capítulo tiene límite de extensión, los diez ★★★ cubren los cinco resultados principales; los ★★ se pueden citar en el texto sin mostrar el código.
