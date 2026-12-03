interface LocationConfirmationInput {
  mapAvailable: boolean;
  gpsFixTaken: boolean;
  hasSelectedLocation: boolean;
}

/**
 * Sin mapa nadie ve el punto que se confirma: solo vale una ubicación real, la del GPS tomada en esta
 * apertura o la que ya traía el formulario. Nunca el centro por defecto del tenant o de la cámara.
 */
export const canConfirmLocation = ({ mapAvailable, gpsFixTaken, hasSelectedLocation }: LocationConfirmationInput) =>
  mapAvailable || gpsFixTaken || hasSelectedLocation;
