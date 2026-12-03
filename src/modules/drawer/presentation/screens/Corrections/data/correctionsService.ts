import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { getDb } from '@modules/database/config';
import { tb_arbol } from '@db/schema/arbol';
import { tb_especie } from '@db/schema/especie';
import { tb_familia } from '@db/schema/familia';
import { tb_sitio_seccion, tb_sitio_tenant, tb_sitio } from '@db/schema/sitio';
import { tb_pseudonimo } from '@db/schema/extras';
import { tb_arbol_local } from '@db/schema/local_drafts';
import {
  parseObservaciones,
  REGISTRATION_STATUS,
  type RevisionObservation,
} from '../../RegisterTree/utils/registrationStatus';

// Del módulo central, no hardcodeado: si la constante o el parser cambian allí, aquí no divergen.
export const REGISTRATION_STATUS_EN_REVISION = REGISTRATION_STATUS.EN_REVISION;

/**
 * Oculta de "Por Corregir" los árboles cuya corrección ya fue enviada localmente
 * (correccionGuardadaAt). Reaparece si el revisor del servidor cambió las observaciones:
 * se compara el CONTENIDO actual con el snapshot guardado al corregir, no el conteo, para
 * detectar también un borrar+agregar (mismo número de observaciones, texto distinto).
 */
const correccionPendienteFilter = sql`(
  ${tb_arbol.correccionAplicadaAt} IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM ${tb_arbol_local} l
    WHERE l.remoteTreeId = ${tb_arbol.id_a}
      AND l.correccionGuardadaAt IS NOT NULL
      AND COALESCE(${tb_arbol.observacionesRevision}, '') = COALESCE(l.correccionObsSnapshot, '')
  )
)`;

export type CorrectionObservation = RevisionObservation;

export interface CorrectionTreeItem {
  /** tb_arbol.idInterno — solo informativo. La edición usa remoteTreeId (ver §6 del plan). */
  id: number;
  id_a: string;
  remoteTreeId: string;
  codigo: string | null;
  codigoFinal: string | null;
  fechaRegistro: string | null;
  fechaActualizacion: string | null;
  colector: string | null;
  comentario: string | null;
  googleCode: string | null;
  googleCodeSuffix: string | null;
  codeMode: string | null;
  prioridadAtencion: string | null;
  referencia_ubicacion: string | null;
  especie: string | null;
  familia: string | null;
  sitio: string | null;
  nombreComun: string | null;
  estadoRegistro: string;
  observaciones: CorrectionObservation[];
  observacionesCount: number;
}

export interface CorrectionTreeBuckets {
  mine: CorrectionTreeItem[];
  team: CorrectionTreeItem[];
}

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

