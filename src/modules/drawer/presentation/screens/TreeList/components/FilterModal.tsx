import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { borderRadius, spacing } from '@styles/theme';
import {
  countTrees,
  fetchTreeFilterOptions,
  type TreeFilterOptions,
  type TreeFilters,
} from '../data/treeListService';
import { LIST_COLORS, RISK_OPTIONS, STATUS_META, formatCount } from './treeListUi';

interface FilterModalProps {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: TreeFilters) => void;
  initialFilters: TreeFilters;
}

/** Máximo de opciones visibles por selector antes de pedir que se busque. */
const MAX_VISIBLE_OPTIONS = 24;
const COUNT_DEBOUNCE_MS = 250;

type Segment<T> = { label: string; value: T | undefined };

const SOURCE_SEGMENTS: Segment<TreeFilters['source']>[] = [
  { label: 'Todos', value: undefined },
  { label: 'Sincronizados', value: 'synced' },
  { label: 'Pendientes', value: 'local' },
];
const STATUS_SEGMENTS: Segment<TreeFilters['registrationStatus']>[] = [
  { label: 'Todos', value: undefined },
  { label: STATUS_META.verificado.label, value: 'verificado' },
  { label: STATUS_META.no_verificado.label, value: 'no_verificado' },
  { label: STATUS_META.en_revision.label, value: 'en_revision' },
];
const ALIVE_SEGMENTS: Segment<boolean>[] = [
  { label: 'Todos', value: undefined },
  { label: 'Vivos', value: true },
  { label: 'Muertos', value: false },
];

/**
 * Panel de filtros avanzados. Trabaja sobre un borrador y muestra cuántos árboles devolvería antes
 * de aplicarlo. Las opciones de familia/sitio/parroquia/madurez son las presentes en el inventario
 * del tenant (no el catálogo completo), con búsqueda cuando son muchas.
 */
