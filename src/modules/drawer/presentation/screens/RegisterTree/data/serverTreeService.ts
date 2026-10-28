import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../../../../../database/config';
import { tb_arbol } from '../../../../../../db/schema/arbol';
import { tb_especie } from '../../../../../../db/schema/especie';
import { tb_familia } from '../../../../../../db/schema/familia';
import { tb_sitio_seccion } from '../../../../../../db/schema/sitio';
import { StorageService } from '@utils/storage';
import { decodeJWT } from '../../../../../auth/data/authService';
import {
  enumToLabel,
  parseObservaciones,
  type RevisionObservation,
} from '../utils/registrationStatus';

// Debe coincidir con el reason que escribe el reconcile del full sync (TenantTreeRepository).
// Esos árboles los auto-deshabilita el sync porque no vinieron en el full sync del tenant, NO los
// eliminó el usuario. El tab "Deshabilitados" es solo para eliminados lógicos del usuario, así que
// se excluyen de su listado/conteo (evita ver cientos de cards que no pertenecen ahí).
const RECONCILE_DISABLED_REASON = 'No incluido en la sincronización completa del tenant.';

const safeParsePhotoUris = (foto: string | null | undefined): string[] => {
  if (!foto?.trim()) return [];
  let parsed: unknown = foto;
  try { parsed = JSON.parse(foto); } catch { /* Las filas antiguas también guardan una URI directa. */ }
  const candidates = Array.isArray(parsed) ? parsed : [parsed];
  return [...new Set(candidates.flatMap(value => {
    const uri = typeof value === 'string' ? value
      : value && typeof value === 'object' ? (value as { uri?: unknown; url?: unknown }).uri ?? (value as { url?: unknown }).url : null;
    return typeof uri === 'string' && uri.trim() && uri !== 'null' && uri !== 'undefined' ? [uri.trim()] : [];
  }))];
};

// Convierte un raw integer de SQLite (segundos o ms) a ISO string.
// Umbral 1e10: segundos actuales ~1.7e9, milisegundos actuales ~1.7e12.
// Hermes lanza RangeError en new Date() para valores fuera de ±8.64e15 ms, por eso try/catch.
const toISOSafe = (value: Date | number | null | undefined): string | null => {
  if (value == null) return null;
  try {
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : value.toISOString();
    }
    const num = Number(value);
    if (!isFinite(num) || num <= 0) return null;
    const ms = num > 1e10 ? num : num * 1000;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
};

const cleanCode = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().toUpperCase();
  return text || null;
};

const buildCodigoFinal = (
  googleCode: unknown,
  googleCodeSuffix: unknown,
  codigo: unknown,
): string | null => {
  const normalizedGoogleCode = cleanCode(googleCode);
  const normalizedSuffix = cleanCode(googleCodeSuffix);

  if (normalizedGoogleCode) {
    return `${normalizedGoogleCode}${normalizedSuffix || ''}`;
  }

  return cleanCode(codigo);
};

export const getTenantTreeCount = async (tenantId: number | null): Promise<number> => {
  if (!tenantId) return 0;
  try {
    const result = await getDb()
      .select({ value: sql<number>`COUNT(*)` })
      .from(tb_arbol)
      .where(and(
        eq(tb_arbol.tenantId, tenantId),
        eq(tb_arbol.habilitado, true),
      ));
    return Number(result[0]?.value ?? 0);
  } catch {
    return 0;
  }
};

export const getCurrentUserId = async (): Promise<string | null> => {
  const token = await StorageService.getToken();
  if (!token) return null;
  const decoded = decodeJWT(token);
  return decoded?.user?.id ?? null;
};

/**
 * Estado de registro autoritativo (3 estados + observaciones de revisión) desde el espejo tb_arbol,
 * por id remoto. Ni /feature ni transformServerToForm lo garantizan: transformServerToForm aplana el
 * estado y no trae observaciones. Se usa para hidratar el formulario al editar un árbol del servidor,
 * de modo que el investigador vea el panel de estado en solo lectura y (si aplica) el checklist de
 * aceptación de correcciones. Devuelve labels ES para mínima churn con el formulario.
 */
export const getServerTreeRegistrationById = async (
  remoteTreeId: string,
): Promise<{ estadoRegistro: string; observacionesRevision: RevisionObservation[] } | null> => {
  if (!remoteTreeId) return null;
  try {
    const [row] = await getDb()
      .select({
        estadoRegistro: tb_arbol.estadoRegistro,
        observacionesRevision: tb_arbol.observacionesRevision,
      })
      .from(tb_arbol)
      .where(eq(tb_arbol.id_a, remoteTreeId));
    if (!row) return null;
    return {
      estadoRegistro: enumToLabel(row.estadoRegistro),
      observacionesRevision: parseObservaciones(row.observacionesRevision),
    };
  } catch (error) {
    console.warn('[serverTreeService] getServerTreeRegistrationById error:', error);
    return null;
  }
};

export interface ServerTreeCodePayload {
  codigoTemporal: string;
  codigoFinal: string;
  googleCode: string;
  googleCodeSuffix: string;
  codeMode: string;
}

/**
 * Repone el payload de códigos (Plus Code + acrónimo/final) desde el espejo tb_arbol por id remoto.
 * Ni /feature ni transformServerToForm garantizan los códigos: se leen del espejo para preservarlos al
 * editar un árbol del servidor desde el mapa (sin regenerarlos ni perderlos). Devuelve null si no existe
 * o ante error (fail-safe: el editor caerá al fallback de la cache/form).
 */
