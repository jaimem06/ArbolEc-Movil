import { observable, batch } from '@legendapp/state';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CollabManager, { CollabMessage } from './CollabManager';
import { useCollabStore, CollabPeer } from '../../store/slices/collabSlice';
import {
  ALL_ROLES,
  AssignedRole,
  COLLAB_PROTOCOL_VERSION,
  ROLE_STEP_MAP,
  SYNC_DEBOUNCE_MS,
} from './collabConstants';
import {
  appendObservations,
  deepMergeForm,
  generateCollabId,
  getAllowedFields,
  getByPath,
  getOwnedRoles,
  leafPaths,
  makeUniqueName,
  mergeObservationLists,
  ObservationEntry,
  observationsTextFor,
  pickFields,
  stageFromSections,
} from './collabUtils';
import {
  decodeIncomingPhotos,
  encodePhotosForWire,
  fileNameOf,
  isWirePhoto,
  parseWirePhoto,
  sanitizeFileName,
  WireEncodeOptions,
} from './collabPhotos';
import { showAlert } from '@components/Alerts';
import { getMissingRequiredFields } from '../drawer/presentation/screens/RegisterTree/data/requiredFields';
import type { RegisterTreeForm } from '../drawer/presentation/screens/RegisterTree/types';
import type { TreeQueueItem } from './treeQueue';

/**
 * Controlador de la sesión colaborativa P2P. Vive fuera de React: los mensajes se siguen procesando
 * aunque la pantalla de registro se desmonte, y toda la lógica se puede probar con varios pares
 * simulados. CollabProvider solo expone `collabForm$` a la UI.
 */

export const createEmptyCollabForm = (): RegisterTreeForm => ({
  familia: '', especie: '', nombreComun: '', sitio: '',
  estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: '', comentario: '',
  photoUris: [],
  referencia_ubicacion: '', prioridadAtencion: '',
  ejeVerde: '', ejeVerdeId: undefined, emplazamiento: '', emplazamientoId: undefined,
  nivelRiesgoGeneral: '',
  codigoTemporal: '', codigoFinal: '', googleCode: '', googleCodeSuffix: '', codeMode: 'PLUS_CODE',
  familiaId: undefined, especieId: undefined, nombreComunId: undefined,
  altitud: '', lat: '', lng: '', circunferencia: '', diametro: '', alturaTotal: '',
  alturaComercial: '', copaNS: '', copaEO: '', bifurcaciones: '1', inclArbol: '', compInclArbol: '',
  follaje: '', madurez: '', floracion: '', fructificacion: '',
  rectitud: '', espacioCrec: '',
  fitosanitario: { raiz: '', fuste: '', corteza: '', ramas: '', hojas: '', cima: '', copa: '' },
  tipoEnfermedad: '', enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
  riesgos: { caida: '', construcciones: '', circulacion: '', redesAereas: '', danoRaices: '', otros: '' },
  acciones: '',
});

/** Formulario de la sesión colaborativa (uno solo: sobrevive a que la pantalla se desmonte). */
export const collabForm$ = observable<RegisterTreeForm>(createEmptyCollabForm());

const store = () => useCollabStore.getState();
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value ?? null));
const isPlainObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// ---- Cambios remotos -------------------------------------------------------------------------

let applyingRemote = 0;

/**
 * Aplica cambios que vienen de la red sin reenviarlos. Los listeners de legend-state se ejecutan
 * de forma síncrona al cerrar el batch, así que el contador cubre exactamente esos cambios (antes
 * una ventana de 100 ms descartaba también lo que el usuario tecleaba en ese intervalo).
 */
export const applyRemoteChange = (fn: () => void) => {
  applyingRemote++;
  try {
    batch(fn);
  } finally {
    applyingRemote--;
  }
};

const resetForm = () => applyRemoteChange(() => collabForm$.set(createEmptyCollabForm()));

const applyDeltaToForm = (delta: Record<string, any>) => {
  leafPaths(delta).forEach((path) => {
    const value = getByPath(delta, path);
    let target: any = collabForm$;
    path.split('.').forEach((key) => { target = target[key]; });
    if (JSON.stringify(target.peek()) !== JSON.stringify(value)) target.set(value);
  });
};

/** Rutas que todos los pares ya tienen (enviadas o recibidas): viajan como ruta, no como datos. */
const sharedPhotos = new Set<string>();

/**
 * Árbol en curso en el modo de un árbol a la vez. Cambia cuando el líder guarda y empieza otro: un
 * STATE_UPDATE de otra ronda se descarta (llegaba tarde, o de un teléfono que estuvo sin red, y
 * ensuciaba el árbol siguiente con datos del anterior).
 */
let roundId = '';
/** Árboles de la cola guardados en esta sesión: el que reconecta los quita de su copia. */
const removedQueueIds = new Set<string>();

/**
 * Sección que quedó sin entregar cuando la sesión del trabajador se cerró sin red (venció la gracia
 * o salió desconectado). `resetSession` borra roles y candados, así que sin esto el JOIN_ACK de la
 * reunión no reconocía ningún campo como propio y pisaba lo escrito sin red. Vale solo para el
 * mismo líder (misma dirección): la reunión se trata como una reconexión y el mismo `roundId`
 * decide si el líder sigue en ese árbol.
 */
type UndeliveredSection = {
  leader: string;
  roundId: string;
  ownFields: string[];
  queueRoles: AssignedRole[];
  /** Modo Pipeline: copia local de la cola (con lo editado sin red) y el árbol que estaba abierto. */
  treeQueue: TreeQueueItem[];
  activeQueueId: string | null;
};
let undeliveredSection: UndeliveredSection | null = null;
/** Dirección del líder al que se unió este teléfono (para reconocer la reunión tras un cierre). */
let leaderAddress = '';

const rememberUndeliveredSection = () => {
  const s = store();
  if (s.networkRole !== 'worker' || !leaderAddress) return;
  const ownFields = s.rolesAssigned ? getAllowedFields(s.roleLocks, s.myName, s.specializedRole) : [];
  if (ownFields.length === 0) return;
  undeliveredSection = {
    leader: leaderAddress,
    roundId,
    ownFields,
    queueRoles: s.rolesAssigned ? getMyQueueRoles() : [],
    treeQueue: clone(s.treeQueue),
    activeQueueId: s.activeQueueId,
  };
};
/** Tope de fotos en base64 dentro de un JOIN_ACK (con toda la cola podía pasar de 50 MB). */
const JOIN_PHOTO_BUDGET_CHARS = 24 * 1024 * 1024;

/** Nombres de las fotos que este teléfono ya tiene de la sesión: el líder no se las reenvía. */
const knownPhotoNames = (): string[] =>
  Array.from(sharedPhotos).map((uri) => sanitizeFileName(fileNameOf(uri))).slice(-2000);

/** Rutas locales de fotos (formulario, cola y borrador): contra ellas se resuelven las que llegan. */
const localPhotoPaths = (): string[] => {
  const paths = new Set<string>();
  const add = (uris: unknown) => {
    if (Array.isArray(uris)) uris.forEach((uri) => { if (typeof uri === 'string' && uri) paths.add(uri); });
  };
  add(collabForm$.photoUris.peek());
  store().treeQueue.forEach((item) => add(item.form?.photoUris));
  if (geoDraftBackup) add(geoDraftBackup.photoUris);
  return Array.from(paths);
};

