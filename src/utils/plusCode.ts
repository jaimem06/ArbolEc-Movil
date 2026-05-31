import { OpenLocationCode } from 'open-location-code';

const DEFAULT_CODE_LENGTH = 12;

const openLocationCode = new OpenLocationCode() as any;

export const generatePlusCode = (
  latitude: number,
  longitude: number,
  codeLength = DEFAULT_CODE_LENGTH,
): string => {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
  if (codeLength < 2 || codeLength > 15) return '';
  if (codeLength < 10 && codeLength % 2 === 1) return '';

  return openLocationCode.encode(latitude, longitude, codeLength).toUpperCase();
};

export const generatePlusCodeFromStrings = (
  latitude: string | number | null | undefined,
  longitude: string | number | null | undefined,
): string => {
  const parseCoordinate = (value: string | number | null | undefined): number | null => {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' && value.trim() === '') return null;

    const coordinate = Number(value);
    return Number.isFinite(coordinate) ? coordinate : null;
  };

  const lat = parseCoordinate(latitude);
  const lng = parseCoordinate(longitude);

  if (lat === null || lng === null) return '';
  return generatePlusCode(lat, lng);
};
