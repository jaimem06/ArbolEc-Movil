# Feature "Por Corregir" — resumen de cambios para revisión

> Commit: `4493708 feat(corrections): pantalla "Por Corregir" para arboles en revision`.
> Estado: `tsc --noEmit` pasa (exit 0).

## CAUSA RAÍZ del "lista vacía" (encontrada) + fix aplicado

El sync de `trees` es incremental y está gateado por un contrato de versión
(`LocalVersionStore.ts`, `TREE_CONTRACT_VERSION`). Al agregar `estadoRegistro`/`observacionesRevision`
al payload del sync **no se subió el contrato**, así que las instalaciones existentes nunca re-bajaron
los árboles → `tb_arbol.estadoRegistro` local quedó en `'no_verificado'` (default del ALTER) para todos
→ el query `estadoRegistro='en_revision'` no encontraba nada → lista vacía.

**Fix (post-commit, en working tree):** `TREE_CONTRACT_VERSION: 'tenant_locations_v6' → 'tenant_locations_v7'`
en `src/sync/LocalVersionStore.ts`. Esto borra las versiones locales de `trees` en el próximo arranque
→ sync full → re-pobla `estadoRegistro` para todos los árboles.

> Requisitos para ver datos tras el fix: (1) relanzar la app y dejar correr el sync de `trees`;
> (2) que el admin web haya marcado al menos un árbol como `en_revision` (el productor existe en
> ArbolEc-web: `formikCreate.js`/`formikUpdate_v2.js`).

---

> Objetivo de la revisión de Codex: validar el fix del contrato y revisar el resto de la feature.

## Qué hace el feature

Pantalla nueva en el Drawer ("Por Corregir") que lista árboles del tenant en
`estadoRegistro = 'en_revision'` con sus `observacionesRevision`, separados en:
- **Míos**: `idUsuarioHabilito === userId` (feedback personal).
- **Del equipo**: el resto del tenant (cualquiera puede corregir).

Al pulsar "Corregir árbol", se **adopta** el árbol remoto (que vive solo en `tb_arbol`) en una fila
`tb_arbol_local` con `syncStatus='pending_update'` y `fromCorrection=1`, y se navega al editor
existente (`RegisterTree`). En el push, si `fromCorrection`, se omiten los campos de verificación
para que el backend conserve `en_revision`.

---

## Cambios por archivo

### Backend (repo `ArbolEc-api`, requiere deploy)
- `src/apiServices/tree/controller.js` → `getTenantLocations`:
  - `'observacionesRevision'` agregado a `attributes`.
  - `observacionesRevision: tree.observacionesRevision ?? null` agregado al `.map` del response.
  - (`estadoRegistro` ya se exponía antes).

### Schema / migración local
- `src/db/schema/arbol.ts` (`tb_arbol`): + `estadoRegistro TEXT default 'no_verificado'`,
  + `observacionesRevision TEXT`, + índice `idx_arbol_tenant_estado(tenantId, estadoRegistro)`.
- `src/db/schema/local_drafts.ts` (`tb_arbol_local`): + `fromCorrection INTEGER(boolean) default false`.
- `src/modules/database/config.ts`:
  - `CREATE TABLE tb_arbol` (instalaciones nuevas): + las dos columnas + índice nuevo.
  - `initializeDatabase` → bloque `missingArbolCols` (ALTER idempotente para instalaciones
    existentes): + `estadoRegistro` y `observacionesRevision`, + `CREATE INDEX idx_arbol_tenant_estado`.
  - `tb_arbol_local.fromCorrection` lo migra `runtimeMigration.ts` automáticamente (itera `*_local`).

### Sync
- `src/sync/repositories/TenantTreeRepository.ts`:
  - `RemoteTree`: + `estadoRegistro: string | null`, + `observacionesRevision: unknown | null`.
  - Helper `toObsJson()` (JSON.stringify o null).
  - `upsertAll`: agregados a los 3 puntos (update.set, insert.values, onConflictDoUpdate.set).
  - `fetchRemote` usa `data.trees` tal cual (los campos llegan directos del backend).

### Datos / hook / UI (nuevos)
- `src/modules/drawer/presentation/screens/Corrections/data/correctionsService.ts`:
  `getCorrectionTrees(userId, tenantId)` (query `tb_arbol` con `estadoRegistro='en_revision'`,
  `habilitado=1`, `deleted_at IS NULL`; split mine/team) y `getCorrectionCount(tenantId)`.
