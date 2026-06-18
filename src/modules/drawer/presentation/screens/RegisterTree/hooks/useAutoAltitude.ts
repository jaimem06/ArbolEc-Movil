import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchElevationMeters } from '@services/elevationService';
import { isValidLngLat } from '@utils/geoBoundaryUtils';
import { hasInternetConnection } from '@utils/networkService';

const ALTITUDE_FETCH_DEBOUNCE_MS = 1000;

export type AltitudeStatus = 'idle' | 'loading' | 'offline' | 'error';

interface UseAutoAltitudeParams {
  /** Latitud actual del formulario (string crudo del input). */
  lat: string;
  /** Longitud actual del formulario (string crudo del input). */
  lng: string;
  /** Escribe la altitud en el formulario. */
  setAltitude: (value: string) => void;
}

interface UseAutoAltitudeResult {
  status: AltitudeStatus;
  /** Llamar cuando el usuario cambia una coordenada (manual o mapa). Debounce interno < 2 s. */
  scheduleAltitudeFetch: () => void;
  /** Llamar cuando el usuario edita la altitud a mano; respeta el valor hasta el próximo cambio de coordenada. */
  onAltitudeManualChange: (value: string) => void;
}

/**
 * Autocompleta la altitud al cambiar las coordenadas por digitación manual o por mapa.
 *
 * Disparo explícito (no observa `lat`/`lng` directamente) para no pisar la altitud guardada al
 * cargar un árbol en edición ni la del sensor al usar GPS. Si el usuario edita la altitud a mano,
 * ese valor persiste hasta que vuelva a cambiar una coordenada.
 */
export const useAutoAltitude = ({
  lat,
  lng,
  setAltitude,
}: UseAutoAltitudeParams): UseAutoAltitudeResult => {
  const [status, setStatus] = useState<AltitudeStatus>('idle');

  // Coordenadas frescas para que el callback con debounce lea el valor ya asentado tras setF.
  const latestCoordsRef = useRef({ lat, lng });
  latestCoordsRef.current = { lat, lng };

  const manuallyEditedRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const runFetch = useCallback(async () => {
    // El usuario editó la altitud a mano durante la ventana de debounce: respetar su valor.
    if (manuallyEditedRef.current) return;

    const latNum = Number(latestCoordsRef.current.lat);
    const lngNum = Number(latestCoordsRef.current.lng);
    if (!isValidLngLat([lngNum, latNum])) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus('loading');
    try {
      const meters = await fetchElevationMeters(latNum, lngNum, controller.signal);
      if (controller.signal.aborted) return;
      if (meters !== null) {
        setAltitude(String(meters));
        setStatus('idle');
      } else {
        setStatus('error');
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const online = await hasInternetConnection();
      setStatus(online ? 'error' : 'offline');
    }
  }, [setAltitude]);

  const scheduleAltitudeFetch = useCallback(() => {
    // Un cambio de coordenada re-habilita el autocompletado.
    manuallyEditedRef.current = false;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void runFetch();
    }, ALTITUDE_FETCH_DEBOUNCE_MS);
  }, [runFetch]);

  const onAltitudeManualChange = useCallback(
    (value: string) => {
      manuallyEditedRef.current = true;
      abortRef.current?.abort();
      setStatus('idle');
      setAltitude(value);
    },
    [setAltitude],
  );

  useEffect(
    () => () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      abortRef.current?.abort();
    },
    [],
  );

  return { status, scheduleAltitudeFetch, onAltitudeManualChange };
};