// Convierte un raw integer de SQLite (segundos o ms) a ISO string. Mismo criterio que serverTreeService.
const toISOSafe = (value: number | null | undefined): string | null => {
  if (value == null) return null;
  try {
    const num = Number(value);
    if (!isFinite(num) || num <= 0) return null;
    const ms = num > 1e10 ? num : num * 1000;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
};

/**
 * Lee de SQLite los árboles del tenant en estado 'en_revision' y los reparte en:
 * - mine: registrados por el usuario actual (idUsuarioHabilito === userId)
 * - team: el resto del tenant (cualquiera puede corregirlos)
 *
 * Offline-first: consulta solo la tabla local tb_arbol poblada por el sync.
 */
export const getCorrectionTrees = async (
  userId: string | null,
  tenantId: number | null,
): Promise<CorrectionTreeBuckets> => {
  if (!tenantId) return { mine: [], team: [] };
  try {
    const rows = await getDb()
      .select({
        id: tb_arbol.idInterno,
        id_a: tb_arbol.id_a,
        codigo: tb_arbol.codigo,
        fechaRegistro: sql<number | null>`${tb_arbol.fechaRegistro}`,
        fechaActualizacion: sql<number | null>`${tb_arbol.fecha_actualizo}`,
        colector: tb_arbol.colectorRegistro,
        comentario: tb_arbol.comentario,
        googleCode: tb_arbol.googleCode,
        googleCodeSuffix: tb_arbol.googleCodeSuffix,
        codeMode: tb_arbol.codeMode,
        prioridadAtencion: tb_arbol.prioridadAtencion,
        referencia_ubicacion: tb_arbol.referencia_ubicacion,
        idUsuarioHabilito: tb_arbol.idUsuarioHabilito,
        estadoRegistro: tb_arbol.estadoRegistro,
        observacionesRevision: tb_arbol.observacionesRevision,
        especie: tb_especie.nombre_cientifico,
        familia: tb_familia.nombre,
        // Nombre del SITIO real (tb_sitio via la cadena sección→sitio_tenant→sitio); antes se
        // mostraba tb_sitio_seccion.nombre (la sección "S1") con la etiqueta de sitio.
        sitio: tb_sitio.nombre,
        nombreComun: sql<string | null>`(
          SELECT ${tb_pseudonimo.nombre_comun}
          FROM ${tb_pseudonimo}
          WHERE ${tb_pseudonimo.idEspecie} = ${tb_especie.id_e}
            AND COALESCE(${tb_pseudonimo.habilitado}, 1) = 1
          ORDER BY ${tb_pseudonimo.id_ps}
          LIMIT 1
        )`,
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .where(
        and(
          eq(tb_arbol.tenantId, tenantId),
          eq(tb_arbol.estadoRegistro, REGISTRATION_STATUS_EN_REVISION),
          eq(tb_arbol.habilitado, true),
          isNull(tb_arbol.deleted_at),
          correccionPendienteFilter,
        ),
      )
      .orderBy(desc(tb_arbol.fecha_actualizo));

    const mine: CorrectionTreeItem[] = [];
    const team: CorrectionTreeItem[] = [];

    for (const r of rows) {
      const observaciones = parseObservaciones(r.observacionesRevision);
      const item: CorrectionTreeItem = {
        id: r.id,
        id_a: r.id_a,
        remoteTreeId: r.id_a,
        codigo: r.codigo,
        codigoFinal: buildCodigoFinal(r.googleCode, r.googleCodeSuffix, r.codigo),
        fechaRegistro: toISOSafe(r.fechaRegistro),
        fechaActualizacion: toISOSafe(r.fechaActualizacion),
        colector: r.colector,
        comentario: r.comentario,
        googleCode: r.googleCode,
        googleCodeSuffix: r.googleCodeSuffix,
        codeMode: r.codeMode,
        prioridadAtencion: r.prioridadAtencion,
        referencia_ubicacion: r.referencia_ubicacion,
        especie: r.especie,
        familia: r.familia,
        sitio: r.sitio,
        nombreComun: r.nombreComun,
        estadoRegistro: r.estadoRegistro ?? REGISTRATION_STATUS_EN_REVISION,
        observaciones,
        observacionesCount: observaciones.length,
      };

      if (userId && r.idUsuarioHabilito === userId) {
        mine.push(item);
      } else {
        team.push(item);
      }
    }

    return { mine, team };
  } catch (error) {
    console.warn('[correctionsService] getCorrectionTrees error:', error);
    return { mine: [], team: [] };
  }
};

/** Cuenta total de árboles del tenant en 'en_revision' (para el badge del Drawer). */
export const getCorrectionCount = async (tenantId: number | null): Promise<number> => {
  if (!tenantId) return 0;
  try {
    const result = await getDb()
      .select({ value: sql<number>`COUNT(*)` })
      .from(tb_arbol)
      .where(
        and(
          eq(tb_arbol.tenantId, tenantId),
          eq(tb_arbol.estadoRegistro, REGISTRATION_STATUS_EN_REVISION),
          eq(tb_arbol.habilitado, true),
          isNull(tb_arbol.deleted_at),
          correccionPendienteFilter,
        ),
      );
    return Number(result[0]?.value ?? 0);
  } catch {
    return 0;
  }
};
