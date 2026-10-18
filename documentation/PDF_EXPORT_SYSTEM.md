# Sistema de Exportación a PDF

## Descripción General

El sistema de exportación a PDF es una utilidad escalable y modular que permite generar documentos PDF a partir de datos de la aplicación. Está diseñado para ser reutilizable en diferentes contextos y fácil de extender para nuevos tipos de reportes.

## Instalación

Antes de usar el sistema, asegúrate de tener instaladas las dependencias necesarias:

```bash
npx expo install expo-print expo-sharing
```

## Estructura de Archivos

```
src/utils/pdfExport/
├── index.ts                    # Exportaciones públicas del módulo
├── types.ts                    # Tipos e interfaces TypeScript
├── pdfStyles.ts                # Estilos CSS para los PDFs
├── pdfService.ts               # Servicio principal de generación
├── imageUtils.ts               # imageToBase64: incrusta fotos locales (file://, content://) como data URI
└── templates/
    ├── index.ts                # Exportaciones de templates
    ├── baseTemplate.ts         # Template HTML base reutilizable
    └── treeReportTemplate.ts   # Template específico para registro de árbol
```

## Uso Básico

### Importar el módulo

```typescript
import { 
  generateAndSharePdf, 
  generateTreeReportHtml 
} from '@utils/pdfExport';
```

### Generar y compartir un PDF de registro de árbol

```typescript
const handleExportPdf = async () => {
  try {
    // Generar HTML desde el formulario
    const html = generateTreeReportHtml(form);
    
    // Generar PDF y abrir diálogo de compartir
    const result = await generateAndSharePdf(html, 'Exportar Registro');
    
    if (!result.success) {
      Alert.alert('Error', result.error || 'No se pudo generar el PDF');
    }
  } catch (error) {
    console.error('Error:', error);
  }
};
```

## API Reference

### Funciones Principales

#### `generateTreeReportHtml(form: RegisterTreeForm): string`

Genera el HTML del reporte de árbol a partir del formulario.

```typescript
import { generateTreeReportHtml } from '@utils/pdfExport';

const html = generateTreeReportHtml(treeForm);
```

#### `generateAndSharePdf(html: string, dialogTitle?: string): Promise<PdfGenerationResult>`

Genera un PDF desde HTML y abre el diálogo para compartir.

```typescript
import { generateAndSharePdf } from '@utils/pdfExport';

const result = await generateAndSharePdf(html, 'Compartir PDF');
// result: { success: boolean, uri?: string, error?: string }
```

#### `generatePdfFromHtml(html: string): Promise<PdfGenerationResult>`

Genera un PDF desde HTML sin compartirlo.

```typescript
import { generatePdfFromHtml } from '@utils/pdfExport';

const result = await generatePdfFromHtml(html);
if (result.success) {
  console.log('PDF guardado en:', result.uri);
}
```

#### `generatePdfFromConfig(config: PdfExportConfig): Promise<PdfGenerationResult>`

Genera un PDF desde una configuración estructurada.

```typescript
import { generatePdfFromConfig } from '@utils/pdfExport';

const config = {
  title: 'Mi Reporte',
  subtitle: 'Subtítulo opcional',
  sections: [...],
  footer: 'Pie de página',
};

const result = await generatePdfFromConfig(config);
```

#### `sharePdf(uri: string, dialogTitle?: string): Promise<boolean>`

Comparte un archivo PDF existente.

```typescript
import { sharePdf } from '@utils/pdfExport';

const shared = await sharePdf('/path/to/file.pdf', 'Compartir');
```

#### `printPdf(html: string): Promise<boolean>`

Imprime directamente un PDF.

```typescript
import { printPdf } from '@utils/pdfExport';

const printed = await printPdf(html);
```

## Tipos

### `PdfExportConfig`

Configuración para generar un PDF.

