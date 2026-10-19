'use strict';
/**
 * Genera "Plan_Pruebas_Inventario_Colaborativo_OE2_ArbolEC_v0.1.docx" (plan de pruebas del
 * inventario colaborativo, OE2). No forma parte de la aplicación ni de sus dependencias.
 *
 * Uso (desde esta carpeta):
 *   1) Instalar la librería en una carpeta aparte (no en el proyecto):  npm install --prefix <dir> docx@9
 *   2) node generar_plan_pruebas_oe2.cjs        (con NODE_PATH=<dir>/node_modules)
 *   3) Opcional en Windows con Word: powershell -File actualizar_indice_word.ps1   (rellena el índice)
 *
 * Marcas en el texto: **negrita**, `código`, {V} verificado, {C} contexto, {P} propuesta,
 * {PC} pendiente de confirmar, {R} resultado de ejecución.
 */
const path = require('path');
const fs = require('fs');
const {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, HeightRule, LevelFormat,
  Packer, PageBreak, PageNumber, PageOrientation, Paragraph, ShadingType, Table, TableCell,
  TableOfContents, TableRow, TextRun, VerticalAlign, WidthType,
} = require('docx');
const { CASES } = require('./contenido_casos.cjs');

const OUTPUT = path.resolve(__dirname, '..', 'Plan_Pruebas_Inventario_Colaborativo_OE2_ArbolEC_v0.1.docx');

// ---------------------------------------------------------------------------- formato
const FONT = 'Calibri';
const C = { primary: '1E3B4F', accent: '2E6B3F', label: 'EEF3F7', zebra: 'F7F9FB', note: 'FFF8E6', noteBorder: 'E0A100', info: 'EAF3FB', infoBorder: '2F6FA8', muted: '5B6B78' };
const PAGE = { w: 11906, h: 16838, m: 1417 }; // A4, márgenes de 2,5 cm
const CW = PAGE.w - 2 * PAGE.m; // ancho útil vertical
const CWL = PAGE.h - 2 * PAGE.m; // ancho útil horizontal
const TAGS = {
  V: ['VERIFICADO', 'E3F2E5', '1B5E20'],
  C: ['CONTEXTO', 'E3EEF9', '0D47A1'],
  P: ['PROPUESTA', 'F1E8F7', '4A148C'],
  PC: ['PENDIENTE', 'FFEBD2', '8A4B00'],
  R: ['RESULTADO', 'ECEFF1', '37474F'],
};

const runs = (text, base = {}) => {
  const out = [];
  String(text ?? '').split(/(\*\*[^*]+\*\*|`[^`]+`|\{(?:V|C|P|PC|R)\})/g).forEach((part) => {
    if (!part) return;
    const tag = part.match(/^\{(V|C|P|PC|R)\}$/);
    if (tag) {
      const [label, fill, color] = TAGS[tag[1]];
      out.push(new TextRun({ text: ` ${label} `, bold: true, size: 14, color, font: FONT, shading: { type: ShadingType.CLEAR, color: 'auto', fill } }));
    } else if (part.startsWith('**')) {
      out.push(new TextRun({ ...base, text: part.slice(2, -2), bold: true }));
    } else if (part.startsWith('`')) {
      out.push(new TextRun({ ...base, text: part.slice(1, -1), font: 'Consolas', size: (base.size || 22) - 2 }));
    } else {
      out.push(new TextRun({ ...base, text: part }));
    }
  });
  return out;
};

const P = (text, o = {}) => new Paragraph({
  children: runs(text, o.run || {}),
  alignment: o.align || AlignmentType.LEFT,
  spacing: { after: o.after ?? 120, before: o.before ?? 0, line: 276 },
  keepNext: o.keepNext,
});
const H1 = (text, first = false) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: !first, children: [new TextRun(text)] });
const H2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(text)] });
/** Encabezado de anexo: cada formulario empieza en página nueva para imprimirlo por separado. */
const ANNEX = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, pageBreakBefore: true, children: [new TextRun(text)] });
const H3 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(text)] });
const UL = (items, level = 0) => items.map((t) => new Paragraph({ numbering: { reference: 'vinetas', level }, children: runs(t), spacing: { after: 60, line: 264 } }));
let listInstance = 0;
const OL = (items) => {
  listInstance += 1;
  return items.map((t) => new Paragraph({ numbering: { reference: 'numeros', level: 0, instance: listInstance }, children: runs(t), spacing: { after: 60, line: 264 } }));
};
const NOTE = (text, kind = 'note') => new Paragraph({
  children: runs(text),
  spacing: { before: 80, after: 160, line: 264 },
  shading: { type: ShadingType.CLEAR, color: 'auto', fill: kind === 'info' ? C.info : C.note },
  border: { left: { style: BorderStyle.SINGLE, size: 24, color: kind === 'info' ? C.infoBorder : C.noteBorder, space: 8 } },
  indent: { left: 140, right: 140 },
});
const BREAK = () => new Paragraph({ children: [new PageBreak()] });

/** Reparte `total` DXA según proporciones, sumando exacto. */
const cols = (weights, total = CW) => {
  const sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => Math.floor((w / sum) * total));
  widths[widths.length - 1] += total - widths.reduce((a, b) => a + b, 0);
  return widths;
};

const cell = (content, width, o = {}) => new TableCell({
  width: { size: width, type: WidthType.DXA },
  columnSpan: o.span,
  verticalAlign: o.vAlign || VerticalAlign.TOP,
  shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
  margins: { top: 50, bottom: 50, left: 90, right: 90 },
  children: (Array.isArray(content) ? content : [content]).map((t) => new Paragraph({
    children: runs(t, { size: o.size || 18, bold: o.bold, color: o.color }),
    spacing: { after: 30, line: 252 },
  })),
});

const TABLE = (headers, rows, weights, o = {}) => {
  const total = o.total || CW;
  const widths = cols(weights, total);
  const size = o.size || 18;
  const head = new TableRow({
    tableHeader: true, cantSplit: true,
    children: headers.map((h, i) => cell(h, widths[i], { fill: C.primary, color: 'FFFFFF', bold: true, size })),
  });
  const body = rows.map((r, ri) => new TableRow({
    cantSplit: o.cantSplit ?? true,
    height: o.minHeight ? { value: o.minHeight, rule: HeightRule.ATLEAST } : undefined,
    children: r.map((v, i) => cell(v, widths[i], { size, fill: o.firstColFill && i === 0 ? C.label : (o.zebra && ri % 2 ? C.zebra : undefined), bold: o.firstColBold && i === 0 })),
  }));
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows: [head, ...body] });
};

/** Formulario en blanco: encabezados + `n` filas vacías con alto mínimo. */
const FORM = (headers, n, weights, o = {}) => TABLE(headers, Array.from({ length: n }, () => headers.map(() => '')), weights, { ...o, minHeight: o.minHeight || 420 });

/** Ficha de dos columnas (campo / contenido). */
const KV = (title, rows, o = {}) => {
  const total = o.total || CW;
  const widths = cols([o.labelWeight || 26, 74], total);
  const head = new TableRow({ tableHeader: true, cantSplit: true, children: [cell(title, total, { span: 2, fill: C.primary, color: 'FFFFFF', bold: true, size: 20 })] });
  const body = rows.map(([label, value, blankHeight]) => new TableRow({
    cantSplit: false,
    height: blankHeight ? { value: blankHeight, rule: HeightRule.ATLEAST } : undefined,
    children: [cell(label, widths[0], { fill: C.label, bold: true, size: 18 }), cell(value ?? '', widths[1], { size: 18 })],
  }));
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows: [head, ...body] });
};
const SPACER = () => new Paragraph({ children: [], spacing: { after: 160 } });

// ---------------------------------------------------------------------------- portada
const cover = [
  new Paragraph({ spacing: { before: 600, after: 80 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'UNIVERSIDAD NACIONAL DE LOJA', bold: true, size: 30, color: C.primary })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [new TextRun({ text: 'Facultad de la Energía, las Industrias y los Recursos Naturales No Renovables', size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [new TextRun({ text: 'Carrera de Computación · Itinerario: Ingeniería de Software', size: 22 })] }),
  new Paragraph({ spacing: { before: 900, after: 120 }, alignment: AlignmentType.CENTER, shading: { type: ShadingType.CLEAR, color: 'auto', fill: C.primary }, children: [new TextRun({ text: ' PLAN DE PRUEBAS DEL INVENTARIO COLABORATIVO ', bold: true, size: 36, color: 'FFFFFF' })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 }, children: [new TextRun({ text: 'Protocolo para evaluar la calidad e integridad de los datos (OE2) en ArbolEC Móvil', size: 26, color: C.primary })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: 'Trabajo de titulación', italics: true, size: 22, color: C.muted })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 600 }, children: [new TextRun({ text: '“Desarrollo de un prototipo móvil offline-first con sincronización P2P para la conservación forestal y servicios ecosistémicos urbanos en Ecuador”', size: 22 })] }),
  KV('Identificación del documento', [
    ['Documento', 'Plan de pruebas — PP-OE2-ArbolEC'],
    ['Versión', '0.1 — borrador para revisión y acuerdo'],
    ['Fecha', '19 de octubre de 2026'],
    ['Autor', 'Jaime David Mendoza Orosco'],
    ['Director', 'Wilman Patricio Chamba Zaragocin'],
    ['Estado', 'Borrador. No aprobado. Ninguna prueba descrita aquí se ha ejecutado.'],
  ], { labelWeight: 30 }),
];

// ---------------------------------------------------------------------------- preliminares
const preliminares = [
  H1('Control de versiones'),
  TABLE(['Versión', 'Fecha', 'Descripción', 'Responsable', 'Estado'], [
    ['0.1', '2026-10-19', 'Versión inicial a partir de la inspección del repositorio ArbolEc-Movil (rama `epic/app-migration`, commit `1182e6c` más cambios locales) y del contexto académico aportado por el autor. Redacción asistida por una herramienta de IA; pendiente de revisión del autor y del director.', 'J. D. Mendoza Orosco', 'Borrador'],
    ['0.2', '', 'Incorporación de decisiones pendientes (§5) y observaciones del director.', '', 'Pendiente'],
    ['1.0', '', 'Protocolo acordado para la recolección formal (A07).', '', 'Pendiente'],
  ], [8, 12, 50, 18, 12]),
  SPACER(),
  H2('Cómo leer este documento'),
  P('Cada afirmación relevante lleva una marca que indica su origen. Esta distinción es parte del protocolo: separa lo comprobado en el código de lo que se propone o falta confirmar.'),
  TABLE(['Marca', 'Significado'], [
    ['{V}', 'Verificado en el repositorio: comprobado leyendo el código, la configuración o ejecutando las pruebas del repositorio durante la inspección (19-oct-2026). No implica que se haya observado en campo.'],
    ['{C}', 'Aportado como contexto por el autor (tesis, Notion, cronograma). No se verificó en el repositorio.'],
    ['{P}', 'Propuesta metodológica de este plan. Debe validarse con el director antes de la recolección formal.'],
    ['{PC}', 'Pendiente de confirmación: dato o decisión que falta (ver §5).'],
    ['{R}', 'Resultado de ejecución. Todavía no existe ninguno; los campos de resultados están vacíos.'],
  ], [14, 86], { firstColFill: true }),
  SPACER(),
  NOTE('**Nomenclatura.** En este documento S1–S6 designa los **escenarios** de prueba del protocolo. Las semanas del cronograma se escriben “semana 3”, “semana 5”, etc., para no confundirlas con los escenarios.', 'info'),
  NOTE('**Índice.** El índice es un campo de Word. Si al abrir el archivo aparece vacío o desactualizado: clic derecho sobre el índice › “Actualizar campo” › “Actualizar toda la tabla” (o Ctrl+A y luego F9).', 'info'),
  new Paragraph({ pageBreakBefore: true, spacing: { after: 200 }, children: [new TextRun({ text: 'Índice', bold: true, size: 32, color: C.primary })] }),
  new TableOfContents('Índice', { hyperlink: true, headingStyleRange: '1-2' }),
];

// ---------------------------------------------------------------------------- 1. Introducción
const s1 = [
  H1('1. Introducción y propósito'),
  P('Este documento es el plan de pruebas del inventario colaborativo de la aplicación móvil ArbolEC. Su función es permitir preparar, ejecutar y registrar sesiones de prueba con especialistas forestales, y obtener la evidencia necesaria para analizar el segundo objetivo específico (OE2) de la tesis: el impacto de la arquitectura propuesta sobre la calidad de los datos, medido con cinco indicadores (completitud, consistencia, exactitud, trazabilidad y duplicidad).'),
  P('El plan explica cómo preparar la versión de ensayo y los equipos; cómo seleccionar y coordinar a los expertos; cómo preparar árboles, roles, sesiones y referencias; cómo ejecutar tareas reales de inventario e introducir interrupciones controladas; cómo registrar resultados, incidencias y evidencias; cómo comparar los datos de los dispositivos y del servidor; y cómo calcular los indicadores y elaborar el informe.'),
  H2('1.1 Lo que este plan no hace'),
  ...UL([
    'No da por supuesto que la arquitectura mejore los datos: los resultados pueden mostrar mejoras, ausencia de efecto o deterioro, y todos se reportan.',
    'No sustituye las mediciones de calidad de datos por una encuesta de satisfacción. La valoración de los expertos (Anexo H) es complementaria.',
    'No reemplaza la metodología aprobada del proyecto (Espiral con prácticas de Scrum) {C}: desarrolla el protocolo de evaluación del producto y de sus datos.',
    'No registra resultados ni aprobaciones: todos los casos están en estado “Pendiente” y no hay participantes, firmas ni autorizaciones obtenidas.',
    'No modifica la aplicación. Cuando falta instrumentación para medir un indicador, se describe como requisito previo o mejora propuesta.',
  ]),
  H2('1.2 Método de elaboración'),
  P('El plan se construyó con dos fuentes: (1) el contexto académico entregado por el autor {C}, y (2) la inspección del repositorio ArbolEc-Movil {V}, que incluyó las instrucciones del repositorio, `package.json`, `app.json`, `eas.json`, el esquema SQLite (`src/db/schema/local_drafts.ts`), el módulo colaborativo (`src/modules/collab/`), la pantalla de registro, los servicios de sincronización y exportación, la documentación técnica y las pruebas automatizadas. Las páginas de Notion citadas por el autor no se consultaron (sin acceso); se usó el contexto incluido en el encargo.'),
];

