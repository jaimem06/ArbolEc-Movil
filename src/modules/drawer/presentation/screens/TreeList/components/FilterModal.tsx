import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';
import { TreeFilters } from '../data/treeListService';
import { getLocalAllSelectData } from '../../RegisterTree/data/localSelectService';

type FilterOption = { label: string; value: any };
const uniqByValue = (arr: FilterOption[]): FilterOption[] => {
  const seen = new Set<any>();
  return arr.filter(o => (seen.has(o.value) ? false : (seen.add(o.value), true)));
};

interface FilterModalProps {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: TreeFilters) => void;
  initialFilters?: TreeFilters;
}

export default function FilterModal({
  visible,
  onClose,
  onApply,
  initialFilters = {},
}: FilterModalProps) {
  const [codigo, setCodigo] = useState(initialFilters.codigo || '');
  const [especie, setEspecie] = useState(initialFilters.especie || '');
  const [sitio, setSitio] = useState(initialFilters.sitio || '');
  const [section, setSection] = useState(initialFilters.section || '');
  const [familia, setFamilia] = useState(initialFilters.familia || '');
  const [parroquia, setParroquia] = useState(initialFilters.parroquia || '');
  const [madurez, setMadurez] = useState(initialFilters.madurez || '');
  const [riesgo, setRiesgo] = useState(initialFilters.riesgo || '');

  // Catálogos locales para los filtros (independiente del RegisterCatalogsProvider, que solo
  // envuelve el formulario de registro): carga directa desde SQLite al abrir el modal.
  const [familyOptions, setFamilyOptions] = useState<FilterOption[]>([]);
  const [parishOptions, setParishOptions] = useState<FilterOption[]>([]);
  const [siteOptions, setSiteOptions] = useState<FilterOption[]>([]);

  useEffect(() => {
    if (!visible) return;
    let mounted = true;
    (async () => {
      try {
        const data = await getLocalAllSelectData();
        if (!mounted) return;
        setFamilyOptions(uniqByValue(data.families.filter(f => f?.name).map(f => ({ label: String(f.name), value: f.id }))));
        setParishOptions(uniqByValue(data.parishes.filter(p => p?.name).map(p => ({ label: String(p.name), value: p.id }))));
        setSiteOptions(uniqByValue(data.sites.filter(s => s?.name).map(s => ({ label: String(s.name), value: String(s.name) }))));
      } catch (e) {
        console.warn('FilterModal: error cargando catálogos locales', e);
      }
    })();
    return () => { mounted = false; };
  }, [visible]);

  const madurezOptions = ['Recién plantado', 'Joven', 'Maduro', 'Senescente'];
  const riesgoOptions = ['Bajo', 'Medio', 'Alto', 'Extremo'];

  const handleClear = () => {
    setCodigo('');
    setEspecie('');
    setSitio('');
    setSection('');
    setFamilia('');
    setParroquia('');
    setMadurez('');
    setRiesgo('');
    onApply({});
  };

  const handleApply = () => {
    const filters: TreeFilters = {};
    if (codigo.trim()) filters.codigo = codigo.trim();
    if (especie.trim()) filters.especie = especie.trim();
    if (sitio) filters.sitio = sitio;
    if (section) filters.section = section;
    if (familia) filters.familia = familia;
    if (parroquia) filters.parroquia = parroquia;
    if (madurez) filters.madurez = madurez;
    if (riesgo) filters.riesgo = riesgo;
    onApply(filters);
    onClose();
  };

  const renderSection = (label: string, icon: any, children: React.ReactNode) => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <MaterialIcons name={icon} size={14} color={colors.primary.green} />
        <Text style={styles.sectionLabel}>{label}</Text>
      </View>
      {children}
    </View>
  );

  const renderChips = (options: string[], selectedValue: string, onSelect: (v: string) => void) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
      {options.map(opt => (
        <TouchableOpacity
          key={opt}
          style={[styles.miniChip, selectedValue === opt && styles.miniChipActive]}
          onPress={() => onSelect(selectedValue === opt ? '' : opt)}
        >
          <Text style={[styles.miniChipText, selectedValue === opt && styles.miniChipTextActive]}>
            {opt}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity 
          style={styles.dismissArea} 
          activeOpacity={1} 
          onPress={onClose} 
        />
        <View style={styles.content}>
          <View style={styles.dragHandle} />
          
          <View style={styles.header}>
            <Text style={styles.title}>Filtros</Text>
            <TouchableOpacity onPress={handleClear} style={styles.clearHeaderBtn}>
              <Text style={styles.clearHeaderText}>Limpiar todo</Text>
            </TouchableOpacity>
          </View>

          <ScrollView 
            style={styles.body} 
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: spacing.xl * 2 }}
          >
            <View style={styles.inputRow}>
              <View style={styles.inputBox}>
                <TextInput
                  style={styles.slimInput}
                  placeholder="Código"
                  placeholderTextColor={colors.text.tertiary}
                  value={codigo}
                  onChangeText={setCodigo}
                  autoCapitalize="characters"
                />
              </View>
              <View style={[styles.inputBox, { flex: 2 }]}>
                <TextInput
                  style={styles.slimInput}
                  placeholder="Especie"
                  placeholderTextColor={colors.text.tertiary}
                  value={especie}
                  onChangeText={setEspecie}
                />
              </View>
            </View>

            {renderSection('Familia', 'account-tree', renderChips(
                Array.from(new Set(familyOptions.map(o => String(o.label)))).slice(0, 15), 
                familia, 
                setFamilia
            ))}
            {renderSection('Parroquia', 'map', renderChips(
                Array.from(new Set(parishOptions.map(o => String(o.label)))), 
                parroquia, 
                setParroquia
            ))}
            {renderSection('Ubicación', 'location-on', renderChips(
                Array.from(new Set(siteOptions.map(o => String(o.label)))).slice(0, 12), 
                sitio, 
                setSitio
            ))}
            {renderSection('Madurez', 'hourglass-empty', renderChips(madurezOptions, madurez, setMadurez))}
            {renderSection('Riesgo', 'warning', renderChips(riesgoOptions, riesgo, setRiesgo))}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity onPress={handleApply} style={styles.applyBtn}>
              <Text style={styles.applyText}>Aplicar Filtros</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  content: {
    backgroundColor: colors.primary.dark,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    maxHeight: '75%',
    ...shadows.lg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  dragHandle: {
    width: 36,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.white,
    letterSpacing: 0.5,
  },
  clearHeaderBtn: {
    padding: spacing.xs,
  },
  clearHeaderText: {
    fontSize: 12,
    color: colors.primary.green,
    fontWeight: '700',
    opacity: 0.9,
  },
  body: {
    padding: spacing.lg,
  },
  inputRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  inputBox: {
    flex: 1,
  },
  slimInput: {
    height: 38,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.md,
    color: colors.text.white,
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  section: {
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.xs,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  chipScroll: {
    gap: spacing.xs,
    paddingBottom: 4,
  },
  miniChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  miniChipActive: {
    backgroundColor: colors.primary.green,
    borderColor: colors.primary.green,
  },
  miniChipText: {
    fontSize: 12,
    color: colors.text.secondary,
    fontWeight: '600',
  },
  miniChipTextActive: {
    color: colors.primary.dark,
    fontWeight: '800',
  },
  footer: {
    padding: spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? spacing.xl : spacing.lg,
    backgroundColor: colors.primary.dark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  applyBtn: {
    height: 48,
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.sm,
  },
  applyText: {
    fontSize: 15,
    color: colors.primary.dark,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