```typescript
interface PdfExportConfig {
  title: string;           // Título principal del documento
  subtitle?: string;       // Subtítulo (opcional)
  logoUri?: string;        // URI del logo (opcional)
  sections: PdfSection[];  // Secciones del documento
  footer?: string;         // Texto del pie de página
  generatedDate?: Date;    // Fecha de generación
}
```

### `PdfSection`

Una sección del documento PDF.

```typescript
interface PdfSection {
  title: string;        // Título de la sección
  icon?: string;        // Emoji o icono (opcional)
  rows: PdfRow[];       // Filas de datos
}
```

### `PdfRow`

Una fila de datos dentro de una sección.

```typescript
interface PdfRow {
  label: string;              // Etiqueta del campo
  value: string | undefined;  // Valor del campo
}
```

### `PdfGenerationResult`

Resultado de la generación de PDF.

```typescript
interface PdfGenerationResult {
  success: boolean;   // Si la operación fue exitosa
  uri?: string;       // Ruta del archivo generado
  error?: string;     // Mensaje de error (si aplica)
}
```

## Crear Nuevos Templates

### Paso 1: Crear el archivo de template

Crea un nuevo archivo en `src/utils/pdfExport/templates/`:

```typescript
// templates/myReportTemplate.ts
import { PdfExportConfig, PdfSection } from '../types';
import { generateBaseTemplate } from './baseTemplate';

interface MyReportData {
  // Define la estructura de tus datos
  name: string;
  date: string;
  items: Array<{ label: string; value: string }>;
}

export const buildMyReportConfig = (data: MyReportData): PdfExportConfig => {
  const sections: PdfSection[] = [
    {
      title: 'Información Principal',
      icon: '📋',
      rows: [
        { label: 'Nombre', value: data.name },
        { label: 'Fecha', value: data.date },
      ],
    },
    {
      title: 'Detalles',
      icon: '📝',
      rows: data.items.map(item => ({
        label: item.label,
        value: item.value,
      })),
    },
  ];

  return {
    title: 'Mi Reporte Personalizado',
    subtitle: data.name,
    sections,
    footer: 'Generado por Mi Aplicación',
    generatedDate: new Date(),
  };
};

export const generateMyReportHtml = (data: MyReportData): string => {
  const config = buildMyReportConfig(data);
  return generateBaseTemplate(config);
};
```

### Paso 2: Exportar el template

Agrega la exportación en `templates/index.ts`:

```typescript
export { generateBaseTemplate } from './baseTemplate';
export { generateTreeReportHtml, buildTreeReportConfig } from './treeReportTemplate';
export { generateMyReportHtml, buildMyReportConfig } from './myReportTemplate'; // Nueva línea
```

### Paso 3: Usar el nuevo template

```typescript
import { generateMyReportHtml, generateAndSharePdf } from '@utils/pdfExport';

const data = {
  name: 'Reporte de Ejemplo',
  date: '2026-01-19',
  items: [
    { label: 'Campo 1', value: 'Valor 1' },
    { label: 'Campo 2', value: 'Valor 2' },
  ],
};

const html = generateMyReportHtml(data);
await generateAndSharePdf(html, 'Compartir Reporte');
```

## Personalización de Estilos

### Colores del tema

Los colores están definidos en `pdfStyles.ts` y están sincronizados con el tema de la app:

```typescript
export const PDF_COLORS = {
  primary: {
    dark: '#1E3B4F',      // Azul oscuro principal
    green: '#A0E67E',     // Verde principal
    medium: '#304D63',    // Azul medio
    light: '#2C495F',     // Azul claro
    white: '#FFFFFF',     // Blanco
  },
  text: {
    primary: '#333333',   // Texto principal
    secondary: '#666666', // Texto secundario
    light: '#999999',     // Texto claro
  },
  // ...
};
```

### Modificar estilos base

Para cambiar los estilos globales del PDF, edita `PDF_BASE_STYLES` en `pdfStyles.ts`.

