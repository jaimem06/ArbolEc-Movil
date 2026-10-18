import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ObservableObject } from '@legendapp/state';
import { useCollabStore } from '../store/slices/collabSlice';
import { RegisterTreeForm } from '../modules/drawer/presentation/screens/RegisterTree/types';
import {
  collabForm$,
  initCollabSession,
  prepareCollabFormForScreen,
} from '../modules/collab/collabSession';
import { StorageService } from '@utils/storage';

interface CollabContextType {
  form$: ObservableObject<RegisterTreeForm>;
}

const CollabContext = createContext<CollabContextType | null>(null);

/**
 * Expone el formulario compartido de RegisterTree. La lógica P2P vive en `collabSession` (fuera de
 * React): sigue funcionando si la pantalla se desmonta y el formulario de una sesión activa se
 * conserva al volver a entrar.
 */
export const CollabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Se resuelve en el render (antes de los efectos de los hijos, que hidratan borradores).
  const [value] = useState<CollabContextType>(() => {
    initCollabSession();
    prepareCollabFormForScreen();
    return { form$: collabForm$ as ObservableObject<RegisterTreeForm> };
  });

  // Nombre real del usuario. Durante una sesión no se toca: el líder pudo asignar uno único
  // ("Ana (2)") y los candados se identifican por ese nombre.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const userData = await StorageService.getUserData();
        const name = userData?.nombre ? `${userData.nombre} ${userData.apellido || ''}`.trim() : '';
        const state = useCollabStore.getState();
        if (active && name && !state.sessionActive) state.setMyName(name);
      } catch (e) {
        console.warn('[Collab] No se pudo cargar el nombre del usuario', e);
      }
    })();
    return () => { active = false; };
  }, []);

  return <CollabContext.Provider value={value}>{children}</CollabContext.Provider>;
};

export const useCollabForm = () => {
  const context = useContext(CollabContext);
  if (!context) throw new Error('useCollabForm must be used within CollabProvider');
  return context;
};
