import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentTenantMapConfig } from '@utils/tenantMapConfig';
import { isPointInsideBoundary, type GeoJsonLike, type LngLat } from '@utils/geoBoundaryUtils';

const OUTSIDE_BOUNDARY_MESSAGE =
  'Estás muy lejos de los límites permitidos del área.';

// Parpadeo: 6 toggles de opacidad (on/off ×3) ⇒ 3 destellos antes de desaparecer.
const BLINK_TOGGLE_MS = 580;
const BLINK_TOGGLES = 6;
// Permite re-disparar el vuelo de cámara en presiones futuras (mismo patrón que MapScreen).
const FLY_RESET_MS = 1500;

interface TransientUserLocation {
  userLocation: LngLat | null;
  flyTo: boolean;
  dotOpacity: number;
  buttonVisible: boolean;
  warning: string | null;
  handleLocationFound: (coordinates: LngLat) => Promise<void>;
  dismissWarning: () => void;
  reset: () => void;
}

/**
 * Orquesta el punto de ubicación efímero del mapa expandido de Inicio:
 * - valida que la posición GPS caiga dentro del boundary del tenant (si no, advierte y no vuela),
 * - vuela la cámara, parpadea el punto 3 veces y lo retira,
 * - oculta el botón durante la secuencia y lo reactiva al terminar.
 * Mantiene la pantalla delgada (la lógica de timers/validación vive aquí, no en el screen).
 */
export function useTransientUserLocation(): TransientUserLocation {
  const [userLocation, setUserLocation] = useState<LngLat | null>(null);
  const [flyTo, setFlyTo] = useState(false);
  const [dotOpacity, setDotOpacity] = useState(1);
  const [buttonVisible, setButtonVisible] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Cache del boundary del tenant para no re-consultar SQLite en cada presión.
  const boundaryRef = useRef<GeoJsonLike | undefined>(undefined);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setUserLocation(null);
    setFlyTo(false);
    setDotOpacity(1);
    setButtonVisible(true);
    setWarning(null);
  }, [clearTimers]);

  // Limpia timers al desmontar para no actualizar estado tras unmount.
  useEffect(() => clearTimers, [clearTimers]);

  const resolveBoundary = useCallback(async (): Promise<GeoJsonLike> => {
    if (boundaryRef.current !== undefined) return boundaryRef.current;
    try {
      const config = await getCurrentTenantMapConfig();
      boundaryRef.current = config.boundaryGeoJson ?? null;
    } catch {
      // Sin boundary disponible: no bloquear (fallback de no validar cuando no hay qué validar).
      boundaryRef.current = null;
    }
    return boundaryRef.current;
  }, []);

  const startEphemeralDot = useCallback(
    (coordinates: LngLat) => {
      clearTimers();
      setUserLocation(coordinates);
      setDotOpacity(1);
      setButtonVisible(false);
      setFlyTo(true);
      timersRef.current.push(setTimeout(() => setFlyTo(false), FLY_RESET_MS));

      // Toggle de opacidad 0/1 para el parpadeo discreto.
      for (let i = 1; i <= BLINK_TOGGLES; i++) {
        const isOff = i % 2 === 1;
        timersRef.current.push(
          setTimeout(() => setDotOpacity(isOff ? 0 : 1), BLINK_TOGGLE_MS * i)
        );
      }

      // Fin de la secuencia: retira el punto y reactiva el botón.
      timersRef.current.push(
        setTimeout(() => {
          setUserLocation(null);
          setDotOpacity(1);
          setButtonVisible(true);
        }, BLINK_TOGGLE_MS * (BLINK_TOGGLES + 1))
      );
    },
    [clearTimers]
  );

  const handleLocationFound = useCallback(
    async (coordinates: LngLat) => {
      const boundary = await resolveBoundary();
      if (boundary && !isPointInsideBoundary(coordinates, boundary)) {
        setWarning(OUTSIDE_BOUNDARY_MESSAGE);
        return;
      }
      startEphemeralDot(coordinates);
    },
    [resolveBoundary, startEphemeralDot]
  );

  const dismissWarning = useCallback(() => setWarning(null), []);

  return {
    userLocation,
    flyTo,
    dotOpacity,
    buttonVisible,
    warning,
    handleLocationFound,
    dismissWarning,
    reset,
  };
}
