import React, { ReactNode } from 'react';
import LaunchBackground from './LaunchBackground';
import { usePublicCatalogGate } from '../hooks/usePublicCatalogGate';

const BLOCKED_MESSAGES = {
  offline: 'Conéctate para la primera configuración. Continuará sola cuando vuelva la red.',
  failed: 'No se pudo completar la primera configuración. Revisa la conexión e inténtalo de nuevo.',
};

/** El APK no trae datos: sin los catálogos públicos no se abre nada de la app. */
export default function FirstRunGate({ children }: { children: ReactNode }) {
  const { phase, retry } = usePublicCatalogGate();

  if (phase === 'ready') return <>{children}</>;
  if (phase === 'preparing') return <LaunchBackground statusText="Preparando aplicación..." />;
  return (
    <LaunchBackground
      statusText={BLOCKED_MESSAGES[phase]}
      action={{ label: 'Reintentar', onPress: retry }}
    />
  );
}
