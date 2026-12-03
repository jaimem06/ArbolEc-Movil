# Módulo de Registro Colaborativo P2P (Access Point)

Permite que un **líder y hasta 2 colaboradores** registren el mismo árbol (o una cola de árboles) en campo,
sin internet, sobre la red local del hotspot del líder. Cada integrante edita solo su sección del
formulario y los cambios se sincronizan por TCP entre teléfonos.

> Revisado contra el código el 2026-10-18 (protocolo v2). El modo cola tiene su propio documento:
> [PIPELINE_MODULE.md](./PIPELINE_MODULE.md).

## 1. Arquitectura

| Capa | Archivo | Responsabilidad |
| :--- | :--- | :--- |
| Transporte | `src/modules/collab/CollabManager.ts` | Servidor/cliente TCP (`react-native-tcp-socket`), delimitador `###EOM###`, latido, reconexión, reenvío (relay) del líder. No conoce el formulario. |
| Controlador | `src/modules/collab/collabSession.ts` | La sesión completa **fuera de React**: formulario compartido `collabForm$`, envío de la sección propia, manejo serializado de mensajes, acciones de líder/colaborador, cola y bitácora. Sigue funcionando aunque la pantalla se desmonte. |
| Fotos | `src/modules/collab/collabPhotos.ts` | Formato de fotos en la red, nombres saneados, resolución por nombre. |
| Utilidades puras | `src/modules/collab/collabUtils.ts` | Permisos por candados, `pickFields`/`deepMergeForm`, CRDT de observaciones, nombres únicos, etapas de la cola. |
| Constantes | `src/modules/collab/collabConstants.ts` | Roles, pasos por rol (`ROLE_STEP_MAP`), campos por rol (`ROLE_FIELDS`), `COLLAB_PROTOCOL_VERSION = 2`, `SYNC_DEBOUNCE_MS = 400`. |
| Estado | `src/store/slices/collabSlice.ts` | Zustand: rol de red, pares, candados, observaciones, cola. |
| Puente React | `src/services/CollabProvider.tsx` | Inicializa el controlador y da el formulario a la pantalla (`useCollabForm`): sin sesión, uno propio por pantalla (React Navigation 7 puede apilar dos registros); con sesión activa al montar, o tras `bindToSession()` al crear o unirse a un grupo, `collabForm$`. |
| Obligatorios | `RegisterTree/data/requiredFields.ts` | `REQUIRED_FIELDS` y `getMissingRequiredFields`, compartidos por el registro, la revisión del pipeline y el guardado en lote. |

El formulario es un observable de Legend-State: los cambios locales se detectan con `onChange` y los
remotos se aplican con `applyRemoteChange` (un contador dentro de `batch`), así no se reenvían. Antes
una ventana de 100 ms descartaba también lo que el usuario tecleaba en ese intervalo.

## 2. Roles y permisos

- **Georreferencial** (pasos 0 y 1: ubicación e información general): siempre el líder.
- **Dasométrico** (paso 2: medidas).
- **Fitosanitario** (pasos 3 y 4: enfermedades y riesgos).
- El paso 5 (revisión) es de lectura para todos.

El líder asigna los roles en el lobby (`LeaderLobbyView`). `validateRoleDraft` exige ambos roles
asignados y que **todos** los conectados tengan tarea; un integrante puede cubrir dasométrico y
fitosanitario (y el líder puede quedarse con todo si trabaja solo). Por eso, en la práctica, el máximo
es 1 líder + 2 colaboradores. `assignRoles` genera los candados `roleLocks` (`step-N → { lockedBy, role }`)
y los envía en `ROLE_ASSIGNMENT`.

**Permisos en la red**: los campos que alguien puede escribir salen de los candados que tiene a su
nombre (`getAllowedFields`, con `ROLE_FIELDS`). Quien recibe un `STATE_UPDATE` o `QUEUE_UPDATE` filtra
el delta con los campos permitidos del remitente (`pickFields`) antes de aplicarlo. `photoUris`
pertenece a los tres roles, pero solo viaja cuando quien envía cambió las fotos (sección 4).

**Quitar a un integrante**: en `LeaderControlView` el líder puede quitar a un integrante desconectado
(`removePeerFromSession`). Si tenía pantallas, quedan sin dueño y la sesión vuelve al lobby para
reasignar.

**SectionCard** pinta cada tarjeta con el color del rol dueño y bloquea los toques
(`pointerEvents="none"`) si la sección es de otra persona.

