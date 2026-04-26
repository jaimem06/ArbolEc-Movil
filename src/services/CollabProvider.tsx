import React, { createContext, useContext, useEffect } from 'react';
import { useObservable, useObserve } from '@legendapp/state/react';
import CollabManager, { CollabMessage } from '../modules/collab/CollabManager';
import { useCollabStore } from '../store/slices/collabSlice';
import { RegisterTreeForm } from '../modules/drawer/presentation/screens/RegisterTree/types';

const defaultForm: RegisterTreeForm = {
  familia: '', especie: '', nombreComun: '', sitio: '',
  estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: '', comentario: '',
  photoUris: [], referencia_ubicacion: '', prioridadAtencion: '',
  altitud: '', lat: '', lng: '', circunferencia: '', diametro: '', alturaTotal: '',
  alturaComercial: '', copaNS: '', copaEO: '', follaje: '', madurez: '', floracion: '', fructificacion: '',
  rectitud: '', espacioCrec: '',
  fitosanitario: { raiz: '', fuste: '', corteza: '', ramas: '', hojas: '', cima: '', copa: '' },
  enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
  riesgos: { caida: '', construcciones: '', circulacion: '', redesAereas: '', danoRaices: '', otros: '' },
  acciones: '',
};

interface CollabContextType {
  form$: any; // Legend-State observable
}

const CollabContext = createContext<CollabContextType | null>(null);

export const CollabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const form$ = useObservable<RegisterTreeForm>(defaultForm);
  const { setConnected, addClient, removeClient, setLock, releaseLock, role } = useCollabStore();

  useEffect(() => {
    CollabManager.setCallbacks(
      (msg: CollabMessage) => {
        switch (msg.type) {
          case 'JOIN':
            if (msg.senderName) addClient(msg.senderName);
            // Master sends current state to new joining worker
            if (role === 'master') {
              CollabManager.sendMessage({ type: 'STATE_UPDATE', data: form$.get() });
            }
            break;
          case 'STATE_UPDATE':
            // Merge remote state into local observable without triggering loop
            form$.set(msg.data);
            break;
          case 'LOCK_GRANTED':
            if (msg.section && msg.senderName) setLock(msg.section, msg.senderName);
            break;
          case 'LOCK_RELEASED':
            if (msg.section) releaseLock(msg.section);
            break;
        }
      },
      (connected) => setConnected(connected)
    );
  }, [role]);

  // Sync local changes to remote peers
  useObserve(() => {
    const data = form$.get();
    if (role !== 'none') {
        // Debounced broadcast would be better, but for now direct
        CollabManager.sendMessage({ type: 'STATE_UPDATE', data });
    }
  });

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
