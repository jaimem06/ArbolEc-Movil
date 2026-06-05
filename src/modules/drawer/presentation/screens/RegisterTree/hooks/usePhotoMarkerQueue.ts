import { useCallback, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { RegisterTreeForm } from '../types';

export type PhotoMarkerQueueItem = {
  uri: string;
  replaceUri?: string;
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

  const applyPhotoResult = useCallback((item: PhotoMarkerQueueItem, resultUri: string) => {
    setForm(prev => {
      const currentUris = prev.photoUris || [];

      if (item.replaceUri) {
        return {
          ...prev,
          photoUris: currentUris.map(uri => (uri === item.replaceUri ? resultUri : uri)),
        };
      }

      if (currentUris.length >= maxPhotos) return prev;

      return {
        ...prev,
        photoUris: [...currentUris, resultUri].slice(0, maxPhotos),
      };
    });
  }, [maxPhotos, setForm]);

  const enqueuePhotoMarkers = useCallback((uris: string[]) => {
    const nextItems = normalizeUris(uris).map(uri => ({ uri }));
    if (nextItems.length === 0) return;
    setQueue(prev => [...prev, ...nextItems]);
  }, []);

  const enqueuePhotoReplacement = useCallback((uri: string) => {
    const cleanUri = String(uri || '').trim();
    if (!cleanUri) return;
    setQueue(prev => [...prev, { uri: cleanUri, replaceUri: cleanUri }]);
  }, []);

  const handleSaveMarkedPhoto = useCallback((markedUri: string) => {
    if (!activePhotoMarker) return;
    applyPhotoResult(activePhotoMarker, markedUri);
    advanceQueue();
  }, [activePhotoMarker, advanceQueue, applyPhotoResult]);

  const handleSaveOriginalPhoto = useCallback(() => {
    if (!activePhotoMarker) return;
    applyPhotoResult(activePhotoMarker, activePhotoMarker.uri);
    advanceQueue();
  }, [activePhotoMarker, advanceQueue, applyPhotoResult]);

  const handleCancelPhotoMarker = useCallback(() => {
    advanceQueue();
  }, [advanceQueue]);

  return {
    activePhotoMarker,
    enqueuePhotoMarkers,
    enqueuePhotoReplacement,
    handleSaveMarkedPhoto,
    handleSaveOriginalPhoto,
    handleCancelPhotoMarker,
  };
};