// ---------------------------------------------------------------------------- 2. Contexto
const s2 = [
  H1('2. Contexto de tesis, pregunta y objetivos'),
  KV('Datos del trabajo {C}', [
    ['Autor', 'Jaime David Mendoza Orosco'],
    ['Institución', 'Universidad Nacional de Loja — Facultad de la Energía, las Industrias y los Recursos Naturales No Renovables — Carrera de Computación'],
    ['Itinerario', 'Ingeniería de Software'],
    ['Director', 'Wilman Patricio Chamba Zaragocin'],
    ['Título', '“Desarrollo de un prototipo móvil offline-first con sincronización P2P para la conservación forestal y servicios ecosistémicos urbanos en Ecuador”'],
    ['Contexto', 'Inventario del arbolado urbano de Loja; complementa el sistema institucional ArbolEC.'],
  ]),
  SPACER(),
  H2('2.1 Problema'),
  P('La captura de información forestal se realiza en lugares con conectividad limitada. Los datos deben conservarse localmente y la brigada debe coordinar a especialistas que aportan información diferente (geográfica, dasométrica y fitosanitaria) sobre un mismo árbol {C}.'),
  H2('2.2 Pregunta de investigación'),
  NOTE('“¿Cómo influye una arquitectura distribuida offline-first basada en topología estrella en la calidad e integridad de los datos generados durante el levantamiento colaborativo del inventario de arbolado urbano en entornos con conectividad limitada?”', 'info'),
  H2('2.3 Objetivos'),
  KV('Objetivos (texto literal) {C}', [
    ['Objetivo general', '“Evaluar la influencia de una arquitectura distribuida offline-first basada en topología estrella sobre la calidad e integridad de los datos generados durante el inventario colaborativo del arbolado urbano en condiciones de conectividad limitada”.'],
    ['OE1', '“Desarrollar una aplicación móvil offline-first que permita la captura y sincronización colaborativa de información del arbolado urbano mediante una arquitectura distribuida en topología estrella”.'],
    ['OE2', '“Analizar el impacto de la arquitectura propuesta sobre la calidad de los datos mediante indicadores de completitud, consistencia, exactitud, trazabilidad y duplicidad”.'],
  ]),
  SPACER(),
  P('Este plan sirve a OE2. Usa como objeto de estudio la aplicación desarrollada en OE1, pero no evalúa el cumplimiento de OE1. El avance aproximado del 80 % es una estimación histórica del autor {C}: no demuestra que la versión actual esté lista para campo ni que se hayan hecho pruebas, y no se usa como evidencia.'),
];

// ---------------------------------------------------------------------------- 3. Alcance y arquitectura
const ROLE_ROWS = [
  ['Georreferencial', 'Siempre el líder (coordinador)', '0 Ubicación Geográfica; 1 Información General', '`lat`, `lng`, `altitud`, `sitio`, `ejeVerde`, `emplazamiento`, `familia`, `especie`, `nombreComun`, `colector`, `estadoActual`, `estadoRegistro`, `photoUris`, `principalPhotoIndex`, `referencia_ubicacion`, `comentario` y campos de código (`codigoTemporal`, `codigoFinal`, `googleCode`, `googleCodeSuffix`, `codeMode`).'],
  ['Dasométrico', 'Colaborador (en C2 puede ser el mismo que el fitosanitario)', '2 Mediciones Avanzadas', '`circunferencia`, `diametro`, `alturaTotal`, `alturaComercial`, `copaNS`, `copaEO`, `bifurcaciones`, `inclArbol`, `compInclArbol`, `follaje`, `madurez`, `floracion`, `fructificacion`, `rectitud`, `espacioCrec`, `fitosanitario.copa`, `photoUris`.'],
  ['Fitosanitario', 'Colaborador', '3 Estado Fitosanitario; 4 Riesgos del Árbol', '`fitosanitario.raiz`, `fuste`, `corteza`, `ramas`, `hojas`, `cima`; `tipoEnfermedad`, `enfermedades`, `ubicEnfermedades`, `plagas`, `ubicPlagas`, `problemasFisicos`, `nivelRiesgoGeneral`, `prioridadAtencion`, `riesgos.caida`, `construcciones`, `circulacion`, `redesAereas`, `danoRaices`, `otros`; `acciones`, `photoUris`.'],
  ['(Todos)', 'Lectura', '5 Revisión de Datos', 'Solo el líder registra (modo un árbol a la vez) o guarda el lote (modo cola).'],
];

const REQUIRED = [
  ['0', 'Latitud; Longitud; Sitio; Referencia de ubicación; Eje Verde; Emplazamiento', 'No vacío.'],
  ['1', 'Familia; Especie; Nombre común; Colector', 'No vacío.'],
  ['1', 'Fotografías (mínimo 5)', '`photoUris` con 5 o más elementos.'],
  ['2', 'Altura total; Circunferencia; Diámetro; Altura comercial; Copa N-S; Copa E-O', 'Decimal positivo (> 0), coma o punto decimal.'],
  ['2', 'Bifurcaciones en raíz', 'Entero entre 0 y 10.'],
  ['2', 'Inclinación de fuste - grados; Inclinación de fuste - compensación', 'Decimal no negativo (≥ 0).'],
  ['2', 'Follaje; Estado de copa; Madurez; Floración; Fructificación; Rectitud; Espacio de crecimiento', 'No vacío.'],
  ['3', 'Estado fitosanitario: raíz, fuste, corteza, ramas, hojas, cima', 'No vacío.'],
  ['4', 'Daño por raíces; Afectación a construcciones; Interferencia en circulación; Interferencia en redes aéreas; Riesgo de caída; Nivel de riesgos; Prioridad de atención', 'No vacío.'],
  ['—', 'Regla adicional', 'La altura comercial no puede superar la altura total (`hasInvalidHeights`); bloquea el registro.'],
];

const MATRIX = [
  ['Stack', 'React Native, Expo, TypeScript', 'Expo SDK 57 (~57.0.30), React Native 0.86.3, React 19.2, TypeScript estricto, Hermes y nueva arquitectura {V}', '`package.json`, `app.json`; `npm run typecheck`', '—'],
  ['Persistencia local', 'SQLite con Drizzle ORM', 'expo-sqlite (~57.0.4) y drizzle-orm (^0.45.2). Tablas de borradores: `tb_arbol_local` (UUID `id_a`, `codigo`, `syncStatus`, `fechaRegistro`, `fechaActualizacion`, `remoteTreeId`, `retryCount`, `lastSyncError`, `duracionRegistroSeg`, `eventId`…), `tb_sitio_local`, `tb_caracteristica_local` e `tb_inconveniente_local` (una fila por árbol con `contenido` JSON). Esquema mantenido por reflexión (`runtimeMigration.ts`) {V}', '`src/db/schema/local_drafts.ts`', 'No existe un número de versión de esquema: se identifica por commit {PC}'],
  ['Captura guiada', 'Formularios / wizard', '"Registrar Árbol" con seis pasos; validación de obligatorios por paso; "Guardar Borrador" y "Registrar" {V}', '`RegisterTreeScreen.tsx`, `requiredFields.ts`', '—'],
  ['Roles', 'Geográfico, dasométrico, fitosanitario', 'Tres roles; el líder siempre es Georreferencial; candados por paso (`roleLocks`); campos por rol (`ROLE_FIELDS`); todos los conectados deben tener tarea {V}', '`collabConstants.ts`, `collabSession.ts`', 'Aceptación de la distribución por los expertos {PC}'],
  ['Comunicación local', 'Sockets TCP/IP con react-native-tcp-socket', 'react-native-tcp-socket (^6.4.1). El líder abre un servidor (puerto 8888 o el siguiente libre); los clientes solo se conectan al líder, que reenvía los mensajes de colaboración (relay). Mensajes JSON con delimitador `###EOM###` {V}', '`CollabManager.ts`; pruebas `collab-core`', 'Comportamiento con el hotspot y los teléfonos reales {PC}'],
  ['Topología', 'Estrella: un coordinador y clientes', 'Confirmada: 1 líder + hasta 2 colaboradores en la práctica (3 roles, todos con tarea). El coordinador también aporta (rol Georreferencial) {V}', '`assignRoles`, `validateRoleDraft`', '—'],
  ['Sincronización con ArbolEC', 'Diferida al recuperar Internet', '`SyncManager` y `SyncProvider` (NetInfo y vuelta a primer plano), tarea en segundo plano (≥ 15 min). Sube `pending_full`, `pending_update` y `pending_photos`; los borradores (`pending_draft`) no se envían. `clientRequestId` = `id_a`. Reintentos automáticos: máximo 5, espera 1→16 min; errores clasificados en transitorios y terminales {V}', '`SyncManager.ts`, `treeSyncRetryService.ts`, `classifySyncError.ts`', 'Idempotencia del backend (clave única de `clientRequestId`) declarada en comentarios; el backend no se inspeccionó {PC}'],
  ['Mapbox y datos geográficos', 'Mapbox', '@rnmapbox/maps 10.3.1 parcheado; paquete offline descargado con "Preparar tenant para campo"; mapa para ajustar la ubicación; validación de límites del tenant {V}', '`offlineMapService.ts`, `MapModal.tsx`', 'Cobertura offline en el sitio del piloto {PC}'],
  ['Ubicación', 'Información geográfica', 'Captura con expo-location (`BestForNavigation`) mediante "Usar GPS" o tocando el mapa. **No se almacena la precisión estimada ni el método de captura** {V}', '`RegisterTreeScreen.tsx` (`getCurrentLocation`)', 'Referencia geográfica independiente (D05) {PC}'],
  ['Fotografías', 'Fotos del árbol', 'Mínimo 5; procesadas a 2048 px y JPEG 0,7; en la red viajan una vez como datos y luego por nombre de archivo; nunca en base64 dentro del formulario {V}', '`registerService.ts`, `collabPhotos.ts`', '—'],
  ['Conflictos', 'Resolución de conflictos', 'Campos exclusivos por rol (el receptor descarta lo que el remitente no puede escribir); fotos compartidas: gana el último envío y se unen al reconectar; observaciones: fusión por versión con marcas de borrado (reloj de cada dispositivo); ronda por árbol (`roundId`) {V}', '`collabUtils.ts`, `collabSession.ts`; pruebas `collab-session`', '—'],
  ['Identificación, confirmación y reintento en la LAN', 'A investigar', '`deviceId` persistente por teléfono; nombres únicos; `JOIN_ACK` con el estado completo; reenvío de la sección propia al reconectar; `BATCH_SAVE` con `savedQueueIds`. **No hay confirmación (ACK) por mensaje** {V}', '`collabSession.ts`', '—'],
  ['Recuperación del coordinador', 'A investigar', '**No hay elección automática de coordinador ni failover.** El estado de la sesión (formulario del líder, cola, integrantes) vive en memoria. Los clientes esperan 90 s y cierran su sesión conservando su formulario {V}', '`collabSession.ts` (`WORKER_GRACE_MS`)', 'Comportamiento real (S4) {PC}'],
  ['Auditoría', 'A investigar', '**No existe bitácora persistente de operaciones colaborativas**; los registros de depuración solo existen en builds de desarrollo (`__DEV__`). El registro guarda fechas, estado de envío, `remoteTreeId`, `totalSincronizaciones`, `duracionRegistroSeg` y `colectorRegistro` (texto del campo Colector); `idUsuarioHabilito` siempre es `"local-user"` {V}', '`local_drafts.ts`, `CollabManager.ts`', 'Instrumentación de trazabilidad (D09) {PC}'],
  ['Exportación', 'Logs y exportaciones', '"Exportar JSON" (esquema `ArbolEcTreeExport` v1, con `clientRequestId`) solo para registros con error de envío en "Mis Registros". **No hay exportación masiva por dispositivo** {V}', '`treeExportService.ts`, `MyRecordsScreen.tsx`', 'Método para obtener el estado de cada nodo (D08) {PC}'],
  ['Modo prueba', '—', '"Modo prueba" con código de evento (`loginAsTestUser`): guarda `eventId` y fechas del evento. El estampado local de `eventId` depende de `isPublicMode`, que **ningún flujo activa** (TestModeModal lo guarda en `false`) {V}', '`TestModeModal.tsx`, `localTreeService.ts`, `storage.ts`', 'Cómo se aislarán los datos del piloto (D07) {PC}'],
  ['Duplicados', '—', 'Bloqueo de un árbol vivo en la coordenada exacta (`findLiveTreeAtCoordinate`); bloqueo de doble envío (`submitLockRef`); la cola no duplica por `queueId`. Duplicados con coordenadas distintas no se detectan {V}', '`duplicateCoordinateService.ts`', '—'],
  ['Pruebas automatizadas', '—', '`npm test` ejecutado durante la inspección (19-oct-2026): 30 pruebas de seguridad y 97 de optimización aprobadas, y `tsc` sin errores; 54 corresponden al módulo colaborativo con red TCP y sistema de archivos simulados {V}', '`scripts/optimization/collab-*.test.cjs`', 'No sustituyen la prueba en dispositivos reales'],
  ['Avance del 80 %', 'Estimación histórica del autor', 'No verificable en el repositorio', '—', 'No se usa como evidencia'],
];