// ---- Envío de la sección propia -------------------------------------------------------------

type PendingSend = {
  delta: Record<string, any>;
  queueId: string | null;
  pipeline: boolean;
  roundId: string;
  /** Enviar la lista de fotos aunque este teléfono no la haya cambiado (reconexión, roles). */
  forcePhotos?: boolean;
};

/**
 * Árboles (o ronda) en los que el usuario de este teléfono cambió las fotos y todavía no las envió.
 * Solo entonces viaja `photoUris` en un envío normal: antes cada envío llevaba la lista completa, y si
 * otro rol acababa de agregar una foto que aquí aún no llegaba, esta lista vieja la borraba en todos los
 * teléfonos aunque aquí solo se hubiera editado otro campo.
 */
const photosDirty = new Set<string>();
const photoTargetKey = (pipeline: boolean, queueId: string | null, round: string): string =>
  pipeline ? `q:${queueId ?? ''}` : `r:${round}`;

let pending: PendingSend | null = null;
let sendTimer: ReturnType<typeof setTimeout> | null = null;
let sendChain: Promise<void> = Promise.resolve();
let lastSentKey = '';

const resetOutgoing = () => {
  geoDraftBackup = null;
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = null;
  pending = null;
  lastSentKey = '';
};

const buildOutgoing = (form: RegisterTreeForm): PendingSend | null => {
  const s = store();
  if (s.networkRole === 'none' || !s.sessionActive) return null;
  const fields = getAllowedFields(s.roleLocks, s.myName, s.specializedRole);
  if (fields.length === 0) return null;
  // En pipeline solo se sincroniza el árbol de la cola que se está editando; el árbol nuevo del
  // georreferencial viaja completo al encolarlo.
  if (s.pipelineMode && !s.activeQueueId) return null;
  return {
    delta: pickFields(form, fields),
    // El árbol destino se fija AL CAMBIAR: si se elegía otro árbol antes de que venciera la espera,
    // los datos del anterior se enviaban al nuevo.
    queueId: s.pipelineMode ? s.activeQueueId : null,
    pipeline: s.pipelineMode,
    // También al cambiar: un envío que sale después del NEXT_TREE sigue siendo del árbol anterior.
    roundId,
  };
};

const sendJob = async (job: PendingSend) => {
  const s = store();
  if (s.networkRole === 'none') return;
  // Copia local de la cola con rutas locales (el lote del líder se guarda desde aquí).
  if (job.pipeline && job.queueId) s.updateQueueItemForm(job.queueId, job.delta);

  const photoKey = photoTargetKey(job.pipeline, job.queueId, job.roundId);
  const withPhotos = Array.isArray(job.delta.photoUris) && (Boolean(job.forcePhotos) || photosDirty.has(photoKey));
  const outgoing: Record<string, any> = { ...job.delta };
  if (!withPhotos) delete outgoing.photoUris;

  const key = `${job.queueId ?? ''}|${JSON.stringify(outgoing)}`;
  if (key === lastSentKey) return;

  const wire: Record<string, any> = { ...outgoing };
  // Las fotos se dan por compartidas recién al enviar: si se marcaban al codificar y el envío se
  // perdía por falta de red, después viajaban como ruta y el líder guardaba una foto inexistente.
  const shared = new Set(sharedPhotos);
  if (withPhotos) {
    wire.photoUris = await encodePhotosForWire(job.delta.photoUris, shared);
  }
  const current = store();
  // Sin conexión el envío se pierde: no se marca como enviado para repetirlo al reconectar.
  if (current.networkRole === 'worker' && !current.isConnected) return;
  lastSentKey = key;
  shared.forEach((uri) => sharedPhotos.add(uri));
  if (withPhotos) photosDirty.delete(photoKey);

  const meta = {
    senderSpecializedRole: current.specializedRole,
    senderName: current.myName,
    version: current.stateVersion,
  };
  if (job.pipeline) {
    CollabManager.sendMessage({ type: 'QUEUE_UPDATE', data: { queueId: job.queueId, formDelta: wire }, ...meta });
  } else {
    CollabManager.sendMessage({ type: 'STATE_UPDATE', data: wire, ...meta, roundId: job.roundId || undefined });
  }
};

const enqueueSend = (job: PendingSend): Promise<void> => {
  sendChain = sendChain.then(() => sendJob(job)).catch((error) => console.warn('[Collab] send failed', error));
  return sendChain;
};

/** Envía ya lo pendiente (antes de completar una sección, cambiar de árbol o guardar). */
export const flushPendingSync = (): Promise<void> => {
  if (sendTimer) {
    clearTimeout(sendTimer);
    sendTimer = null;
  }
  const job = pending;
  pending = null;
  return job ? enqueueSend(job) : sendChain;
};

const onLocalFormChange = (form: RegisterTreeForm, previous?: RegisterTreeForm) => {
  if (applyingRemote > 0) return;
  if (previous && JSON.stringify(previous.photoUris ?? []) !== JSON.stringify(form.photoUris ?? [])) {
    const s = store();
    photosDirty.add(photoTargetKey(s.pipelineMode, s.activeQueueId, roundId));
  }
  const next = buildOutgoing(form);
  if (!next) return;
  if (pending && (pending.queueId !== next.queueId || pending.pipeline !== next.pipeline || pending.roundId !== next.roundId)) {
    void flushPendingSync();
  }
  pending = next;
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = setTimeout(() => { void flushPendingSync(); }, SYNC_DEBOUNCE_MS);
};

/** Reenvía la sección propia completa, fotos incluidas (tras reconectar o recibir roles). */
const resendOwnFields = () => {
  lastSentKey = '';
  onLocalFormChange(collabForm$.peek());
  if (pending) pending = { ...pending, forcePhotos: true };
  return flushPendingSync();
};

// ---- Identidad del dispositivo ----------------------------------------------------------------

const DEVICE_ID_KEY = '@arbolec:collab_device_id';
let cachedDeviceId: string | null = null;

export const getCollabDeviceId = async (): Promise<string> => {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored) {
      cachedDeviceId = stored;
      return stored;
    }
  } catch {}
  const created = generateCollabId();
  cachedDeviceId = created;
  try { await AsyncStorage.setItem(DEVICE_ID_KEY, created); } catch {}
  return created;
};

const findMe = (peers: CollabPeer[] | undefined): CollabPeer | undefined => {
  if (!Array.isArray(peers)) return undefined;
  const s = store();
  return (cachedDeviceId ? peers.find((p) => p.deviceId === cachedDeviceId) : undefined)
    ?? peers.find((p) => p.name === s.myName);
};

// ---- Cola: roles de trabajo -------------------------------------------------------------------

/** Secciones de la cola que me tocan (las de georreferencial se completan al encolar). */
export const getMyQueueRoles = (): AssignedRole[] => {
  const s = store();
  const owned = getOwnedRoles(s.roleLocks, s.myName);
  const roles = owned.length ? owned : (s.specializedRole ? [s.specializedRole] : []);
  return roles.filter((role) => role !== 'georreferencial');
};

export const isQueueItemPendingFor = (item: TreeQueueItem, roles: AssignedRole[]): boolean =>
  item.stage !== 'geo_pending' && item.stage !== 'completed' && roles.some((role) => !item.completedSections[role]);

