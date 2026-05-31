import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useObservable } from '@legendapp/state/react';
import CollabManager, { CollabMessage } from '../modules/collab/CollabManager';
import { useCollabStore } from '../store/slices/collabSlice';
import { RegisterTreeForm } from '../modules/drawer/presentation/screens/RegisterTree/types';
import { showAlert } from '@components/Alerts';
import * as FileSystem from 'expo-file-system/legacy';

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
    setConnected, addClient, removeClient, 
    setLock, releaseLock, role, 
    isConnected, resetSession, 
    clients, locks, setMyName, myName 
  } = useCollabStore();
  
  const isUpdatingFromNetwork = useRef(false);
  const lastSentData = useRef<string>('');

  const stateRef = useRef({ clients, locks, role, myName });
  useEffect(() => {
    stateRef.current = { clients, locks, role, myName };
  }, [clients, locks, role, myName]);

  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
        isInitialMount.current = false;
        return;
    }
    if (role === 'worker' && !isConnected) {
        const timer = setTimeout(() => {
            if (!isConnected) {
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
  }, [isConnected, role]);

  useEffect(() => {
    CollabManager.setCallbacks(
      async (msg: CollabMessage) => {
        const { role: currentRole, clients: currentClients, locks: currentLocks } = stateRef.current;

        switch (msg.type) {
          case 'JOIN':
            if (currentRole === 'master') {
              const workerName = `Worker ${currentClients.length + 1}`;
              addClient(workerName);
              CollabManager.sendMessage({ type: 'JOIN_ACK', senderName: workerName, data: form$.get() });
              CollabManager.sendMessage({ type: 'ASSIGN_SECTIONS', data: currentLocks });
            }
            break;
          case 'JOIN_ACK':
            if (currentRole === 'worker' && msg.senderName) {
              setMyName(msg.senderName);
              if (msg.data) {
                isUpdatingFromNetwork.current = true;
                form$.set(msg.data);
                setTimeout(() => { isUpdatingFromNetwork.current = false; }, 100);
              }
            }
            break;
          case 'STATE_UPDATE':
            if (!msg.data) return;
            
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
            
            if (JSON.stringify(currentLocalObj) !== JSON.stringify(incomingRemoteObj)) {
                isUpdatingFromNetwork.current = true;
                
                // --- SMART MERGE CON VALIDACIONES ---
                Object.keys(incomingRemoteObj).forEach(key => {
                    const k = key as keyof RegisterTreeForm;
                    const remoteVal = incomingRemoteObj[k];
                    const localVal = currentLocalObj[k];

                    // Solo actualizar si el valor es diferente y no tenemos un bloqueo local activo 
                    // o si el cambio viene del Master y somos Worker.
                    const isSectionLockedByOthers = currentLocks[k] && currentLocks[k] !== stateRef.current.myName;

                    if (JSON.stringify(localVal) !== JSON.stringify(remoteVal)) {
                        if (typeof remoteVal === 'object' && remoteVal !== null && !Array.isArray(remoteVal)) {
                            // Fitosanitario y Riesgos son objetos anidados
                            (form$[k] as any).assign(remoteVal);
                        } else {
                            // Evitar sobrescribir campos que el usuario está editando activamente
                            form$[k].set(remoteVal);
                        }
                    }
                });

                setTimeout(() => { isUpdatingFromNetwork.current = false; }, 100);
            }
            break;
          case 'LOCK_GRANTED':
            if (msg.section && msg.senderName) setLock(msg.section, msg.senderName);
            break;
          case 'LOCK_RELEASED':
            if (msg.section) releaseLock(msg.section);
            break;
          case 'ASSIGN_SECTIONS':
            if (msg.data) {
                Object.entries(msg.data).forEach(([section, owner]: [string, any]) => {
                    if (owner) setLock(section, owner);
                    else releaseLock(section);
                });
            }
            break;
        }
      },
      (connected) => setConnected(connected)
    );
  }, [addClient, setConnected, setLock, releaseLock, setMyName]);

  useEffect(() => {
    const unsub = form$.onChange(async ({ value }) => {
        if (role === 'none' || isUpdatingFromNetwork.current) return;

        const dataToSend = { ...value };

        // --- OUTGOING PHOTO HANDLING ---
        // Convertir fotos locales a base64 para los peers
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
            CollabManager.sendMessage({ type: 'STATE_UPDATE', data: dataToSend });
        }, 1000); // 1s de debounce para dar tiempo a la conversión de fotos

        return () => clearTimeout(timer);
    });

    return () => unsub();
  }, [role]);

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