const FINDINGS = [
  ['H1', 'El estado de la sesión colaborativa solo existe en memoria: el formulario del líder, la cola de árboles y los integrantes no se guardan en el dispositivo.', 'Si se cierra la app del líder se pierde lo no guardado; los árboles en cola sin "Guardar lote" no se recuperan.', 'S4-02, S4-03'],
  ['H2', 'Al unirse a una sesión nueva (o volver después de perder la sesión), el `JOIN_ACK` reemplaza el formulario del colaborador por el del líder cuando el colaborador ya no conserva sus tareas asignadas.', 'Riesgo de perder aportes no enviados tras S3 prolongado o S4. Recuperación manual: guardar como borrador en el propio dispositivo antes de reincorporarse (genera un registro parcial separado).', 'S3-04, S4-02'],
  ['H3', 'No se guarda la precisión estimada del GPS ni el método de captura (GPS o ajuste en el mapa).', 'La exactitud solo puede compararse contra una referencia externa; el método debe anotarlo el observador.', 'S1-01, S2-03'],
  ['H4', 'No hay bitácora persistente de operaciones colaborativas; la autoría de las observaciones se pierde al volcarlas al comentario; `idUsuarioHabilito` = `"local-user"`.', 'La trazabilidad de los aportes por rol no puede demostrarse con datos del sistema (ver §10.4).', 'S2-03, S2-07'],
  ['H5', 'No existe exportación masiva por dispositivo; "Exportar JSON" solo aparece en registros con error.', 'El estado de cada nodo se documenta con capturas o con un método adicional (D08).', 'Todos'],
  ['H6', 'El `eventId` del modo prueba no se estampa en los árboles locales (`isPublicMode` nunca es verdadero).', 'No se puede contar con el modo prueba para separar los datos del piloto sin confirmar su comportamiento.', 'Preparación (D07)'],
  ['H7', 'El backend ArbolEc-api no estaba disponible para inspección.', 'La deduplicación por `clientRequestId` y el formato de los datos en el servidor quedan pendientes de verificación.', 'S5-05, S6-02'],
  ['H8', 'Los borradores (`pending_draft`) no se envían al servidor.', 'En el servidor solo aparecen registros finales; los borradores se evalúan en el dispositivo.', 'S6-03'],
  ['H9', 'La detección de duplicados solo compara la coordenada exacta.', 'Dos registros del mismo árbol con coordenadas distintas no se bloquean; la duplicidad se mide con la identidad lógica del protocolo (§10.5).', 'S5-05, S6-05'],
  ['H10', 'Los registros de depuración del colaborativo solo se emiten en builds de desarrollo.', 'Una APK `preview` no deja registros de la sesión; la evidencia depende de capturas y bitácoras del protocolo.', 'Todos'],
  ['H11', 'Las fechas del registro y las versiones de las observaciones usan el reloj de cada dispositivo.', 'Un reloj desajustado altera el orden y el desempate de observaciones; se registra el desfase de cada dispositivo.', 'S5-03'],
  ['H12', '`photoUris` es el único campo compartido por los tres roles: con conexión gana el último envío; al reconectar las listas se unen.', 'Posible pérdida de una foto en ediciones simultáneas o reaparición de una foto borrada sin red.', 'S5-02'],
  ['H13', 'El perfil `preview` de EAS apunta al servidor de producción (`https://arbolec.unl.edu.ec/app2`).', 'Sin un entorno de ensayo, los datos del piloto entrarían al inventario institucional.', 'Preparación (D07)'],
  ['H14', 'La copia inspeccionada tiene cambios sin commit (19-oct-2026).', 'La APK de campo debe generarse desde un commit identificado; este plan no certifica ninguna APK.', 'PRE-01 (D10)'],
];

const s3 = [
  H1('3. Alcance y arquitectura verificada'),
  H2('3.1 Alcance'),
  P('**Dentro del alcance:** el inventario colaborativo de árboles en la pantalla "Registrar Árbol" de la aplicación móvil, en sus dos modos ("Un árbol a la vez" y "En cadena (cola)"), con dos y tres móviles; la persistencia local de los registros; la sincronización diferida de esos registros con ArbolEC; y la calidad de los datos resultantes.'),
  P('**Fuera del alcance:** el reporte ciudadano (se menciona solo para delimitar), la aplicación web, el funcionamiento interno del backend, la edición de árboles existentes y las correcciones ("Por Corregir"), salvo cuando afecten a los datos del piloto.'),
  H2('3.2 Tres niveles que se evalúan por separado'),
  TABLE(['Nivel', 'Qué es', 'Implementación verificada', 'Dónde se observa'], [
    ['1. Persistencia en cada dispositivo', 'Lo que se guarda en el SQLite de un teléfono y sobrevive a cierres y reinicios.', 'Registros en `tb_arbol_local` y tablas asociadas; estados `pending_full`, `pending_draft`, `pending_update`, `pending_photos`, `synced` {V}', '"Mis Registros" (Sincronizados, Pendientes, Borradores, Deshabilitados).'],
    ['2. Colaboración en la red local', 'Intercambio entre móviles a través del hotspot del líder, sin Internet.', 'Topología en estrella sobre TCP; el formulario compartido vive en memoria y solo el líder guarda en SQLite {V}', 'Pantallas de cada nodo (Revisión de Datos, cola, bitácora); estado "Conectado al grupo" o "Reconectando…".'],
    ['3. Sincronización con el servidor', 'Envío posterior de los registros guardados a ArbolEC cuando hay Internet.', '`SyncManager` con `clientRequestId`, reintentos y clasificación de errores {V}', '"Mis Registros" (Sincronizados) y ArbolEC.'],
  ], [18, 26, 32, 24]),
  NOTE('“Sin Internet” no significa “sin red local”: la colaboración necesita la LAN del hotspot aunque no exista conectividad externa (WAN). Las configuraciones de dos y tres móviles cuentan el total de dispositivos, incluido el coordinador.', 'info'),
  H2('3.3 Matriz de contexto, implementación, evidencia y pendientes'),
  TABLE(['Tema', 'Contexto documental {C}', 'Implementación encontrada', 'Evidencia disponible', 'Pendiente de confirmar'], MATRIX, [11, 15, 38, 18, 18], { size: 16, firstColFill: true, firstColBold: true, cantSplit: false }),
  H2('3.4 Roles y campos implementados'),
  P('Distribución de pasos y campos por rol según `ROLE_STEP_MAP` y `ROLE_FIELDS` {V}:'),
  TABLE(['Rol', 'Responsable', 'Pasos', 'Campos que puede escribir'], ROLE_ROWS, [14, 18, 20, 48], { size: 16, firstColFill: true, firstColBold: true, cantSplit: false }),
  H2('3.5 Campos obligatorios reales'),
  P('Fuente única `REQUIRED_FIELDS` (`RegisterTree/data/requiredFields.ts`), compartida por el registro normal, la revisión del modo cola y el guardado en lote {V}. Son 40 comprobaciones agrupadas por paso:'),
  TABLE(['Paso', 'Campos (etiqueta en pantalla)', 'Regla de validez'], REQUIRED, [8, 62, 30], { size: 17 }),
  H2('3.6 Mecanismos de colaboración y sincronización verificados'),
  ...UL([
    '**Unión:** "Crear grupo" muestra un QR `{ ip, port, leader }`; "Unirme a un grupo" lo valida (IPv4 y puerto 1–65535) {V}.',
    '**Identidad:** `deviceId` persistente por teléfono; el líder reconoce una reconexión por `deviceId` (o por nombre en la versión anterior) y asigna nombres únicos ("Ana (2)") {V}.',
    '**Envío:** cada nodo envía solo su sección, agrupando cambios durante 400 ms; antes de completar, cambiar de árbol, salir o guardar se envía lo pendiente; el líder reenvía a los demás {V}.',
    '**Orden:** los mensajes recibidos se procesan en serie; el líder espera los mensajes en curso antes de registrar {V}.',
    '**Conexión:** latido cada 10 s; un par sin señales por 25 s se da por caído salvo que la app haya estado suspendida (más de 15 s); reconexión del cliente con espera de 1 a 8 s, hasta 50 intentos; gracia de 90 s antes de cerrar la sesión del cliente {V}.',
    '**Rondas:** cada árbol del modo "Un árbol a la vez" tiene una ronda (`roundId`); los envíos de otra ronda se descartan {V}.',
    '**Cola:** "Enviar a la cola", "Completar mi sección", "Guardar lote"; un árbol se guarda completo si sus tres secciones están terminadas y no le faltan obligatorios; si no, como borrador {V}.',
    '**Reconexión en la cola:** el cliente reenvía lo hecho sin red y elimina los árboles que el líder guardó mientras tanto (`removedQueueIds`) {V}.',
    '**Límites de tamaño:** búfer máximo de 64 M caracteres por conexión; al unirse, el líder envía como datos solo las fotos que el cliente no tiene, con un tope de 24 M caracteres {V}.',
    '**Servidor:** envío automático con NetInfo, al volver a primer plano y por tarea en segundo plano; `clientRequestId` estable; máximo 5 reintentos automáticos {V}.',
  ]),
  H2('3.7 Hallazgos de la inspección relevantes para el plan'),
  P('Comportamientos verificados en el código que condicionan la ejecución y la interpretación. Su efecto en campo se comprobará en los casos indicados; no se modificó la aplicación {V}.'),
  TABLE(['ID', 'Hallazgo', 'Implicación para el plan', 'Casos'], FINDINGS, [6, 40, 40, 14], { size: 16, cantSplit: false }),
  H2('3.8 Versión inspeccionada'),
  TABLE(['Elemento', 'Valor {V}'], [
    ['Repositorio y rama', 'ArbolEc-Movil, `epic/app-migration`'],
    ['Último commit', '`1182e6cf65a135f58192d11a9b6bff32d6bf8a30` (2026-10-18)'],
    ['Estado de la copia', 'Con cambios sin commit (interfaz del mapa del dashboard, lista de árboles, `CollabProvider.tsx`, `collabSession.ts`)'],
    ['Aplicación', '"Árbol Ec", paquete Android `ec.arbolec.app`, versión 1.0.0; `runtimeVersion` por fingerprint; `versionCode` gestionado por EAS (remoto)'],
    ['Build de ensayo disponible', 'Perfil `preview`: APK `arm64-v8a`, canal `preview`, `BASE_URL` de producción'],
    ['Protocolo colaborativo', 'Versión 2 (`COLLAB_PROTOCOL_VERSION`)'],
  ], [28, 72], { firstColFill: true, firstColBold: true }),
];

// ---------------------------------------------------------------------------- 4. Relación con OE2
const s4 = [
  H1('4. Relación del plan con OE2 y con las actividades A04, A07 y A14'),
  P('Las actividades y fechas provienen del registro del autor en Notion {C}. Son planificación: no constan como ejecutadas y este documento no las marca como completadas.'),
  TABLE(['Actividad', 'Entregable / criterio registrado {C}', 'Fechas previstas', 'Estado registrado', 'Cómo la atiende este plan'], [
    ['A04 — Precisar muestra, referencia e instrumentos', 'Borrador de protocolo y matrices listo para acordar. Justificar árboles, sesiones y repeticiones; definir referencia geográfica, campos obligatorios, identidad, faltantes y cinco reglas de cálculo.', '16–18 oct 2026', 'Pendiente', '§3.5 (obligatorios), §6–§8 (diseño, muestra), §10 (cinco reglas, faltantes, identidad), §10.3 (referencia), anexos.'],
    ['A07 — Acordar protocolo y logística del piloto', 'Protocolo acordado y disponibilidad de sitios, brigada y equipos.', '19–22 oct 2026', 'Pendiente', '§5 (decisiones), §9 (entorno), §13 (procedimiento), Anexos A–D.'],
    ['A14 — Recolectar colaboración con dos y tres móviles (escenario S2)', 'Sesiones colaborativas con estados por nodo. Registrar roles, conectividad LAN sin WAN, contribuciones y comparación de registros consolidados.', '29–31 oct 2026', 'Pendiente', '§11 (S2), casos S2-01 a S2-08, Anexos I y N, §16.'],
  ], [16, 30, 12, 10, 32], { size: 16, cantSplit: false }),
  SPACER(),
  P('La cadena completa (OE2 › escenario › caso › indicador › evidencia) está en la Matriz de trazabilidad (Anexo M).'),
];

// ---------------------------------------------------------------------------- 5. Decisiones pendientes
const DECISIONS = [
  ['D01', 'Participantes expertos confirmados: cantidad, especialidad y disponibilidad', 'Define las configuraciones posibles y la asignación de roles.', 'Autor y director', '§7, Anexo A', 'Sí'],
  ['D02', 'Sitios del piloto y permisos de acceso', 'Selección de árboles, seguridad y logística.', 'Autor, director y responsable del sitio', '§8, Anexo E', 'Sí'],
  ['D03', 'Fechas confirmadas de capacitación y sesiones', 'Logística; las fechas actuales son planificación.', 'Autor y participantes', '§17', 'Sí'],
  ['D04', 'Tamaño de muestra definitivo (árboles, sesiones, repeticiones)', 'Denominadores suficientes y comparables por condición.', 'Director', '§8', 'Sí'],
  ['D05', 'Referencia geográfica: equipo GNSS, precisión, método y operador', 'Sin referencia independiente no se puede calcular la exactitud.', 'Director o especialista en geomática', '§10.3, Anexo E', 'Sí, para exactitud'],
  ['D06', 'Umbrales y tolerancias de aceptación', 'Deben fijarse antes de conocer los resultados.', 'Director con los expertos', '§10', 'Sí'],
  ['D07', 'Entorno de servidor de ensayo (tenant o evento de prueba, servidor de staging) y aislamiento de los datos del piloto', 'El perfil `preview` apunta a producción (H13) y el `eventId` no se estampa (H6).', 'Autor y administrador de ArbolEC', '§9, S5-05, S6', 'Sí'],
  ['D08', 'Método para obtener el estado de cada nodo (capturas y grabación de pantalla, build depurable para extraer el SQLite, o exportación de diagnóstico nueva)', 'Consistencia por nodo y trazabilidad dependen de ello (H5).', 'Autor y director', '§15', 'Sí'],
  ['D09', 'Instrumentación de trazabilidad: medir con la versión actual (limitación declarada) o agregar una bitácora en la app antes del piloto (nueva versión)', 'El sistema no registra sesión, actor ni cambios por campo (H4).', 'Autor y director', '§10.4', 'Sí, para la trazabilidad del sistema'],
  ['D10', 'APK candidata: commit, build EAS, perfil y política de OTA durante el piloto', 'Versión identificable por bloque; el canal `preview` recibe actualizaciones OTA.', 'Autor', '§9, PRE-01', 'Sí'],
  ['D11', 'Condición base de comparación: C1 con la misma app (propuesta) y, opcionalmente, registro manual en papel', 'Define el alcance de las conclusiones sobre “influencia”.', 'Director', '§6', 'Solo si se busca comparación con el método manual'],
  ['D12', 'Revisión institucional del consentimiento informado y del tratamiento de datos', 'Requisito ético y legal antes de convocar.', 'Director e instancia institucional', 'Anexo B', 'Sí'],
  ['D13', 'Dispositivos: modelo, versión de Android, cantidad y quién los aporta', 'Entorno controlado y homogéneo.', 'Autor', '§9', 'Sí'],
  ['D14', 'Persona que actuará como observador', 'Registrar sin inducir resultados.', 'Autor', '§7', 'Sí'],
  ['D15', 'Tratamiento de H1 y H2: corregir antes del piloto (nueva versión) o evaluar la versión tal cual', 'Afecta la interpretación de S3 y S4.', 'Autor y director', '§11', 'No (condiciona la interpretación)'],
  ['D16', 'Modos a evaluar: "Un árbol a la vez", "En cadena (cola)" o ambos', 'Carga de casos y de sesiones.', 'Director', '§11', 'No'],
  ['D17', 'Validación por los expertos de la pertinencia de los campos obligatorios', 'Interpretación de la completitud.', 'Expertos', '§10.1, Anexo H', 'No'],
];
const s5 = [
  H1('5. Decisiones pendientes antes de ejecutar'),
  P('Esta versión 0.1 es utilizable para preparar el piloto, pero la recolección formal no debe empezar mientras haya decisiones bloqueantes abiertas {PC}.'),
  TABLE(['ID', 'Dato o decisión', 'Por qué es necesario', 'Quién confirma', 'Parte afectada', '¿Bloquea la recolección formal?'], DECISIONS, [5, 27, 25, 14, 12, 17], { size: 16, cantSplit: false }),
];

