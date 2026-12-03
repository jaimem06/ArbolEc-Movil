import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageService } from '@utils/storage';

/**
 * Ultimos valores elegidos por campo de catalogo, para flotarlos al tope del selector.
 *
 * Solo guarda etiquetas (strings cortos) y con tope de MAX_RECENTS, asi que cabe en AsyncStorage
 * sin competir con SQLite: es preferencia de UI, no dato de dominio. La clave incluye el tenant
 * activo porque los catalogos utiles cambian por tenant (sobre todo sitios) y una lista global
 * arrastraria sugerencias de otro tenant.
 */

const KEY_PREFIX = 'recentOptions';
const MAX_RECENTS = 5;

/** Campos con catalogo largo y buscable. Se excluyen a proposito los de escala semantica
 *  (niveles de riesgo, prioridad, estados fitosanitarios): ahi el orden del catalogo ES la
 *  informacion y reordenarlos por uso confundiria al tecnico en campo. */
const RECENT_ENABLED_FIELDS = new Set(['familia', 'especie', 'nombreComun', 'sitio', 'emplazamiento']);

export const supportsRecentOptions = (field?: string): boolean =>
  field != null && RECENT_ENABLED_FIELDS.has(field);

const buildKey = (field: string, tenantId: number | null): string =>
  `${KEY_PREFIX}:${tenantId ?? 'none'}:${field}`;

export const getRecentOptions = async (field?: string): Promise<string[]> => {
  if (!supportsRecentOptions(field)) return [];
  try {
    const tenantId = await StorageService.getSelectedTenantId();
    const raw = await AsyncStorage.getItem(buildKey(field!, tenantId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch (e) {
    console.warn('getRecentOptions error:', e);
    return [];
  }
};

export const rememberRecentOption = async (field: string | undefined, label: string): Promise<void> => {
  if (!supportsRecentOptions(field)) return;
  const trimmed = label.trim();
  if (!trimmed) return;
  try {
    const tenantId = await StorageService.getSelectedTenantId();
    const key = buildKey(field!, tenantId);
    const current = await getRecentOptions(field);
    const next = [trimmed, ...current.filter(v => v.toLowerCase() !== trimmed.toLowerCase())]
      .slice(0, MAX_RECENTS);
    await AsyncStorage.setItem(key, JSON.stringify(next));
  } catch (e) {
    console.warn('rememberRecentOption error:', e);
  }
};
