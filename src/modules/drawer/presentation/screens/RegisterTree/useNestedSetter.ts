import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';

export function useNestedSetter<T>(setForm: Dispatch<SetStateAction<T>>) {
  const setField = useCallback((field: string, value: any) => {
    setForm((prev: T) => {
      if (!field.includes('.')) {
        const newForm = { ...(prev as any), [field]: value };
        
        // Manejar cascadas - cuando cambia un ID, guardar tanto el ID como el label
        if (field === 'familia') {
          // Si es un objeto con label/value, guardar ambos
          if (typeof value === 'object' && value.label && value.value !== undefined) {
            newForm.familia = value.label;
            newForm.familiaId = value.value;
            // Limpiar dependientes
            newForm.especie = '';
            newForm.especieId = undefined;
            newForm.nombreComun = '';
            newForm.nombreComunId = undefined;
          } else {
            newForm.familia = value;
          }
        } else if (field === 'especie') {
          if (typeof value === 'object' && value.label && value.value !== undefined) {
            newForm.especie = value.label;
            newForm.especieId = value.value;
            // Limpiar dependientes
            newForm.nombreComun = '';
            newForm.nombreComunId = undefined;
          } else {
            newForm.especie = value;
          }
        } else if (field === 'nombreComun') {
          if (typeof value === 'object' && value.label && value.value !== undefined) {
            newForm.nombreComun = value.label;
            newForm.nombreComunId = value.value;
          } else {
            newForm.nombreComun = value;
          }
        } else if (field === 'parroquia') {
          if (typeof value === 'object' && value.label && value.value !== undefined) {
            newForm.parroquia = value.label;
            newForm.parroquiaId = value.value;
            // Limpiar dependientes
            newForm.sitio = '';
            newForm.seccion = '';
          } else {
            newForm.parroquia = value;
          }
        }
        
        return newForm;
      }
      
      const [root, sub] = field.split('.');
      return { 
        ...(prev as any), 
        [root]: { 
          ...(prev as any)[root], 
          [sub]: value 
        } 
      };
    });
  }, [setForm]);

  return setField;
}