// ---------------------------------------------------------------------------- 6. Diseño
const s6 = [
  H1('6. Diseño de evaluación y condición de comparación'),
  H2('6.1 Tipo de evaluación'),
  P('Evaluación empírica del producto en condiciones de campo controladas (piloto), con enfoque cuantitativo descriptivo y comparación interna entre configuraciones de la misma aplicación {P}. Se registran observaciones por árbol, registro, campo y operación, y se calculan los cinco indicadores de OE2 por configuración y por escenario.'),
  H2('6.2 Condiciones y condición base'),
  TABLE(['Condición', 'Descripción', 'Uso'], [
    ['C1 — base', 'Un experto registra el árbol completo en un solo dispositivo, sin colaboración y sin WAN (escenario S1).', 'Línea base comparable: misma app, mismos campos y tareas.'],
    ['C2', 'Dos móviles (líder + 1 colaborador) en la LAN del hotspot, sin WAN.', 'Arquitectura distribuida mínima.'],
    ['C3', 'Tres móviles (líder + 2 colaboradores) en la LAN, sin WAN.', 'Configuración completa de roles.'],
    ['Interrupciones', 'Desconexiones de clientes (S3), caída del coordinador (S4), concurrencia y reintentos (S5), recuperación de WAN (S6).', 'Comportamiento bajo fallos.'],
  ], [16, 54, 30], { firstColFill: true, firstColBold: true }),
  NOTE('**Alcance de la comparación.** C1 también es offline-first: la comparación C1 frente a C2 y C3 aísla el efecto de **distribuir** la captura en una estrella, no el de ser offline-first. Para afirmar algo frente al método manual haría falta una condición comparable con registro en papel (D11). Sin ella, las conclusiones se limitan a describir el comportamiento observado de la arquitectura y las diferencias entre configuraciones, sin atribuir causalidad ni superioridad frente al método manual {P}.'),
  H2('6.3 Control de diferencias entre condiciones'),
  ...UL([
    '**Árboles:** bloques de árboles distintos pero comparables para cada condición, estratificados por clase diamétrica, altura, accesibilidad y complejidad fitosanitaria; asignación de bloques a condiciones por sorteo documentado {P}.',
    '**Mismo árbol en varias condiciones:** se evita en el servidor institucional (crearía varios árboles para un mismo individuo). Si se quisiera repetir un árbol para comparar la misma unidad, solo en un entorno de ensayo y tratando cada registro como réplica de otra sesión (§10.5) {P}.',
    '**Participantes y roles:** los mismos expertos mantienen su especialidad en todas las condiciones; en C1 cada experto registra árboles completos {P}.',
    '**Orden y aprendizaje:** capacitación previa con árboles de práctica excluidos del análisis; orden de condiciones contrabalanceado entre sesiones (p. ej. C1›C2›C3 y C3›C2›C1) y registrado {P}.',
    '**Entorno:** misma APK, mismos dispositivos por rol, registro de clima, cobertura del cielo y hora (afectan al GNSS) {P}.',
    '**Ayudas:** toda ayuda del investigador o del observador se registra y se analiza (Anexo I, columna de desviaciones) {P}.',
  ]),
  H2('6.4 Unidades de análisis'),
  TABLE(['Unidad', 'Definición', 'Identificador'], [
    ['Árbol', 'Individuo físico seleccionado para el piloto, con referencia geográfica.', 'R## (p. ej. R07)'],
    ['Registro', 'Fila final o borrador en el SQLite del líder, o árbol en el servidor, que representa un árbol.', '`id_a` / `codigo` / `remoteTreeId`'],
    ['Campo', 'Cada uno de los 40 obligatorios (§3.5) más comentario y número de fotos.', '`keyPath`'],
    ['Operación', 'Acción con efecto en los datos: aporte de una sección, registro o guardado del lote, envío al servidor, edición u observación.', 'OP-### (Anexo N)'],
    ['Sesión', 'Bloque de trabajo con una configuración, una APK y un sitio.', 'SES-## (p. ej. SES-03)'],
    ['Participante', 'Experto identificado con código seudónimo.', 'P## (p. ej. P02)'],
  ], [14, 62, 24], { firstColFill: true, firstColBold: true }),
  NOTE('Participantes, árboles y operaciones son cantidades distintas. Las observaciones repetidas de una misma sesión o de un mismo participante no son muestras independientes: se reportan agrupadas por sesión y participante y no se usan para inferencias estadísticas como si lo fueran {P}.'),
  H2('6.5 Variables'),
  TABLE(['Tipo', 'Variables'], [
    ['Independientes (condición)', 'Configuración (C1, C2, C3); modo ("Un árbol a la vez" / "En cadena (cola)"); interrupción aplicada (ninguna, S3, S4, S5, S6).'],
    ['Dependientes', 'Completitud, consistencia, exactitud geográfica, trazabilidad, duplicidad; métricas complementarias (§10.7).'],
    ['De control', 'Árbol (estrato), participante y rol, orden de la condición, dispositivo, APK, clima y hora.'],
  ], [24, 76], { firstColFill: true, firstColBold: true }),
];

// ---------------------------------------------------------------------------- 7. Participantes
const s7 = [
  H1('7. Participantes, selección y responsabilidades'),
  H2('7.1 Criterios de inclusión y exclusión de expertos'),
  P('Inclusión {P}:'),
  ...UL([
    'Formación en ingeniería forestal, ambiental, agronómica o afín, o técnico de arbolado urbano.',
    'Experiencia demostrable en inventario o diagnóstico de árboles (umbral propuesto: haber participado al menos en un inventario de campo; pendiente de acuerdo {PC}).',
    'Dominio de la especialidad que se le asigne (geográfica, dasométrica o fitosanitaria).',
    'Uso básico de un teléfono Android.',
    'Disponibilidad para la capacitación y las sesiones, y consentimiento informado firmado.',
  ]),
  P('Exclusión {P}: haber participado en el desarrollo de la aplicación (el autor no actúa como experto participante); no poder completar la capacitación.'),
  H2('7.2 Responsabilidades'),
  TABLE(['Rol', 'Responsabilidades', 'No debe'], [
    ['Investigador (autor)', 'Prepara APK, dispositivos, red y referencias; conduce la sesión; aplica las interrupciones técnicas; recoge y respalda evidencias; registra incidencias.', 'Ayudar a completar campos ni corregir datos de los expertos sin registrarlo.'],
    ['Observador', 'Registra horas, operaciones, ayudas, desviaciones y resultados (Anexos I y N); captura evidencias según la guía (Anexo G).', 'Dar indicaciones sobre los valores forestales ni intervenir en la tarea.'],
    ['Experto Georreferencial', 'Lidera el grupo en D-A; captura ubicación, información general y fotos; registra el árbol o guarda el lote.', '—'],
    ['Experto Dasométrico', 'Mide y registra Mediciones Avanzadas.', '—'],
    ['Experto Fitosanitario', 'Registra Estado Fitosanitario y Riesgos del Árbol.', '—'],
    ['Responsable de referencia', 'Toma y documenta las coordenadas de referencia de cada árbol con el equipo acordado (D05).', 'Compartir las coordenadas de referencia con los expertos antes de la captura.'],
    ['Director', 'Revisa y aprueba el protocolo, las tolerancias y la decisión de reensayo.', '—'],
  ], [22, 52, 26], { firstColFill: true, firstColBold: true, cantSplit: false }),
  H2('7.3 Distribución de tareas por configuración'),
  TABLE(['Configuración', 'D-A (líder)', 'D-B', 'D-C'], [
    ['C1', 'Un experto: las cinco secciones', '—', '—'],
    ['C2 (propuesta principal)', 'Georreferencial', 'Dasométrico + Fitosanitario', '—'],
    ['C2 (alternativa a acordar {PC})', 'Georreferencial + Dasométrico', 'Fitosanitario', '—'],
    ['C3', 'Georreferencial', 'Dasométrico', 'Fitosanitario'],
  ], [28, 24, 24, 24], { firstColFill: true, firstColBold: true }),
  P('El coordinador (líder) siempre tiene el rol Georreferencial en la versión inspeccionada {V}; puede asumir también el dasométrico o el fitosanitario.'),
  H2('7.4 Cantidad de participantes'),
  P('Propuesta {P}: un núcleo de 3 expertos (uno por especialidad) más 1 suplente, que permite C1, C2 y C3. Con 6 expertos se podrían formar dos brigadas para repetir las condiciones con personas distintas. El número definitivo depende de D01 {PC}. No hay participantes confirmados.'),
  H2('7.5 Capacitación y ensayo previo'),
  ...OL([
    'Capacitación de 30 a 45 minutos: objetivo de la sesión, uso de la app por rol y forma de registrar dudas. Se usan árboles de práctica (P-T1, P-T2) que no forman parte del dataset.',
    'Ensayo previo de los instrumentos con 1 o 2 árboles de práctica: probar fichas, convención de nombres, capturas y tiempos.',
    'Registrar los ajustes al protocolo derivados del ensayo previo (control de versiones) antes de la recolección formal.',
  ]),
  H2('7.6 Abandonos, sesiones incompletas y casos bloqueados'),
  ...UL([
    'Si un participante abandona, la sesión se marca "incompleta"; lo registrado hasta ese momento se conserva con su estado y no se reemplaza a nadie a mitad de sesión.',
    'Los árboles esperados que no se completaron se cuentan como "esperados no llegados" (§10.1): no se excluyen sin dejar constancia.',
    'Un caso que no puede ejecutarse por una limitación real se marca "Bloqueado", indicando la causa y la incidencia.',
  ]),
  H2('7.7 Ética, consentimiento y seudonimización'),
  ...UL([
    'Participación voluntaria con derecho a retirarse en cualquier momento, con un modelo de información y consentimiento (Anexo B) pendiente de revisión institucional (D12) {PC}.',
    'Identificación por códigos (P##); la tabla que relaciona código y persona se guarda aparte, con acceso restringido.',
    'Fotografías: árboles y etiquetas, evitando personas, placas vehiculares o fachadas identificables. Las capturas de pantalla no deben mostrar datos personales.',
    'Tratamiento de datos personales conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador, sujeto a la revisión institucional.',
  ]),
];

// ---------------------------------------------------------------------------- 8. Muestra
const s8 = [
  H1('8. Muestra de árboles, sesiones y repeticiones'),
  H2('8.1 Propuesta de muestra'),
  P('Propuesta inicial, pendiente de D04 {P} {PC}:'),
  TABLE(['Conjunto', 'Árboles', 'Uso'], [
    ['Práctica', '2 (P-T1, P-T2)', 'Capacitación y ensayo previo; excluidos del análisis.'],
    ['Bloque C1', '6', 'Línea base individual (S1).'],
    ['Bloque C2', '6', 'Colaboración con dos móviles (S2).'],
    ['Bloque C3', '6', 'Colaboración con tres móviles (S2).'],
    ['Interrupciones', '6 (3 en C2 y 3 en C3)', 'S3, S4 y S5 aplicados sobre árboles concretos.'],
    ['Total', '26 árboles físicos', '24 en el análisis.'],
  ], [24, 26, 50], { firstColFill: true, firstColBold: true }),
  P('**Justificación:** con 6 registros por configuración, cada proporción se reporta con su numerador y denominador explícitos, sin pretender representatividad estadística. Con 40 obligatorios y 5 fotos por árbol, la carga de una sesión de unas 3 horas parece manejable, pero la duración real se medirá en el ensayo previo (la app registra `duracionRegistroSeg` en el registro del líder) y la muestra se ajustará con ese dato {P}.'),
  H2('8.2 Selección e identificación de árboles'),
  ...UL([
    'Inclusión {P}: árbol accesible y seguro, de especie identificable, sin un registro vivo de ArbolEC en la misma coordenada exacta (lo bloquearía la app, H9) y con permiso del responsable del sitio.',
    'Exclusión {P}: árboles con riesgo para los participantes o en propiedad privada sin autorización.',
    'Estratificación {P}: clase diamétrica (pequeño, mediano, grande), altura, accesibilidad y complejidad fitosanitaria; cada bloque con una distribución similar.',
    'Identificación {P}: etiqueta temporal no invasiva con el código R## (cinta o tarjeta, retirada al terminar), una foto de referencia y la coordenada de referencia (Anexo E).',
  ]),
  H2('8.3 Sesiones y repeticiones'),
  TABLE(['Sesión', 'Contenido propuesto', 'Casos'], [
    ['SES-01', 'Capacitación, ensayo previo de instrumentos y prueba de red y referencias.', 'PRE-01; ensayo'],
    ['SES-02', 'C1: registro individual y persistencia.', 'S1-01 a S1-04, S5-06'],
    ['SES-03', 'C2: colaboración e interrupciones.', 'S2-01 a S2-04, S2-06, S2-08, S3-01, S3-03 a S3-05, S4-01, S4-02, S4-04, S5-02'],
    ['SES-04', 'C3: colaboración, modo cola, concurrencia e interrupciones.', 'S2-01 a S2-03, S2-05 a S2-08, S3-01 a S3-05, S4-01 a S4-04, S5-01 a S5-04, S5-06'],
    ['SES-05', 'Recuperación de WAN, sincronización y cierre.', 'S5-05, S6-01 a S6-05'],
  ], [12, 48, 40], { firstColFill: true, firstColBold: true }),
  P('**Repeticiones {P}:** cada caso de interrupción (S3, S4, S5) se ejecuta al menos 2 veces por configuración en árboles distintos y cada ejecución se reporta por separado (identificador de ejecución, §15.1). Las repeticiones de una misma sesión no se tratan como muestras independientes.'),
  H2('8.4 Registros esperados'),
  P('Antes de cada sesión se completa la lista de árboles esperados (Fichas de árbol). Esa lista es el denominador de las pérdidas: un árbol esperado sin registro final se reporta como “esperado no llegado” y no desaparece del análisis.'),
];

