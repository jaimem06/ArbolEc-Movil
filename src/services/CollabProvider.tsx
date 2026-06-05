import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useObservable } from '@legendapp/state/react';
import CollabManager, { CollabMessage } from '../modules/collab/CollabManager';
import { useCollabStore, ObservationEntry, CollabRole } from '../store/slices/collabSlice';
import { RegisterTreeForm } from '../modules/drawer/presentation/screens/RegisterTree/types';
import { ROLE_FIELDS, ROLE_STEP_MAP, SpecializedRole } from '../modules/collab/collabConstants';
import { autoAssignMissingRoles } from '../modules/collab/collabUtils';
import { showAlert } from '@components/Alerts';
import * as FileSystem from 'expo-file-system/legacy';
import { StorageService } from '@utils/storage';

const defaultForm: RegisterTreeForm = {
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
};

interface CollabContextType {
  form$: any; 
}

const CollabContext = createContext<CollabContextType | null>(null);

export const CollabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const form$ = useObservable<RegisterTreeForm>(defaultForm);
  const { 
    setConnected, addPeer, removePeer, 
    networkRole, isConnected, resetSession, 
    peers, roleLocks, myName, setMyName, setMyId,
    setPeers, applyRoleLocks, mergeObservations, observations,
    specializedRole, stateVersion, sessionActive, pipelineMode, activeQueueId
  } = useCollabStore();
  
  const isUpdatingFromNetwork = useRef(false);
  const lastSentData = useRef<string>('');
  const sendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedLocalUris = useRef<Set<string>>(new Set());

  const stateRef = useRef<{
    roleLocks: Record<string, { lockedBy: string; role: SpecializedRole }>;
    specializedRole: SpecializedRole;
    myName: string;
    stateVersion: number;
    observations: ObservationEntry[];
    pipelineMode: boolean;
    activeQueueId: string | null;
    peers: any[];
    networkRole: CollabRole;
  }>({
    roleLocks,
    specializedRole,
    myName,
    stateVersion,
    observations,
    pipelineMode,
    activeQueueId,
    peers,
    networkRole,
  });

  useEffect(() => {
    stateRef.current = { peers, roleLocks, networkRole, myName, specializedRole, stateVersion, observations, pipelineMode, activeQueueId };
  }, [peers, roleLocks, networkRole, myName, specializedRole, stateVersion, observations, pipelineMode, activeQueueId]);

  // Load real user name on mount
  useEffect(() => {
    const fetchUserName = async () => {
      try {
        const userData = await StorageService.getUserData();
        if (userData && userData.nombre) {
          setMyName(`${userData.nombre} ${userData.apellido || ''}`.trim());
        }
      } catch (e) {
        console.error('Failed to load user name', e);
      }
    };
    fetchUserName();
  }, [setMyName]);

  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
        isInitialMount.current = false;
        return;
    }
    if (networkRole === 'worker' && !isConnected && sessionActive) {
        const timer = setTimeout(() => {
            if (!useCollabStore.getState().isConnected) {
                showAlert({ 
                    title: 'Sesión Finalizada', 
                    message: 'Se perdió la conexión permanente con el Master. El progreso se ha conservado localmente.',
                    variant: 'error'
                });
                resetSession();
            }
        }, 30000); // 30 segundos de gracia para reconexión (protege el uso de cámara nativa)
        return () => clearTimeout(timer);
    }
  }, [isConnected, networkRole, sessionActive, resetSession]);

  useEffect(() => {
    CollabManager.setCallbacks(
      async (msg: CollabMessage) => {
        const { networkRole: currentRole, peers: currentPeers, roleLocks: currentLocks } = stateRef.current;

        switch (msg.type) {
          case 'JOIN':
          case 'RECONNECT':
            if (currentRole === 'master' && msg.senderId) {
              const existingPeer = currentPeers.find(p => p.name === msg.senderName);
              const newPeer = {
                id: msg.senderId,
                name: msg.senderName || existingPeer?.name || 'Worker',
                role: 'worker' as const,
                specializedRole: existingPeer?.specializedRole || null,
                isConnected: true,
                lastSeen: Date.now()
              };
              
              if (existingPeer) {
                  const updatedPeers = currentPeers.filter(p => p.name !== msg.senderName);
                  updatedPeers.push(newPeer);
                  useCollabStore.getState().setPeers(updatedPeers);
              } else {
                  useCollabStore.getState().addPeer(newPeer);
              }
              
              CollabManager.sendMessage({ 
                type: 'JOIN_ACK', 
                data: {
                  form: form$.get(),
                  peers: useCollabStore.getState().peers,
                  roleLocks: stateRef.current.roleLocks,
                  observations: stateRef.current.observations,
                  treeQueue: useCollabStore.getState().treeQueue,
                  pipelineMode: stateRef.current.pipelineMode
                } 
              });
            }
            break;
            
          case 'JOIN_ACK':
            if (currentRole === 'worker' && msg.data) {
              if (msg.data.peers) setPeers(msg.data.peers);
              if (msg.data.roleLocks) applyRoleLocks(msg.data.roleLocks);
              if (msg.data.observations) mergeObservations(msg.data.observations);
              if (msg.data.pipelineMode !== undefined) useCollabStore.getState().setPipelineMode(msg.data.pipelineMode);
              if (msg.data.treeQueue) useCollabStore.getState().syncQueue(msg.data.treeQueue);
              if (msg.data.form) {
                isUpdatingFromNetwork.current = true;
                form$.set(msg.data.form);
                setTimeout(() => { isUpdatingFromNetwork.current = false; }, 100);
              }
            }
            break;
            
          case 'PEER_LIST':
            if (currentRole === 'worker' && msg.data?.peers) {
                setPeers(msg.data.peers);
            }
            break;

          case 'ROLE_ASSIGNMENT':
            if (msg.data?.roleLocks) {
                applyRoleLocks(msg.data.roleLocks);
            }
            if (msg.data?.pipelineMode !== undefined) {
                useCollabStore.getState().setPipelineMode(msg.data.pipelineMode);
            }
            if (msg.data?.peers) {
                setPeers(msg.data.peers);
                const myPeer = msg.data.peers.find((p: any) => p.name === stateRef.current.myName);
                if (myPeer && myPeer.specializedRole) {
                    useCollabStore.getState().setSpecializedRole(myPeer.specializedRole);
                }
            }
            break;
            
          case 'OBS_SYNC':
            if (msg.data?.observations) {
                mergeObservations(msg.data.observations);
            }
            break;
          case 'FINISH_SESSION':
            if (currentRole === 'worker') {
              showAlert({
                variant: 'success',
                title: 'Registro Finalizado',
                message: 'El Maestro ha guardado y finalizado el registro. Se cerrará la sesión colaborativa y los campos se han reiniciado.',
                onClose: () => {
                  resetSession();
                  form$.set(defaultForm);
                }
              });
            }
            break;

          case 'NEXT_TREE':
            if (currentRole === 'worker') {
              useCollabStore.getState().clearObservations();
              form$.set(defaultForm);
              showAlert({
                variant: 'success',
                title: 'Árbol Registrado',
                message: 'El Maestro ha guardado el árbol. El formulario ha sido vaciado para el siguiente registro.',
                onClose: () => {}
              });
            }
            break;

          case 'PEER_DISCONNECTED':
            if (currentRole === 'master' && msg.senderId) {
                useCollabStore.getState().removePeer(msg.senderId);
                const currentStore = useCollabStore.getState();

                CollabManager.sendMessage({
                  type: 'PEER_LIST',
                  data: { peers: currentStore.peers }
                });
                
                // Alert removed: Do not block Master's UI for temporary disconnects (like opening the camera)
            }
            break;

          case 'QUEUE_PUSH':
            if (msg.data?.item) {
                useCollabStore.getState().pushToQueue(msg.data.item);
                const store = useCollabStore.getState();
                if (store.pipelineMode && !store.activeQueueId && store.specializedRole && store.specializedRole !== 'georreferencial') {
                    const next = store.getNextForMyRole();
                    if (next && next.queueId === msg.data.item.queueId) {
                        store.setActiveQueueId(next.queueId);
                        isUpdatingFromNetwork.current = true;
                        form$.set(next.form);
                        setTimeout(() => { isUpdatingFromNetwork.current = false; }, 100);
                        CollabManager.sendMessage({ type: 'QUEUE_EDIT_START', data: { queueId: next.queueId, editor: store.myName } });
                    }
                }
            }
            break;

          case 'QUEUE_SECTION_DONE':
            if (msg.data?.queueId && msg.data?.role) {
                useCollabStore.getState().markSectionComplete(msg.data.queueId, msg.data.role);
            }
            break;
            
          case 'QUEUE_EDIT_START':
            if (msg.data?.queueId && msg.data?.editor) {
                const store = useCollabStore.getState();
                const item = store.treeQueue.find(i => i.queueId === msg.data.queueId);
                if (item) {
                    const editors = new Set(item.activeEditors || []);
                    editors.add(msg.data.editor);
                    store.updateQueueItem(msg.data.queueId, { activeEditors: Array.from(editors) });
                }
            }
            break;
            
          case 'QUEUE_EDIT_END':
            if (msg.data?.queueId && msg.data?.editor) {
                const store = useCollabStore.getState();
                const item = store.treeQueue.find(i => i.queueId === msg.data.queueId);
                if (item && item.activeEditors) {
                    const editors = new Set(item.activeEditors);
                    editors.delete(msg.data.editor);
                    store.updateQueueItem(msg.data.queueId, { activeEditors: Array.from(editors) });
                }
            }
            break;

          case 'BATCH_SAVE':
            if (currentRole === 'worker') {
                const count = msg.data?.savedCount || 0;
                const draft = msg.data?.draftCount || 0;
                showAlert({
                    variant: 'success',
                    title: 'Lote Guardado',
                    message: `El Maestro ha guardado ${count} árboles completos y ${draft} borradores. La cola ha sido vaciada.`,
                    onClose: () => {
                        useCollabStore.getState().clearQueue();
                        useCollabStore.getState().clearObservations();
                        form$.set(defaultForm);
                    }
                });
            }
            break;

          case 'STATE_UPDATE':
          case 'QUEUE_UPDATE':
            if (!msg.data || !msg.senderSpecializedRole) return;
            
            let incomingRemoteObj = msg.type === 'QUEUE_UPDATE' ? msg.data.formDelta : msg.data;
            const targetQueueId = msg.type === 'QUEUE_UPDATE' ? msg.data.queueId : null;

            if (msg.type === 'QUEUE_UPDATE' && targetQueueId) {
                useCollabStore.getState().updateQueueItemForm(targetQueueId, incomingRemoteObj);
                if (stateRef.current.activeQueueId !== targetQueueId) {
                    return; // Solo aplicamos a form$ si es el árbol activo
                }
            }

            // --- INCOMING PHOTO HANDLING ---
            if (incomingRemoteObj.photoUris && incomingRemoteObj.photoUris.length > 0) {
                const currentLocalPhotos = form$.photoUris.peek() || [];
                const localUris = await Promise.all(incomingRemoteObj.photoUris.map(async (uri: string, idx: number) => {
                    if (uri.startsWith('data:image')) {
                        try {
                            const parts = uri.split(';');
                            let filename = `collab_tmp_${Date.now()}_${idx}.jpeg`;
                            let base64Data = '';
                            parts.forEach((p: string) => {
                                if (p.startsWith('name=')) filename = p.replace('name=', '');
                                if (p.startsWith('base64,')) base64Data = p.replace('base64,', '');
                            });
                            const localPath = `${FileSystem.cacheDirectory}${filename}`;
                            await FileSystem.writeAsStringAsync(localPath, base64Data, { encoding: FileSystem.EncodingType.Base64 });
                            return localPath;
                        } catch (e) { return uri; }
                    }
                    if (uri.startsWith('file://')) {
                        const incomingFilename = uri.split('/').pop();
                        const existingMatch = currentLocalPhotos.find((p: string) => p.endsWith('/' + incomingFilename));
                        if (existingMatch) return existingMatch;
                    }
                    return uri;
                }));
                localUris.forEach(u => syncedLocalUris.current.add(u));
                incomingRemoteObj.photoUris = localUris;
            }

            const currentLocalObj = form$.peek();
            
            const allowedFieldsSet = new Set<string>();
            Object.keys(currentLocks).forEach((k) => {
                const lock = currentLocks[k];
                if (msg.senderName && lock.lockedBy === msg.senderName) {
                    const stepIdx = parseInt(k.replace('step-', ''), 10);
                    let logicalRole: SpecializedRole = null;
                    for (const [r, steps] of Object.entries(ROLE_STEP_MAP)) {
                        if (steps.includes(stepIdx)) {
                            logicalRole = r as SpecializedRole;
                            break;
                        }
                    }
                    if (logicalRole && ROLE_FIELDS[logicalRole]) {
                        ROLE_FIELDS[logicalRole].forEach((f: string) => allowedFieldsSet.add(f));
                    }
                }
            });
            if (allowedFieldsSet.size === 0 && ROLE_FIELDS[msg.senderSpecializedRole]) {
                ROLE_FIELDS[msg.senderSpecializedRole].forEach(f => allowedFieldsSet.add(f));
            }
            
            const allowedFields = Array.from(allowedFieldsSet);
            
            isUpdatingFromNetwork.current = true;
            
            // --- SMART PARTIAL MERGE ---
            allowedFields.forEach(fieldPath => {
                const keys = fieldPath.split('.');
                let remoteVal: any = incomingRemoteObj;
                let localVal: any = currentLocalObj;
                let targetLocalObservable: any = form$;

                for (let i = 0; i < keys.length; i++) {
                    if (remoteVal === undefined || remoteVal === null) {
                        remoteVal = undefined;
                        break;
                    }
                    remoteVal = remoteVal[keys[i]];
                    localVal = localVal ? localVal[keys[i]] : undefined;
                    if (i < keys.length - 1) {
                        if (!targetLocalObservable[keys[i]]) {
                            targetLocalObservable[keys[i]].set({});
                        }
                        targetLocalObservable = targetLocalObservable[keys[i]];
                    }
                }

                if (remoteVal !== undefined) {
                    if (JSON.stringify(localVal) !== JSON.stringify(remoteVal)) {
                        console.log(`[Collab] Syncing field [${fieldPath}] from ${msg.senderSpecializedRole}:`, localVal, '->', remoteVal);
                        const lastKey = keys[keys.length - 1];
                        if (typeof remoteVal === 'object' && remoteVal !== null && !Array.isArray(remoteVal)) {
                            targetLocalObservable[lastKey].assign(remoteVal);
                        } else {
                            targetLocalObservable[lastKey].set(remoteVal);
                        }
                    }
                }
            });

            setTimeout(() => { isUpdatingFromNetwork.current = false; }, 100);
            break;

          case 'FINISH_SESSION':
            console.log('[Collab] Session finished by Master');
            showAlert({ 
                title: 'Sesión Finalizada', 
                message: 'El Master ha cerrado la sesión colaborativa.',
                variant: 'warning'
            });
            resetSession();
            break;
        }
      },
      (connected) => {
          console.log('[Collab] Connection status changed:', connected);
          setConnected(connected);
      }
    );
  }, [setConnected, applyRoleLocks, setPeers, mergeObservations, resetSession]);

  useEffect(() => {
    const unsub = form$.onChange(async ({ value }) => {
        if (networkRole === 'none' || isUpdatingFromNetwork.current || !stateRef.current.specializedRole) return;

        const myRole = stateRef.current.specializedRole;
        
        // Resolve all logical roles I hold based on my locked steps
        const mySteps = Object.keys(stateRef.current.roleLocks)
            .filter(key => stateRef.current.roleLocks[key].lockedBy === stateRef.current.myName)
            .map(key => parseInt(key.replace('step-', ''), 10));

        const logicalRoles = new Set<SpecializedRole>();
        Object.entries(ROLE_STEP_MAP).forEach(([r, steps]) => {
            if (steps.some(s => mySteps.includes(s))) {
                logicalRoles.add(r as SpecializedRole);
            }
        });

        const allowedFieldsSet = new Set<string>();
        logicalRoles.forEach(r => {
            if (r && ROLE_FIELDS[r]) {
                ROLE_FIELDS[r].forEach((f: string) => allowedFieldsSet.add(f));
            }
        });
        if (allowedFieldsSet.size === 0 && myRole && ROLE_FIELDS[myRole]) {
            ROLE_FIELDS[myRole].forEach((f: string) => allowedFieldsSet.add(f));
        }

        const allowedFields = Array.from(allowedFieldsSet);
        if (allowedFields.length === 0) return;

        const dataToSend: any = {};
        allowedFields.forEach(fieldPath => {
            const keys = fieldPath.split('.');
            let srcVal = value as any;
            let targetObj = dataToSend;

            for (let i = 0; i < keys.length; i++) {
                if (srcVal === undefined || srcVal === null) {
                    srcVal = undefined;
                    break;
                }
                srcVal = srcVal[keys[i]];
            }

            if (srcVal !== undefined) {
                for (let i = 0; i < keys.length - 1; i++) {
                    if (!targetObj[keys[i]]) {
                        targetObj[keys[i]] = {};
                    }
                    targetObj = targetObj[keys[i]];
                }
                targetObj[keys[keys.length - 1]] = srcVal;
            }
        });

        if (sendTimerRef.current) {
            clearTimeout(sendTimerRef.current);
        }

        sendTimerRef.current = setTimeout(async () => {
            // --- OUTGOING PHOTO HANDLING ---
            if (dataToSend.photoUris && dataToSend.photoUris.length > 0) {
                const processedPhotos = await Promise.all(dataToSend.photoUris.map(async (uri: string) => {
                    if (uri.startsWith('file://')) {
                        if (syncedLocalUris.current.has(uri) || uri.includes('collab_tmp_')) {
                            return uri;
                        }
                        try {
                            const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
                            const extension = uri.split('.').pop() || 'jpeg';
                            const filename = uri.split('/').pop() || `img_${Date.now()}.${extension}`;
                            syncedLocalUris.current.add(uri);
                            return `data:image/${extension};name=${filename};base64,${base64}`;
                        } catch (e) { return uri; }
                    }
                    return uri;
                }));
                dataToSend.photoUris = processedPhotos;
            }

            const dataStr = JSON.stringify(dataToSend);
            if (dataStr === lastSentData.current) return;
            lastSentData.current = dataStr;
            
            if (stateRef.current.pipelineMode) {
                if (stateRef.current.activeQueueId) {
                    useCollabStore.getState().updateQueueItemForm(stateRef.current.activeQueueId, dataToSend);
                    CollabManager.sendMessage({
                        type: 'QUEUE_UPDATE',
                        data: {
                            queueId: stateRef.current.activeQueueId,
                            formDelta: dataToSend
                        },
                        senderSpecializedRole: myRole,
                        senderName: stateRef.current.myName,
                        version: stateRef.current.stateVersion
                    });
                }
            } else {
                CollabManager.sendMessage({ 
                    type: 'STATE_UPDATE', 
                    data: dataToSend,
                    senderSpecializedRole: myRole,
                    senderName: stateRef.current.myName,
                    version: stateRef.current.stateVersion
                });
            }
        }, 1500); // 1.5s debounce

    });

    return () => unsub();
  }, [networkRole]);

  // Sync peers list when master's peers change
  useEffect(() => {
      if (networkRole === 'master') {
          CollabManager.sendMessage({
              type: 'PEER_LIST',
              data: { peers }
          });
      }
  }, [peers, networkRole]);

  return (
    <CollabContext.Provider value={{ form$ }}>
      {children}
    </CollabContext.Provider>
  );
};

export const useCollabForm = () => {
  const context = useContext(CollabContext);
  if (!context) throw new Error('useCollabForm must be used within CollabProvider');
  return context;
};
