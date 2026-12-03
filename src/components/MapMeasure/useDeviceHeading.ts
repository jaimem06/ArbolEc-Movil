import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';

/**
 * Rumbo físico del dispositivo (magnetómetro) en grados 0..360 horarios desde el norte,
 * para la brújula del punto seleccionado. Devuelve `null` cuando no hay dato utilizable:
 * herramienta inactiva, permiso denegado o hardware sin magnetómetro. La brújula debe
 * degradar a "norte arriba" sin lectura cuando reciba `null` (no bloquea nada).
 *
 * La suscripción a `watchHeadingAsync` es cara (sensor + eventos frecuentes), así que solo
 * se abre cuando `active` es true y se cierra al desactivar o desmontar. Se filtran cambios
 * menores a `MIN_DELTA_DEG` para no re-renderizar en cada micro-oscilación.
 */

const MIN_DELTA_DEG = 2;

export function useDeviceHeading(active: boolean): number | null {
  const [heading, setHeading] = useState<number | null>(null);
  const lastEmitted = useRef<number | null>(null);

  useEffect(() => {
    if (!active) {
      lastEmitted.current = null;
      setHeading(null);
      return;
    }

    let mounted = true;
    let subscription: Location.LocationSubscription | null = null;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!mounted || status !== 'granted') return;

        // Suscribir el watcher PRIMERO (camino que ya funcionaba en la brújula por-punto).
        // Nada bloqueante antes de esto: si un `await` previo se colgara, jamás se suscribiría.
        subscription = await Location.watchHeadingAsync((data) => {
          if (!mounted) return;
          // `trueHeading` es -1 cuando no hay referencia al norte geográfico; cae a magnético.
          const raw = data.trueHeading >= 0 ? data.trueHeading : data.magHeading;
          if (!Number.isFinite(raw) || raw < 0) return;
          const next = ((raw % 360) + 360) % 360;

          const prev = lastEmitted.current;
          if (prev != null) {
            const delta = Math.abs(((next - prev + 540) % 360) - 180);
            if (delta < MIN_DELTA_DEG) return;
          }
          lastEmitted.current = next;
          setHeading(next);
        });
      } catch {
        // Sin magnetómetro o error de suscripción → se queda en null (brújula estática).
        if (mounted) setHeading(null);
      }
    })();

    return () => {
      mounted = false;
      subscription?.remove();
      subscription = null;
    };
  }, [active]);

  return heading;
}