export const getNextQueueItemForMe = (): TreeQueueItem | null => {
  const s = store();
  if (!s.pipelineMode) return null;
  const roles = getMyQueueRoles();
  if (roles.length === 0) return null;
  return s.treeQueue.find((item) => isQueueItemPendingFor(item, roles)) ?? null;
};

/** Listo para guardar como árbol completo: todas las secciones y ningún obligatorio pendiente. */
export const isQueueItemReady = (item: TreeQueueItem): boolean =>
  Boolean(item.completedSections.georreferencial && item.completedSections.dasometrico && item.completedSections.fitosanitario)
  && getMissingRequiredFields(item.form).length === 0;

const setEditing = (queueId: string, editing: boolean) => {
  const s = store();
  const item = s.treeQueue.find((i) => i.queueId === queueId);
  if (item) {
    const editors = new Set(item.activeEditors || []);
    if (editing) editors.add(s.myName); else editors.delete(s.myName);
    s.updateQueueItem(queueId, { activeEditors: Array.from(editors) });
  }
  CollabManager.sendMessage({
    type: editing ? 'QUEUE_EDIT_START' : 'QUEUE_EDIT_END',
    data: { queueId, editor: s.myName },
  });
};

/** Quien se desconecta deja de figurar editando (al reconectar lo vuelve a anunciar). */
const clearEditorPresence = (editor: string) => {
  store().treeQueue.forEach((item) => {
    if (!item.activeEditors?.includes(editor)) return;
    store().updateQueueItem(item.queueId, { activeEditors: item.activeEditors.filter((name) => name !== editor) });
    CollabManager.sendMessage({ type: 'QUEUE_EDIT_END', data: { queueId: item.queueId, editor } });
  });
};

const autoSelectNextIfIdle = async () => {
  const s = store();
  if (!s.pipelineMode || s.activeQueueId || !s.rolesAssigned) return;
  const next = getNextQueueItemForMe();
  if (next) await selectQueueItem(next.queueId);
};

// ---- Mensajes entrantes -------------------------------------------------------------------------

const handleJoin = async (msg: CollabMessage) => {
  const s = store();
  if (s.networkRole !== 'master' || !msg.senderId) return;
  const deviceId = typeof msg.data?.deviceId === 'string' && msg.data.deviceId ? msg.data.deviceId : undefined;
  const peers = s.peers;
  // Reconexión: el mismo dispositivo (v2) o, para pares antiguos sin deviceId, el mismo nombre.
  const existing = deviceId
    ? peers.find((p) => p.deviceId === deviceId)
    : peers.find((p) => p.name === msg.senderName);
  const others = peers.filter((p) => p !== existing);
  const name = existing?.name ?? makeUniqueName(msg.senderName, [s.myName, ...others.map((p) => p.name)]);
  const peer: CollabPeer = {
    id: msg.senderId,
    name,
    role: 'worker',
    specializedRole: existing?.specializedRole ?? null,
    isConnected: true,
    lastSeen: Date.now(),
    deviceId,
  };
  s.setPeers(existing ? peers.map((p) => (p === existing ? peer : p)) : [...peers, peer]);

  // Las rutas locales del líder no le sirven al que se une: las fotos que no tiene van como datos
  // (antes las de la cola viajaban como ruta y el trabajador las veía rotas).
  const options: WireEncodeOptions = {
    force: true,
    knownNames: parseKnownNames(msg.data?.knownPhotos),
    budget: { chars: JOIN_PHOTO_BUDGET_CHARS },
  };
  const encoded = new Map<string, string>();
  const lists = [collabForm$.photoUris.peek(), ...store().treeQueue.map((item) => item.form?.photoUris)];
  for (const list of lists) {
    const uris = (Array.isArray(list) ? list : []).filter((uri): uri is string => typeof uri === 'string' && uri !== '' && !encoded.has(uri));
    const wire = await encodePhotosForWire(uris, sharedPhotos, options);
    uris.forEach((uri, index) => encoded.set(uri, wire[index] ?? uri));
  }
  const toWire = (uris: unknown) =>
    (Array.isArray(uris) ? uris : []).filter((uri): uri is string => typeof uri === 'string' && uri !== '').map((uri) => encoded.get(uri) ?? uri);

  // El estado se toma DESPUÉS de leer las fotos: lo que cambió mientras tanto ya se le envió al que se
  // une por la difusión normal, y una foto nueva que viaja como ruta la resuelve por nombre.
  const latest = store();
  const form = collabForm$.peek();
  CollabManager.sendToClient(msg.senderId, {
    type: 'JOIN_ACK',
    data: {
      protocolVersion: COLLAB_PROTOCOL_VERSION,
      assignedName: name,
      roundId,
      form: { ...form, photoUris: toWire(form.photoUris) },
      peers: latest.peers,
      roleLocks: latest.roleLocks,
      observations: latest.observations,
      treeQueue: latest.treeQueue.map((item) => ({ ...item, form: { ...item.form, photoUris: toWire(item.form?.photoUris) } })),
      removedQueueIds: Array.from(removedQueueIds),
      pipelineMode: latest.pipelineMode,
    },
  });
};

const parseKnownNames = (raw: unknown): Set<string> => {
  if (!Array.isArray(raw)) return new Set();
  return new Set(raw
    .filter((name): name is string => typeof name === 'string' && name.length > 0 && name.length <= 200)
    .slice(0, 2000)
    .map(sanitizeFileName));
};

const mergePhotoLists = (primary: unknown, secondary: unknown): string[] => {
  const first = Array.isArray(primary) ? primary.filter((uri): uri is string => typeof uri === 'string') : [];
  const second = Array.isArray(secondary) ? secondary.filter((uri): uri is string => typeof uri === 'string') : [];
  const names = new Set(first.map(fileNameOf));
  return [...first, ...second.filter((uri) => !names.has(fileNameOf(uri)))];
};

/**
 * Mi sección al reconectar, sobre la versión del líder: en mis campos manda mi copia (pudo cambiar sin
 * red), salvo las fotos, que comparten los tres roles: se unen, o una lista vieja borraría las nuevas.
 */
const ownSectionOver = (
  remoteForm: Record<string, any>,
  localForm: Record<string, any>,
  ownFields: string[],
  { onlyWritten = false }: { onlyWritten?: boolean } = {},
) => {
  // Tras un cierre de sesión el formulario local puede ser uno nuevo (otra pantalla de registro):
  // solo lo escrito pisa al líder, un campo vacío no borra lo que el líder ya tenía de esta sección.
  const isWritten = (value: unknown) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0);
  const fields = ownFields.filter((field) => field !== 'photoUris' && (!onlyWritten || isWritten(getByPath(localForm, field))));
  const delta = pickFields(localForm, fields);
  if (ownFields.includes('photoUris')) delta.photoUris = mergePhotoLists(remoteForm.photoUris, localForm.photoUris);
  return delta;
};

const isQueueItem = (item: any): item is TreeQueueItem =>
  Boolean(item && typeof item === 'object' && typeof item.queueId === 'string' && item.queueId);

/** Nombres (saneados) de las fotos que aparecen en listas recibidas, como ruta o como datos. */
const photoNamesIn = (lists: unknown[]): Set<string> => {
  const names = new Set<string>();
  lists.forEach((list) => {
    if (!Array.isArray(list)) return;
    list.forEach((uri) => {
      if (typeof uri !== 'string' || !uri) return;
      const name = isWirePhoto(uri) ? parseWirePhoto(uri)?.fileName : fileNameOf(uri);
      if (name) names.add(sanitizeFileName(name));
    });
  });
  return names;
};