export const getServerTreeCodePayloadById = async (
  treeId: string,
): Promise<ServerTreeCodePayload | null> => {
  if (!treeId) return null;
  try {
    const [row] = await getDb()
      .select({
        codigo: tb_arbol.codigo,
        googleCode: tb_arbol.googleCode,
        googleCodeSuffix: tb_arbol.googleCodeSuffix,
        codeMode: tb_arbol.codeMode,
      })
      .from(tb_arbol)
      .where(eq(tb_arbol.id_a, treeId));
    if (!row) return null;
    return {
      codigoTemporal: '',
      codigoFinal: buildCodigoFinal(row.googleCode, row.googleCodeSuffix, row.codigo) ?? '',
      googleCode: row.googleCode ?? '',
      googleCodeSuffix: row.googleCodeSuffix ?? '',
      codeMode: row.codeMode ?? '',
    };
  } catch (error) {
    console.warn('[serverTreeService] getServerTreeCodePayloadById error:', error);
    return null;
  }
};

export const getMyServerTrees = async (
  userId: string | null,
  tenantId: number | null,
  options?: { enabled?: boolean },
): Promise<any[]> => {
  if (!userId || !tenantId) return [];
  const enabled = options?.enabled ?? true;
  try {
    const trees = await getDb()
      .select({
        id: tb_arbol.idInterno,
        id_a: tb_arbol.id_a,
        reason_deleted: tb_arbol.reason_deleted,
        deleted_at: tb_arbol.deleted_at,
        codigo: tb_arbol.codigo,
        acronimo: tb_arbol.codigo,
        // Usar sql<number> para evitar que Drizzle haga new Date(value*1000) internamente.
        // Con mode:"timestamp", Drizzle convierte antes de retornar y puede lanzar RangeError
        // en Hermes si el valor almacenado está en ms en vez de segundos.
        fechaRegistro: sql<number | null>`${tb_arbol.fechaRegistro}`,
        fechaActualizacion: sql<number | null>`${tb_arbol.fecha_actualizo}`,
        colector: tb_arbol.colectorRegistro,
        comentario: tb_arbol.comentario,
        googleCode: tb_arbol.googleCode,
        googleCodeSuffix: tb_arbol.googleCodeSuffix,
        codeMode: tb_arbol.codeMode,
        foto: tb_arbol.foto,
        prioridadAtencion: tb_arbol.prioridadAtencion,
        referencia_ubicacion: tb_arbol.referencia_ubicacion,
        especie: tb_especie.nombre_cientifico,
        familia: tb_familia.nombre,
        sitio: tb_sitio_seccion.nombre,
        estadoActual: sql<string>`CASE WHEN ${tb_arbol.vivo} THEN 'Vivo' ELSE 'Muerto' END`,
        // 3 estados desde el espejo (el backend lo baja en tenant-locations); fallback a arbolVerificado
        // para filas legacy. Sin esto, un árbol 'en_revision' se mostraba 'No verificado' en la card.
        estadoRegistro: sql<string>`CASE
          WHEN ${tb_arbol.estadoRegistro} = 'verificado' THEN 'Verificado'
          WHEN ${tb_arbol.estadoRegistro} = 'en_revision' THEN 'En revisión'
          WHEN ${tb_arbol.estadoRegistro} = 'no_verificado' THEN 'No verificado'
          WHEN ${tb_arbol.arbolVerificado} THEN 'Verificado'
          ELSE 'No verificado' END`,
        observacionesRevision: tb_arbol.observacionesRevision,
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .where(
        and(
          eq(tb_arbol.idUsuarioHabilito, userId),
          eq(tb_arbol.tenantId, tenantId),
          eq(tb_arbol.habilitado, enabled),
          // En "Deshabilitados" solo eliminados lógicos del usuario: excluir los auto-deshabilitados
          // por el reconcile del full sync (no son eliminados del usuario y serían cientos de cards).
          ...(enabled ? [] : [sql`COALESCE(${tb_arbol.reason_deleted}, '') <> ${RECONCILE_DISABLED_REASON}`]),
        ),
      )
      .orderBy(desc(tb_arbol.fechaRegistro));

    return trees.map(t => {
      const fechaISO = toISOSafe(t.fechaRegistro);
      const codigoFinal = buildCodigoFinal(t.googleCode, t.googleCodeSuffix, t.codigo);

      return {
        id: t.id,
        id_a: t.id_a,
        codigo: t.codigo,
        acronimo: t.acronimo,
        fechaRegistro: fechaISO,
        fechaActualizacion: toISOSafe(t.fechaActualizacion),
        colector: t.colector,
        comentario: t.comentario,
        codigoFinal,
        codigoTemporal: null,
        googleCode: t.googleCode,
        googleCodeSuffix: t.googleCodeSuffix,
        codeMode: t.codeMode,
        photoUris: safeParsePhotoUris(t.foto),
        prioridadAtencion: t.prioridadAtencion,
        referencia_ubicacion: t.referencia_ubicacion,
        especie: t.especie,
        familia: t.familia,
        sitio: t.sitio,
        nombreComun: null,
        estadoActual: t.estadoActual,
        estadoRegistro: t.estadoRegistro,
        observacionesRevision: t.observacionesRevision,
        syncStatus: 'synced' as const,
        sincronizado: true,
        remoteTreeId: t.id_a,
        recordSource: 'server' as const,
        habilitado: enabled,
        reasonDeleted: t.reason_deleted,
        deletedAt: t.deleted_at,
        // Measurements not available without tb_caracteristica join
        lat: null,
        lng: null,
        altitud: null,
        totalSincronizaciones: null,
        codigoAnterior: null,
      };
    });
  } catch (error) {
    console.warn('[serverTreeService] getMyServerTrees error:', error);
    return [];
  }
};