## 3. Sincronización del formulario

- Cada teléfono envía **solo su sección** (`pickFields` de sus campos), agrupando los cambios con una
  espera de 400 ms. `flushPendingSync()` envía lo pendiente de inmediato (antes de completar una
  sección, cambiar de árbol, salir o guardar). Un envío idéntico al anterior no se repite
  (`lastSentKey`), salvo tras una reconexión: ahí se reinicia, porque lo escrito justo antes del corte
  se pierde con la conexión.
- Los mensajes recibidos se procesan **en orden** en una cadena (`incomingChain`): escribir una foto es
  asíncrono y un mensaje posterior no debe aplicarse antes. `whenIncomingProcessed()` espera esa cadena;
  el líder la espera antes de guardar el árbol.
- **Rondas (`roundId`)**: en el modo de un árbol a la vez, cada árbol tiene un id de ronda que cambia con
  `startNextTree()`. Los `STATE_UPDATE` llevan la ronda en la que se escribieron y el receptor descarta
  los de otra ronda. Sin esto, un envío que llegaba tarde (o de un teléfono que estuvo sin red) metía
  datos del árbol ya guardado en el siguiente.

## 4. Fotos por la red

- Una foto local viaja **una sola vez** como `data:image/<ext>;name=<archivo>;base64,...`; después solo
  viaja su ruta y cada teléfono la resuelve **por nombre de archivo** contra sus copias locales o la caché
  de recibidas.
- El nombre que llega de otro teléfono se sanea (`sanitizeFileName`): no puede salir de la caché.
- Nunca quedan datos base64 en el formulario ni en la cola (se guardarían tal cual en SQLite). Una foto
  de más de 20 M caracteres se descarta.
- **La lista de fotos solo viaja si este teléfono la cambió** (`photosDirty`, por árbol o ronda). Antes
  cada envío llevaba la lista completa: si otro rol acababa de agregar una foto que aquí aún no llegaba,
  editar cualquier campo propio la borraba en todos los teléfonos. Los reenvíos de reconexión y de
  asignación de roles siguen llevando la lista (unida a la del líder).
- Una foto se da por compartida recién cuando el mensaje sale. Si el envío se descartaba por falta de
  red, después viajaba como ruta y el líder guardaba una foto inexistente; además, al reconectar el
  colaborador deja de dar por compartidas las fotos que el `JOIN_ACK` del líder no trae.
- **Al que se une** se le mandan como datos las fotos que no tiene. En el JOIN/RECONNECT el colaborador
  envía `knownPhotos` (lo que ya recibió en la sesión) y el líder solo reenvía lo que falta, con un tope
  de 24 M caracteres por `JOIN_ACK`; lo que excede viaja como ruta.

## 5. Bitácora de observaciones

- CRDT *last-writer-wins* con **tombstones**: cada entrada tiene `id`, `author`, `text`, `timestamp`,
  `updatedAt` y `deleted`. Al fusionar gana el `updatedAt` mayor y, en empate, el borrado. Las entradas
  mal formadas que llegan de la red se ignoran.
- Cada quien edita o borra lo suyo; el líder puede moderar toda la bitácora (`canModifyObservation`).
- Al guardar, el texto de las observaciones visibles se agrega al comentario del árbol
  (`observationsTextFor` + `appendObservations`). En el modo cola cada observación va solo a su árbol
  (`queueId`); ver [PIPELINE_MODULE.md](./PIPELINE_MODULE.md).
- `FloatingObservationButton`: burbuja arrastrable con la bitácora, autor, hora relativa y marca
  "editado".

## 6. Reconexión y tolerancia a cortes

La cámara, el Doze de Android y el bloqueo de pantalla cortan la red con frecuencia; el módulo está
pensado para que eso no pierda datos.

- **Identidad del teléfono**: `deviceId` persistente (AsyncStorage `@arbolec:collab_device_id`). El líder
  reconoce una reconexión por `deviceId` (o por nombre, para la app anterior) y conserva nombre y rol. Los
  nombres son únicos en la sesión (`makeUniqueName`: "Ana", "Ana (2)") y el líder los comunica en el
  `JOIN_ACK`.
- **Transporte**: latido cada 10 s; un par sin señales por 25 s se da por caído, salvo que el propio
  intervalo se haya retrasado más de 15 s (la app estuvo suspendida). Reintentos del colaborador con
  espera creciente de 1 a 8 s (hasta 50). Un socket viejo que se cierra tarde ya no anula al nuevo.