- `src/modules/drawer/presentation/hooks/useCorrections.ts`: carga userId+tenantId, expone
  `{ mine, team, loading, error, tenantMissing, refresh }`.
- `src/modules/drawer/presentation/screens/Corrections/CorrectionsScreen.tsx` + `.styles.ts`:
  secciones colapsables, observaciones expandibles, botón "Corregir árbol", `useFocusEffect(refresh)`.

### Contrato de edición por adopción
- `src/.../RegisterTree/data/localTreeService.ts`:
  - `saveLocalTreeWithSyncStatus`: + 5º param `options?: { fromCorrection?: boolean }`, seteado en INSERT.
  - **nuevo** `adoptRemoteTreeForEdit(remoteTreeId, form, codePayload)`: dedupe por `remoteTreeId`
    (si existe → `UPDATE fromCorrection=true` y reusa idInterno; si no → crea con
    `SYNC_STATUS_PENDING_UPDATE` + `{ fromCorrection: true }`).
  - `syncLocalTree`: select + `fromCorrection`; llamada →
    `updateTree(remoteTreeId, updateFormData, undefined, false, { preserveRegistrationStatus: tree.fromCorrection === true })`.
  - `getLocalTrees` y `getLocalTreeCount`: + filtro `sql\`COALESCE(fromCorrection,0)=0\`` (excluye
    filas de corrección de Mis Registros y badge; COALESCE por filas NULL pre-migración).
- `src/.../TreeList/data/TreeApiService.ts`:
  - `updateTree`: + 5º param `options?: { preserveRegistrationStatus?: boolean }` → pasa a
    `transformFormToTreeTable(form, options)`.
  - `transformFormToTreeTable`: + 2º param; solo incluye `treeVerified` si NO `preserveRegistrationStatus`.

### Plumbing tipos / navegación
- `src/navigation/DrawerNavigator.tsx`: `DrawerParamList` + `Corrections: undefined` y
  `RegisterTree` + `fromCorrection?: boolean`; import + `<Stack.Screen name="Corrections">`.
- `src/.../RegisterTree/RegisterTreeScreen.tsx`: lee `fromCorrection` de params, pasa
  `hideRegistrationStatus={fromCorrection}` a `StepGeneral`.
- `src/.../RegisterTree/steps/StepGeneral.tsx`: + prop `hideRegistrationStatus`; control de estado
  ahora `{isUserAdmin && !hideRegistrationStatus && (...)}`.
- `src/.../components/Drawer.tsx`: + `correctionsCount` en `DrawerVisualState`/state, computado con
  `getCorrectionCount` en `refreshDrawerData`; nuevo ítem `{ name:'Por Corregir', route:'Corrections' }`.

---

## Puntos sospechosos a revisar primero (hipótesis del fallo)

1. **La columna no existe en runtime / migración no corre**: en instalación existente, ¿el bloque
   `missingArbolCols` de `config.ts` corre antes de que el sync escriba `estadoRegistro`? Si el
   `try/catch` lo silencia o `arbolCols.size===0`, el upsert del sync o el query de
   `correctionsService` fallan (el catch devuelve `[]` → lista vacía sin error visible).
2. **Backend no desplegado**: si `/tree/tenant-locations` desplegado no envía `observacionesRevision`
   (o ningún árbol está realmente en `en_revision`), la lista sale vacía.
3. **Orden de creación vs migración**: ¿`ensureOfflinePreparationSchema` (CREATE) corre antes que el
   ALTER de `missingArbolCols` en `initializeDatabase`? Verificar que `tb_arbol` exista cuando corre el ALTER.
4. **`getCurrentUserId`**: si el JWT no trae `user.id`, todos los árboles caen en "Del equipo".
5. **Filtro `COALESCE(fromCorrection,0)=0`** en `getLocalTrees`/`getLocalTreeCount`: si la sintaxis
   `sql` rompe la query, **Mis Registros se vaciaría** (posible síntoma de "no funciona").
6. **Drawer.tsx**: el commit incluyó +291 líneas (cambios previos no relacionados mezclados);
   verificar que el render del nuevo ítem y `correctionsCount` no choque con esos cambios.
7. **Navegación**: ¿`route:'Corrections'` del Drawer navega bien? Verificar `navigateToDrawerRoute`
   y la guardia de tenant (`shouldBlockRouteWithoutTenant`).

## Limitación conocida (deferida a propósito)
- Reopen offline de un árbol ya adoptado: bloqueado con mensaje. Online funciona completo.
