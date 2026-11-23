import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { RegisterTreeForm } from '../types';
import { SpecializedRole, STEP_LABELS } from '@modules/collab/collabConstants';
import { getOwnedSteps, roleForStep, getByPath } from '@modules/collab/collabUtils';
import { useCollabStore } from '@store/slices/collabSlice';
import { REQUIRED_FIELDS, isFieldMissing } from '../data/requiredFields';
import { REGISTER_STEPS } from '../data/registerSteps';
import { COLLAB_UI, RoleBadge, collabStyles, roleMeta } from '../components/collab/collabUi';

interface PipelineReviewStepProps {
  form: RegisterTreeForm;
  role: NonNullable<SpecializedRole>;
}

const REVIEW_STEPS = [0, 1, 2, 3, 4];

const displayValue = (form: RegisterTreeForm, keyPath: string): string => {
  if (keyPath === 'photoUris') return `${(form.photoUris || []).length} fotos`;
  const value = getByPath(form, keyPath);
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

/**
 * Revisión del árbol en modo pipeline: todas las secciones a la vista, pero los faltantes solo
 * cuentan en las que son mías (por candado), para no bloquearme por la parte de otro.
 */
export default function PipelineReviewStep({ form }: PipelineReviewStepProps) {
  const { roleLocks, myName } = useCollabStore(useShallow((s) => ({ roleLocks: s.roleLocks, myName: s.myName })));

  const sections = useMemo(() => {
    const mySteps = new Set(getOwnedSteps(roleLocks, myName));
    return REVIEW_STEPS.map((step) => {
      const fields = REQUIRED_FIELDS.filter((field) => field.step === step).map((field) => ({
        ...field,
        missing: isFieldMissing(form, field),
        value: displayValue(form, field.keyPath),
      }));
      return {
        step,
        role: roleForStep(step),
        owner: roleLocks[`step-${step}`]?.lockedBy,
        mine: mySteps.has(step),
        fields,
        missing: fields.filter((f) => f.missing).length,
      };
    });
  }, [form, roleLocks, myName]);

  const myMissing = sections.filter((s) => s.mine).reduce((total, s) => total + s.missing, 0);
  const myFieldsTotal = sections.filter((s) => s.mine).reduce((total, s) => total + s.fields.length, 0);

  return (
    <View style={styles.container}>
      <View style={[styles.summary, myMissing === 0 ? styles.summaryOk : styles.summaryPending]}>
        <MaterialIcons
          name={myMissing === 0 ? 'task-alt' : 'pending-actions'}
          size={28}
          color={myMissing === 0 ? COLLAB_UI.onAccent : COLLAB_UI.warning}
        />
        <View style={styles.flex}>
          <Text style={[styles.summaryTitle, myMissing === 0 ? { color: COLLAB_UI.onAccent } : { color: COLLAB_UI.text }]}>
            {myMissing === 0 ? 'Tu parte está completa' : `Te faltan ${myMissing} de ${myFieldsTotal} campos`}
          </Text>
          <Text style={[styles.summaryText, myMissing === 0 && { color: 'rgba(15, 42, 28, 0.75)' }]}>
            {myMissing === 0
              ? 'Ya puedes completar tu sección; el resto del equipo verá el avance.'
              : 'Completa los campos marcados en tus secciones antes de terminar.'}
          </Text>
        </View>
      </View>

      {sections.map((section) => {
        const meta = section.role ? roleMeta(section.role) : null;
        const color = meta?.color ?? COLLAB_UI.subtle;
        const done = section.fields.length - section.missing;
        return (
          <View key={section.step} style={[styles.card, section.mine && { borderColor: `${color}AA` }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.stepIcon, { backgroundColor: `${color}22` }]}>
                {/* Mismo ícono que el paso en el Stepper; el rol se muestra aparte en el badge. */}
                <MaterialCommunityIcons name={REGISTER_STEPS[section.step].icon} size={18} color={color} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>{STEP_LABELS[section.step]}</Text>
                <Text style={collabStyles.caption} numberOfLines={1}>
                  {section.mine ? 'Tu sección' : section.owner ? `A cargo de ${section.owner}` : 'Sin responsable'}
                </Text>
              </View>
              {section.role ? <RoleBadge role={section.role} compact /> : null}
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${section.fields.length ? (done / section.fields.length) * 100 : 100}%`, backgroundColor: color }]} />
            </View>

            <View style={styles.fields}>
              {section.fields.map((field) => {
                const flagged = field.missing && section.mine;
                return (
                  <View key={field.keyPath} style={styles.fieldRow}>
                    <MaterialIcons
                      name={field.missing ? (flagged ? 'error-outline' : 'remove') : 'check'}
                      size={15}
                      color={field.missing ? (flagged ? COLLAB_UI.danger : COLLAB_UI.subtle) : COLLAB_UI.success}
                    />
                    <Text style={styles.fieldLabel} numberOfLines={1}>{field.label}</Text>
                    <Text
                      style={[styles.fieldValue, flagged && styles.fieldMissing, field.missing && !flagged && styles.fieldEmpty]}
                      numberOfLines={1}
                    >
                      {field.missing ? (flagged ? 'Requerido' : 'Pendiente') : field.value}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14, paddingBottom: 12 },
  flex: { flex: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18 },
  summaryOk: { backgroundColor: COLLAB_UI.accent },
  summaryPending: { backgroundColor: '#1E3B4F', borderWidth: 1, borderColor: 'rgba(251, 191, 36, 0.5)' },
  summaryTitle: { fontSize: 16, fontWeight: '800' },
  summaryText: { color: COLLAB_UI.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  card: {
    backgroundColor: '#1E3B4F', borderRadius: 18, padding: 14, gap: 10,
    borderWidth: 1.5, borderColor: 'transparent',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: COLLAB_UI.text, fontSize: 15, fontWeight: '800' },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 2 },
  fields: { gap: 6 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: { flex: 1, color: COLLAB_UI.muted, fontSize: 13 },
  fieldValue: { maxWidth: '48%', color: COLLAB_UI.text, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  fieldMissing: { color: COLLAB_UI.danger, fontStyle: 'italic' },
  fieldEmpty: { color: COLLAB_UI.subtle, fontWeight: '500' },
});
