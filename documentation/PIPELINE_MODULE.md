# Módulo de Inventario Colaborativo en Pipeline (Multilote)

Extensión del [Módulo de Registro Colaborativo P2P](./COLLABORATIVE_MODULE.md): en vez de registrar un
árbol por vez, el líder (georreferencial) va encolando árboles y los demás roles los completan a su
ritmo. El líder guarda la cola en lote.

> Revisado contra el código el 2026-10-18. La lógica vive en `src/modules/collab/collabSession.ts`
> (sección "Acciones del pipeline") y el estado en `src/store/slices/collabSlice.ts`.

## 1. Flujo

1. El líder elige el modo **En cadena (cola)** al asignar los roles.
2. El líder llena ubicación e información general de un árbol nuevo y pulsa **Enviar a la cola**
   (`pushTreeToQueue`). El árbol entra a la cola con la sección georreferencial completa.
3. Cada colaborador abre automáticamente el siguiente árbol pendiente para sus roles
   (`getNextQueueItemForMe`), llena su sección y pulsa **Completar mi sección** (`completeMySection`):
   se envía lo pendiente, se marcan como terminadas **todas** sus secciones (un integrante con dos roles
   termina ambas con un toque) y se abre el siguiente.
4. Cualquiera puede abrir otro árbol desde la barra o el tablero (`selectQueueItem`).
5. El líder pulsa **Guardar lote** (`runBatchSave`).

## 2. Datos

```typescript
interface TreeQueueItem {          // src/modules/collab/treeQueue.ts
  queueId: string;                 // UUID; el del árbol que el líder está llenando es `draftQueueId`
  form: RegisterTreeForm;          // solo rutas locales en photoUris, nunca base64
  stage: 'geo_pending' | 'queued' | 'in_progress' | 'completed'; // derivada de completedSections
  label: string;                   // "Árbol N"
  createdAt: number;
  completedSections: { georreferencial: boolean; dasometrico: boolean; fitosanitario: boolean };
  activeEditors: string[];         // nombres de quienes lo tienen abierto
}
```

En `collabSlice.ts`: `treeQueue`, `activeQueueId` (árbol abierto en este teléfono), `pipelineMode`,
`treeCounter` y `draftQueueId`. Reglas de mezcla:

- `pushToQueue` no duplica: si el árbol ya está, mezcla formulario y secciones.
- Las secciones se mezclan con "o" lógico (`mergeSections`): una sección terminada no vuelve atrás.
- Los formularios se mezclan en profundidad (`deepMergeForm`): `fitosanitario.copa` del dasométrico
  sobrevive a los campos `fitosanitario.*` del fitosanitario.
- `stage` siempre se recalcula con `stageFromSections`.

## 3. Sincronización

- Solo se sincroniza el **árbol abierto**: el envío (`QUEUE_UPDATE`) fija el árbol destino al momento del
  cambio. Antes, elegir otro árbol antes de que venciera la espera mandaba los datos del anterior al nuevo.
- Antes de cambiar de árbol, completar una sección o guardar, se envía lo pendiente
  (`flushPendingSync`). Antes, los cambios de los últimos segundos se perdían al completar.
- Cada teléfono actualiza su propia copia de la cola con rutas locales; el líder guarda desde la suya.
- **Borrador del líder**: si el líder abre un árbol de la cola mientras llenaba uno nuevo, su borrador se
  respalda y se restaura al volver (`releaseActiveQueueItem`, "Listo, volver") o al guardar el lote con
  ese árbol abierto. Antes se borraba.
- Las observaciones escritas en modo cola se asocian al árbol abierto (`queueId`); las del líder mientras
  llena un árbol nuevo, a su `draftQueueId`, que pasa a ser el `queueId` del árbol al encolarlo.

## 4. Mensajes

| Tipo | Emisor | Contenido / efecto |
| :--- | :--- | :--- |
| `QUEUE_PUSH` | Líder | `item` completo; fotos como datos la primera vez. |
| `QUEUE_UPDATE` | Quien edita | `queueId` + `formDelta` de su sección; el receptor lo filtra por permisos **antes** de tocar la cola. |
| `QUEUE_SECTION_DONE` | Quien completa | `queueId` + `role` (solo roles válidos). |
| `QUEUE_EDIT_START` / `QUEUE_EDIT_END` | Quien abre o suelta un árbol | Presencia (`activeEditors`). |
| `BATCH_SAVE` | Líder | `savedCount`, `draftCount`, `failedCount`, `savedQueueIds`. |