/** Árbol de la cola llegado de la red, con forma completa (la UI lee secciones y campos anidados). */
const normalizeQueueItem = (item: TreeQueueItem, photoUris: string[]): TreeQueueItem => {
  const sections: Record<string, unknown> = isPlainObject(item.completedSections) ? item.completedSections : {};
  const completedSections = {
    georreferencial: sections.georreferencial === true,
    dasometrico: sections.dasometrico === true,
    fitosanitario: sections.fitosanitario === true,
  };
  return {
    ...item,
    label: typeof item.label === 'string' ? item.label : 'Árbol',
    createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
    form: { ...deepMergeForm(createEmptyCollabForm(), isPlainObject(item.form) ? item.form : {}), photoUris },
    completedSections,
    stage: stageFromSections(completedSections),
    activeEditors: Array.isArray(item.activeEditors) ? item.activeEditors.filter((name) => typeof name === 'string') : [],
  };
};

/**
 * Tras reconectar en pipeline: lo que hice sin red en otros árboles de la cola (mis campos y las
 * secciones que terminé) nunca le llegó al líder. Se reenvía; en mis campos manda mi copia.
 */
const reconcileQueueAfterReconnect = async (
  queueBefore: TreeQueueItem[],
  remoteQueue: TreeQueueItem[],
  ownFields: string[],
  rolesBefore: AssignedRole[],
) => {
  const rolesNow = getMyQueueRoles();
  const roles = rolesBefore.filter((role) => rolesNow.includes(role));
  if (ownFields.length === 0 && roles.length === 0) return;
  const remoteById = new Map(remoteQueue.map((item) => [item.queueId, item]));
  const active = store().activeQueueId;
  const sectionsToSend: { queueId: string; role: AssignedRole }[] = [];

  queueBefore.forEach((local) => {
    const remote = remoteById.get(local.queueId);
    if (!remote || !store().treeQueue.some((item) => item.queueId === local.queueId)) return;
    // El árbol abierto lo reenvía resendOwnFields desde el formulario (puede ir más adelantado).
    if (local.queueId !== active && ownFields.length) {
      const mine = ownSectionOver(remote.form, local.form, ownFields);
      const theirs = ownSectionOver(remote.form, remote.form, ownFields);
      if (JSON.stringify(mine) !== JSON.stringify(theirs)) {
        // Fotos agregadas sin red: la unión lleva alguna que el líder no tiene y debe viajar.
        const forcePhotos = JSON.stringify(mine.photoUris ?? null) !== JSON.stringify(theirs.photoUris ?? null);
        void enqueueSend({ delta: mine, queueId: local.queueId, pipeline: true, roundId, forcePhotos });
      }
    }
    roles
      .filter((role) => local.completedSections?.[role] && !remote.completedSections?.[role])
      .forEach((role) => sectionsToSend.push({ queueId: local.queueId, role }));
  });

  // Las secciones van después de sus datos: el líder no debe ver "terminado" sin los campos.
  await sendChain;
  sectionsToSend.forEach(({ queueId, role }) => {
    store().markSectionComplete(queueId, role);
    CollabManager.sendMessage({ type: 'QUEUE_SECTION_DONE', data: { queueId, role } });
  });
};

const handleJoinAck = async (msg: CollabMessage) => {
  const s = store();
  if (s.networkRole !== 'worker' || !msg.data) return;
  const data = msg.data;

  // Tras una reconexión nada de lo enviado antes se puede dar por entregado: un mensaje escrito justo
  // antes del corte se pierde con la conexión, y el filtro de repetidos impedía reenviarlo al conciliar.
  lastSentKey = '';

  // Fotos que este teléfono daba por compartidas pero el líder no tiene (el envío se perdió al caerse
  // la red): vuelven a viajar como datos en el reenvío de abajo.
  const leaderPhotos = photoNamesIn([
    data.form?.photoUris,
    ...(Array.isArray(data.treeQueue) ? data.treeQueue.map((item: any) => item?.form?.photoUris) : []),
  ]);
  Array.from(sharedPhotos).forEach((uri) => {
    if (!leaderPhotos.has(sanitizeFileName(fileNameOf(uri)))) sharedPhotos.delete(uri);
  });

  // Lo que este teléfono tenía antes del ACK: su sección puede traer cambios hechos sin conexión.
  // Si la sesión se cerró sin red y se vuelve a unir al mismo líder, cuenta la sección que tenía
  // al cerrarse (igual que en una reconexión); el `roundId` guardado decide si el árbol sigue abierto.
  const rejoining = s.rolesAssigned ? null : undeliveredSection;
  undeliveredSection = null;
  const fieldsBefore = s.rolesAssigned ? getAllowedFields(s.roleLocks, s.myName, s.specializedRole) : (rejoining?.ownFields ?? []);
  const rolesBefore = s.rolesAssigned ? getMyQueueRoles() : (rejoining?.queueRoles ?? []);
  const queueBefore = rejoining?.treeQueue ?? s.treeQueue;
  const observationsBefore = s.observations;
  const activeBefore = rejoining?.activeQueueId ?? s.activeQueueId;

  // El líder guardó el árbol y empezó otro mientras este teléfono no tenía red (no le llegó el
  // NEXT_TREE): lo que quedó sin enviar era del árbol ya guardado y no debe pasar al siguiente.
  const remoteRound = typeof data.roundId === 'string' ? data.roundId : '';
  const movedOn = Boolean(remoteRound && roundId && remoteRound !== roundId);
  if (remoteRound) roundId = remoteRound;
  if (movedOn) {
    resetOutgoing();
    s.clearObservations();
  }

  if (typeof data.assignedName === 'string' && data.assignedName.trim() && data.assignedName !== s.myName) {
    s.setMyName(data.assignedName);
    CollabManager.setSenderName(data.assignedName);
  }
  if (Array.isArray(data.peers)) s.setPeers(data.peers);
  if (isPlainObject(data.roleLocks)) s.applyRoleLocks(data.roleLocks);
  if (Array.isArray(data.observations)) s.mergeObservations(data.observations);
  if (typeof data.pipelineMode === 'boolean') s.setPipelineMode(data.pipelineMode);
  const me = findMe(data.peers);
  if (me?.specializedRole) store().setSpecializedRole(me.specializedRole);

  const remoteQueue: TreeQueueItem[] = [];
  if (Array.isArray(data.treeQueue)) {
    const locals = localPhotoPaths();
    for (const item of data.treeQueue.filter(isQueueItem)) {
      const photoUris = await decodeIncomingPhotos(item.form?.photoUris, locals, sharedPhotos);
      remoteQueue.push(normalizeQueueItem(item, photoUris));
    }
    store().syncQueue(remoteQueue);
  }
  // Árboles que el líder guardó mientras no había conexión (no llegó el BATCH_SAVE).
  const removed = Array.isArray(data.removedQueueIds)
    ? data.removedQueueIds.filter((id: unknown): id is string => typeof id === 'string')
    : [];
  if (removed.length) {
    store().removeQueueItems(removed);
    store().pruneObservations(removed, false);
  }
  // Reunión tras un cierre: el árbol que estaba abierto se retoma si el líder todavía lo tiene en
  // la cola (el cierre lo había soltado); si ya lo guardó, abajo se avisa como en una reconexión.
  if (rejoining && activeBefore && !store().activeQueueId && store().treeQueue.some((item) => item.queueId === activeBefore)) {
    store().setActiveQueueId(activeBefore);
  }

  const after = store();
  // Solo se conserva lo que sigue siendo mío: una reasignación hecha sin red no pisa al nuevo dueño.
  const ownFields = after.rolesAssigned && !movedOn
    ? getAllowedFields(after.roleLocks, after.myName, after.specializedRole).filter((field) => fieldsBefore.includes(field))
    : [];

  if (data.form && !after.pipelineMode) {
    const remoteForm = data.form as RegisterTreeForm;
    const remotePhotos = await decodeIncomingPhotos(remoteForm.photoUris, collabForm$.photoUris.peek(), sharedPhotos);
    const remote = { ...remoteForm, photoUris: remotePhotos };
    applyRemoteChange(() => {
      // Reconexión: se toma lo del líder salvo la sección propia (se reenvía justo después).
      const base = deepMergeForm(createEmptyCollabForm(), remote);
      const mine = ownSectionOver(remote, collabForm$.peek(), ownFields, { onlyWritten: rejoining !== null });
      collabForm$.set(ownFields.length ? deepMergeForm(base, mine) : base);
    });
    if (movedOn) {
      showAlert({
        variant: 'warning',
        title: 'El líder pasó al siguiente árbol',
        message: 'Mientras estabas sin conexión el líder guardó el árbol. Tu formulario se actualizó al árbol actual; lo que no alcanzó a enviarse no se incluyó.',
      });
    }
  }

  if (after.pipelineMode) {
    await reconcileQueueAfterReconnect(queueBefore, remoteQueue, ownFields, rolesBefore);
    const active = store().activeQueueId;
    if (activeBefore && !active) {
      resetOutgoing();
      restoreDraftOrReset();
      showAlert({
        variant: 'warning',
        title: 'Árbol ya guardado',
        message: 'Mientras estabas sin conexión el líder guardó el árbol que tenías abierto; lo que no alcanzó a enviarse no se incluyó.',
      });
    } else if (active) {
      // Lo que hizo el resto del equipo mientras tanto, sin pisar mis campos del árbol abierto.
      const item = store().treeQueue.find((i) => i.queueId === active);
      if (item) {
        applyRemoteChange(() => {
          const base = deepMergeForm(createEmptyCollabForm(), clone(item.form));
          collabForm$.set(deepMergeForm(base, ownSectionOver(item.form, collabForm$.peek(), ownFields, { onlyWritten: rejoining !== null })));
        });
        setEditing(active, true);
      }
    }
  }

  if (after.rolesAssigned) await resendOwnFields();
  // Observaciones escritas sin conexión: el líder todavía no las tiene.
  const remoteObservations = Array.isArray(data.observations) ? data.observations : [];
  if (!movedOn && mergeObservationLists(remoteObservations, observationsBefore).changed) broadcastObservations();
  await autoSelectNextIfIdle();
};