- **Gracia**: si el colaborador no logra reconectar en 90 s (`WORKER_GRACE_MS`), la sesión termina en
  su teléfono con un aviso y sus datos quedan en el formulario.
- **Al reconectar (`JOIN_ACK`)** el colaborador:
  - toma lo del líder salvo **su sección**, que pudo cambiar sin red y se reenvía de inmediato; solo
    cuenta como suya si la tenía antes y después (una reasignación hecha sin red no pisa al nuevo dueño);
  - une las listas de fotos en vez de reemplazarlas;
  - si el líder ya guardó el árbol y pasó al siguiente (otra ronda), descarta lo pendiente del árbol
    viejo, toma el formulario actual y lo avisa;
  - reenvía las observaciones que escribió sin red;
  - en modo cola, además reconcilia la cola (sección [5 de PIPELINE_MODULE.md](./PIPELINE_MODULE.md)).
- **Presencia**: cuando un integrante se desconecta, el líder lo quita de los "editando" de la cola; al
  volver lo anuncia de nuevo.
- **Fin de sesión**: el líder cierra con `endSession`, que entrega el último mensaje antes de cortar.
  `FINISH_SESSION` lleva `reason`: `'saved'` (se guardó el árbol: los colaboradores reinician su
  formulario) o `'ended'` (se cerró sin guardar: conservan sus datos). Ninguno queda reintentando.
- **Mensajes malformados** (tipos desconocidos, campos con el tipo equivocado, candados inválidos,
  árboles sin `queueId`) se ignoran sin frenar los siguientes.

## 7. Protocolo (v2)

JSON delimitado por `###EOM###`. El líder **reenvía** a los demás los mensajes de colaboración que le
llegan de un colaborador (`STATE_UPDATE`, `OBS_SYNC` y todos los `QUEUE_*`), excepto al remitente.

| Tipo | Dirección | Contenido |
| :--- | :--- | :--- |
| `JOIN` / `RECONNECT` | C → L | `senderName`; `data`: `deviceId`, `protocolVersion`, `knownPhotos`. |
| `JOIN_ACK` | L → solo el que se une | `assignedName`, `roundId`, `form`, `peers`, `roleLocks`, `observations`, `treeQueue`, `removedQueueIds`, `pipelineMode`. |
| `PEER_LIST` | L → todos | Lista de integrantes (al cambiar). |
| `ROLE_ASSIGNMENT` | L → todos | `roleLocks`, `peers`, `pipelineMode`. |
| `STATE_UPDATE` | ambos | Delta de la sección propia; `senderName`, `senderSpecializedRole`, `roundId`. |
| `OBS_SYNC` | ambos | Bitácora completa (con tombstones). |
| `NEXT_TREE` | L → todos | Árbol guardado, se sigue con el equipo; `data.roundId`. |
| `FINISH_SESSION` | L → todos | `data.reason`: `'saved'` o `'ended'`. |
| `QUEUE_*`, `BATCH_SAVE` | ver pipeline | Modo cola. |
| `HEARTBEAT` | ambos | Latido. |
| `PEER_DISCONNECTED` | evento local del líder | Un socket de colaborador se cerró. |

Compatibilidad con la app anterior (v1): se acepta un `RECONNECT` sin `deviceId` y un `BATCH_SAVE` sin
`savedQueueIds`, y los campos nuevos se ignoran si faltan. Aun así, **todos los teléfonos de una sesión
deben tener la misma versión** (un teléfono v1 mostraría los tombstones como observaciones vacías).

## 8. Interfaz

Estilo oscuro (azul marino y verde) con tokens en `components/collab/collabUi.tsx` (`COLLAB_UI`,
`MemberAvatar`, `RoleBadge`, `StatusDot`, `SectionProgress`).

- `CollabSessionModal`: hoja inferior que orquesta las vistas según el estado: `SessionStartView`
  (crear o unirse), `QrScanView` (permiso de cámara, aviso de QR ajeno), `LeaderLobbyView` (QR, equipo,
  roles, modo), `LeaderControlView` (equipo con roles, quitar desconectados, reasignar, finalizar) y
  `WorkerView`. Al quedar listo se cierra sola en 5 s, con opción "Quedarme aquí".
