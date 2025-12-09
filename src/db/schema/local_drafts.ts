import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const tb_arbol_local = sqliteTable("tb_arbol_local", {
  id: integer("id").primaryKey({ autoIncrement: true }),

  // Step 1: Ubicación (Obligatorios excepto altitud)
  parroquia: text("parroquia").notNull(),
  tipoSitio: text("tipoSitio").notNull(),
  sitio: text("sitio").notNull(),
  seccion: text("seccion"), // Assuming not mandatory based on strict reading, but let's make it null just in case
  acronimo: text("acronimo"),
  lat: text("lat").notNull(),
  lng: text("lng").notNull(),
  // altitud is excluded (not mandatory, so nullable)
  altitud: text("altitud"),

  // Step 2: Información General & Fotos
  // Fotos: No obligatorias (storage: JSON string of URIs)
  photoUris: text("photoUris"),

  // Info General: Obligatorio excepto comentario
  familia: text("familia").notNull(),
  especie: text("especie").notNull(),
  nombreComun: text("nombreComun").notNull(),
  colector: text("colector").notNull(),
  comentario: text("comentario"), // Optional

  // Defaults required
  estadoActual: text("estadoActual").default('Vivo').notNull(),
  estadoRegistro: text("estadoRegistro").default('No verificado').notNull(),

  // Step 3: Mediciones Avanzadas (Todas obligatorias)
  alturaTotal: text("alturaTotal").notNull(),
  alturaComercial: text("alturaComercial").notNull(),
  diametro: text("diametro").notNull(),
  copaNS: text("copaNS").notNull(),
  copaEO: text("copaEO").notNull(),
  follaje: text("follaje").notNull(),
  madurez: text("madurez").notNull(),
  floracion: text("floracion").notNull(),
  fructificacion: text("fructificacion").notNull(),
  rectitud: text("rectitud").notNull(),
  espacioCrec: text("espacioCrec").notNull(),

  // Step 4: Fitosanitario (Nada obligatorio)
  fitosanitario_raiz: text("fitosanitario_raiz"),
  fitosanitario_fuste: text("fitosanitario_fuste"),
  fitosanitario_corteza: text("fitosanitario_corteza"),
  fitosanitario_ramas: text("fitosanitario_ramas"),
  fitosanitario_hojas: text("fitosanitario_hojas"),
  fitosanitario_cima: text("fitosanitario_cima"),
  fitosanitario_copa: text("fitosanitario_copa"),

  tipoEnfermedad: text("tipoEnfermedad"),
  enfermedades: text("enfermedades"),
  ubicEnfermedades: text("ubicEnfermedades"),
  plagas: text("plagas"),
  ubicPlagas: text("ubicPlagas"),
  problemasFisicos: text("problemasFisicos"),

  // Step 5: Riesgos (Nada obligatorio)
  riesgos_caida: text("riesgos_caida"),
  riesgos_construcciones: text("riesgos_construcciones"),
  riesgos_circulacion: text("riesgos_circulacion"),
  riesgos_redesAereas: text("riesgos_redesAereas"),
  riesgos_danoRaices: text("riesgos_danoRaices"),
  riesgos_otros: text("riesgos_otros"),

  acciones: text("acciones"),

  fechaRegistro: integer("fechaRegistro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
});