const handleRoleAssignment = async (msg: CollabMessage) => {
  const s = store();
  if (isPlainObject(msg.data?.roleLocks)) s.applyRoleLocks(msg.data.roleLocks);
  if (typeof msg.data?.pipelineMode === 'boolean') s.setPipelineMode(msg.data.pipelineMode);
  if (Array.isArray(msg.data?.peers)) {
    s.setPeers(msg.data.peers);
    const me = findMe(msg.data.peers);
    if (me) store().setSpecializedRole(me.specializedRole ?? null);
  }
  await resendOwnFields();
  await autoSelectNextIfIdle();
};

const handleFinish = (msg: CollabMessage) => {
  const s = store();
  if (s.networkRole !== 'worker') return;
  const ended = msg.data?.reason === 'ended';
  resetOutgoing();
  s.resetSession();
  if (ended) {
    showAlert({
      variant: 'warning',
      title: 'Sesión finalizada',
      message: 'El líder cerró la sesión colaborativa. Los datos que ingresaste se conservan en el formulario.',
    });
    return;
  }
  s.clearObservations();
  resetForm();
  showAlert({
    variant: 'success',
    title: 'Registro finalizado',
    message: 'El líder guardó el árbol y cerró la sesión colaborativa. El formulario se reinició.',
  });
};

const handleNextTree = (msg: CollabMessage) => {
  const s = store();
  if (s.networkRole !== 'worker') return;
  if (typeof msg.data?.roundId === 'string') roundId = msg.data.roundId;
  resetOutgoing();
  s.clearObservations();
  resetForm();
  showAlert({
    variant: 'success',
    title: 'Árbol registrado',
    message: 'El líder guardó el árbol. El formulario quedó listo para el siguiente.',
  });
};

const handleQueuePush = async (msg: CollabMessage) => {
  const item = msg.data?.item;
  if (!isQueueItem(item)) return;
  const photos = await decodeIncomingPhotos(item.form?.photoUris, localPhotoPaths(), sharedPhotos);
  store().pushToQueue(normalizeQueueItem(item, photos));
  await autoSelectNextIfIdle();
};

const handleEditPresence = (msg: CollabMessage, editing: boolean) => {
  const queueId = msg.data?.queueId;
  const editor = msg.data?.editor;
  if (!queueId || !editor) return;
  const s = store();
  const item = s.treeQueue.find((i) => i.queueId === queueId);
  if (!item) return;
  const editors = new Set(item.activeEditors || []);
  if (editing) editors.add(editor); else editors.delete(editor);
  s.updateQueueItem(queueId, { activeEditors: Array.from(editors) });
};

const handleBatchSaved = async (msg: CollabMessage) => {
  const s = store();
  if (s.networkRole !== 'worker') return;
  const rawIds = msg.data?.savedQueueIds;
  // Sin el campo = líder v1 (guardó toda la cola). Presente pero inválido = mensaje corrupto: se ignora
  // en vez de vaciar la cola.
  if (rawIds !== undefined && (!Array.isArray(rawIds) || rawIds.some((id: unknown) => typeof id !== 'string'))) return;
  const ids: string[] | null = Array.isArray(rawIds) ? rawIds : null;
  const failed = Number(msg.data?.failedCount) || 0;
  const active = s.activeQueueId;
  if (ids) {
    s.removeQueueItems(ids);
    s.pruneObservations(ids, failed === 0);
  } else {
    // Líder con protocolo v1: guardó toda la cola.
    s.clearQueue();
    s.clearObservations();
  }
  if (active && (ids ? ids.includes(active) : true)) {
    resetOutgoing();
    resetForm();
  }
  const saved = Number(msg.data?.savedCount) || 0;
  const drafts = Number(msg.data?.draftCount) || 0;
  showAlert({
    variant: failed ? 'warning' : 'success',
    title: 'Lote guardado',
    message: `El líder guardó ${saved} ${saved === 1 ? 'árbol completo' : 'árboles completos'} y ${drafts} ${drafts === 1 ? 'borrador' : 'borradores'}.`
      + (failed ? ` ${failed} quedaron en la cola por un error.` : ''),
  });
  await autoSelectNextIfIdle();
};

