import { db } from '../../../../../database/config';
import {
  tb_arbol_local,
  tb_sitio_local,
  tb_caracteristica_local,
  tb_inconveniente_local
} from '../../../../../../db/schema/local_drafts';
import {
  tb_especie,
  tb_familia
} from '../../../../../../db/schema';
import { RegisterTreeForm } from '../types';
import { desc, eq, sql } from 'drizzle-orm';

// --- Types & Interfaces ---

interface LocalFeatures {
  altitud?: string;
  longX?: string;
  lat?: string;
  cap?: string;
  dap?: string;
  ht?: string;
  hc?: string;
  copaNS?: string;
  copaEW?: string;
  follaje?: string;
  madurez?: string;
  floracion?: string;
  fructificacion?: string;
  fusteRectitud?: string;
  espaciamiento?: string;
}

interface LocalInconveniences {
  calidadRaiz?: string;
  calidadFuste?: string;
  calidadCorteza?: string;
  calidadRamas?: string;
  calidadHojas?: string;
  calidadCima?: string;
  calidadCopa?: string;
  rsgoCaida?: string;
  rsgoAfeccionConstr?: string;
  rsgoInterfCirculacion?: string;
  rsgoRedesElectricas?: string;
  rsgoInfraestructura?: string;
  enfermOtra?: string;
  plgOtras?: string;
  probFisicosOtros?: string;
  riesgoOtros?: string;
  recomOtros?: string;
}

// --- Helpers ---

const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

const mapFormToFeatures = (form: RegisterTreeForm): LocalFeatures => ({
  altitud: form.altitud,
  longX: form.lng,
  lat: form.lat,
  cap: form.circunferencia,
  dap: form.diametro,
  ht: form.alturaTotal,
  hc: form.alturaComercial,
  copaNS: form.copaNS,
  copaEW: form.copaEO,
  follaje: form.follaje,
  madurez: form.madurez,
  floracion: form.floracion,
  fructificacion: form.fructificacion,
  fusteRectitud: form.rectitud,
  espaciamiento: form.espacioCrec
});

const mapFormToInconveniences = (form: RegisterTreeForm): LocalInconveniences => ({
  calidadRaiz: form.fitosanitario?.raiz,
  calidadFuste: form.fitosanitario?.fuste,
  calidadCorteza: form.fitosanitario?.corteza,
  calidadRamas: form.fitosanitario?.ramas,
  calidadHojas: form.fitosanitario?.hojas,
  calidadCima: form.fitosanitario?.cima,
  calidadCopa: form.fitosanitario?.copa,
  rsgoCaida: form.riesgos?.caida,
  rsgoAfeccionConstr: form.riesgos?.construcciones,
  rsgoInterfCirculacion: form.riesgos?.circulacion,
  rsgoRedesElectricas: form.riesgos?.redesAereas,
  rsgoInfraestructura: form.riesgos?.danoRaices,
  enfermOtra: form.enfermedades,
  plgOtras: form.plagas,
  probFisicosOtros: form.problemasFisicos,
  riesgoOtros: form.riesgos?.otros,
  recomOtros: form.acciones
});

const safeJsonParse = <T>(jsonString: string | null): T | null => {
  if (!jsonString) return null;
  try {
    return JSON.parse(jsonString) as T;
  } catch (e) {
    console.error("Error parsing JSON:", e);
    return null;
  }
};

export const saveLocalTree = async (form: RegisterTreeForm): Promise<void> => {
  try {
    // 0. Pre-check: Evitar duplicados inmediatos.
    const lastTrees = await db.select()
      .from(tb_arbol_local)
      .where(eq(tb_arbol_local.codigo, form.acronimo))
      .orderBy(desc(tb_arbol_local.idInterno))
      .limit(1);

    if (lastTrees.length > 0) {
      const lastTree = lastTrees[0];
      if (lastTree.idEspecie === (form.especieId || 0)) {
        const lastTimeMs = lastTree.fechaRegistro
          ? new Date(lastTree.fechaRegistro).getTime()
          : 0;
        const nowTime = new Date().getTime();

        if (!isNaN(lastTimeMs) && Math.abs(nowTime - lastTimeMs) < 5000) {
          console.warn(`Doble registro detectado (Diff: ${nowTime - lastTimeMs}ms). Ignorando.`);
          return;
        }
      }
    }

    await db.transaction(async (tx) => {
      const treeUUID = generateUUID();

      // 1. Registrar Sitio Local
      const [site] = await tx.insert(tb_sitio_local).values({
        idArbol: treeUUID,
        nombre: form.sitio,
        tipo: form.tipoSitio,
        acronimoSitio: form.acronimo,
        seccion: form.seccion,
        idParroquia: form.parroquiaId || 0,
        habilitado: true,
      }).returning({ id: tb_sitio_local.id_s });

      // 2. Registrar Árbol Local
      await tx.insert(tb_arbol_local).values({
        id_a: treeUUID,
        codigo: form.acronimo,
        colectorRegistro: form.colector,
        idEspecie: form.especieId || 0,
        idSitio: site.id,
        comentario: form.comentario,
        foto: form.photoUris?.[0] || null,
        idUsuarioHabilito: "local-user",
        habilitado: true,
        vivo: form.estadoActual === 'Vivo',
        arbolVerificado: form.estadoRegistro === 'Verificado',
        nombre_comun: form.nombreComun || null,
        sincronizado: false,
      });

      // 3. Registrar Características
      await tx.insert(tb_caracteristica_local).values({
        idArbol: treeUUID,
        contenido: JSON.stringify(mapFormToFeatures(form)),
        habilitado: true,
      });

      // 4. Registrar Inconvenientes
      await tx.insert(tb_inconveniente_local).values({
        idArbol: treeUUID,
        contenido: JSON.stringify(mapFormToInconveniences(form)),
        habilitado: true,
      });
    });

  } catch (error) {
    console.error("Error saving local tree:", error);
    throw error;
  }
};

