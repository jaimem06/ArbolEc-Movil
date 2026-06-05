// Lógica de coincidencia del buscador por código de "Mis Registros".
// Extraída de useMyRecords para que la búsqueda de la UI y el diagnóstico
// on-device usen exactamente el mismo matcher (sin duplicar lógica).

export const SYNCED_CODE_FIELDS = [
  'codigoFinal',
  'codigoTemporal',
  'acronimo',
  'codigo',
  'googleCode',
] as const;

export const cleanSearchCode = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text.toLowerCase() : null;
};

/**
 * Devuelve todos los códigos buscables (normalizados a minúsculas) de un record:
 * los campos directos + la reconstrucción del Plus Code `googleCode(+)?suffix`.
 */
export const getSearchableCodes = (record: any): string[] => {
  const values = SYNCED_CODE_FIELDS
    .map(field => cleanSearchCode(record[field]))
    .filter((value): value is string => Boolean(value));

  const googleCode = cleanSearchCode(record.googleCode);
  const suffix = cleanSearchCode(record.googleCodeSuffix);

  if (googleCode && suffix) {
    values.push(`${googleCode}${suffix}`);
    if (!googleCode.endsWith('+')) {
      values.push(`${googleCode}+${suffix}`);
    }
  }

  return Array.from(new Set(values));
};

/** `normalizedQuery` debe venir ya en minúsculas y trim. */
export const recordMatchesCodeQuery = (record: any, normalizedQuery: string): boolean =>
  getSearchableCodes(record).some(value => value.includes(normalizedQuery));