- `CollabStatus`: botón del encabezado con punto de estado y franja de estado bajo el encabezado.
- `FooterActions` adapta los botones al rol ("Solo el líder registra", "Enviar a la cola", "Completar mi
  sección"…).

## 9. Flujo en campo

1. El líder activa el hotspot, abre **Registrar árbol**, toca el botón de grupo del encabezado, elige
   **Crear grupo** y muestra el QR (`{ ip, port, leader }`, validado con `parseSessionQr`).
2. Los colaboradores, conectados al hotspot, eligen **Unirme a un grupo** y escanean el QR.
3. El líder asigna los roles y elige el modo: **Un árbol a la vez** o **En cadena (cola)**.
4. Cada quien llena su sección; las tarjetas ajenas se ven pero no se editan.
5. **Un árbol a la vez**: el líder registra el árbol y elige "Siguiente árbol" (`startNextTree`: todos
   reinician el formulario) o "Finalizar sesión" (`finishSessionAfterSave`). Conviene que el líder
   guarde cuando el equipo terminó: lo que un colaborador escriba después del guardado ya no entra.

## 10. Pruebas

`npm run test:optimization` (también en `npm test` y en el CI):

- `scripts/optimization/collab-core.test.cjs`: transporte con una red TCP simulada (mensajes partidos,
  relay, `sendToClient`, cierre ordenado, búfer máximo, reconexión sin sockets dobles, puerto ocupado),
  permisos, mezcla de formularios, CRDT de observaciones, fotos y obligatorios.
  `COLLAB_MANAGER_PATH=<archivo>` corre el transporte contra otra versión del manager.
- `scripts/optimization/collab-session.test.cjs`: varios teléfonos completos en Node
  (`collab-harness.cjs`: red TCP y sistema de archivos en memoria, módulos reales): unirse, roles,
  sincronización, fotos, pipeline, lote, observaciones, reconexión (incluido lo hecho sin red), fin de
  sesión, siguiente árbol, compatibilidad v1 y mensajes malformados. `COLLAB_SESSION_PATH=<archivo>`
  corre las pruebas contra una variante del controlador (útil para comprobar que una prueba detecta
  un fallo quitando la corrección).
- `scripts/optimization/collab-queue.test.cjs`: casos límite de la cola que en campo dependen del
  tiempo (doble toque en "Completar mi sección" y en "Guardar lote", foto ajena pisada por otro rol,
  foto agregada sin red, envío perdido con la conexión).
- `scripts/optimization/collab-queue-fuzz.test.cjs`: **simulación de campo** del modo cola con reloj
  simulado. Sesiones aleatorias reproducibles (C3 y C2) que mezclan encolar, corregir, editar, completar,
  cambiar de árbol, fotos, observaciones, cortes de red de 3–40 s, lotes con fallos y dobles toques;
  verifica invariantes en cada paso, convergencia de todos los teléfonos en puntos de calma y, al final,
  que cada árbol se guarde una vez, completo y con el último valor de cada dueño. Por defecto 6 sesiones
  por configuración; `COLLAB_FUZZ_SEEDS=200` para una corrida profunda, `COLLAB_FUZZ_SEED=<n>` y
  `COLLAB_FUZZ_VERBOSE=1` para reproducir un fallo con su bitácora.
- `scripts/optimization/collab-dashboard.test.cjs`: tablero de la cola.

## 11. Limitaciones conocidas

- `senderName` no se autentica contra el socket: los permisos confían en el nombre declarado. Es
  suficiente en un hotspot propio, no frente a un teléfono malicioso en la misma red.
- Las fotos son el único campo compartido por los tres roles: si **dos roles cambian fotos del mismo
  árbol** con menos de ~1 s de diferencia, gana el último envío (editar otros campos ya no las pisa); al
  reconectar se unen las listas (una foto borrada sin red puede reaparecer).
- El LWW de observaciones usa el reloj de cada teléfono.
- Si el líder cierra la app, la sesión se pierde (el estado vive en memoria); los colaboradores terminan
  tras la gracia de 90 s con sus datos en el formulario.
- Lo que un colaborador escribió sin red para un árbol que el líder ya guardó no se incluye (se avisa).
- Con más de 24 M caracteres de fotos pendientes, el que se une tarde recibe algunas como ruta y no las
  ve; el líder guarda desde su propia copia, así que el registro no se afecta.
- Falta verificación en teléfonos físicos (las pruebas simulan la red y el sistema de archivos): hotspot
  real, Doze y segundo plano de Android, cámara que recrea la Activity, latencias reales y memoria con
  fotos de 2048 px.
