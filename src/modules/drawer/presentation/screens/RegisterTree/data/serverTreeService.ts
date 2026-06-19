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
  labelToEnum,
  parseObservaciones,
  REGISTRATION_STATUS,
  type RevisionObservation,
} from '../utils/registrationStatus';

// Debe coincidir con el reason que escribe el reconcile del full sync (TenantTreeRepository).
// Esos árboles los auto-deshabilita el sync porque no vinieron en el full sync del tenant, NO los
// eliminó el usuario. El tab "Deshabilitados" es solo para eliminados lógicos del usuario, así que
// se excluyen de su listado/conteo (evita ver cientos de cards que no pertenecen ahí).
const RECONCILE_DISABLED_REASON = 'No incluido en la sincronización completa del tenant.';

const safeParsePhotoUris = (foto: string | null | undefined): string[] => {
  try {
    if (!foto) return [];
    return JSON.parse(foto) as string[];
  } catch {
    return [];
  }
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
        // estadoRegistro real del espejo (3 estados). Fallback al booleano para filas viejas.
        estadoRegistro: tb_arbol.estadoRegistro,
        arbolVerificado: tb_arbol.arbolVerificado,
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
        estadoRegistro: t.estadoRegistro
          ? enumToLabel(t.estadoRegistro)
          : (t.arbolVerificado ? 'Verificado' : 'No verificado'),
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

export interface ServerTreeCodePayload {
  codigoTemporal: string;
  codigoFinal: string;
  googleCode: string;
  googleCodeSuffix: string;
  codeMode: string;
}

/**
 * Resuelve los campos de código de un árbol sincronizado desde el espejo tb_arbol por id_a.
 *
 * Necesario porque transformServerToForm (/feature) NO devuelve códigos: la cache de detalle
 * queda sin codigoFinal/googleCode/codeMode. Al editar desde el mapa hay que reponerlos desde
 * tb_arbol, igual que "Mis Registros" lo hace desde el cardForm. Sin filtro de usuario: aplica a
 * cualquier árbol del tenant. codigoTemporal queda '' (los árboles del servidor usan código final).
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

export interface ServerTreeRegistration {
  /** Label ES del estado ('No verificado' | 'En revisión' | 'Verificado'). */
  estadoRegistro: string;
  observacionesRevision: RevisionObservation[];
}

/**
 * Resuelve estado de registro (3 estados) y observaciones de revisión de un árbol sincronizado
 * desde el espejo tb_arbol por id_a. Necesario porque transformServerToForm (/feature) no garantiza
 * estos campos: al editar (mapa / Mis Registros) hay que reponerlos para que el admin vea el estado
 * 'En revisión' y las correcciones registradas desde la web. Fallback al booleano para filas viejas.
 */
export const getServerTreeRegistrationById = async (
  treeId: string,
): Promise<ServerTreeRegistration | null> => {
  if (!treeId) return null;
  try {
    const [row] = await getDb()
      .select({
        estadoRegistro: tb_arbol.estadoRegistro,
        arbolVerificado: tb_arbol.arbolVerificado,
        observacionesRevision: tb_arbol.observacionesRevision,
      })
      .from(tb_arbol)
      .where(eq(tb_arbol.id_a, treeId));
    if (!row) return null;
    const estadoEnum = row.estadoRegistro
      ? labelToEnum(row.estadoRegistro)
      : (row.arbolVerificado ? REGISTRATION_STATUS.VERIFICADO : REGISTRATION_STATUS.NO_VERIFICADO);
    return {
      estadoRegistro: enumToLabel(estadoEnum),
      observacionesRevision:
        estadoEnum === REGISTRATION_STATUS.EN_REVISION
          ? parseObservaciones(row.observacionesRevision)
          : [],
    };
  } catch (error) {
    console.warn('[serverTreeService] getServerTreeRegistrationById error:', error);
    return null;
  }
};