const allowedFieldsFor = (msg: CollabMessage): string[] => {
  const s = store();
  return getAllowedFields(s.roleLocks, msg.senderName || '', msg.senderSpecializedRole);
};

const handleStateUpdate = async (msg: CollabMessage) => {
  if (!msg.data || typeof msg.data !== 'object') return;
  // De un árbol ya guardado (llegó tarde o de un teléfono que estuvo sin red).
  if (roundId && typeof msg.roundId === 'string' && msg.roundId && msg.roundId !== roundId) return;
  const fields = allowedFieldsFor(msg);
  if (fields.length === 0) return;
  const delta = pickFields(msg.data, fields);
  if (Array.isArray(delta.photoUris)) {
    delta.photoUris = await decodeIncomingPhotos(delta.photoUris, collabForm$.photoUris.peek(), sharedPhotos);
  }
  applyRemoteChange(() => applyDeltaToForm(delta));
};

const handleQueueUpdate = async (msg: CollabMessage) => {
  const queueId = msg.data?.queueId;
  const rawDelta = msg.data?.formDelta;
  if (!queueId || !rawDelta || typeof rawDelta !== 'object') return;
  const fields = allowedFieldsFor(msg);
  if (fields.length === 0) return;
  // Permisos ANTES de tocar la cola: antes se aplicaba el delta completo, con fotos en base64.
  const delta = pickFields(rawDelta, fields);
  const s = store();
  const item = s.treeQueue.find((i) => i.queueId === queueId);
  const isActive = s.activeQueueId === queueId;
  if (Array.isArray(delta.photoUris)) {
    const locals = isActive ? collabForm$.photoUris.peek() : item?.form?.photoUris;
    delta.photoUris = await decodeIncomingPhotos(delta.photoUris, locals, sharedPhotos);
  }
  if (item) store().updateQueueItemForm(queueId, delta);
  if (store().activeQueueId === queueId) applyRemoteChange(() => applyDeltaToForm(delta));
};

const handleMessage = async (msg: CollabMessage) => {
  const s = store();
  switch (msg.type) {
    case 'JOIN':
    case 'RECONNECT':
      return handleJoin(msg);
    case 'JOIN_ACK':
      return handleJoinAck(msg);
    case 'PEER_LIST':
      if (s.networkRole === 'worker' && Array.isArray(msg.data?.peers)) {
        s.setPeers(msg.data.peers);
        const me = findMe(msg.data.peers);
        if (s.rolesAssigned && me?.specializedRole) store().setSpecializedRole(me.specializedRole);
      }
      return;
    case 'ROLE_ASSIGNMENT':
      return handleRoleAssignment(msg);
    case 'OBS_SYNC':
      if (Array.isArray(msg.data?.observations)) s.mergeObservations(msg.data.observations);
      return;
    case 'FINISH_SESSION':
      return handleFinish(msg);
    case 'NEXT_TREE':
      return handleNextTree(msg);
    case 'PEER_DISCONNECTED':
      if (s.networkRole === 'master' && msg.senderId) {
        const peer = s.peers.find((p) => p.id === msg.senderId);
        s.removePeer(msg.senderId);
        if (peer) clearEditorPresence(peer.name);
      }
      return;
    case 'QUEUE_PUSH':
      return handleQueuePush(msg);
    case 'QUEUE_SECTION_DONE':
      if (msg.data?.queueId && ALL_ROLES.includes(msg.data.role)) s.markSectionComplete(msg.data.queueId, msg.data.role);
      return;
    case 'QUEUE_EDIT_START':
      return handleEditPresence(msg, true);
    case 'QUEUE_EDIT_END':
      return handleEditPresence(msg, false);
    case 'BATCH_SAVE':
      return handleBatchSaved(msg);
    case 'STATE_UPDATE':
      return handleStateUpdate(msg);
    case 'QUEUE_UPDATE':
      return handleQueueUpdate(msg);
    default:
      return;
  }
};

// Se procesan en orden: decodificar una foto es asíncrono y un mensaje posterior no debe
// aplicarse antes que uno anterior.
let incomingChain: Promise<void> = Promise.resolve();
const enqueueIncoming = (msg: CollabMessage) => {
  incomingChain = incomingChain
    .then(() => handleMessage(msg))
    .catch((error) => console.warn(`[Collab] error handling ${msg?.type}`, error));
  return incomingChain;
};

/** Espera a que se procesen los mensajes recibidos hasta ahora (pruebas y cierres ordenados). */
export const whenIncomingProcessed = () => incomingChain;

// ---- Acciones de sesión ---------------------------------------------------------------------------

export type SessionQrConfig = { ip: string; port: number; leader?: string };

