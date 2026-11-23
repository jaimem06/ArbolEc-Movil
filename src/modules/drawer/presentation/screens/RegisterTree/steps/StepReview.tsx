import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import PhotoCarousel from '@components/PhotoCarousel/PhotoCarousel';
import { showAlert } from '@components/Alerts';
import { globalTextStyles, colors, spacing, borderRadius, shadows, typography } from '@styles/theme';
import { RegisterTreeForm } from '../types';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { generateTreeReportHtml, generateAndSharePdf } from '@utils/pdfExport';
import { REGISTER_STEP_BY_ID } from '../data/registerSteps';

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

// Cada sección de la revisión es un paso del formulario: mismo título, ícono y color que en el
// Stepper (data/registerSteps.ts), para que el usuario sepa a qué paso volver a corregir.
type ReviewSection = {
  id: string;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  fields: ReviewField[];
  color: string;
  bgColor: string;
};

const toSafeText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const isEmptyValue = (value: string) => value.trim() === '';

const getDynamicItemWidth = (contentLength: number, isTablet?: boolean) => {
  if (contentLength > 56) return '100%';
  if (contentLength > 30) return isTablet ? '48%' : '100%';
  return isTablet ? '31.8%' : '48.5%';
};

const InfoRow = ({ label, value, isTablet, isMissing, isEven }: { label: string; value: string | undefined, isTablet?: boolean; isMissing?: boolean; isEven?: boolean }) => {
  const safeValue = value?.trim() ? value : '—';
  const contentLength = `${label}${safeValue}`.length;
  const dynamicWidth = getDynamicItemWidth(contentLength, isTablet);
  const isLongContent = contentLength > 56;
  const isDarkBg = isEven;

  return (
    <View style={[
      styles.infoRow,
      { width: dynamicWidth as any },
      isDarkBg && styles.infoRowDark,
      isLongContent && { width: '100%' }
    ]}>
      <Text style={[styles.label, isTablet && styles.labelTablet]}>
        {label}
      </Text>
      <View style={styles.valueRow}>
        {isMissing && <MaterialIcons name="error" size={14} color={colors.status.error} style={{ marginRight: 4, marginTop: 1 }} />}
        <Text
          style={[
            styles.value,
            isTablet && styles.valueTablet,
            isMissing && styles.valueMissing
          ]}
          numberOfLines={isLongContent ? undefined : 1}
        >
          {safeValue}
        </Text>
      </View>
    </View>
  );
};

