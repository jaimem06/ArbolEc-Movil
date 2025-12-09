import { db } from '../../../../../database/config';
import { tb_arbol_local } from '../../../../../../db/schema';
import { RegisterTreeForm } from '../types';
import { desc, sql, eq } from 'drizzle-orm';

export const saveLocalTree = async (form: RegisterTreeForm): Promise<void> => {
  try {
    await db.insert(tb_arbol_local).values({
      parroquia: form.parroquia,
      tipoSitio: form.tipoSitio,
      sitio: form.sitio,
      seccion: form.seccion,
      acronimo: form.acronimo,
      lat: form.lat,
      lng: form.lng,
      altitud: form.altitud || null,

      photoUris: JSON.stringify(form.photoUris || []),

      familia: form.familia,
      especie: form.especie,
      nombreComun: form.nombreComun,
      colector: form.colector,
      comentario: form.comentario,

      estadoActual: form.estadoActual || 'Vivo',
      estadoRegistro: form.estadoRegistro || 'No verificado',

      alturaTotal: form.alturaTotal,
      alturaComercial: form.alturaComercial,
      diametro: form.diametro,
      copaNS: form.copaNS,
      copaEO: form.copaEO,
      follaje: form.follaje,
      madurez: form.madurez,
      floracion: form.floracion,
      fructificacion: form.fructificacion,
      rectitud: form.rectitud,
      espacioCrec: form.espacioCrec,

      fitosanitario_raiz: form.fitosanitario?.raiz,
      fitosanitario_fuste: form.fitosanitario?.fuste,
      fitosanitario_corteza: form.fitosanitario?.corteza,
      fitosanitario_ramas: form.fitosanitario?.ramas,
      fitosanitario_hojas: form.fitosanitario?.hojas,
      fitosanitario_cima: form.fitosanitario?.cima,
      fitosanitario_copa: form.fitosanitario?.copa,

      tipoEnfermedad: form.tipoEnfermedad,
      enfermedades: form.enfermedades,
      ubicEnfermedades: form.ubicEnfermedades,
      plagas: form.plagas,
      ubicPlagas: form.ubicPlagas,
      problemasFisicos: form.problemasFisicos,

      riesgos_caida: form.riesgos?.caida,
      riesgos_construcciones: form.riesgos?.construcciones,
      riesgos_circulacion: form.riesgos?.circulacion,
      riesgos_redesAereas: form.riesgos?.redesAereas,
      riesgos_danoRaices: form.riesgos?.danoRaices,
      riesgos_otros: form.riesgos?.otros,

      acciones: form.acciones,
    });
    console.log("Local tree saved successfully.");
  } catch (error) {
    console.error("Error saving local tree:", error);
    throw error;
  }
};

export const getLocalTrees = async () => {
  try {
    const trees = await db.select().from(tb_arbol_local).orderBy(desc(tb_arbol_local.fechaRegistro));
    return trees;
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
    await db.delete(tb_arbol_local).where(eq(tb_arbol_local.id, id));
    console.log(`Local tree with id ${id} deleted.`);
  } catch (error) {
    console.error("Error deleting local tree:", error);
    throw error;
  }
}