// ---------------------------------------------------------------------------- 9. Entorno
const s9 = [
  H1('9. Entorno, dispositivos, APK y red'),
  H2('9.1 Dispositivos'),
  ...UL([
    'Tres teléfonos Android compatibles con la APK `arm64-v8a` (D-A, D-B, D-C) y uno de reserva (D-R); modelos y versión de Android por confirmar (D13) {PC}.',
    'Batería ≥ 80 % al inicio y baterías externas; almacenamiento libre de al menos 2 GB (propuesta {P}); GPS, cámara y permisos de ubicación y cámara concedidos.',
    'Hora automática activada; desfase contra la hora de referencia registrado al inicio (Ficha de sesión).',
    'Datos de pruebas anteriores eliminados o respaldados; sin borradores ajenos al bloque.',
  ]),
  H2('9.2 APK candidata e identificación'),
  ...UL([
    'Generada desde un commit identificado y con `git status` limpio; build EAS con el perfil acordado (D10). La versión inspeccionada genera APK `preview` contra producción (H13) {V}.',
    'Registrar en la Ficha de sesión: versión (`app.json`), `runtimeVersion` (fingerprint), hash del commit, identificador del build EAS y fecha.',
    '**OTA:** el canal `preview` puede recibir actualizaciones OTA {V}. Durante un bloque de ensayo no se publica ninguna OTA en ese canal; si fuera necesario, se registra como cambio de versión (§13.6) {P}.',
    'La misma APK en todos los dispositivos de un bloque.',
  ]),
  H2('9.3 Red'),
  TABLE(['Situación', 'Configuración', 'Verificación'], [
    ['LAN sin WAN (S1–S5)', 'Hotspot Wi‑Fi del teléfono líder (D-A) con datos móviles apagados; D-B y D-C conectados al hotspot con sus datos móviles apagados. C1: sin red.', 'Abrir un sitio web en cada teléfono y capturar el fallo; el líder ve a los clientes "Conectado".'],
    ['Interrupción LAN (S3)', 'Apagar el Wi‑Fi del cliente o alejarlo del hotspot durante el tiempo indicado.', 'Hora de apagado y de reconexión en la Bitácora.'],
    ['Recuperación de WAN (S6)', 'Activar datos móviles o Wi‑Fi con Internet en el dispositivo que tiene los registros (líder).', 'Hora de activación; capturas de "Mis Registros".'],
  ], [20, 46, 34], { firstColFill: true, firstColBold: true }),
  H2('9.4 Datos y servidor de ensayo'),
  ...UL([
    'Antes de salir a campo y con WAN: Configuración › "Preparar tenant para campo" hasta completar (catálogos, árboles y mapa offline) {V}.',
    'Entorno del servidor: tenant o evento de prueba, o servidor de staging, acordado con el administrador de ArbolEC (D07) {PC}. El modo prueba no estampa `eventId` en los árboles locales (H6).',
    'Respaldo de los registros previos antes de los casos que pueden alterar datos (S4, S5).',
  ]),
];

// ---------------------------------------------------------------------------- 10. Indicadores
const INDICATOR = (title, rows) => KV(title, rows, { labelWeight: 22 });
const s10 = [
  H1('10. Indicadores y criterios de aceptación'),
  P('Las definiciones operativas siguen las previstas en el protocolo del autor {C} y se precisan aquí con los campos y estados reales de la aplicación {V}. ISO/IEC 25012 se usa como referencia conceptual: las fórmulas son operativas de este estudio, no se atribuyen literalmente a la norma y no se declara conformidad normativa.'),
  H2('10.1 Completitud'),
  INDICATOR('Completitud = 100 × registros completos / registros evaluados', [
    ['Unidad', 'Porcentaje (%) con numerador y denominador.'],
    ['Registro completo', 'Registro final (`syncStatus` ≠ `pending_draft`) en el que ninguna de las 40 comprobaciones de `REQUIRED_FIELDS` falla y `hasInvalidHeights` es falso {V}.'],
    ['Registros evaluados', 'Todos los registros (finales y borradores) del dataset consolidado asociados a árboles esperados de la condición. Los borradores cuentan como no completos.'],
    ['Fuentes', 'Registro del líder (capturas o exportación según D08) y, tras S6, el servidor. Fichas de árbol (esperados).'],
    ['Exclusiones', 'Árboles de práctica; registros de casos anulados por error del protocolo (documentados). Nunca se excluyen registros por estar incompletos.'],
    ['Reporte separado', 'Árboles esperados que nunca llegaron al dataset final, y completitud sobre esperados = 100 × completos / esperados (complementaria). Completitud por campo como apoyo.'],
    ['Procedimiento', '1) Listar esperados. 2) Asociar registros (§10.5). 3) Evaluar cada registro contra §3.5. 4) Calcular por condición y escenario.'],
    ['Tolerancia', '≥ 95 % de registros completos por condición {P} {PC}.'],
  ]),
  SPACER(),
  H2('10.2 Consistencia'),
  INDICATOR('Consistencia = 100 × registros coincidentes / registros comparados', [
    ['Unidad', 'Porcentaje (%).'],
    ['Comparaciones', '**K1 — convergencia en la LAN:** estado de Revisión de Datos de cada nodo antes de "Registrar" frente al registro guardado por el líder. **K2 — persistencia:** el mismo registro antes y después de un cierre o reinicio. **K3 — local frente a servidor:** registro del líder frente al árbol en ArbolEC tras S6.'],
    ['Campos comparados', 'Los 40 obligatorios, el comentario (observaciones incluidas) y el número de fotos. En K1, solo los campos visibles en la captura.'],
    ['Normalización', 'Quitar espacios; coma decimal a punto; números como decimales redondeados a 2 cifras; coordenadas a 6 decimales; textos de catálogo comparados sin distinguir mayúsculas. Se conserva siempre el valor original {P} {PC}.'],
    ['Registro coincidente', 'Todos los campos comparados son iguales después de normalizar.'],
    ['Registros comparados', 'Pares en los que ambos lados existen.'],
    ['Reporte separado', 'Faltantes (no existe en el destino), pendientes (aún sin enviar) y no sincronizados (con error), además de una consistencia extendida en la que los faltantes cuentan como no coincidentes. Así los ausentes no desaparecen del análisis.'],
    ['Estado esperado', 'K1: en el momento de registrar. K3: cuando "Mis Registros" muestra "Sincronizados" (o tras 30 min con WAN estable {P}).'],
    ['Tolerancia', '100 % en K2 y K3; 100 % en K1 para los campos con valor final, con cero diferencias tolerables {P} {PC}.'],
  ]),
  SPACER(),
  H2('10.3 Exactitud geográfica'),
  INDICATOR('Exactitud geográfica = media de las distancias entre posición capturada y posición de referencia (m)', [
    ['Unidad', 'Metros. Se reportan n, media, mediana, desviación estándar, percentil 95, máximo y el error de cada registro.'],
    ['Posición capturada', '`lat` y `lng` del registro (grados decimales WGS84, tal como los entrega expo-location) {V}. Se anota el método: "Usar GPS" o ajuste en el mapa (la app no lo guarda, H3).'],
    ['Posición de referencia', 'Punto en la base del tronco medido con un equipo independiente de mayor precisión: receptor GNSS RTK o PPK (preferente) o GNSS de grado SIG con promediado de al menos 60 s; se documentan el equipo, el modo, la precisión declarada, las épocas, la hora y el operador (D05) {P} {PC}. No se usa la ubicación de otro teléfono como verdad sin justificar su precisión.'],
    ['Sistema de coordenadas', 'WGS84 geográfico (EPSG:4326). Si la referencia está en otro sistema (p. ej. UTM 17S o SIRGAS-Ecuador), se transforma con una herramienta documentada.'],
    ['Distancia', 'Geodésica sobre el elipsoide WGS84 (Karney, 2013; GeographicLib); haversine como verificación cruzada.'],
    ['Exclusiones', 'Registros sin coordenadas (se cuentan aparte) y árboles sin referencia válida.'],
    ['Limitación', 'Solo evalúa la posición. No demuestra la exactitud de la especie ni de las mediciones forestales, que requerirían sus propias referencias si se incorporan.'],
    ['Tolerancia', 'Media ≤ 5 m y percentil 95 ≤ 10 m (valores tentativos, a ajustar a la precisión de la referencia y al uso institucional) {P} {PC}.'],
  ]),
  SPACER(),
  H2('10.4 Trazabilidad'),
  INDICATOR('Trazabilidad = 100 × operaciones con cadena completa / operaciones auditadas', [
    ['Unidad', 'Porcentaje (%).'],
    ['Cadena mínima', '1) Árbol; 2) registro (`id_a` / `codigo`); 3) sesión; 4) dispositivo o actor seudónimo; 5) cambio o versión; 6) tiempo u orden; 7) destino (líder, servidor: `remoteTreeId`); 8) confirmación cuando corresponda (`syncStatus` = `synced` y `fechaSincronizacion`; en la LAN, aviso "Árbol registrado" o "Lote guardado").'],
    ['Lo que registra el sistema {V}', 'Sí: 2, 6 (fechas con el reloj del dispositivo), 7 y 8 para el envío al servidor. No: 1 (el sistema no conoce R##), 3 (sesión), 4 (actor o dispositivo por sección; `idUsuarioHabilito` = "local-user"; solo el texto del campo Colector), 5 (historial de cambios por campo) ni la autoría de las observaciones.'],
    ['Operaciones auditadas', 'Todas las de la Bitácora de operaciones (Anexo N) de las sesiones formales: aportes de sección, registros o lotes, envíos al servidor.'],
    ['Cálculo', 'Una cadena está completa solo si cada elemento se demuestra con evidencia del sistema. Se reportan dos niveles: **T-envío** (operaciones de registro y envío) y **T-aporte** (aportes por rol). Con la versión actual, T-aporte no puede alcanzar la cadena completa con evidencia del sistema; se reporta como limitación y no se rellena con la bitácora del observador. La bitácora del protocolo se reporta aparte como trazabilidad reconstruida.'],
    ['Tolerancia', 'T-envío: 100 % {P} {PC}. T-aporte: sin umbral hasta resolver D09 {PC}.'],
  ]),
  SPACER(),
  H2('10.5 Duplicidad'),
  INDICATOR('Duplicidad = 100 × copias excedentes / registros finales', [
    ['Unidad', 'Porcentaje (%).'],
    ['Identidad lógica', 'Un árbol de referencia R## dentro de una condición y sesión. Correspondencia registro › R## por el código anotado en la Ficha de árbol al registrar, la distancia a la referencia (umbral propuesto 10 m {P} {PC}) y la foto de la etiqueta.'],
    ['Copias excedentes', 'Para cada R##: máx(0, número de registros finales − 1), contando en el SQLite del líder y en el servidor por separado.'],
    ['Registros finales', 'Registros no borrador del dataset (por nivel: líder o servidor).'],
    ['No son duplicados', 'Las réplicas legítimas del mismo árbol en distintos nodos (formularios y copias de cola en memoria), las ediciones sucesivas de un mismo registro y los registros intencionales de otra condición o sesión (otra identidad).'],
    ['Apoyo', 'En el servidor, un único árbol por `clientRequestId` (S5-05).'],
    ['Tolerancia', '0 % (ninguna copia excedente) {P} {PC}.'],
  ]),
  SPACER(),
  H2('10.6 Reglas comunes'),
  ...UL([
    'Cada valor se reporta con su numerador, su denominador y la cantidad de datos válidos.',
    'Con denominador cero se registra “No evaluable”; los datos pendientes nunca se convierten en cero.',
    'Las tolerancias se fijan antes de la recolección formal (D06) y no se cambian después de conocer los resultados.',
    'Se conservan los originales; cualquier limpieza o normalización queda en el registro de transformaciones (§16).',
    'Los resultados se presentan por configuración y por escenario.',
  ]),
  H2('10.7 Métricas complementarias (no forman parte de los cinco indicadores)'),
  TABLE(['Métrica', 'Definición', 'Fuente'], [
    ['Pérdida', '100 × árboles esperados sin registro final / árboles esperados.', 'Fichas de árbol y dataset'],
    ['Recuperación', '100 × interrupciones tras las que no se perdió ningún dato / interrupciones aplicadas.', 'Anexos I y N'],
    ['Tiempo de convergencia', 'Segundos entre que un experto termina un dato y lo ve el líder (aproximado, con la hora del observador).', 'Anexo N'],
    ['Tiempo de registro', '`duracionRegistroSeg` del registro del líder (máximo 1200 s; lo superior se descarta en la app).', 'Registro local {V}'],
  ], [22, 56, 22], { firstColFill: true, firstColBold: true }),
  H2('10.8 Relación conceptual con ISO/IEC 25012'),
  P('Completitud, consistencia, exactitud y trazabilidad corresponden a características del modelo de calidad de datos de ISO/IEC 25012. La duplicidad no es una característica nominal del modelo: se trata como una medida operativa del estudio, relacionada conceptualmente con la consistencia. No se declara conformidad con la norma.'),
];

