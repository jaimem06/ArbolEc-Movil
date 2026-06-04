import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { RegisterTreeForm } from '../types';
import { SpecializedRole } from '@modules/collab/collabConstants';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles } from '@styles/theme';
import { useCollabStore } from '@store/slices/collabSlice';

interface PipelineReviewStepProps {
  form: RegisterTreeForm;
  role: NonNullable<SpecializedRole>;
}

const toSafeText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const isEmptyValue = (value: string) => value.trim() === '';

export default function PipelineReviewStep({ form, role }: PipelineReviewStepProps) {
  const { roleLocks, myName } = useCollabStore();

  const sections = useMemo(() => {
    return [
      {
        id: 'step-0',
        roles: ['georreferencial'],
        title: 'Ubicación y Sitio',
        icon: 'location-on' as keyof typeof MaterialIcons.glyphMap,
        color: '#1976D2',
        fields: [
          { label: 'Sitio', value: form.sitio, req: true },
          { label: 'Latitud', value: form.lat, req: true },
          { label: 'Longitud', value: form.lng, req: true },
          { label: 'Altitud', value: form.altitud, req: false },
        ]
      },
      {
        id: 'step-1',
        roles: ['georreferencial'],
        title: 'Identificación Taxonómica',
        icon: 'nature' as keyof typeof MaterialIcons.glyphMap,
        color: '#388E3C',
        fields: [
          { label: 'Familia', value: form.familia, req: true },
          { label: 'Especie', value: form.especie, req: true },
          { label: 'Nombre Común', value: form.nombreComun, req: true },
          { label: 'Colector', value: form.colector, req: true },
          { label: 'Estado Actual', value: form.estadoActual, req: false },
        ]
      },
      {
        id: 'step-2',
        roles: ['dasometrico'],
        title: 'Dendrometría',
        icon: 'straighten' as keyof typeof MaterialIcons.glyphMap,
        color: '#7B1FA2',
        fields: [
          { label: 'Circunferencia', value: form.circunferencia, req: true },
          { label: 'Diámetro (DAP)', value: form.diametro, req: true },
          { label: 'Altura Total', value: form.alturaTotal, req: true },
          { label: 'Altura Comercial', value: form.alturaComercial, req: true },
          { label: 'Copa N-S', value: form.copaNS, req: true },
          { label: 'Copa E-O', value: form.copaEO, req: true },
        ]
      },
      {
        id: 'step-3',
        roles: ['dasometrico', 'fitosanitario'], // Dependiendo de quién lo haga, validaremos por lock
        title: 'Características Específicas',
        icon: 'spa' as keyof typeof MaterialIcons.glyphMap,
        color: '#F57C00',
        fields: [
          { label: 'Copa (Forma)', value: form.fitosanitario?.copa, req: true },
          { label: 'Follaje', value: form.follaje, req: true },
          { label: 'Rectitud', value: form.rectitud, req: true },
          { label: 'Madurez', value: form.madurez, req: true },
        ]
      },
      {
        id: 'step-4',
        roles: ['fitosanitario'],
        title: 'Fitosanitario',
        icon: 'bug-report' as keyof typeof MaterialIcons.glyphMap,
        color: '#D32F2F',
        fields: [
          { label: 'Enfermedades', value: form.enfermedades, req: false },
          { label: 'Plagas', value: form.plagas, req: false },
          { label: 'Problemas Físicos', value: form.problemasFisicos, req: false },
        ]
      },
      {
        id: 'step-5', // Technically shared, but we can call it step-4/step-5
        roles: ['fitosanitario'],
        title: 'Riesgos',
        icon: 'warning' as keyof typeof MaterialIcons.glyphMap,
        color: '#FF8F00',
        fields: [
          { label: 'Caída', value: form.riesgos?.caida, req: true },
          { label: 'Construcciones', value: form.riesgos?.construcciones, req: true },
          { label: 'Circulación', value: form.riesgos?.circulacion, req: true },
        ]
      }
    ];
  }, [form]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerBox}>
        <MaterialIcons name="fact-check" size={24} color={colors.primary.dark} />
        <Text style={styles.headerText}>Revisión Completa</Text>
      </View>

      {sections.map(section => {
        // En lugar de basarnos en roles, nos basamos en los candados (quién es dueño real de la sección)
        const isMySection = roleLocks[section.id]?.lockedBy === myName;
        
        let missing = 0;
        if (isMySection) {
          section.fields.forEach(f => {
            if (f.req && isEmptyValue(toSafeText(f.value))) missing++;
          });
        }

        return (
          <View key={section.id} style={[styles.card, { borderLeftColor: section.color }]}>
            <View style={styles.cardHeader}>
              <MaterialIcons name={section.icon} size={20} color={section.color} />
              <Text style={[styles.cardTitle, { color: section.color }]}>{section.title}</Text>
              {missing > 0 && (
                <View style={styles.missingBadge}>
                  <Text style={styles.missingText}>Faltan {missing}</Text>
                </View>
              )}
            </View>
            <View style={styles.grid}>
              {section.fields.map((f, i) => {
                const val = toSafeText(f.value);
                const isMiss = isMySection && f.req && isEmptyValue(val);
                return (
                  <View key={i} style={styles.row}>
                    <Text style={styles.label}>{f.label}:</Text>
                    <Text style={[styles.value, isMiss && styles.valueMissing]}>
                      {isMiss ? 'Requerido' : (val || '—')}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  headerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.green,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
  },
  headerText: {
    ...globalTextStyles.heading3,
    color: colors.primary.dark,
    margin: 0,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  cardTitle: {
    ...globalTextStyles.heading3,
    flex: 1,
  },
  missingBadge: {
    backgroundColor: colors.status.error,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  missingText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  grid: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.light,
    paddingVertical: 4,
  },
  label: {
    flex: 1,
    ...globalTextStyles.bodySmall,
    color: colors.text.medium,
  },
  value: {
    flex: 2,
    ...globalTextStyles.bodySmall,
    fontWeight: 'bold',
    color: colors.text.dark,
  },
  valueMissing: {
    color: colors.status.error,
    fontStyle: 'italic',
  }
});
