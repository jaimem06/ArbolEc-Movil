import { API_CONFIG } from '@config/apiConfig';
import { apiFetch, type ApiHeaders } from '@utils/apiUtils';
import type { ResolvedTreeCode } from '@utils/treeCodeResolver';

export type OnlineCodeResult = Omit<ResolvedTreeCode, 'allLocalOccupiedSuffixes'> & {
  codeConflictWarning: string | null;
};

/**
 * Valida y confirma el código del árbol contra el servidor.
 * Envía la propuesta local + los sufijos ocupados por borradores pendientes (NO stale synced).
 * Retorna null si falla (falla silenciosa — el móvil usa el código local como fallback).
 */
export const validateCodeOnline = async (
  lat: string | number,
  lng: string | number,
  proposedSuffix: string | null,
  pendingLocalOccupiedSuffixes: (string | null)[],
  headers: ApiHeaders,
): Promise<OnlineCodeResult | null> => {
  try {
    if (__DEV__) {
      console.log('[TreeCodePreview] Propuesta enviada a preview-google-code', {
        lat,
        lng,
        proposedSuffix,
        pendingLocalOccupiedSuffixes,
      });
    }

    const res = await apiFetch<{
      googleCode: string;
      googleCodeSuffix: string | null;
      codigoFinal?: string;
      codeConflictWarning?: string | null;
    }>(
      API_CONFIG.TREE.PREVIEW_GOOGLE_CODE,
      {
        method: 'POST',
        body: JSON.stringify({ lat, lng, proposedSuffix, pendingLocalOccupiedSuffixes }),
      },
      headers,
    );

    const suffix = res.googleCodeSuffix ?? null;
    if (__DEV__) {
      console.log('[TreeCodePreview] Respuesta de preview-google-code', {
        lat,
        lng,
        backendGoogleCode: res.googleCode,
        backendGoogleCodeSuffix: suffix,
        backendCodigoFinal: res.codigoFinal ?? `${res.googleCode}${suffix ?? ''}`,
        codeConflictWarning: res.codeConflictWarning ?? null,
      });
    }

    return {
      googleCode: res.googleCode,
      googleCodeSuffix: suffix,
      codigoFinal: res.codigoFinal ?? `${res.googleCode}${suffix ?? ''}`,
      pendingLocalOccupiedSuffixes,
      codeConflictWarning: res.codeConflictWarning ?? null,
    };
  } catch {
    return null;
  }
};