// --- Componente: Tarjeta de Sección con Grid (VERSIÓN MEJORADA) ---
const ReviewSectionCard = ({ section, isTablet, missingCount }: { section: ReviewSection; isTablet?: boolean; missingCount: number }) => (
  <View style={[styles.compactCard, { borderLeftColor: section.color }]}>
    <View style={styles.sectionHeader}>
      <View style={styles.headerLeft}>
        <MaterialCommunityIcons name={section.icon} size={isTablet ? 22 : 20} color={section.color} />
        <Text style={[styles.sectionTitle, { color: section.color }]}>{section.title}</Text>
      </View>
      {missingCount > 0 && (
        <View style={styles.errorBadge}>
          <Text style={styles.errorBadgeText}>Faltan: {missingCount}</Text>
        </View>
      )}
    </View>

    <View style={styles.gridContainer}>
      {section.fields.map((field, idx) => (
        <InfoRow
          key={field.key}
          label={field.label}
          value={field.value}
          isTablet={isTablet}
          isMissing={field.required && isEmptyValue(field.value)}
          isEven={idx % 2 !== 0}
        />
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
      id: REGISTER_STEP_BY_ID.location.id,
      title: REGISTER_STEP_BY_ID.location.label,
      icon: REGISTER_STEP_BY_ID.location.icon,
      color: REGISTER_STEP_BY_ID.location.color,
      bgColor: '#F0F7FF',
      fields: [
        { key: 'sitio', label: 'Nombre del Sitio', value: toSafeText(form.sitio), required: true, highlight: true },
        { key: 'lat', label: 'Latitud', value: toSafeText(form.lat), required: true },
        { key: 'lng', label: 'Longitud', value: toSafeText(form.lng), required: true },
        { key: 'altitud', label: 'Altitud', value: form.altitud ? `${form.altitud} msnm` : '', required: false },
        { key: 'ref', label: 'Ref. Ubicación', value: toSafeText(form.referencia_ubicacion), required: false, highlight: true },
      ],
    },
    {
      id: REGISTER_STEP_BY_ID.info.id,
      title: REGISTER_STEP_BY_ID.info.label,
      icon: REGISTER_STEP_BY_ID.info.icon,
      color: REGISTER_STEP_BY_ID.info.color,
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
      id: REGISTER_STEP_BY_ID.measure.id,
      title: REGISTER_STEP_BY_ID.measure.label,
      icon: REGISTER_STEP_BY_ID.measure.icon,
      color: REGISTER_STEP_BY_ID.measure.color,
      bgColor: '#F9F2FB',
      fields: [
        { key: 'alturaTotal', label: 'H. Total (m)', value: form.alturaTotal ? `${form.alturaTotal} m` : '', required: true },
        { key: 'alturaComercial', label: 'H. Com. (m)', value: form.alturaComercial ? `${form.alturaComercial} m` : '', required: true },
        { key: 'circunferencia', label: 'CAP (Circunf.)', value: form.circunferencia ? `${form.circunferencia} cm` : '', required: true },
        { key: 'diametro', label: 'DAP (Diámetro)', value: form.diametro ? `${form.diametro} cm` : '', required: true },
        { key: 'copaNS', label: 'Copa N-S', value: form.copaNS ? `${form.copaNS} m` : '', required: true },
        { key: 'copaEO', label: 'Copa E-O', value: form.copaEO ? `${form.copaEO} m` : '', required: true },
        { key: 'inclArbol', label: 'Inclinación', value: form.inclArbol ? `${form.inclArbol}°` : '', required: true },
        { key: 'compInclArbol', label: 'Compensación', value: form.compInclArbol ? `${form.compInclArbol} m` : '', required: true },
        { key: 'follaje', label: 'Follaje', value: form.follaje ? `${form.follaje}%` : '', required: true },
        { key: 'madurez', label: 'Madurez', value: toSafeText(form.madurez), required: true },
        { key: 'floracion', label: 'Floración', value: toSafeText(form.floracion), required: true },
        { key: 'fructificacion', label: 'Fructificación', value: toSafeText(form.fructificacion), required: true },
        { key: 'rectitud', label: 'Rectitud Fuste', value: toSafeText(form.rectitud), required: true },
        { key: 'espacioCrec', label: 'Espacio Crec.', value: toSafeText(form.espacioCrec), required: true },
      ],
    },
    {
      id: REGISTER_STEP_BY_ID.phyto.id,
      title: REGISTER_STEP_BY_ID.phyto.label,
      icon: REGISTER_STEP_BY_ID.phyto.icon,
      color: REGISTER_STEP_BY_ID.phyto.color,
      bgColor: '#FFF8F0',
      fields: [
        { key: 'fitosanitario.copa', label: 'Estado Copa', value: toSafeText(form.fitosanitario?.copa), required: true, highlight: true },
        { key: 'fito.tipoEnf', label: 'Tipo Enfermedad', value: toSafeText(form.tipoEnfermedad), required: false },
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
      id: REGISTER_STEP_BY_ID.risk.id,
      title: REGISTER_STEP_BY_ID.risk.label,
      icon: REGISTER_STEP_BY_ID.risk.icon,
      color: REGISTER_STEP_BY_ID.risk.color,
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
        {/* Fotos - Compactas pero visibles (Ubicado al principio) */}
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

        {sections.map((section) => (
          <ReviewSectionCard
            key={section.id}
            section={section}
            isTablet={isTablet}
            missingCount={analysis.sectionMissingCount[section.id] || 0}
          />
        ))}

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
    gap: spacing.sm,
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
    gap: spacing.sm,
    paddingBottom: spacing['5xl'],
  },
  compactCard: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: '#fff',
    borderLeftWidth: 4,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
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
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  infoRow: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    marginBottom: 2,
  },
  infoRowDark: {
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
  label: {
    color: colors.text.medium,
    fontWeight: '700',
    textTransform: 'uppercase',
    fontSize: 9,
    letterSpacing: 0.3,
  },
  labelTablet: {
    fontSize: 11,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -2,
  },
  value: {
    color: colors.text.dark,
    fontWeight: '700',
    fontSize: 14,
  },
  valueMissing: {
    color: colors.status.error,
    fontWeight: '800',
  },
  valueTablet: {
    fontSize: 17,
  },
  observationBox: {
    backgroundColor: 'rgba(0,0,0,0.03)',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginTop: spacing.xs,
  },
  observationText: {
    color: colors.text.dark,
    lineHeight: 18,
    fontSize: 13,
    fontWeight: '500',
  }
});