import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { observable } from '@legendapp/state';
import type { ObservableObject } from '@legendapp/state';
import { useCollabStore } from '../store/slices/collabSlice';
import { RegisterTreeForm } from '../modules/drawer/presentation/screens/RegisterTree/types';
import {
  adoptFormForSession,
  collabForm$,
  createEmptyCollabForm,
  initCollabSession,
} from '../modules/collab/collabSession';
import { StorageService } from '@utils/storage';

interface CollabContextType {
  form$: ObservableObject<RegisterTreeForm>;
  /** Antes de crear un grupo o unirse: la pantalla pasa a trabajar sobre el formulario de la sesión. */
  bindToSession: () => void;
}

const CollabContext = createContext<CollabContextType | null>(null);

/**
 * Formulario de RegisterTree. Sin sesión cada pantalla tiene el suyo: React Navigation 7 apila una
 * segunda pantalla de registro (p. ej. editar un borrador desde Mis registros) y, con un formulario
 * único, esa pisaba los datos de la de abajo; además reiniciarlo durante el render actualizaba a la
 * otra pantalla en pleno render ("Cannot update a component while rendering a different component").
 * Con una sesión activa se usa el de la sesión (`collabForm$`), que vive fuera de React.
 */
export const CollabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ownForm$] = useState(() => {
    initCollabSession();
    return observable<RegisterTreeForm>(createEmptyCollabForm());
  });
  // Se decide al montar (sin efectos secundarios en el render): al volver a la pantalla durante una
  // sesión se retoma su formulario. Después de la sesión se sigue en él: los datos se conservan.
  const [bound, setBound] = useState(() => useCollabStore.getState().sessionActive);

  const bindToSession = useCallback(() => {
    if (!bound) adoptFormForSession(ownForm$.peek());
    setBound(true);
  }, [bound, ownForm$]);

  const value = useMemo<CollabContextType>(() => ({
    form$: (bound ? collabForm$ : ownForm$) as ObservableObject<RegisterTreeForm>,
    bindToSession,
  }), [bound, ownForm$, bindToSession]);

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
