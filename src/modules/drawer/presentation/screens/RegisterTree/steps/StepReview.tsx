import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import PhotoCarousel from '@components/PhotoCarousel/PhotoCarousel';
import { showAlert } from '@components/Alerts';
import { globalTextStyles, colors, spacing, borderRadius, shadows, typography } from '@styles/theme';
import { RegisterTreeForm } from '../types';
import { MaterialIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { generateTreeReportHtml, generateAndSharePdf } from '@utils/pdfExport';

interface StepReviewProps {
  form: RegisterTreeForm;
}

type ReviewField = {
  key: string;
  label: string;
  value: string;
  required?: boolean;
  highlight?: boolean;
};

type ReviewSection = {
  id: string;
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  fields: ReviewField[];
  color: string;
  bgColor: string;
};

const toSafeText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const isEmptyValue = (value: string) => value.trim() === '';

// --- Componente: Fila de Información Individual (ALTA VISIBILIDAD) ---
const InfoRow = React.memo(({ field, isTablet }: { field: ReviewField; isTablet?: boolean }) => {
  const safeValue = field.value?.trim() ? field.value : '—';
  const isMissing = field.required && isEmptyValue(field.value);

  return (
    <View style={styles.infoRow}>
      <Text style={[styles.label, isTablet && styles.labelTablet, field.highlight && styles.labelHighlight]}>
        {field.label}
      </Text>
      <View style={styles.valueRow}>
        {isMissing && <MaterialIcons name="error" size={16} color={colors.status.error} style={{ marginRight: 4, marginTop: 2 }} />}
        <Text 
            style={[
                styles.value, 
                isTablet && styles.valueTablet, 
                isMissing && styles.valueMissing, 
                field.highlight && styles.valueHighlight
            ]}
        >
          {safeValue}
        </Text>
      </View>
    </View>
  );
});

// --- Componente: Tarjeta de Sección con Grid (VERSIÓN COMPACTA CON COLOR) ---
const ReviewSectionCard = ({ section, isTablet, missingCount }: { section: ReviewSection; isTablet?: boolean; missingCount: number }) => (
  <View style={[styles.compactCard, { backgroundColor: section.bgColor, borderLeftColor: section.color }]}>
    <View style={styles.sectionHeader}>
      <View style={styles.headerLeft}>
        <MaterialIcons name={section.icon} size={isTablet ? 22 : 18} color={section.color} />
        <Text style={[styles.sectionTitle, { color: section.color }, isTablet && { fontSize: 18 }]}>{section.title}</Text>
      </View>
      {missingCount > 0 && (
        <View style={styles.errorBadge}>
          <Text style={styles.errorBadgeText}>{missingCount} FALTAN</Text>
        </View>
      )}
    </View>

    <View style={styles.gridContainer}>
      {section.fields.map((field) => (
        <View 
            key={field.key} 
            style={[
                styles.gridItem, 
                { width: (field.highlight || field.value.length > 25) ? '100%' : (isTablet ? '33.33%' : '50%') }
            ]}
        >
          <InfoRow field={field} isTablet={isTablet} />
        </View>
      ))}
    </View>
  </View>
);

export default function StepReview({ form }: StepReviewProps) {
  const { isTablet } = useScreenDimensions();
  const [isExporting, setIsExporting] = useState(false);

  // Auditoría completa de campos con codificación de color sutil
  const sections = useMemo<ReviewSection[]>(() => ([
    {
      id: 'step-1',
      title: 'Ubicación y Sitio',
      icon: 'location-on',
      color: '#1976D2', // Blue
      bgColor: '#F0F7FF',
      fields: [
        { key: 'sitio', label: 'Nombre del Sitio', value: toSafeText(form.sitio), required: true, highlight: true },
        { key: 'seccion', label: 'Sección/Zona', value: toSafeText(form.seccion), required: false },
        { key: 'parroquia', label: 'Parroquia', value: toSafeText(form.parroquia), required: false },
        { key: 'lat', label: 'Latitud', value: toSafeText(form.lat), required: true },
        { key: 'lng', label: 'Longitud', value: toSafeText(form.lng), required: true },
        { key: 'altitud', label: 'Altitud', value: form.altitud ? `${form.altitud} msnm` : '', required: false },
        { key: 'ref', label: 'Ref. Ubicación', value: toSafeText(form.referencia_ubicacion), required: false, highlight: true },
      ],
    },
    {
      id: 'step-2',
      title: 'Identificación Taxonómica',
      icon: 'nature',
      color: '#388E3C', // Green
      bgColor: '#F1F8F1',
      fields: [
        { key: 'nombreComun', label: 'Nombre Común', value: toSafeText(form.nombreComun), required: true, highlight: true },
        { key: 'especie', label: 'Nombre Científico', value: toSafeText(form.especie), required: true, highlight: true },
        { key: 'familia', label: 'Familia', value: toSafeText(form.familia), required: true },
        { key: 'estadoActual', label: 'Estado Vital', value: toSafeText(form.estadoActual), required: false },
        { key: 'estadoRegistro', label: 'Estado Registro', value: toSafeText(form.estadoRegistro), required: false },
        { key: 'colector', label: 'Registrado por', value: toSafeText(form.colector), required: true, highlight: true },
      ],
    },
    {
      id: 'step-3',
      title: 'Dendrometría (Mediciones)',
      icon: 'straighten',
      color: '#7B1FA2', // Purple
      bgColor: '#F9F2FB',
      fields: [
        { key: 'alturaTotal', label: 'H. Total (m)', value: form.alturaTotal ? `${form.alturaTotal} m` : '', required: true },
        { key: 'alturaComercial', label: 'H. Com. (m)', value: form.alturaComercial ? `${form.alturaComercial} m` : '', required: true },
        { key: 'circunferencia', label: 'CAP (Circunf.)', value: form.circunferencia ? `${form.circunferencia} cm` : '', required: true },
        { key: 'diametro', label: 'DAP (Diámetro)', value: form.diametro ? `${form.diametro} cm` : '', required: true },
        { key: 'copaNS', label: 'Copa N-S', value: form.copaNS ? `${form.copaNS} m` : '', required: true },
        { key: 'copaEO', label: 'Copa E-O', value: form.copaEO ? `${form.copaEO} m` : '', required: true },
        { key: 'follaje', label: 'Follaje', value: form.follaje ? `${form.follaje}%` : '', required: true },
        { key: 'madurez', label: 'Madurez', value: toSafeText(form.madurez), required: true },
        { key: 'floracion', label: 'Floración', value: toSafeText(form.floracion), required: true },
        { key: 'fructificacion', label: 'Fructificación', value: toSafeText(form.fructificacion), required: true },
        { key: 'rectitud', label: 'Rectitud Fuste', value: toSafeText(form.rectitud), required: true },
        { key: 'espacioCrec', label: 'Espacio Crec.', value: toSafeText(form.espacioCrec), required: true },
      ],
    },
    {
      id: 'step-4',
      title: 'Salud y Fitopatología',
      icon: 'health-and-safety',
      color: '#F57C00', // Orange
      bgColor: '#FFF8F0',
      fields: [
        { key: 'fitosanitario.copa', label: 'Estado Copa', value: toSafeText(form.fitosanitario?.copa), required: true, highlight: true },
        { key: 'fito.raiz', label: 'Salud Raíz', value: toSafeText(form.fitosanitario?.raiz), required: false },
        { key: 'fito.fuste', label: 'Salud Fuste', value: toSafeText(form.fitosanitario?.fuste), required: false },
        { key: 'fito.ramas', label: 'Salud Ramas', value: toSafeText(form.fitosanitario?.ramas), required: false },
        { key: 'fito.hojas', label: 'Salud Hojas', value: toSafeText(form.fitosanitario?.hojas), required: false },
        { key: 'enfermedades', label: 'Enfermedades', value: toSafeText(form.enfermedades), required: false, highlight: true },
        { key: 'ubicEnfermedades', label: 'Ubic. Enferm.', value: toSafeText(form.ubicEnfermedades), required: false },
        { key: 'plagas', label: 'Plagas Detectadas', value: toSafeText(form.plagas), required: false, highlight: true },
        { key: 'ubicPlagas', label: 'Ubic. Plagas', value: toSafeText(form.ubicPlagas), required: false },
      ],
    },
    {
      id: 'step-5',
      title: 'Riesgos y Acciones',
      icon: 'warning',
      color: '#D32F2F', // Red
      bgColor: '#FFF5F5',
      fields: [
        { key: 'prioridadAtencion', label: 'Prioridad de Atención', value: toSafeText(form.prioridadAtencion), required: false, highlight: true },
        { key: 'problemasFisicos', label: 'Problemas Físicos', value: toSafeText(form.problemasFisicos), required: false, highlight: true },
        { key: 'riesgo.caida', label: 'Riesgo Caída', value: toSafeText(form.riesgos?.caida), required: false },
        { key: 'riesgo.construc', label: 'Afect. Construc.', value: toSafeText(form.riesgos?.construcciones), required: false },
        { key: 'riesgo.redes', label: 'Interf. Redes', value: toSafeText(form.riesgos?.redesAereas), required: false },
        { key: 'acciones', label: 'Acciones Manejo', value: toSafeText(form.acciones), required: false, highlight: true },
      ],
    },
  ]), [form]);

  const analysis = useMemo(() => {
    const sectionMissingCount: Record<string, number> = {};
    let totalMissingRequired = 0;
    sections.forEach((s) => {
      const missing = s.fields.filter((f) => f.required && isEmptyValue(f.value));
      totalMissingRequired += missing.length;
      sectionMissingCount[s.id] = missing.length;
    });
    return { totalMissingRequired, sectionMissingCount };
  }, [sections]);

  const handleExportPdf = useCallback(async () => {
    try {
      setIsExporting(true);
      const html = await generateTreeReportHtml(form);
      const result = await generateAndSharePdf(html, 'Reporte de Árbol');
      if (!result.success) showAlert({ title: 'Error', message: result.error || 'Error PDF', variant: 'error' });
    } catch (e) {
      showAlert({ title: 'Error', message: 'Fallo al exportar', variant: 'error' });
    } finally {
      setIsExporting(false);
    }
  }, [form]);

  return (
    <View style={styles.container}>
      {/* Banner Superior de Alto Contraste */}
      <View style={[styles.statusBanner, analysis.totalMissingRequired > 0 ? styles.bannerWarning : styles.bannerSuccess]}>
        <MaterialIcons 
            name={analysis.totalMissingRequired > 0 ? "report" : "verified-user"} 
            size={26} 
            color={colors.primary.white} 
        />
        <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>
                {analysis.totalMissingRequired > 0 ? 'FALTAN DATOS OBLIGATORIOS' : 'REGISTRO LISTO'}
            </Text>
        </View>
        <TouchableOpacity onPress={handleExportPdf} disabled={isExporting} style={styles.minimalPdfBtn}>
          {isExporting ? <ActivityIndicator size="small" color="#fff" /> : (
            <>
              <MaterialIcons name="picture-as-pdf" size={18} color="#fff" />
              <Text style={styles.minimalPdfText}>PDF</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.cardsWrapper}>
        {sections.map((section) => (
          <ReviewSectionCard
            key={section.id}
            section={section}
            isTablet={isTablet}
            missingCount={analysis.sectionMissingCount[section.id] || 0}
          />
        ))}

        {/* Fotos - Compactas pero visibles */}
        {form.photoUris && form.photoUris.length > 0 && (
          <View style={[styles.compactCard, { backgroundColor: '#F8F9FA', borderLeftColor: colors.primary.dark }]}>
            <View style={styles.sectionHeader}>
              <View style={styles.headerLeft}>
                <MaterialIcons name="photo-library" size={18} color={colors.primary.dark} />
                <Text style={styles.sectionTitle}>Galería de Fotos ({form.photoUris.length})</Text>
              </View>
            </View>
            <View style={{ marginTop: spacing.sm }}>
               <PhotoCarousel uris={form.photoUris} previewHeight={180} />
            </View>
          </View>
        )}

        {/* Notas - Sin truncar texto */}
        {form.comentario ? (
           <View style={[styles.compactCard, { backgroundColor: '#FFFDE7', borderLeftColor: colors.status.warning }]}>
             <View style={styles.headerLeft}>
                <MaterialIcons name="comment" size={18} color={colors.primary.dark} />
                <Text style={styles.sectionTitle}>Notas de Observación</Text>
             </View>
             <View style={styles.observationBox}>
                <Text style={styles.observationText}>{form.comentario}</Text>
             </View>
           </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.xs,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    ...shadows.sm,
  },
  bannerSuccess: {
    backgroundColor: colors.status.successDark,
  },
  bannerWarning: {
    backgroundColor: colors.status.warningDark,
  },
  bannerText: {
    marginLeft: spacing.sm,
    flex: 1,
  },
  bannerTitle: {
    color: colors.primary.white,
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.5,
  },
  minimalPdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: borderRadius.sm,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  minimalPdfText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
  cardsWrapper: {
    gap: 1, 
    paddingBottom: spacing['5xl'],
    backgroundColor: '#D1D9E0',
  },
  compactCard: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderLeftWidth: 5, // Acento de color lateral
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.base,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  errorBadge: {
    backgroundColor: colors.status.errorLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  errorBadgeText: {
    color: colors.status.errorDark,
    fontSize: 10,
    fontWeight: '900',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridItem: {
    paddingRight: spacing.xs,
    marginBottom: spacing.sm,
  },
  infoRow: {
    flexDirection: 'column',
    gap: 2,
  },
  label: {
    color: colors.text.medium,
    fontWeight: '700',
    textTransform: 'uppercase',
    fontSize: 10,
    letterSpacing: 0.3,
  },
  labelHighlight: {
    color: colors.primary.dark,
    fontSize: 11,
  },
  labelTablet: {
    fontSize: 12,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  value: {
    color: colors.text.dark,
    fontWeight: '700',
    fontSize: 16, 
    lineHeight: 20,
  },
  valueHighlight: {
    fontWeight: '900',
    fontSize: 18,
    color: '#000',
  },
  valueMissing: {
    color: colors.status.error,
    fontWeight: '900',
    fontSize: 14,
  },
  valueTablet: {
    fontSize: 19,
  },
  observationBox: {
    backgroundColor: 'rgba(0,0,0,0.03)',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginTop: spacing.xs,
  },
  observationText: {
    color: colors.text.dark,
    lineHeight: 20,
    fontSize: 14,
    fontWeight: '500',
  }
});