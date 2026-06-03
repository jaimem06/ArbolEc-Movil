import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useObservable } from '@legendapp/state/react';
import CollabManager, { CollabMessage } from '../modules/collab/CollabManager';
import { useCollabStore } from '../store/slices/collabSlice';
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
    specializedRole, stateVersion, sessionActive
  } = useCollabStore();
  
  const isUpdatingFromNetwork = useRef(false);
  const lastSentData = useRef<string>('');

  const stateRef = useRef({ peers, roleLocks, networkRole, myName, specializedRole, stateVersion, observations });
  useEffect(() => {
    stateRef.current = { peers, roleLocks, networkRole, myName, specializedRole, stateVersion, observations };
  }, [peers, roleLocks, networkRole, myName, specializedRole, stateVersion, observations]);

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
        }, 10000); // 10 segundos de gracia para reconexión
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
              const existingPeer = currentPeers.find(p => p.id === msg.senderId);
              const newPeer = {
                id: msg.senderId,
                name: msg.senderName || existingPeer?.name || 'Worker',
                role: 'worker' as const,
                specializedRole: existingPeer?.specializedRole || null,
                isConnected: true,
                lastSeen: Date.now()
              };
              
              useCollabStore.getState().addPeer(newPeer);
              
              CollabManager.sendMessage({ 
                type: 'JOIN_ACK', 
                data: {
                  form: form$.get(),
                  peers: useCollabStore.getState().peers,
                  roleLocks: stateRef.current.roleLocks,
                  observations: stateRef.current.observations
                } 
              });
            }
            break;
            
          case 'JOIN_ACK':
            if (currentRole === 'worker' && msg.data) {
              if (msg.data.peers) setPeers(msg.data.peers);
              if (msg.data.roleLocks) applyRoleLocks(msg.data.roleLocks);
              if (msg.data.observations) mergeObservations(msg.data.observations);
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
                const updatedPeersList = currentStore.peers;

                const { roleLocks, updatedPeers } = autoAssignMissingRoles(
                  updatedPeersList,
                  'master',
                  currentStore.myName,
                  currentStore.specializedRole
                );

                applyRoleLocks(roleLocks);
                setPeers(updatedPeers);

                CollabManager.sendMessage({
                  type: 'ROLE_ASSIGNMENT',
                  data: { roleLocks, peers: updatedPeers }
                });

                showAlert({
                  title: 'Usuario Desconectado',
                  message: 'Un miembro se ha desconectado. Las pantallas han sido reasignadas automáticamente.',
                  variant: 'warning'
                });
            }
            break;

          case 'STATE_UPDATE':
            if (!msg.data || !msg.senderSpecializedRole) return;
            
            // --- INCOMING PHOTO HANDLING ---
            if (msg.data.photoUris && msg.data.photoUris.length > 0) {
                const localUris = await Promise.all(msg.data.photoUris.map(async (uri: string, idx: number) => {
                    if (uri.startsWith('data:image')) {
                        try {
                            const base64Data = uri.split('base64,')[1];
                            const extension = uri.split(';')[0].split('/')[1];
                            const filename = `collab_tmp_${idx}.${extension}`;
                            const localPath = `${FileSystem.cacheDirectory}${filename}`;
                            await FileSystem.writeAsStringAsync(localPath, base64Data, { encoding: FileSystem.EncodingType.Base64 });
                            return localPath;
                        } catch (e) { return uri; }
                    }
                    return uri;
                }));
                msg.data.photoUris = localUris;
            }

            const currentLocalObj = form$.peek();
            const incomingRemoteObj = msg.data;
            const senderRole = msg.senderSpecializedRole;
            
            // Resolve all logical roles the sender holds based on their locked steps
            const senderSteps = Object.keys(stateRef.current.roleLocks)
                .filter(key => stateRef.current.roleLocks[key].role === senderRole)
                .map(key => parseInt(key.replace('step-', ''), 10));

            const logicalRoles = new Set<SpecializedRole>();
            Object.entries(ROLE_STEP_MAP).forEach(([r, steps]) => {
                if (steps.some(s => senderSteps.includes(s))) {
                    logicalRoles.add(r as SpecializedRole);
                }
            });

            const allowedFieldsSet = new Set<string>();
            logicalRoles.forEach(r => {
                if (ROLE_FIELDS[r]) {
                    ROLE_FIELDS[r].forEach(f => allowedFieldsSet.add(f));
                }
            });
            if (allowedFieldsSet.size === 0 && ROLE_FIELDS[senderRole]) {
                ROLE_FIELDS[senderRole].forEach(f => allowedFieldsSet.add(f));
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
            .filter(key => stateRef.current.roleLocks[key].role === myRole)
            .map(key => parseInt(key.replace('step-', ''), 10));

        const logicalRoles = new Set<SpecializedRole>();
        Object.entries(ROLE_STEP_MAP).forEach(([r, steps]) => {
            if (steps.some(s => mySteps.includes(s))) {
                logicalRoles.add(r as SpecializedRole);
            }
        });

        const allowedFieldsSet = new Set<string>();
        logicalRoles.forEach(r => {
            if (ROLE_FIELDS[r]) {
                ROLE_FIELDS[r].forEach(f => allowedFieldsSet.add(f));
            }
        });
        if (allowedFieldsSet.size === 0 && ROLE_FIELDS[myRole]) {
            ROLE_FIELDS[myRole].forEach(f => allowedFieldsSet.add(f));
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

        // --- OUTGOING PHOTO HANDLING ---
        if (dataToSend.photoUris && dataToSend.photoUris.length > 0) {
            const processedPhotos = await Promise.all(dataToSend.photoUris.map(async (uri) => {
                if (uri.startsWith('file://')) {
                    try {
                        const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
                        const extension = uri.split('.').pop();
                        return `data:image/${extension};base64,${base64}`;
                    } catch (e) { return uri; }
                }
                return uri;
            }));
            dataToSend.photoUris = processedPhotos;
        }

        const dataStr = JSON.stringify(dataToSend);
        if (dataStr === lastSentData.current) return;

        const timer = setTimeout(() => {
            lastSentData.current = dataStr;
            CollabManager.sendMessage({ 
                type: 'STATE_UPDATE', 
                data: dataToSend,
                senderSpecializedRole: myRole,
                version: stateRef.current.stateVersion
            });
        }, 1000); // 1s debounce

        return () => clearTimeout(timer);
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