El líder reenvía los `QUEUE_*` de un colaborador a los demás. Antes no se reenviaban y el fitosanitario
nunca veía la sección terminada del dasométrico.

Un `BATCH_SAVE` sin `savedQueueIds` (líder v1) vacía la cola; con el campo presente pero inválido se
ignora (antes un mensaje corrupto vaciaba la cola).

## 5. Reconexión en modo cola

Al reconectar, el `JOIN_ACK` trae la cola del líder y los `removedQueueIds` (árboles guardados en la
sesión). El colaborador:

1. Mezcla la cola y resuelve las fotos por nombre; las que no tenía llegan como datos.
2. Quita los árboles que el líder guardó mientras no tenía red. Si tenía uno abierto, se cierra y lo
   avisa ("Árbol ya guardado").
3. **Reconcilia lo hecho sin red** en otros árboles: reenvía sus campos (en sus campos manda su copia;
   las fotos se unen) y, después de los datos, las secciones que terminó.
4. En el árbol abierto toma lo del resto del equipo sin pisar su sección y vuelve a anunciarse como
   editor.
5. Si estaba libre, abre el siguiente pendiente.

## 6. Guardado en lote

`runBatchSave(saveTree)`, solo el líder:

- Un árbol se guarda **completo** si tiene las tres secciones terminadas **y** ningún obligatorio vacío
  (`isQueueItemReady` con `getMissingRequiredFields`); si no, como **borrador**.
- Al comentario de cada árbol se agregan sus observaciones y las generales.
- Cada árbol guardado sale de la cola; si uno falla, queda en la cola y reintentar no duplica los ya
  guardados.
- Una sola ejecución a la vez (`isBatchSaveInProgress`): un segundo "Guardar lote" mientras el primero
  sigue guardando recibe el resultado de ese. Antes ambos recorrían la misma cola y **duplicaban cada
  árbol** en SQLite (guardar varios árboles con fotos tarda segundos y el botón seguía activo).
- Las observaciones de los árboles guardados pasan a tombstone (y las generales, si no quedó ninguno
  pendiente), así un teléfono que no recibió el guardado no las resucita.
- `BATCH_SAVE` informa al equipo cuántos se guardaron, cuántos como borrador y cuántos fallaron.

Completar una sección con obligatorios vacíos no se bloquea: se avisa con "Continuar igual" o
"Completar ahora" (y el árbol irá como borrador). Una altura comercial mayor que la total sí bloquea.

## 7. Interfaz

- **TreeQueueBar** (franja superior): contadores "para ti" y "listos", botón **Guardar lote** (líder),
  aviso desde 30 árboles (`QUEUE_WARNING_THRESHOLD`) y chips con el progreso por rol y las iniciales de
  quien edita.
- **TreeQueueDashboardModal**: resumen, filtros **Todos / Para mí / Completos**, filas con el estado de
  cada rol y botón de guardar lote.
- **PipelineReviewStep**: revisión por pasos reales con `REQUIRED_FIELDS`, dueño de cada sección según
  los candados, resumen de "mis secciones" y barras de progreso.
- **FooterActions**: "Enviar a la cola" (líder con árbol nuevo), "Completar mi sección", "Listo, volver"
  (líder en un árbol de la cola) y "Sin árbol abierto" (deshabilitado).
- El stepper muestra todas las pantallas a todos; la edición la bloquea `SectionCard`.

## 8. Pruebas

En `scripts/optimization/collab-session.test.cjs`: encolar y completar con relay entre colaboradores,
cambio de árbol antes de la espera, integrante con dos roles, lote con fallo y con obligatorios vacíos,
observaciones por árbol, borrador del líder, reconexión en cola (lo hecho sin red, árboles guardados sin
el colaborador, foto nueva del líder) y mensajes malformados. Ver la sección 10 de
[COLLABORATIVE_MODULE.md](./COLLABORATIVE_MODULE.md).
