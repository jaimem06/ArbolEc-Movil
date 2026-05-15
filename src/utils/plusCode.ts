const CODE_ALPHABET = '23456789CFGHJMPQRVWX';
const SEPARATOR = '+';
const SEPARATOR_POSITION = 8;
const LATITUDE_MAX = 90;
const LONGITUDE_MAX = 180;
const PAIR_CODE_LENGTH = 10;
const DEFAULT_CODE_LENGTH = 12;
const PAIR_RESOLUTIONS = [20, 1, 0.05, 0.0025, 0.000125];
const GRID_COLUMNS = 4;
const GRID_ROWS = 5;
const GRID_SIZE_DEGREES = 0.000125;

const clipLatitude = (latitude: number): number =>
  Math.min(LATITUDE_MAX, Math.max(-LATITUDE_MAX, latitude));

const normalizeLongitude = (longitude: number): number => {
  let normalized = longitude;
  while (normalized < -LONGITUDE_MAX) normalized += 360;
  while (normalized >= LONGITUDE_MAX) normalized -= 360;
  return normalized;
};

const computeLatitudePrecision = (codeLength: number): number => {
  if (codeLength <= PAIR_CODE_LENGTH) {
    return Math.pow(20, Math.floor(codeLength / -2 + 2));
  }

  return GRID_SIZE_DEGREES / Math.pow(GRID_ROWS, codeLength - PAIR_CODE_LENGTH);
};

const encodePairs = (
  latitude: number,
  longitude: number,
  codeLength: number,
): { code: string; latitudeRemainder: number; longitudeRemainder: number } => {
  let adjustedLatitude = latitude + LATITUDE_MAX;
  let adjustedLongitude = longitude + LONGITUDE_MAX;
  let code = '';

  for (let i = 0; i < codeLength; i += 2) {
    const placeValue = PAIR_RESOLUTIONS[i / 2];
    const latDigit = Math.floor(adjustedLatitude / placeValue);
    const lngDigit = Math.floor(adjustedLongitude / placeValue);

    code += CODE_ALPHABET.charAt(latDigit);
    code += CODE_ALPHABET.charAt(lngDigit);

    adjustedLatitude -= latDigit * placeValue;
    adjustedLongitude -= lngDigit * placeValue;
  }

  return {
    code,
    latitudeRemainder: adjustedLatitude,
    longitudeRemainder: adjustedLongitude,
  };
};

const encodeGrid = (
  latitudeRemainder: number,
  longitudeRemainder: number,
  codeLength: number,
): string => {
  let latPlaceValue = GRID_SIZE_DEGREES;
  let lngPlaceValue = GRID_SIZE_DEGREES;
  let adjustedLatitude = latitudeRemainder;
  let adjustedLongitude = longitudeRemainder;
  let code = '';

  for (let i = 0; i < codeLength; i += 1) {
    latPlaceValue /= GRID_ROWS;
    lngPlaceValue /= GRID_COLUMNS;

    const row = Math.floor(adjustedLatitude / latPlaceValue);
    const col = Math.floor(adjustedLongitude / lngPlaceValue);

    code += CODE_ALPHABET.charAt(row * GRID_COLUMNS + col);
    adjustedLatitude -= row * latPlaceValue;
    adjustedLongitude -= col * lngPlaceValue;
  }

  return code;
};

export const generatePlusCode = (
  latitude: number,
  longitude: number,
  codeLength = DEFAULT_CODE_LENGTH,
): string => {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
  if (codeLength < 2 || codeLength > 15) return '';
  if (codeLength < PAIR_CODE_LENGTH && codeLength % 2 === 1) return '';

  let normalizedLatitude = clipLatitude(latitude);
  const normalizedLongitude = normalizeLongitude(longitude);

  if (normalizedLatitude === LATITUDE_MAX) {
    normalizedLatitude -= computeLatitudePrecision(codeLength);
  }

  const pairLength = Math.min(codeLength, PAIR_CODE_LENGTH);
  const pairResult = encodePairs(normalizedLatitude, normalizedLongitude, pairLength);
  const gridCode = codeLength > PAIR_CODE_LENGTH
    ? encodeGrid(
      pairResult.latitudeRemainder,
      pairResult.longitudeRemainder,
      codeLength - PAIR_CODE_LENGTH,
    )
    : '';

  const rawCode = `${pairResult.code}${gridCode}`;
  return `${rawCode.slice(0, SEPARATOR_POSITION)}${SEPARATOR}${rawCode.slice(SEPARATOR_POSITION)}`.toUpperCase();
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