// ---------------------------------------------------------------------------- 11. Escenarios
const SCEN = [
  ['S1', 'Registro local sin Internet y cierre/reinicio', 'Línea base individual y persistencia en el dispositivo.', 'C1', 'Cierre forzado, reinicio del teléfono.', 'Registro completo, borrador, comprobación de obligatorios.', 'Completitud, consistencia (K2), exactitud, duplicidad', 'S1-01 a S1-04', 'Sin autoguardado del formulario en curso.'],
  ['S2', 'Colaboración con dos y tres móviles, LAN sin WAN', 'Calidad del registro consolidado con aportes por rol.', 'C2, C3', 'Ninguna (condición normal).', 'Registro completo por roles, fotos, observaciones, modo cola.', 'Los cinco', 'S2-01 a S2-08', 'Autoría por rol no registrada (H4).'],
  ['S3', 'Desconexión y reconexión de un cliente', 'Conservación de lo escrito sin red.', 'C2, C3', 'Apagar el Wi‑Fi del cliente, alejarlo, usar la cámara.', 'Continuar la sección sin red.', 'Consistencia, completitud, duplicidad', 'S3-01 a S3-05', 'Riesgo H2 tras más de 90 s.'],
  ['S4', 'Pérdida o reinicio del coordinador', 'Comportamiento y recuperación manual.', 'C2, C3', 'Bloqueo de pantalla, cierre forzado o reinicio del líder.', 'Continuar o volver a capturar.', 'Completitud, consistencia, duplicidad', 'S4-01 a S4-04', 'Sin failover; estado en memoria (H1).'],
  ['S5', 'Concurrencia, reintentos, mensajes repetidos y diferencias de reloj', 'Robustez ante conflictos.', 'C1, C2, C3', 'Reloj adelantado, corte de WAN durante el envío, doble pulsación.', 'Edición simultánea, fotos, observaciones.', 'Consistencia, duplicidad, trazabilidad', 'S5-01 a S5-06', 'Fotos con “gana el último envío” (H12).'],
  ['S6', 'Recuperación de WAN y sincronización diferida con ArbolEC', 'Preservación hasta el servidor central.', 'Todas', 'Activar la WAN.', '—', 'Completitud, consistencia (K3), duplicidad, trazabilidad', 'S6-01 a S6-05', 'Backend no verificado (H7).'],
];
const s11 = [
  H1('11. Estrategia y escenarios S1–S6'),
  P('Las tareas profesionales (registrar el árbol) las hacen los expertos; las interrupciones técnicas las controla el investigador. Los casos que pueden alterar datos (S4, S5) se ejecutan en el entorno de ensayo y con respaldo previo. Cuando la aplicación solo permite la recuperación manual, el caso documenta el comportamiento y sus límites: no se exige una recuperación automática que no existe.'),
  TABLE(['Esc.', 'Nombre', 'Objetivo', 'Config.', 'Interrupción (investigador)', 'Tareas (expertos)', 'Indicadores', 'Casos', 'Límites conocidos'], SCEN, [5, 13, 13, 7, 14, 13, 13, 9, 13], { size: 15, firstColFill: true, firstColBold: true, cantSplit: false }),
];

// ---------------------------------------------------------------------------- 12. Casos
const STATES = [
  ['Pendiente', 'Aún no ejecutado. Estado inicial de todos los casos.'],
  ['En ejecución', 'Iniciado en una sesión y sin cierre de evidencias.'],
  ['Aprobado', 'El resultado observado cumple el criterio de aceptación y la evidencia está completa.'],
  ['Fallido', 'El resultado no cumple el criterio. Requiere una incidencia vinculada.'],
  ['Bloqueado', 'No pudo ejecutarse por una causa ajena al caso (dispositivo, red, defecto bloqueante, falta de referencia). Se indica la causa.'],
  ['No aplica', 'No corresponde en esta versión o configuración, o no se presentó la condición (p. ej. S6-04 sin error real). Se justifica.'],
];
const caseCard = (c) => KV(`${c.id} · ${c.titulo}`, [
  ['Escenario y objetivo', `${c.escenario} · OE2 — configuración ${c.config} · modo ${c.modo}`],
  ['Requisito / componente real', c.componente],
  ['Indicador vinculado', c.indicadores.join('; ')],
  ['Finalidad', c.finalidad],
  ['Participantes y responsabilidades', c.participantes],
  ['Equipos, versión y red', c.equipos],
  ['Precondiciones y datos de entrada', c.precondiciones],
  ['Pasos', c.pasos.map((s, i) => `${i + 1}. ${s}`)],
  ['Resultado esperado', c.esperado],
  ['Criterio de aceptación', c.aceptacion],
  ['Evidencia requerida y forma de obtenerla', c.evidencia],
  ['Resultado observado', '', 700],
  ['Estado', 'Pendiente'],
  ['Incidencia vinculada', '', 360],
  ['Repetición y versión de reensayo', 'Ejecución: ________   Rep.: ___   APK/commit: ________', 360],
], { labelWeight: 24 });

const s12 = [
  H1('12. Casos de prueba detallados'),
  H2('12.1 Convenciones'),
  ...UL([
    'En los pasos: **[E]** tarea profesional del experto · **[I]** control técnico del investigador · **[O]** registro del observador.',
    'Dispositivos: D-A (líder), D-B, D-C; árboles R##; participantes P##.',
    'El resultado esperado indica cuándo se basa en el comportamiento verificado en el código {V}; lo observado en campo puede diferir y es lo que se registra.',
  ]),
  TABLE(['Estado', 'Cuándo se usa'], STATES, [18, 82], { firstColFill: true, firstColBold: true }),
  H2('12.2 Matriz resumen'),
  TABLE(['ID', 'Esc.', 'Título', 'Config.', 'Indicadores', 'Estado'], CASES.map((c) => [c.id, c.escenario, c.titulo, c.config, c.indicadores.join('; '), 'Pendiente']), [9, 7, 35, 10, 29, 10], { size: 16 }),
  H2('12.3 Fichas de los casos'),
  ...CASES.flatMap((c) => [caseCard(c), SPACER()]),
];

// ---------------------------------------------------------------------------- 13. Procedimiento
const s13 = [
  H1('13. Procedimiento de campo'),
  H2('13.1 Antes de la sesión'),
  ...OL([
    '**Coordinación:** confirmar participantes, fecha, sitio y roles 48 h antes; enviar la hoja de información (Anexo B).',
    '**APK candidata:** revisar que no haya incidencias críticas abiertas que la bloqueen; ejecutar PRE-01.',
    '**Dispositivos:** batería, almacenamiento, permisos, hora, datos de pruebas anteriores limpios o respaldados; checklist (Anexo C).',
    '**Identificación:** versión, `runtimeVersion`, commit, build EAS y entorno del servidor en la Ficha de sesión (Anexo D).',
    '**Árboles y referencias:** etiquetar los árboles, tomar las coordenadas de referencia y completar las Fichas de árbol (Anexo E) sin mostrarlas a los expertos.',
    '**Capacitación breve** con árboles de práctica, independientes de la recolección formal.',
    '**Ensayo previo** de los instrumentos (primera sesión) y ajuste documentado del protocolo.',
    '**Asignación de roles** según la configuración (§7.3) y registro en la Ficha de sesión.',
  ]),
  H2('13.2 Durante la sesión'),
  ...OL([
    'Ejecutar los casos en el orden planificado. El investigador solo explica la tarea (“registre este árbol con su sección”), sin sugerir valores ni secuencias.',
    'El observador registra operaciones con hora (Anexo N), ayudas y desviaciones (Anexo I) y captura las evidencias indicadas en cada caso.',
    'Las interrupciones técnicas solo las aplica el investigador, en el paso indicado, registrando la hora.',
    'Si ocurre un comportamiento inesperado: no corregirlo en el momento; capturarlo, registrar la incidencia (Anexo J) y decidir si se suspende (§13.4).',
  ]),
  H2('13.3 Después de la sesión'),
  ...OL([
    '**Exportación y comprobación por nodo:** capturas finales de "Mis Registros" en cada dispositivo y la exportación según D08; contrastar con la lista de esperados.',
    '**Respaldo:** copiar las evidencias al computador y a dos ubicaciones más, generar los hashes SHA-256 y el inventario (Anexo K).',
    '**Revisión de incidencias:** clasificar la severidad, decidir el reensayo y si la APK cambia (§14).',
    '**Consolidación:** incorporar los datos al dataset de trabajo según §16, sin modificar los originales.',
    'Completar el Acta de cierre (Anexo F).',
  ]),
  H2('13.4 Criterios de entrada, suspensión, reanudación y cierre'),
  TABLE(['Criterio', 'Condiciones'], [
    ['Entrada', 'PRE-01 aprobado; decisiones bloqueantes de §5 resueltas; consentimientos firmados; dispositivos y red verificados (Anexo C); referencias disponibles para los árboles del bloque; evidencias de respaldo preparadas.'],
    ['Suspensión', 'Pérdida o corrupción de datos no explicada; APK inestable (cierres repetidos); ausencia de referencias; fallo del registro de evidencias (sin capturas, sin almacenamiento); riesgo para las personas; batería insuficiente.'],
    ['Reanudación', 'Causa identificada y registrada; si cambia la APK, nueva identificación de versión y selección de casos a repetir (§13.6); respaldo verificado.'],
    ['Cierre de la sesión', 'Todos los casos planificados en estado final (Aprobado, Fallido, Bloqueado o No aplica); evidencias respaldadas con hash; Acta de cierre completada.'],
  ], [18, 82], { firstColFill: true, firstColBold: true }),
  H2('13.5 Observación sin inducir resultados'),
  P('El observador no corrige, no sugiere valores y no anticipa lo que debería ocurrir. Si un participante pide ayuda, se anota la pregunta y la respuesta exacta y se marca como ayuda en el registro. La Guía del observador está en el Anexo G.'),
  H2('13.6 Cambio de versión durante el piloto'),
  ...UL([
    'Cada bloque de ensayo usa una sola APK identificada.',
    'Si se cambia la APK (p. ej. para corregir un defecto crítico): se registran el motivo, la incidencia y el nuevo commit; los resultados anteriores se conservan con su versión; se repiten los casos afectados por el cambio (§14.4) y se reporta qué resultados corresponden a cada versión.',
  ]),
];

// ---------------------------------------------------------------------------- 14. Incidencias
const s14 = [
  H1('14. Gestión de incidencias y reensayos'),
  H2('14.1 Severidad'),
  TABLE(['Severidad', 'Criterio'], [
    ['Crítica', 'Pérdida o corrupción de datos, o pérdida que el usuario no ve; registro asociado a otro árbol.'],
    ['Alta', 'Bloquea un caso o produce un dato erróneo con aviso; duplicado de registros.'],
    ['Media', 'Funciona con una recuperación manual documentada o con un retraso relevante.'],
    ['Baja', 'Problema de presentación o de usabilidad sin efecto en los datos.'],
  ], [16, 84], { firstColFill: true, firstColBold: true }),
  H2('14.2 Impacto sobre los datos'),
  P('Cada incidencia se clasifica en una o más categorías: pérdida, corrupción, duplicación, inconsistencia entre nodos, inconsistencia local–servidor, asociación incorrecta (fotos u observaciones), trazabilidad o sin impacto en los datos.'),
  H2('14.3 Registro y ciclo de vida'),
  P('Campos del registro (Anexo J): identificador INC-###, fecha, caso y ejecución, severidad, impacto, descripción, pasos de reproducción, versión afectada (commit y build), evidencia, responsable, corrección (commit), reensayo (identificador de ejecución) y estado.'),
  P('Estados: Abierta › En análisis › Corregida › Verificada en reensayo › Cerrada; o No reproducible / No se corregirá (justificado).'),
  NOTE('El fallo original se conserva siempre. Un reensayo crea una ejecución nueva (p. ej. `S3-01-E2`) vinculada a la incidencia; una corrección posterior no borra ni reescribe el resultado anterior.'),
  H2('14.4 Selección de casos para reensayo'),
  TABLE(['Componente modificado', 'Casos a repetir como mínimo'], [
    ['`collabSession.ts` / `CollabManager.ts` / `collabPhotos.ts`', 'S2, S3, S4, S5-01 a S5-04 de la configuración afectada; PRE-01.'],
    ['Pantalla de registro / `requiredFields.ts`', 'S1-01, S1-02, S2-03, S2-04, S2-05.'],
    ['Persistencia (`localTreeService.ts`, esquema)', 'S1-03, S4-04, S6-01, S6-02.'],
    ['Sincronización (`SyncManager.ts`, reintentos)', 'S5-05, S6-01 a S6-05.'],
  ], [40, 60], { firstColFill: true }),
];

// ---------------------------------------------------------------------------- 15. Evidencias
const s15 = [
  H1('15. Evidencias, exportación y respaldo'),
  H2('15.1 Convención de nombres'),
  TABLE(['Elemento', 'Formato', 'Ejemplo'], [
    ['Sesión', 'SES-##', 'SES-03'],
    ['Dispositivo', 'D-A, D-B, D-C, D-R (reserva)', 'D-B'],
    ['Participante', 'P## (seudónimo)', 'P02'],
    ['Árbol', 'R## (práctica: P-T#)', 'R07'],
    ['Ejecución de caso', '<caso>-E#', 'S3-01-E2'],
    ['Operación', 'OP-###', 'OP-041'],
    ['Incidencia', 'INC-###', 'INC-004'],
    ['Evidencia', 'EV-###', 'EV-118'],
    ['Archivo', 'OE2_<sesión>_<ejecución>_<disp>_<tipo>_<AAAAMMDD-HHMM>.<ext>', 'OE2_SES-03_S3-01-E2_D-B_CAP_20261030-1012.png'],
  ], [20, 46, 34], { firstColFill: true, firstColBold: true }),
  P('Tipos: CAP captura, VID grabación de pantalla, EXP exportación JSON, SRV datos del servidor, BIT bitácora o ficha, REF referencia geográfica, LOG registro técnico, FOT fotografía autorizada, TXT salida de pruebas.'),
  H2('15.2 Qué capturar y cuándo'),
  TABLE(['Momento', 'Evidencia', 'Cómo se obtiene'], [
    ['Inicio de sesión', 'Versión instalada, hora, estado sin Internet', 'Capturas en cada dispositivo (Ajustes; navegador sin respuesta).'],
    ['Antes de registrar (K1)', 'Revisión de Datos en cada nodo', 'Captura de pantalla de Android en cada dispositivo.'],
    ['Después de registrar o guardar el lote', 'Registro en "Mis Registros"; aviso en los clientes', 'Capturas en el líder y en los clientes.'],
    ['Durante las interrupciones', 'Estado "Reconectando…", avisos, horas', 'Capturas y Bitácora de operaciones; grabación de pantalla opcional.'],
    ['Antes y después de la WAN (S6)', 'Pendientes y Sincronizados; datos del servidor', 'Capturas; consulta o exportación del servidor según D07 y D08.'],
    ['Con errores de envío', 'Archivo JSON del registro', '"Exportar JSON" en "Mis Registros" {V}.'],
    ['Cierre', 'Inventario de evidencias con hash', 'Anexo K; `certutil -hashfile <archivo> SHA256` (Windows) o `sha256sum`.'],
  ], [22, 34, 44], { firstColFill: true, firstColBold: true }),
  NOTE('**Limitación de la versión actual:** no hay exportación masiva por dispositivo (H5) y los registros técnicos del colaborativo no existen en una APK `preview` (H10). Hasta resolver D08, el estado de cada nodo se documenta con capturas. Opciones a decidir {PC}: (a) capturas y grabación de pantalla; (b) un build depurable que permita extraer el archivo SQLite con `adb` (cambia el tipo de build evaluado); (c) una exportación de diagnóstico nueva en la app (nueva versión antes del piloto).'),
  H2('15.3 Almacenamiento y respaldo'),
  ...UL([
    'Estructura: `OE2/01_originales/<sesión>/` (solo lectura tras el cierre), `OE2/02_trabajo/`, `OE2/03_resultados/`, `OE2/00_control/` (fichas, actas, inventario).',
    'Regla 3-2-1: tres copias, en dos soportes, una fuera del sitio (almacenamiento institucional).',
    'Hash SHA-256 de cada archivo original en el Inventario de evidencias; se verifica antes del análisis.',
    'Las evidencias no deben contener datos personales; la tabla de códigos P## se guarda aparte.',
  ]),
];