/** Valida el QR del líder: `{ ip, port, leader? }`. */
export const parseSessionQr = (raw: string): SessionQrConfig | null => {
  try {
    const config = JSON.parse(raw);
    const ip = typeof config?.ip === 'string' ? config.ip.trim() : '';
    const port = Number(config?.port);
    const isIpv4 = /^(\d{1,3})(\.\d{1,3}){3}$/.test(ip) && ip.split('.').every((part: string) => Number(part) <= 255);
    if (!isIpv4 || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { ip, port, leader: typeof config.leader === 'string' ? config.leader : undefined };
  } catch {
    return null;
  }
};

export const buildSessionQr = (ip: string): string =>
  JSON.stringify({ ip, port: CollabManager.getActivePort(), leader: store().myName || undefined });

export const startMasterSession = (ip: string) => {
  resetOutgoing();
  sharedPhotos.clear();
  photosDirty.clear();
  removedQueueIds.clear();
  undeliveredSection = null;
  leaderAddress = '';
  roundId = generateCollabId();
  const s = store();
  s.setNetworkRole('master');
  s.setSessionActive(true);
  if (!s.myName) s.setMyName('Líder');
  CollabManager.startMasterSession(ip);
};

export const joinSession = async (config: SessionQrConfig) => {
  const deviceId = await getCollabDeviceId();
  resetOutgoing();
  sharedPhotos.clear();
  photosDirty.clear();
  removedQueueIds.clear();
  // Reunión con el mismo líder tras un cierre sin red: se parte del árbol en que quedó, como en una
  // reconexión, para que el JOIN_ACK conserve la sección propia o detecte que el líder pasó a otro.
  leaderAddress = `${config.ip}:${config.port}`;
  if (undeliveredSection && undeliveredSection.leader !== leaderAddress) undeliveredSection = null;
  roundId = undeliveredSection?.roundId ?? '';
  const s = store();
  s.setNetworkRole('worker');
  s.setSessionActive(true);
  if (!s.myName) s.setMyName('Colaborador');
  CollabManager.joinSession(config.ip, config.port, false, store().myName, deviceId);
};

/** Salir (trabajador) o cerrar la sesión sin guardar (líder): los datos del formulario se conservan. */
export const leaveSession = async () => {
  const s = store();
  if (s.networkRole === 'master') {
    CollabManager.endSession({ type: 'FINISH_SESSION', data: { reason: 'ended' } });
  } else {
    await flushPendingSync();
    // Sin red lo pendiente no salió: si vuelve a unirse al mismo líder, su sección se conserva.
    if (!store().isConnected) rememberUndeliveredSection();
    CollabManager.stopSession();
  }
  resetOutgoing();
  store().resetSession();
};

/** El líder registró el árbol y cierra la sesión. */
export const finishSessionAfterSave = () => {
  CollabManager.endSession({ type: 'FINISH_SESSION', data: { reason: 'saved' } });
  resetOutgoing();
  const s = store();
  s.resetSession();
  s.clearObservations();
};

/** El líder registró el árbol y sigue con el mismo equipo. El formulario lo reinicia la pantalla. */
export const startNextTree = () => {
  roundId = generateCollabId();
  CollabManager.sendMessage({ type: 'NEXT_TREE', data: { roundId } });
  store().clearObservations();
  resetOutgoing();
};

export type RoleDraft = { dasometrico: string | null; fitosanitario: string | null };
export const LEADER_MEMBER_ID = 'master';

/** Valida la asignación del líder. Devuelve el mensaje de error o null. */
export const validateRoleDraft = (draft: RoleDraft, peers: CollabPeer[]): string | null => {
  if (!draft.dasometrico || !draft.fitosanitario) {
    return 'Asigna los roles Dasométrico y Fitosanitario antes de confirmar.';
  }
  const memberIds = new Set([LEADER_MEMBER_ID, ...peers.map((p) => p.id)]);
  if (!memberIds.has(draft.dasometrico) || !memberIds.has(draft.fitosanitario)) {
    return 'Uno de los integrantes elegidos ya no está en el equipo. Vuelve a elegir.';
  }
  const assigned = new Set([LEADER_MEMBER_ID, draft.dasometrico, draft.fitosanitario]);
  const idle = peers.filter((p) => !assigned.has(p.id));
  if (idle.length > 0) {
    return `Todos deben tener una tarea. Sin rol: ${idle.map((p) => p.name).join(', ')}.`;
  }
  return null;
};

/** El líder asigna roles (él es siempre georreferencial) y los envía al equipo. */
export const assignRoles = (draft: RoleDraft, pipelineMode: boolean): string | null => {
  const s = store();
  const error = validateRoleDraft(draft, s.peers);
  if (error) return error;

  const finalRoles: Record<AssignedRole, string> = {
    georreferencial: LEADER_MEMBER_ID,
    dasometrico: draft.dasometrico!,
    fitosanitario: draft.fitosanitario!,
  };
  const nameOf = (memberId: string) =>
    memberId === LEADER_MEMBER_ID ? (s.myName || 'Líder') : (s.peers.find((p) => p.id === memberId)?.name || memberId);

  const roleLocks: Record<string, { lockedBy: string; role: AssignedRole }> = {};
  ALL_ROLES.forEach((role) => {
    ROLE_STEP_MAP[role].forEach((step) => {
      roleLocks[`step-${step}`] = { lockedBy: nameOf(finalRoles[role]), role };
    });
  });
  // Rol principal = el primero que tenga (un integrante puede cubrir dasométrico y fitosanitario).
  const primaryRoleOf = (memberId: string) => ALL_ROLES.find((role) => finalRoles[role] === memberId) ?? null;
  const updatedPeers = s.peers.map((p) => ({ ...p, specializedRole: primaryRoleOf(p.id) }));

  s.setSpecializedRole('georreferencial');
  s.setPeers(updatedPeers);
  s.applyRoleLocks(roleLocks);
  s.setRolesAssigned(true);
  s.setPipelineMode(pipelineMode);
  CollabManager.sendMessage({ type: 'ROLE_ASSIGNMENT', data: { roleLocks, peers: updatedPeers, pipelineMode } });
  void resendOwnFields();
  return null;
};

/**
 * Quita a un integrante desconectado. Si tenía pantallas asignadas, quedan sin dueño: devuelve true
 * para que el líder reasigne las tareas.
 */
export const removePeerFromSession = (peerId: string): boolean => {
  const s = store();
  const peer = s.peers.find((p) => p.id === peerId);
  if (!peer) return false;
  const hadLocks = Object.values(s.roleLocks).some((lock) => lock.lockedBy === peer.name);
  s.removePeerCompletely(peerId);
  if (hadLocks) store().setRolesAssigned(false);
  return hadLocks;
};

// ---- Acciones del pipeline ----------------------------------------------------------------------

/**
 * Árbol nuevo que el georreferencial estaba llenando cuando abrió uno de la cola: se restaura al
 * volver (antes abrir un árbol de la cola lo borraba).
 */
let geoDraftBackup: RegisterTreeForm | null = null;

const ownsGeo = (): boolean => {
  const s = store();
  return getOwnedRoles(s.roleLocks, s.myName).includes('georreferencial') || s.specializedRole === 'georreferencial';
};

/** Tras soltar un árbol de la cola: el borrador del georreferencial, o un formulario vacío. */
const restoreDraftOrReset = () => {
  const backup = geoDraftBackup;
  geoDraftBackup = null;
  if (backup) applyRemoteChange(() => collabForm$.set(backup));
  else resetForm();
};

/** Hay un borrador del georreferencial esperando a que vuelva de la cola. */
export const hasGeoDraftBackup = () => geoDraftBackup !== null;

/** El georreferencial envía el árbol que llenó a la cola. */
export const pushTreeToQueue = async (form: RegisterTreeForm): Promise<TreeQueueItem> => {
  await flushPendingSync();
  const s = store();
  const number = s.treeCounter;
  s.incrementTreeCounter();
  const item: TreeQueueItem = {
    queueId: s.draftQueueId || generateCollabId(),
    form: clone(form),
    stage: 'queued',
    label: `Árbol ${number}`,
    createdAt: Date.now(),
    completedSections: { georreferencial: true, dasometrico: false, fitosanitario: false },
    activeEditors: [],
  };
  s.pushToQueue(item);
  const photos = await encodePhotosForWire(item.form.photoUris, sharedPhotos);
  CollabManager.sendMessage({ type: 'QUEUE_PUSH', data: { item: { ...item, form: { ...item.form, photoUris: photos } } } });
  store().renewDraftQueueId();
  return item;
};

/** Abre un árbol de la cola en el formulario. */
export const selectQueueItem = async (queueId: string): Promise<boolean> => {
  if (!store().treeQueue.some((i) => i.queueId === queueId)) return false;
  if (store().activeQueueId === queueId) return true;
  await flushPendingSync();
  const previous = store().activeQueueId;
  if (previous) setEditing(previous, false);
  const item = store().treeQueue.find((i) => i.queueId === queueId);
  if (!item) return false;
  if (!previous && ownsGeo() && !geoDraftBackup) geoDraftBackup = clone(collabForm$.peek());
  store().setActiveQueueId(queueId);
  applyRemoteChange(() => collabForm$.set(deepMergeForm(createEmptyCollabForm(), clone(item.form))));
  setEditing(queueId, true);
  return true;
};

/** Deja de editar el árbol de la cola y vuelve a un formulario vacío. */
export const releaseActiveQueueItem = async () => {
  await flushPendingSync();
  const active = store().activeQueueId;
  if (active) {
    setEditing(active, false);
    store().setActiveQueueId(null);
  }
  restoreDraftOrReset();
};

/**
 * Marca como terminadas mis secciones del árbol activo y abre el siguiente pendiente. Antes los
 * cambios de los últimos segundos se perdían: el envío esperaba un temporizador que leía un árbol
 * activo ya vacío.
 */
export const completeMySection = async (): Promise<{ next: TreeQueueItem | null } | null> => {
  const queueId = store().activeQueueId;
  if (!queueId) return null;
  await flushPendingSync();
  getMyQueueRoles().forEach((role) => {
    store().markSectionComplete(queueId, role);
    CollabManager.sendMessage({ type: 'QUEUE_SECTION_DONE', data: { queueId, role } });
  });
  setEditing(queueId, false);
  store().setActiveQueueId(null);
  const next = getNextQueueItemForMe();
  if (next) await selectQueueItem(next.queueId);
  else restoreDraftOrReset();
  return { next };
};

export type BatchSaveResult = { saved: number; drafts: number; failed: number; savedIds: string[] };
type SaveTreeFn = (form: RegisterTreeForm, options: { isDraft: boolean }) => Promise<void>;

/** Guardado del lote en curso: un segundo "Guardar lote" mientras tanto duplicaba todos los árboles. */
let batchInFlight: Promise<BatchSaveResult> | null = null;

export const isBatchSaveInProgress = () => batchInFlight !== null;

/**
 * Guarda la cola (solo el líder). Completo = todas las secciones y sin obligatorios pendientes; el
 * resto se guarda como borrador. Si uno falla, reintentar no duplica los ya guardados. Una sola
 * ejecución a la vez: un pedido mientras otra sigue guardando recibe el resultado de esa.
 */
export const runBatchSave = (saveTree: SaveTreeFn): Promise<BatchSaveResult> => {
  if (batchInFlight) return batchInFlight;
  const run = saveQueueBatch(saveTree);
  batchInFlight = run;
  const clear = () => { if (batchInFlight === run) batchInFlight = null; };
  run.then(clear, clear);
  return run;
};

const saveQueueBatch = async (saveTree: SaveTreeFn): Promise<BatchSaveResult> => {
  if (store().networkRole !== 'master') throw new Error('Solo el líder puede guardar el lote.');
  await flushPendingSync();
  const { treeQueue, observations } = store();
  const result: BatchSaveResult = { saved: 0, drafts: 0, failed: 0, savedIds: [] };

  for (const item of treeQueue) {
    const form: RegisterTreeForm = {
      ...clone(item.form),
      comentario: appendObservations(item.form.comentario, observationsTextFor(observations, item.queueId)),
    };
    const complete = isQueueItemReady(item);
    try {
      await saveTree(form, { isDraft: !complete });
      if (complete) result.saved++; else result.drafts++;
      result.savedIds.push(item.queueId);
    } catch (error) {
      console.warn('[Collab] batch save failed for', item.label, error);
      result.failed++;
    }
  }

  const active = store().activeQueueId;
  result.savedIds.forEach((id) => removedQueueIds.add(id));
  store().removeQueueItems(result.savedIds);
  // Las generales se agregaron a cada árbol guardado; se conservan si quedan árboles por guardar.
  store().pruneObservations(result.savedIds, result.failed === 0);
  if (active && result.savedIds.includes(active)) restoreDraftOrReset();
  CollabManager.sendMessage({
    type: 'BATCH_SAVE',
    data: { savedCount: result.saved, draftCount: result.drafts, failedCount: result.failed, savedQueueIds: result.savedIds },
  });
  return result;
};

// ---- Bitácora de observaciones -----------------------------------------------------------------

const broadcastObservations = () => {
  const s = store();
  if (s.sessionActive && s.networkRole !== 'none') {
    CollabManager.sendMessage({ type: 'OBS_SYNC', data: { observations: s.observations } });
  }
};

/** Árbol al que se asocia una observación nueva en modo pipeline. */
const observationTarget = (): string | null => {
  const s = store();
  if (!s.pipelineMode) return null;
  if (s.activeQueueId) return s.activeQueueId;
  const isGeo = s.specializedRole === 'georreferencial' || getOwnedRoles(s.roleLocks, s.myName).includes('georreferencial');
  return isGeo ? s.draftQueueId : null;
};

export const addCollabObservation = (text: string): ObservationEntry | null => {
  const clean = text.trim();
  if (!clean) return null;
  const s = store();
  const entry: ObservationEntry = {
    id: generateCollabId(),
    author: s.myName || 'Usuario local',
    authorRole: s.specializedRole,
    text: clean,
    timestamp: Date.now(),
    queueId: observationTarget(),
  };
  s.addObservation(entry);
  broadcastObservations();
  return entry;
};

export const editCollabObservation = (id: string, text: string) => {
  const clean = text.trim();
  if (!clean) return;
  store().updateObservation(id, clean);
  broadcastObservations();
};

export const deleteCollabObservation = (id: string) => {
  store().removeObservation(id);
  broadcastObservations();
};

/** Cada quien edita o borra lo suyo; el líder puede moderar toda la bitácora. */
export const canModifyObservation = (entry: ObservationEntry): boolean => {
  const s = store();
  return s.networkRole !== 'worker' || entry.author === s.myName;
};

// ---- Inicialización -------------------------------------------------------------------------------

/** Tiempo sin conexión con el líder antes de dar la sesión por perdida (la cámara corta la red). */
export const WORKER_GRACE_MS = 90000;

let initialized = false;
let graceTimer: ReturnType<typeof setTimeout> | null = null;

const clearGrace = () => {
  if (graceTimer) clearTimeout(graceTimer);
  graceTimer = null;
};

export const initCollabSession = () => {
  if (initialized) return;
  initialized = true;

  CollabManager.setCallbacks(
    (msg) => { void enqueueIncoming(msg); },
    (connected) => store().setConnected(connected),
  );
  CollabManager.setJoinDataProvider(() => ({ knownPhotos: knownPhotoNames() }));

  collabForm$.onChange(({ value, getPrevious }) => onLocalFormChange(value as RegisterTreeForm, getPrevious() as RegisterTreeForm));

  useCollabStore.subscribe((state, previous) => {
    if (state.networkRole === 'master' && state.sessionActive && state.peers !== previous.peers) {
      CollabManager.sendMessage({ type: 'PEER_LIST', data: { peers: state.peers } });
    }

    const waiting = state.networkRole === 'worker' && state.sessionActive && !state.isConnected;
    if (!waiting) {
      clearGrace();
    } else if (!graceTimer) {
      graceTimer = setTimeout(() => {
        graceTimer = null;
        const current = store();
        if (current.networkRole !== 'worker' || current.isConnected || !current.sessionActive) return;
        // Lo escrito sin red sigue en el formulario: al volver a unirse al mismo líder se reenvía.
        rememberUndeliveredSection();
        CollabManager.stopSession();
        resetOutgoing();
        current.resetSession();
        showAlert({
          variant: 'error',
          title: 'Conexión perdida',
          message: 'No se pudo reconectar con el líder. La sesión terminó y tus datos se conservan en el formulario.',
        });
      }, WORKER_GRACE_MS);
    }
  });
};

/**
 * La pantalla que crea un grupo o se une a uno le pasa lo que ya tenía escrito: desde ahí trabaja
 * sobre `collabForm$`, que sobrevive a que la pantalla se desmonte. Sin sesión, cada pantalla usa su
 * propio formulario (dos registros apilados no deben compartir datos).
 */
export const adoptFormForSession = (form: RegisterTreeForm) => {
  applyRemoteChange(() => collabForm$.set(deepMergeForm(createEmptyCollabForm(), clone(form))));
};
