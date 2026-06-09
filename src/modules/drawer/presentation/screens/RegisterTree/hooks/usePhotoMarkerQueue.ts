import { useCallback, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { RegisterTreeForm } from '../types';

export type PhotoEditMode = 'pin' | 'crop';

export type PhotoMarkerQueueItem = {
  uri: string;
  /** Índice de la foto a reemplazar en el array del form (edición bajo demanda). */
  replaceIndex?: number;
  mode: PhotoEditMode;
};

type UsePhotoMarkerQueueOptions = {
  setForm: Dispatch<SetStateAction<RegisterTreeForm>>;
  maxPhotos: number;
};

const normalizeUris = (uris: string[]): string[] =>
  uris.map(uri => String(uri || '').trim()).filter(Boolean);

export const usePhotoMarkerQueue = ({
  setForm,
  maxPhotos,
}: UsePhotoMarkerQueueOptions) => {
  const [queue, setQueue] = useState<PhotoMarkerQueueItem[]>([]);
  const activePhotoMarker = queue[0] ?? null;

  const advanceQueue = useCallback(() => {
    setQueue(prev => prev.slice(1));
  }, []);

  /** Agrega fotos nuevas directamente al form (captura/galería), sin abrir editor. */
  const addPhotos = useCallback((uris: string[]) => {
    const cleanUris = normalizeUris(uris);
    if (cleanUris.length === 0) return;
    setForm(prev => {
      const currentUris = prev.photoUris || [];
      // Dedupe contra las existentes: el array del form debe ser único para que el índice de la
      // foto principal sea estable aguas abajo (persist/sync deduplican igualmente).
      const merged = Array.from(new Set([...currentUris, ...cleanUris])).slice(0, maxPhotos);
      return {
        ...prev,
        photoUris: merged,
      };
    });
  }, [maxPhotos, setForm]);

  const applyPhotoResult = useCallback((item: PhotoMarkerQueueItem, resultUri: string) => {
    setForm(prev => {
      const currentUris = prev.photoUris || [];

      if (typeof item.replaceIndex === 'number') {
        if (item.replaceIndex < 0 || item.replaceIndex >= currentUris.length) return prev;
        return {
          ...prev,
          photoUris: currentUris.map((uri, index) => (index === item.replaceIndex ? resultUri : uri)),
        };
      }

      if (currentUris.length >= maxPhotos) return prev;

      return {
        ...prev,
        photoUris: [...currentUris, resultUri].slice(0, maxPhotos),
      };
    });
  }, [maxPhotos, setForm]);

  /** Encola la edición (pin o recorte) de una foto existente por índice. */
  const enqueuePhotoEdit = useCallback((uri: string, index: number, mode: PhotoEditMode) => {
    const cleanUri = String(uri || '').trim();
    if (!cleanUri || index < 0) return;
    setQueue(prev => [...prev, { uri: cleanUri, replaceIndex: index, mode }]);
  }, []);

  const handleSaveEditedPhoto = useCallback((resultUri: string) => {
    if (!activePhotoMarker) return;
    applyPhotoResult(activePhotoMarker, resultUri);
    advanceQueue();
  }, [activePhotoMarker, advanceQueue, applyPhotoResult]);

  const handleCancelPhotoMarker = useCallback(() => {
    advanceQueue();
  }, [advanceQueue]);

  return {
    activePhotoMarker,
    addPhotos,
    enqueuePhotoEdit,
    handleSaveEditedPhoto,
    handleCancelPhotoMarker,
  };
};