// ---------------------------------------------------------------------------- 16. Análisis
const s16 = [
  H1('16. Procesamiento y análisis de datos'),
  H2('16.1 De las evidencias a los resultados'),
  ...OL([
    '**Validar la identificación:** cada evidencia con su sesión, ejecución, dispositivo y árbol; cada registro asociado a un R## (§10.5).',
    '**Congelar y respaldar** el dataset original (hash) en `01_originales`.',
    '**Copia de trabajo** en `02_trabajo`; nunca se edita el original.',
    '**Registro de transformaciones:** cada normalización, corrección de identificación o exclusión con fecha, motivo y responsable.',
    '**Calcular** los indicadores por configuración y por escenario con las reglas de §10.',
    '**Presentar** cantidades, porcentajes y errores con numerador y denominador; “No evaluable” cuando corresponda.',
    '**Analizar** las incidencias y los casos bloqueados o no evaluables, y su efecto en cada indicador.',
    '**Relacionar** los hallazgos con OE2 y con la pregunta de investigación.',
    '**Delimitar** las conclusiones según la muestra, los equipos, las referencias y la comparación disponible.',
  ]),
  H2('16.2 Estructura del dataset de trabajo'),
  TABLE(['Tabla', 'Columnas principales'], [
    ['arboles_referencia', 'R##, bloque, condición, sesión, estrato, lat_ref, lng_ref, sistema de referencia, equipo, precisión, operador.'],
    ['registros', 'id_registro, nivel (líder o servidor), R##, id_a, codigo, syncStatus, fechaRegistro, remoteTreeId, fuente de evidencia.'],
    ['valores', 'id_registro, keyPath, valor original, valor normalizado.'],
    ['comparaciones', 'comparación (K1, K2, K3), R##, nodo o nivel A, nodo o nivel B, campo, coincide, motivo.'],
    ['operaciones', 'OP-###, sesión, R##, dispositivo, P##, rol, tipo, hora, evidencia, elementos de la cadena presentes.'],
    ['ejecuciones', 'Ejecución, caso, repetición, APK, estado, incidencia.'],
    ['incidencias', 'Campos del Anexo J.'],
    ['transformaciones', 'Fecha, tabla, registro, cambio, motivo, responsable.'],
  ], [24, 76], { firstColFill: true, firstColBold: true }),
  H2('16.3 Presentación de resultados'),
  P('Tablas por indicador con una fila por configuración (C1, C2, C3) y por escenario: n, numerador, denominador, valor, excluidos y motivo, y tolerancia acordada. La exactitud se acompaña de la distribución de errores individuales. Con muestras pequeñas no se aplican pruebas inferenciales como si las observaciones fueran independientes; si se usan, se presentan como descriptivas y con su limitación {P}.'),
  H2('16.4 Valoración de los expertos (complementaria)'),
  P('El instrumento breve del Anexo H recoge la pertinencia de los campos, la claridad del flujo y la distribución de roles, con observaciones justificadas. Se analiza por separado y no sustituye a la integridad, la exactitud ni la consistencia medidas.'),
  H2('16.5 Límites de las conclusiones'),
  ...UL([
    'Resultados válidos para la versión evaluada, los dispositivos, el sitio y los participantes del piloto; no son generalizables estadísticamente.',
    'Sin una condición manual comparable no se afirma superioridad frente al método manual (D11).',
    'La exactitud depende de la precisión de la referencia; la trazabilidad de los aportes depende de D09.',
    'No se inventan resultados: lo no medido se reporta como pendiente o no evaluable.',
  ]),
];

// ---------------------------------------------------------------------------- 17. Cronograma
const s17 = [
  H1('17. Cronograma, dependencias y criterios de cierre'),
  P('Planificación registrada por el autor {C}; no se reprograma ni se marca ninguna actividad como completada.'),
  TABLE(['Periodo', 'Bloque', 'Actividades del plan', 'Estado'], [
    ['Semanas 3–4', 'Preparación de instrumentos y cierre técnico', 'A04 (16–18 oct 2026): este borrador. A07 (19–22 oct 2026): acuerdo de protocolo y logística; resolución de §5; APK candidata; PRE-01.', 'Pendiente'],
    ['Semanas 5–7', 'Piloto, repeticiones y cierre del dataset', 'SES-01 a SES-05; A14 (29–31 oct 2026): S2 con dos y tres móviles; reensayos; consolidación.', 'Pendiente'],
    ['Semana 8', 'Cálculo de indicadores y Resultados', '§16.1 a §16.3.', 'Pendiente'],
    ['Semana 9', 'Análisis final y cierre de la memoria', '§16.4 y §16.5.', 'Pendiente'],
    ['Desde la semana 10', 'Revisión de la memoria', '—', 'Pendiente'],
  ], [16, 24, 48, 12], { firstColFill: true, firstColBold: true }),
  H2('17.1 Dependencias'),
  ...UL([
    'Expertos confirmados (D01) y consentimiento revisado (D12) antes de convocar.',
    'Entorno de servidor de ensayo (D07) antes de S5-05 y S6.',
    'Referencia geográfica (D05) antes de las sesiones con exactitud.',
    'Método de estado por nodo (D08) e instrumentación (D09) antes de la recolección formal.',
    'APK candidata identificada (D10) antes de cada bloque.',
  ]),
  H2('17.2 Criterios de cierre del piloto'),
  ...UL([
    'Todos los casos planificados en estado final, con evidencias respaldadas.',
    'Incidencias críticas cerradas o declaradas como limitación, con su efecto en los indicadores.',
    'Dataset original congelado con hash y dataset de trabajo con su registro de transformaciones.',
    'Indicadores calculados con numerador y denominador por configuración y escenario.',
  ]),
];

// ---------------------------------------------------------------------------- 18. Riesgos
const s18 = [
  H1('18. Riesgos y limitaciones'),
  TABLE(['Riesgo', 'Prob.', 'Impacto', 'Mitigación'], [
    ['Pérdida de datos por cierre del líder (H1)', 'Media', 'Alto', '"Guardar lote" frecuente; S4 solo en el entorno de ensayo; respaldo previo.'],
    ['Pérdida de aportes al reincorporarse (H2)', 'Media', 'Alto', 'Documentar en S3-04 y S4-02; recuperación manual acordada; decidir D15.'],
    ['Datos del piloto en el servidor institucional (H13)', 'Alta sin D07', 'Alto', 'Entorno de ensayo antes de S6.'],
    ['Sin referencia geográfica adecuada', 'Media', 'Alto', 'Resolver D05; si no, exactitud “No evaluable”.'],
    ['Trazabilidad no demostrable por el sistema (H4)', 'Alta', 'Medio', 'Declarar la limitación o instrumentar (D09).'],
    ['Pocos participantes o abandonos', 'Media', 'Medio', 'Suplente; tratamiento de abandonos (§7.6).'],
    ['Clima o seguridad en el sitio', 'Media', 'Medio', 'Fechas alternativas; criterios de suspensión.'],
    ['Cambio de APK durante el piloto', 'Media', 'Medio', 'Versión por bloque; reensayo dirigido (§14.4).'],
    ['Aprendizaje entre condiciones', 'Alta', 'Medio', 'Contrabalanceo y árboles de práctica (§6.3).'],
    ['Hotspot inestable o con restricciones del fabricante', 'Baja', 'Alto', 'Ensayo previo; dispositivo de reserva.'],
  ], [34, 10, 10, 46], { firstColFill: true }),
  H2('18.1 Limitaciones del estudio'),
  ...UL([
    'Muestra pequeña y de conveniencia; resultados descriptivos.',
    'Evaluación de una sola versión de la aplicación y de un sitio.',
    'Sin comparación con el método manual salvo que se acuerde D11.',
    'Dependencia de capturas para el estado por nodo mientras no se resuelva D08.',
    'Los resultados del backend dependen de un sistema no inspeccionado (H7).',
  ]),
];