### Iconos de sección

Los iconos por defecto están definidos en `baseTemplate.ts`:

```typescript
const SECTION_ICONS: Record<string, string> = {
  'Ubicación': '📍',
  'Información General': '🌳',
  'Medidas': '📏',
  'Estado Fitosanitario': '🏥',
  // Agregar nuevos iconos aquí
  'Mi Nueva Sección': '🆕',
};
```

## Ejemplo de Implementación en Componente

```tsx
import React, { useState } from 'react';
import { TouchableOpacity, Text, ActivityIndicator, Alert } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { generateTreeReportHtml, generateAndSharePdf } from '@utils/pdfExport';

const ExportButton = ({ form }) => {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const html = generateTreeReportHtml(form);
      const result = await generateAndSharePdf(html, 'Exportar PDF');
      
      if (!result.success) {
        Alert.alert('Error', result.error || 'Error al exportar');
      }
    } catch (error) {
      Alert.alert('Error', 'Ocurrió un error inesperado');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <TouchableOpacity onPress={handleExport} disabled={isExporting}>
      {isExporting ? (
        <ActivityIndicator size="small" color="#1E3B4F" />
      ) : (
        <MaterialIcons name="picture-as-pdf" size={20} color="#1E3B4F" />
      )}
      <Text>{isExporting ? 'Exportando...' : 'Exportar PDF'}</Text>
    </TouchableOpacity>
  );
};
```

## Estructura del PDF Generado

El PDF generado tiene la siguiente estructura visual:

```
┌─────────────────────────────────────┐
│           HEADER                     │
│  ┌─────────────────────────────────┐│
│  │  Título del Documento           ││
│  │  Subtítulo                      ││
│  │  Fecha de generación            ││
│  └─────────────────────────────────┘│
├─────────────────────────────────────┤
│           CONTENIDO                  │
│  ┌─────────────────────────────────┐│
│  │ 📍 Sección 1                    ││
│  │  ├─ Label 1: Valor 1            ││
│  │  ├─ Label 2: Valor 2            ││
│  │  └─ Label 3: Valor 3            ││
│  └─────────────────────────────────┘│
│  ┌─────────────────────────────────┐│
│  │ 🌳 Sección 2                    ││
│  │  ├─ Label A: Valor A            ││
│  │  └─ Label B: Valor B            ││
│  └─────────────────────────────────┘│
├─────────────────────────────────────┤
│           FOOTER                     │
│  🌲 Árbol Ec                         │
│  Sistema de Registro de Árboles     │
└─────────────────────────────────────┘
```

## Notas Importantes

1. **Funcionamiento Offline**: El sistema funciona sin conexión a internet ya que `expo-print` genera el PDF localmente.

2. **Compatibilidad**: Funciona en iOS y Android. En iOS usa el sistema de compartir nativo, en Android usa el intent de compartir.

3. **Rendimiento**: Para formularios muy grandes, el proceso de generación puede tomar unos segundos.

4. **Imágenes**: Actualmente las fotos no se incluyen en el PDF. Para agregarlas, se necesitaría convertirlas a base64 y modificar el template.

5. **Tamaño del PDF**: Los PDFs generados son livianos ya que solo contienen HTML/CSS renderizado.

## Troubleshooting

### Error: "Cannot find module 'expo-print'"

Ejecuta:
```bash
npx expo install expo-print expo-sharing
```

### El PDF no se genera

Verifica que:
- Las dependencias estén instaladas correctamente
- El formulario tenga datos válidos
- No haya errores en la consola

### El diálogo de compartir no aparece

En algunos emuladores Android el diálogo de compartir puede no funcionar. Prueba en un dispositivo físico.

## Changelog

### v1.0.0 (Enero 2026)
- Implementación inicial del sistema de exportación
- Template para registro de árboles
- Soporte para generar, compartir e imprimir PDFs