export const getLocalTrees = async () => {
  try {
    const trees = await db.select({
      id: tb_arbol_local.idInterno,
      id_a: tb_arbol_local.id_a,
      fechaRegistro: tb_arbol_local.fechaRegistro,
      // Site
      sitio: tb_sitio_local.nombre,
      tipoSitio: tb_sitio_local.tipo,
      seccion: tb_sitio_local.seccion,
      parroquiaId: tb_sitio_local.idParroquia,
      // Tree
      idEspecie: tb_arbol_local.idEspecie,
      colector: tb_arbol_local.colectorRegistro,
      comentario: tb_arbol_local.comentario,
      estadoActual: sql<string>`CASE WHEN ${tb_arbol_local.vivo} THEN 'Vivo' ELSE 'Muerto' END`,
      nombreComunLocal: tb_arbol_local.nombre_comun,
      // Species
      especie: tb_especie.nombre_cientifico,
      familia: tb_familia.nombre,
      // Metadata JSON
      featuresJson: tb_caracteristica_local.contenido,
      inconveniencesJson: tb_inconveniente_local.contenido,
    })
      .from(tb_arbol_local)
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_caracteristica_local, eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol))
      .leftJoin(tb_inconveniente_local, eq(tb_arbol_local.id_a, tb_inconveniente_local.idArbol))
      .orderBy(desc(tb_arbol_local.fechaRegistro));

    return trees.map((t) => {
      const features = safeJsonParse<LocalFeatures>(t.featuresJson) || {};
      const inconveniences = safeJsonParse<LocalInconveniences>(t.inconveniencesJson) || {};

      const uiFeatures = {
        lng: features.longX,
        lat: features.lat,
        diametro: features.dap,
        alturaTotal: features.ht,
        alturaComercial: features.hc,
        copaNS: features.copaNS,
        copaEO: features.copaEW,
        rectitud: features.fusteRectitud,
        espacioCrec: features.espaciamiento,
        tipoEnfermedad: inconveniences.enfermOtra,
        plagas: inconveniences.plgOtras,
        problemasFisicos: inconveniences.probFisicosOtros,
        ...features,
      };

      return {
        ...t,
        ...uiFeatures,
        nombreComun: t.nombreComunLocal || 'Sin nombre común',
        featuresJson: undefined,
        inconveniencesJson: undefined,
        nombreComunLocal: undefined,
      };
    });
  } catch (error) {
    console.error("Error fetching local trees:", error);
    return [];
  }
}

export const getLocalTreeCount = async (): Promise<number> => {
  try {
    const result = await db.select({ count: sql<number>`count(*)` }).from(tb_arbol_local);
    return result[0]?.count || 0;
  } catch (error) {
    console.error("Error fetching local tree count:", error);
    return 0;
  }
}

export const deleteLocalTree = async (id: number): Promise<void> => {
  try {
    const [tree] = await db.select({
      id_a: tb_arbol_local.id_a,
    }).from(tb_arbol_local).where(eq(tb_arbol_local.idInterno, id));

    if (tree) {
      await db.transaction(async tx => {
        await tx.delete(tb_caracteristica_local).where(eq(tb_caracteristica_local.idArbol, tree.id_a));
        await tx.delete(tb_inconveniente_local).where(eq(tb_inconveniente_local.idArbol, tree.id_a));
        await tx.delete(tb_arbol_local).where(eq(tb_arbol_local.idInterno, id));
        await tx.delete(tb_sitio_local).where(eq(tb_sitio_local.idArbol, tree.id_a));
      });
    }
  } catch (error) {
    console.error("Error deleting local tree:", error);
    throw error;
  }
}