export default function FilterModal({ visible, onClose, onApply, initialFilters }: FilterModalProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<TreeFilters>(initialFilters);
  const [options, setOptions] = useState<TreeFilterOptions | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDraft(initialFilters);
    let active = true;
    fetchTreeFilterOptions().then((result) => { if (active) setOptions(result); });
    return () => { active = false; };
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setPreviewCount(null);
    const timer = setTimeout(() => {
      countTrees(draft).then((count) => { if (active) setPreviewCount(count); }).catch(() => {});
    }, COUNT_DEBOUNCE_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [draft, visible]);

  const set = <K extends keyof TreeFilters>(key: K, value: TreeFilters[K] | undefined) =>
    setDraft((current) => {
      const next = { ...current };
      if (value === undefined || value === '') delete next[key];
      else next[key] = value;
      return next;
    });

  const handleApply = () => {
    onApply(draft);
    onClose();
  };

  const handleReset = () => {
    // La búsqueda de texto no es parte del panel: se conserva.
    setDraft(draft.search ? { search: draft.search } : {});
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.dismissArea} activeOpacity={1} onPress={onClose} accessibilityLabel="Cerrar filtros" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>Filtros</Text>
            <TouchableOpacity onPress={handleReset} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.resetText}>Restablecer</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Section title="Origen" icon="cloud-queue">
              <Segmented segments={SOURCE_SEGMENTS} value={draft.source} onChange={(v) => set('source', v)} />
            </Section>
            <Section title="Estado del registro" icon="fact-check">
              <Segmented segments={STATUS_SEGMENTS} value={draft.registrationStatus} onChange={(v) => set('registrationStatus', v)} />
            </Section>
            <Section title="Condición" icon="favorite-border">
              <Segmented segments={ALIVE_SEGMENTS} value={draft.alive} onChange={(v) => set('alive', v)} />
            </Section>
            <Section title="Nivel de riesgo" icon="warning-amber">
              <ChipOptions options={RISK_OPTIONS} value={draft.riesgo} onChange={(v) => set('riesgo', v)} />
            </Section>

            {options === null ? (
              <ActivityIndicator style={styles.optionsLoader} color={LIST_COLORS.accent} />
            ) : (
              <>
                {options.maturities.length > 0 ? (
                  <Section title="Madurez" icon="hourglass-empty">
                    <ChipOptions options={options.maturities} value={draft.madurez} onChange={(v) => set('madurez', v)} />
                  </Section>
                ) : null}
                <SearchableOptions title="Familia" icon="account-tree" options={options.families}
                  value={draft.familia} onChange={(v) => set('familia', v)} />
                <SearchableOptions title="Sitio" icon="place" options={options.sites}
                  value={draft.sitio} onChange={(v) => set('sitio', v)} />
                <SearchableOptions title="Parroquia" icon="map" options={options.parishes}
                  value={draft.parroquia} onChange={(v) => set('parroquia', v)} />
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.applyButton, previewCount === 0 && styles.applyButtonEmpty]}
              onPress={handleApply}
              accessibilityRole="button"
            >
              {previewCount === null ? (
                <ActivityIndicator size="small" color="#0F2A1C" />
              ) : (
                <Text style={styles.applyText}>
                  {previewCount === 0 ? 'Sin resultados' : `Ver ${formatCount(previewCount)} ${previewCount === 1 ? 'árbol' : 'árboles'}`}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const Section = ({ title, icon, children }: {
  title: string; icon: keyof typeof MaterialIcons.glyphMap; children: React.ReactNode;
}) => (
  <View style={styles.section}>
    <View style={styles.sectionHeader}>
      <MaterialIcons name={icon} size={15} color={LIST_COLORS.accent} />
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
    {children}
  </View>
);

function Segmented<T>({ segments, value, onChange }: {
  segments: Segment<T>[]; value: T | undefined; onChange: (value: T | undefined) => void;
}) {
  return (
    <View style={styles.segmented}>
      {segments.map((segment) => {
        const active = segment.value === value;
        return (
          <TouchableOpacity key={segment.label} style={[styles.segment, active && styles.segmentActive]}
            onPress={() => onChange(segment.value)} accessibilityRole="button" accessibilityState={{ selected: active }}>
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>{segment.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const ChipOptions = ({ options, value, onChange }: {
  options: string[]; value?: string; onChange: (value: string | undefined) => void;
}) => (
  <View style={styles.chips}>
    {options.map((option) => {
      const active = option === value;
      return (
        <TouchableOpacity key={option} style={[styles.chip, active && styles.chipActive]}
          onPress={() => onChange(active ? undefined : option)} accessibilityRole="button" accessibilityState={{ selected: active }}>
          {active ? <MaterialIcons name="check" size={13} color="#0F2A1C" /> : null}
          <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{option}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const SearchableOptions = ({ title, icon, options, value, onChange }: {
  title: string; icon: keyof typeof MaterialIcons.glyphMap; options: string[];
  value?: string; onChange: (value: string | undefined) => void;
}) => {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const needle = normalize(query.trim());
    const matches = needle ? options.filter((option) => normalize(option).includes(needle)) : options;
    const limited = matches.slice(0, MAX_VISIBLE_OPTIONS);
    // La opción elegida siempre visible aunque quede fuera del límite o de la búsqueda.
    return value && !limited.includes(value) ? [value, ...limited] : limited;
  }, [options, query, value]);

  if (options.length === 0) return null;
  const hidden = Math.max(0, options.length - MAX_VISIBLE_OPTIONS);

  return (
    <Section title={`${title} (${options.length})`} icon={icon}>
      {options.length > 8 ? (
        <View style={styles.optionSearch}>
          <MaterialIcons name="search" size={16} color={LIST_COLORS.textSubtle} />
          <TextInput style={styles.optionSearchInput} value={query} onChangeText={setQuery}
            placeholder={`Buscar ${title.toLowerCase()}…`} placeholderTextColor={LIST_COLORS.textSubtle}
            autoCorrect={false} />
        </View>
      ) : null}
      <ChipOptions options={visible} value={value} onChange={onChange} />
      {!query && hidden > 0 ? (
        <Text style={styles.moreText}>y {hidden} más: usa la búsqueda para encontrarlas.</Text>
      ) : null}
    </Section>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: '#13283A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: LIST_COLORS.cardBorder,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    color: LIST_COLORS.textStrong,
    fontSize: 20,
    fontWeight: '800',
  },
  resetText: {
    color: LIST_COLORS.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
  },
  optionsLoader: {
    marginVertical: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    color: LIST_COLORS.textMuted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: borderRadius.lg,
    backgroundColor: LIST_COLORS.surface,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: borderRadius.base,
  },
  segmentActive: {
    backgroundColor: LIST_COLORS.accent,
  },
  segmentText: {
    color: LIST_COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#0F2A1C',
    fontWeight: '800',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
    backgroundColor: LIST_COLORS.surface,
    borderWidth: 1,
    borderColor: LIST_COLORS.divider,
  },
  chipActive: {
    backgroundColor: LIST_COLORS.accent,
    borderColor: LIST_COLORS.accent,
  },
  chipText: {
    flexShrink: 1,
    color: LIST_COLORS.textStrong,
    fontSize: 12,
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#0F2A1C',
    fontWeight: '700',
  },
  optionSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 38,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.base,
    backgroundColor: LIST_COLORS.surface,
  },
  optionSearchInput: {
    flex: 1,
    color: LIST_COLORS.textStrong,
    fontSize: 13,
    paddingVertical: 0,
  },
  moreText: {
    color: LIST_COLORS.textSubtle,
    fontSize: 11,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: LIST_COLORS.divider,
  },
  cancelButton: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.lg,
    backgroundColor: LIST_COLORS.surfaceStrong,
  },
  cancelText: {
    color: LIST_COLORS.textStrong,
    fontSize: 14,
    fontWeight: '700',
  },
  applyButton: {
    flex: 2,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.lg,
    backgroundColor: LIST_COLORS.accent,
  },
  applyButtonEmpty: {
    opacity: 0.6,
  },
  applyText: {
    color: '#0F2A1C',
    fontSize: 15,
    fontWeight: '800',
  },
});