// ---------------------------------------------------------------------------- 19. Referencias
const s19 = [
  H1('19. Referencias verificables'),
  ...[
    'Asamblea Nacional del Ecuador. (2021). *Ley Orgánica de Protección de Datos Personales*. Registro Oficial, Quinto Suplemento N.º 459, 26 de mayo de 2021.',
    'International Organization for Standardization. (2008). *ISO/IEC 25012:2008 Software engineering — Software product Quality Requirements and Evaluation (SQuaRE) — Data quality model*. ISO.',
    'International Organization for Standardization. (2015). *ISO/IEC 25024:2015 Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Measurement of data quality*. ISO.',
    'International Organization for Standardization. (2021). *ISO/IEC/IEEE 29119-3:2021 Software and systems engineering — Software testing — Part 3: Test documentation*. ISO.',
    'Karney, C. F. F. (2013). Algorithms for geodesics. *Journal of Geodesy, 87*(1), 43–55. https://doi.org/10.1007/s00190-012-0578-z',
    'Kleppmann, M. (2017). *Designing data-intensive applications*. O’Reilly Media.',
    'Merry, K., & Bettinger, P. (2019). Smartphone GPS accuracy study in an urban environment. *PLOS ONE, 14*(7), e0219890. https://doi.org/10.1371/journal.pone.0219890',
    'Runeson, P., & Höst, M. (2009). Guidelines for conducting and reporting case study research in software engineering. *Empirical Software Engineering, 14*(2), 131–164.',
    'Shapiro, M., Preguiça, N., Baquero, C., & Zawirski, M. (2011). Conflict-free replicated data types. En *Stabilization, Safety, and Security of Distributed Systems (SSS 2011)*, LNCS 6976 (pp. 386–400). Springer.',
    'Wang, R. Y., & Strong, D. M. (1996). Beyond accuracy: What data quality means to data consumers. *Journal of Management Information Systems, 12*(4), 5–33.',
    'Wohlin, C., Runeson, P., Höst, M., Ohlsson, M. C., Regnell, B., & Wesslén, A. (2012). *Experimentation in software engineering*. Springer.',
    'Documentación técnica del repositorio ArbolEc-Movil: `documentation/COLLABORATIVE_MODULE.md` y `documentation/PIPELINE_MODULE.md` (revisados contra el código el 18-oct-2026); commit `1182e6c`.',
    'Expo. (s. f.). *SQLite* y *Location* (documentación del SDK). https://docs.expo.dev/',
    'Rapsssito. (s. f.). *react-native-tcp-socket* [repositorio de software]. https://github.com/Rapsssito/react-native-tcp-socket',
  ].map((ref) => new Paragraph({
    children: ref.split(/(\*[^*]+\*)/g).filter(Boolean).map((part) => part.startsWith('*')
      ? new TextRun({ text: part.slice(1, -1), italics: true })
      : new TextRun(part.replace(/`/g, ''))),
    spacing: { after: 100, line: 264 },
    indent: { left: 567, hanging: 567 },
  })),
  NOTE('Antes de citar en la memoria, verificar la edición vigente de las normas ISO y adaptar el estilo de citación al exigido por la carrera.', 'info'),
];

// ---------------------------------------------------------------------------- Anexos verticales
const annexPortrait = [
  H1('20. Anexos operativos editables'),
  P('Formularios para completar durante la ejecución. Los anexos A a H están en orientación vertical; los registros extensos (I a N), en horizontal. Las filas pueden agregarse en Word según se necesite.'),
  H2('Anexo A. Ficha de participante y especialidad'),
  P('Instrucciones: una ficha por experto. No escribir aquí el nombre ni los datos de contacto: van en la tabla de códigos, guardada aparte.', { run: { italics: true } }),
  KV('Ficha de participante', [
    ['Código', 'P__'],
    ['Especialidad principal', '☐ Georreferencial   ☐ Dasométrica   ☐ Fitosanitaria'],
    ['Formación', '', 400],
    ['Años de experiencia', ''],
    ['Experiencia en inventario de arbolado (descripción breve)', '', 600],
    ['Uso de teléfonos Android', '☐ Básico   ☐ Intermedio   ☐ Avanzado'],
    ['Rol asignado por configuración', 'C1: ______   C2: ______   C3: ______'],
    ['Capacitación (fecha y duración)', ''],
    ['Consentimiento (código y fecha)', ''],
    ['Observaciones', '', 600],
  ]),
  ANNEX('Anexo B. Modelo de información y consentimiento'),
  NOTE('**Modelo pendiente de revisión institucional (D12).** No utilizar con participantes hasta su aprobación. No implica aprobación ética obtenida.'),
  KV('Hoja de información para el participante', [
    ['Título del estudio', 'Evaluación de la calidad de los datos del inventario colaborativo de arbolado urbano con la aplicación ArbolEC Móvil (trabajo de titulación, Universidad Nacional de Loja).'],
    ['Investigador', 'Jaime David Mendoza Orosco. Director: Wilman Patricio Chamba Zaragocin.'],
    ['Propósito', 'Analizar la calidad de los datos (completitud, consistencia, exactitud, trazabilidad y duplicidad) generados al registrar árboles de forma colaborativa con varios teléfonos.'],
    ['Qué se le pide', 'Asistir a una capacitación y a sesiones de campo de aproximadamente ___ horas, en las que registrará árboles en su especialidad con la aplicación, y responder un breve cuestionario de valoración.'],
    ['Qué se registra', 'Los datos forestales que ingrese, la hora de sus operaciones, capturas de pantalla de la aplicación y observaciones del observador. Se le identificará con un código (P##).'],
    ['Fotografías', 'Solo de árboles y etiquetas. No se fotografiará a personas sin autorización expresa.'],
    ['Riesgos y medidas', 'Los propios del trabajo de campo urbano (tránsito, clima). Las sesiones se suspenden ante cualquier riesgo.'],
    ['Beneficios', 'Sin beneficio económico. Contribuye a mejorar una herramienta para el inventario del arbolado urbano.'],
    ['Voluntariedad', 'Su participación es voluntaria; puede retirarse en cualquier momento sin consecuencias. Podrá solicitar que se excluyan sus datos hasta el cierre del dataset.'],
    ['Confidencialidad', 'Los datos se tratan de forma seudónima y se usan solo con fines académicos, conforme a la Ley Orgánica de Protección de Datos Personales.'],
    ['Contacto', '(correo institucional del investigador)'],
  ]),
  SPACER(),
  KV('Consentimiento', [
    ['Declaraciones', ['☐ He leído la hoja de información y pude hacer preguntas.', '☐ Acepto participar de forma voluntaria.', '☐ Acepto que se registren capturas de pantalla de la aplicación durante las sesiones.', '☐ Acepto el uso seudónimo de mis datos con fines académicos.']],
    ['Código del participante', 'P__'],
    ['Firma del participante y fecha', '', 700],
    ['Firma del investigador y fecha', '', 700],
  ]),
  ANNEX('Anexo C. Checklist previo a campo'),
  TABLE(['#', 'Verificación', 'D-A', 'D-B', 'D-C', 'Obs.'], [
    ['1', 'PRE-01 aprobado; commit, build y versión registrados', '', '', '', ''],
    ['2', 'Misma APK instalada (versión verificada en Ajustes)', '', '', '', ''],
    ['3', 'Batería ≥ 80 % y batería externa disponible', '', '', '', ''],
    ['4', 'Almacenamiento libre suficiente', '', '', '', ''],
    ['5', 'Hora automática; desfase registrado', '', '', '', ''],
    ['6', 'Permisos de ubicación y cámara concedidos', '', '', '', ''],
    ['7', '"Preparar tenant para campo" completado; mapa offline disponible', '', '', '', ''],
    ['8', 'Sin borradores ni registros ajenos al bloque (o respaldados)', '', '', '', ''],
    ['9', 'Entorno de servidor de ensayo confirmado (D07)', '', '', '', ''],
    ['10', 'Hotspot del líder sin datos móviles; clientes conectados; sin Internet', '', '', '', ''],
    ['11', 'Árboles etiquetados y Fichas de árbol con referencia', '', '', '', ''],
    ['12', 'Consentimientos firmados y roles asignados', '', '', '', ''],
    ['13', 'Formularios impresos o digitales y almacenamiento para evidencias', '', '', '', ''],
    ['14', 'Plan de suspensión y seguridad comunicado', '', '', '', ''],
  ], [5, 59, 8, 8, 8, 12]),
  ANNEX('Anexo D. Ficha de sesión y asignación de dispositivos'),
  KV('Ficha de sesión', [
    ['Sesión', 'SES-__'], ['Fecha y hora (inicio y fin)', ''], ['Sitio', ''], ['Configuración y modo', ''],
    ['APK: versión, runtimeVersion, commit, build EAS', '', 500], ['Entorno del servidor', ''],
    ['Investigador / observador (códigos)', ''], ['Clima y cobertura del cielo', ''],
    ['Orden de condiciones y sorteo', ''], ['Desviaciones', '', 600],
  ]),
  SPACER(),
  FORM(['Disp.', 'Modelo / Android', 'Nombre en la app', 'Rol', 'Participante', 'Batería ini./fin', 'Desfase de reloj', 'Red'], 4, [8, 16, 15, 14, 12, 12, 12, 11]),
  ANNEX('Anexo E. Ficha de árbol y referencia'),
  KV('Ficha de árbol', [
    ['Árbol', 'R__'], ['Bloque / condición / sesión', ''], ['Estrato (clase diamétrica, altura, accesibilidad)', ''],
    ['Especie esperada (si se conoce)', ''],
    ['Referencia: latitud / longitud', ''], ['Sistema de coordenadas', ''],
    ['Equipo, modo y precisión declarada', ''], ['Épocas / tiempo de promediado', ''], ['Hora y operador de la referencia', ''],
    ['Foto de referencia (EV-###)', ''],
    ['Registro en la app: código asignado y hora', ''], ['Método de ubicación en la app (GPS / mapa)', ''],
    ['Notas', '', 600],
  ]),
  ANNEX('Anexo F. Acta de cierre de sesión'),
  KV('Acta de cierre', [
    ['Sesión', 'SES-__'],
    ['Casos ejecutados por estado', 'Aprobado ___  Fallido ___  Bloqueado ___  No aplica ___  Pendiente ___'],
    ['Árboles esperados / con registro final / borradores', ''],
    ['Incidencias abiertas (INC-###) y severidad', '', 500],
    ['Evidencias respaldadas (cantidad, ubicación, hash verificado)', '', 500],
    ['Desviaciones y ayudas prestadas', '', 600],
    ['Decisión de reensayo / cambio de versión', '', 500],
    ['Firmas (investigador, observador) y fecha', '', 700],
  ]),
  ANNEX('Anexo G. Guía breve para el observador'),
  ...UL([
    'Antes: revisar los casos de la sesión, la lista de árboles esperados y la convención de nombres.',
    'Registrar con la hora de referencia cada operación (Anexo N): quién, en qué dispositivo, sobre qué árbol, qué hizo y qué confirmación vio.',
    'Capturar las evidencias en los momentos indicados (§15.2); nombrarlas al terminar el caso.',
    'No sugerir valores, no corregir, no anticipar resultados. Si se pide ayuda, anotar la pregunta y la respuesta exacta.',
    'Anotar el método de captura de la ubicación (GPS o ajuste en el mapa) y cualquier aviso de la aplicación.',
    'Ante un comportamiento inesperado: capturarlo, anotar la hora y avisar al investigador sin interrumpir al experto.',
    'Al cerrar: revisar que cada caso tenga estado y evidencia, y completar el Acta de cierre.',
  ]),
  ANNEX('Anexo H. Valoración breve de los expertos (complementaria)'),
  P('Escala de 1 (totalmente en desacuerdo) a 5 (totalmente de acuerdo); justificar las respuestas de 1 o 2. No sustituye a las mediciones de calidad de datos.', { run: { italics: true } }),
  TABLE(['#', 'Afirmación', '1–5', 'Justificación'], [
    ['1', 'Los campos de mi sección son pertinentes para el inventario del arbolado urbano.', '', ''],
    ['2', 'Los campos obligatorios son los necesarios (indique los que faltan o sobran).', '', ''],
    ['3', 'El orden de los pasos corresponde al trabajo real en campo.', '', ''],
    ['4', 'La distribución de roles entre los móviles es adecuada.', '', ''],
    ['5', 'Supe en todo momento qué sección me correspondía.', '', ''],
    ['6', 'La bitácora de observaciones es útil.', '', ''],
    ['7', 'La interrupción de la conexión no me impidió continuar.', '', ''],
  ], [5, 55, 8, 32], { minHeight: 480 }),
  P('Comentarios abiertos (problemas encontrados y sugerencias):'),
  FORM(['Comentario'], 3, [100], { minHeight: 700 }),
];

// ---------------------------------------------------------------------------- Anexos horizontales
const traceRows = CASES.filter((c) => c.id !== 'PRE-01').map((c) => ['OE2', `${c.escenario}`, `${c.id} ${c.titulo}`, c.indicadores.join('; '), c.evidencia.join(' ')]);
const annexLandscape = [
  H2('Anexo I. Registro de ejecución de casos'),
  P('Una fila por ejecución. El resultado observado se escribe con hechos (qué se vio), no con interpretaciones.', { run: { italics: true } }),
  FORM(['Ejecución', 'Caso', 'Rep.', 'Sesión', 'Config.', 'APK / commit', 'Inicio–fin', 'Árbol(es)', 'Participantes', 'Resultado observado', 'Estado', 'Evidencias', 'Incidencia', 'Ayudas / desviaciones'], 10, [7, 6, 4, 6, 6, 8, 7, 6, 8, 16, 6, 7, 6, 7], { total: CWL, size: 15, minHeight: 520 }),
  ANNEX('Anexo J. Registro de incidencias'),
  FORM(['INC', 'Fecha', 'Caso / ejec.', 'Severidad', 'Impacto en datos', 'Descripción', 'Pasos de reproducción', 'Versión afectada', 'Evidencia', 'Responsable', 'Corrección (commit)', 'Reensayo', 'Estado'], 8, [5, 6, 7, 7, 8, 13, 13, 8, 7, 7, 7, 6, 6], { total: CWL, size: 15, minHeight: 620 }),
  ANNEX('Anexo K. Inventario de evidencias'),
  FORM(['EV', 'Archivo', 'Tipo', 'Sesión', 'Caso / ejec.', 'Disp.', 'Árbol', 'Momento', 'SHA-256', 'Ubicación del respaldo', '¿Datos personales?'], 10, [5, 20, 5, 6, 8, 5, 5, 9, 17, 12, 8], { total: CWL, size: 15, minHeight: 420 }),
  ANNEX('Anexo L. Matriz de indicadores'),
  P('Completar una fila por indicador, configuración y escenario. Valor “No evaluable” si el denominador es 0; no convertir los pendientes en 0.', { run: { italics: true } }),
  TABLE(['Indicador', 'Config.', 'Escenario', 'Numerador', 'Denominador', 'Datos válidos', 'Excluidos (motivo)', 'Valor', 'Tolerancia acordada', 'Cumple', 'Observaciones'],
    ['Completitud', 'Consistencia K1', 'Consistencia K2', 'Consistencia K3', 'Exactitud geográfica (m)', 'Trazabilidad T-envío', 'Trazabilidad T-aporte', 'Duplicidad'].flatMap((ind) => ['C1', 'C2', 'C3'].map((cfg) => [ind, cfg, '', '', '', '', '', '', '', '', ''])),
    [14, 6, 8, 8, 9, 8, 13, 7, 10, 6, 11], { total: CWL, size: 15, zebra: true, minHeight: 300 }),
  ANNEX('Anexo M. Matriz de trazabilidad: OE2 › escenario › caso › indicador › evidencia'),
  TABLE(['Objetivo', 'Escenario', 'Caso', 'Indicador', 'Evidencia'], traceRows, [7, 8, 33, 22, 30], { total: CWL, size: 15, zebra: true }),
  ANNEX('Anexo N. Bitácora de operaciones observadas'),
  P('Base de las operaciones auditadas para la trazabilidad (§10.4). Hora tomada del reloj de referencia del observador.', { run: { italics: true } }),
  FORM(['OP', 'Hora', 'Sesión', 'Árbol', 'Disp.', 'Participante', 'Rol', 'Operación', 'Confirmación observada', 'Evidencia', 'Notas'], 14, [5, 6, 6, 5, 5, 8, 9, 18, 15, 9, 14], { total: CWL, size: 15, minHeight: 380 }),
];

// ---------------------------------------------------------------------------- documento
const header = new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Plan de pruebas — Inventario colaborativo (OE2) · ArbolEC · v0.1 · Borrador', size: 16, color: C.muted })] })] });
const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES], size: 18, color: C.muted })] })] });
const portraitPage = { size: { width: PAGE.w, height: PAGE.h }, margin: { top: PAGE.m, bottom: PAGE.m, left: PAGE.m, right: PAGE.m, header: 708, footer: 708 } };
const landscapePage = { size: { width: PAGE.w, height: PAGE.h, orientation: PageOrientation.LANDSCAPE }, margin: portraitPage.margin };

const doc = new Document({
  creator: 'Jaime David Mendoza Orosco',
  title: 'Plan de pruebas del inventario colaborativo (OE2) — ArbolEC',
  description: 'Protocolo para evaluar la calidad e integridad de los datos del inventario colaborativo (OE2). Versión 0.1, borrador.',
  styles: {
    default: { document: { run: { font: FONT, size: 22 }, paragraph: { spacing: { line: 276 } } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 32, bold: true, color: C.primary }, paragraph: { spacing: { before: 240, after: 160 }, outlineLevel: 0, keepNext: true } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: C.primary }, paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1, keepNext: true } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 23, bold: true, color: C.accent }, paragraph: { spacing: { before: 200, after: 100 }, outlineLevel: 2, keepNext: true } },
    ],
  },
  numbering: {
    config: [
      { reference: 'vinetas', levels: [
        { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } },
        { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1134, hanging: 283 } } } },
      ] },
      { reference: 'numeros', levels: [
        { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } },
      ] },
    ],
  },
  sections: [
    { properties: { page: portraitPage, titlePage: true }, headers: { default: header, first: new Header({ children: [] }) }, footers: { default: footer, first: new Footer({ children: [] }) }, children: [...cover, ...preliminares, ...s1, ...s2, ...s3, ...s4, ...s5, ...s6, ...s7, ...s8, ...s9, ...s10, ...s11, ...s12, ...s13, ...s14, ...s15, ...s16, ...s17, ...s18, ...s19, ...annexPortrait] },
    { properties: { page: landscapePage }, headers: { default: header }, footers: { default: footer }, children: annexLandscape },
  ],
});

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(OUTPUT, buffer);
  console.log(`Generado: ${OUTPUT} (${(buffer.length / 1024).toFixed(0)} KB, ${CASES.length} casos)`);
});
