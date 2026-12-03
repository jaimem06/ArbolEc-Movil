import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
// Gestos con gesture-handler y `.runOnJS(true)` (callbacks en el hilo JS, sin worklets/reanimated): la
// detección es nativa y convive con el scroll del cuerpo, a diferencia de un PanResponder, que en
// Android pierde el gesto frente al ScrollView.
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { borderRadius, spacing } from '@styles/theme';
import { dismissDuration, shouldDismiss } from '@utils/swipeToDismiss';
import {
  countTrees,
  fetchTreeFilterOptions,
  type TreeFilterOptions,
  type TreeFilters,
} from '../data/treeListService';
import { LIST_COLORS, RISK_OPTIONS, STATUS_META, formatCount, getRiskColor } from './treeListUi';

interface FilterModalProps {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: TreeFilters) => void;
  initialFilters: TreeFilters;
  /** La pantalla está descargando el inventario: el conteo se pospone hasta que termine. */
  inventoryRefreshing?: boolean;
  /** Cambia cuando el inventario local se actualizó: recalcula opciones y conteo. */
  inventoryRevision?: number;
}

/** Máximo de opciones visibles por selector antes de pedir que se busque. */
const MAX_VISIBLE_OPTIONS = 24;
const COUNT_DEBOUNCE_MS = 250;
/** Fracción de la pantalla que ocupa la hoja. Altura fija: no cambia al cargar las opciones. */
const SHEET_HEIGHT_RATIO = 0.86;
const OPEN_MS = 260;
const CLOSE_MS = 200;
/** Orden de severidad de los niveles de riesgo (semáforo). Otros valores van al final. */
const RISK_SEVERITY = ['bajo', 'medio', 'alto'];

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

const sortBySeverity = (levels: string[]): string[] =>
  [...levels].sort((a, b) => {
    const ia = RISK_SEVERITY.indexOf(a.trim().toLowerCase());
    const ib = RISK_SEVERITY.indexOf(b.trim().toLowerCase());
    return (ia === -1 ? RISK_SEVERITY.length : ia) - (ib === -1 ? RISK_SEVERITY.length : ib);
  });

/**
 * Panel de filtros avanzados. Trabaja sobre un borrador y muestra cuántos árboles devolvería antes
 * de aplicarlo. Las opciones de parroquia/problemas/riesgos son las presentes en el
 * inventario local (no el catálogo completo). Hoja de altura fija que se cierra deslizando hacia
 * abajo, tocando el fondo o con el botón atrás.
 *
 * Es una capa absoluta dentro de la pantalla (como el menú lateral), no un `Modal` de RN: en Android
 * el Modal mide su ventana después de mostrarse la primera vez y el contenido anclado abajo saltaba.
 */
export default function FilterModal({
  visible, onClose, onApply, initialFilters, inventoryRefreshing = false, inventoryRevision = 0,
}: FilterModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // Alto conocido antes del primer render (sin onLayout): la hoja nace ya en su posición.
  const sheetHeight = Math.round((windowHeight - insets.top) * SHEET_HEIGHT_RATIO);

  const [draft, setDraft] = useState<TreeFilters>(initialFilters);
  const [options, setOptions] = useState<TreeFilterOptions | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);

  // La hoja sigue montada mientras se anima la salida; `visible` del padre manda.
  const [shown, setShown] = useState(visible);
  const translateY = useRef(new Animated.Value(0)).current;
  // El fondo oscuro sigue a la hoja: se aclara en proporción a lo que baja (también al arrastrar).
  const backdropOpacity = useMemo(
    () => translateY.interpolate({ inputRange: [0, sheetHeight], outputRange: [1, 0], extrapolate: 'clamp' }),
    [translateY, sheetHeight],
  );
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      setShown(true);
      translateY.setValue(sheetHeight);
      Animated.timing(translateY, { toValue: 0, duration: OPEN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    // Cierre pedido por el padre (Cancelar, Aplicar, fondo, botón atrás). Si la hoja ya salió por el
    // gesto, `shown` es false y no hay nada que animar.
    if (!shown) return;
    Animated.timing(translateY, { toValue: sheetHeight, duration: CLOSE_MS, easing: Easing.in(Easing.quad), useNativeDriver: true })
      .start(({ finished }) => { if (finished) setShown(false); });
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deslizar hacia abajo cierra la hoja desde cualquier punto: asa, encabezado, cuerpo (solo cuando su
  // scroll está arriba) o pie. El gesto corre a la vez que el scroll; la hoja empieza a seguir al dedo
  // en el momento en que el scroll está en el tope y el movimiento es hacia abajo.
  const scrollRef = useRef<ScrollView>(null);
  const scrollAtTopRef = useRef(true);
  const anchorYRef = useRef<number | null>(null);
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollAtTopRef.current = event.nativeEvent.contentOffset.y <= 1;
  }, []);
  const springBack = useCallback(() => {
    Animated.spring(translateY, { toValue: 0, tension: 120, friction: 9, useNativeDriver: true }).start();
  }, [translateY]);
  // Salida continuada desde donde quedó el dedo y a su velocidad: sin esperar al re-render del padre
  // (eso producía una pausa a mitad de camino). Al terminar se desmonta y se avisa al padre.
  const dismissFromGesture = useCallback((dy: number, vy: number) => {
    const duration = dismissDuration(sheetHeight - dy, Math.max(vy, 0));
    Animated.timing(translateY, { toValue: sheetHeight, duration, easing: Easing.linear, useNativeDriver: true })
      .start(({ finished }) => {
        if (!finished) return;
        setShown(false);
        onCloseRef.current();
      });
  }, [sheetHeight, translateY]);
  const panGesture = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY(8)
    .simultaneousWithExternalGesture(scrollRef)
    .onStart(() => { anchorYRef.current = null; })
    .onUpdate((event) => {
      if (anchorYRef.current === null) {
        if (!scrollAtTopRef.current || event.translationY <= 0) return;
        anchorYRef.current = event.translationY;
      }
      translateY.setValue(Math.max(0, event.translationY - anchorYRef.current));
    })
    .onEnd((event) => {
      const anchor = anchorYRef.current;
      anchorYRef.current = null;
      if (anchor === null) return;
      // La velocidad de gesture-handler viene en px/s; las reglas de swipeToDismiss usan dp/ms.
      const dy = event.translationY - anchor;
      const vy = event.velocityY / 1000;
      if (shouldDismiss({ dy, vy }, sheetHeight)) dismissFromGesture(dy, vy);
      else springBack();
    })
    .onFinalize((_, success) => { if (!success) springBack(); }), [sheetHeight, translateY, springBack, dismissFromGesture]);

  useEffect(() => {
    if (!visible) return;
    setDraft(initialFilters);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Botón atrás de Android: cierra la hoja en lugar de salir de la pantalla.
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onCloseRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [visible]);

  useEffect(() => {
    if (!visible || inventoryRefreshing) return;
    let active = true;
    fetchTreeFilterOptions().then((result) => { if (active) setOptions(result); });
    return () => { active = false; };
  }, [visible, inventoryRefreshing, inventoryRevision]);

  useEffect(() => {
    if (!visible) return;
    setPreviewCount(null);
    if (inventoryRefreshing) return;
    let active = true;
    const timer = setTimeout(() => {
      countTrees(draft).then((count) => { if (active) setPreviewCount(count); }).catch(() => {});
    }, COUNT_DEBOUNCE_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [draft, visible, inventoryRefreshing, inventoryRevision]);

  const set = <K extends keyof TreeFilters>(key: K, value: TreeFilters[K] | undefined) =>
    setDraft((current) => {
      const next = { ...current };
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) delete next[key];
      else next[key] = value;
      return next;
    });

  // Problemas físicos: multiselección (se combinan con O, como en la web).
  const togglePhysicalProblem = (problem: string) => {
    const current = draft.problemasFisicos ?? [];
    set('problemasFisicos', current.includes(problem) ? current.filter((p) => p !== problem) : [...current, problem]);
  };
  // Riesgos potenciales: cada riesgo elegido es una fila (se combinan con Y) con su propio nivel.
  const toggleRisk = (tipo: string) => {
    const current = draft.riesgos ?? [];
    set('riesgos', current.some((r) => r.tipo === tipo) ? current.filter((r) => r.tipo !== tipo) : [...current, { tipo }]);
  };
  const setRiskLevel = (tipo: string, nivel: string | undefined) => {
    set('riesgos', (draft.riesgos ?? []).map((r) => (r.tipo === tipo ? (nivel ? { tipo, nivel } : { tipo }) : r)));
  };
  const selectedRisks = (draft.riesgos ?? [])
    .map((r) => ({ ...r, option: options?.riskTypes.find((type) => type.label === r.tipo) }))
    .filter((r) => r.option && r.option.levels.length > 0);

  const handleApply = () => {
    onApply(draft);
    onClose();
  };

  const handleReset = () => {
    // La búsqueda de texto no es parte del panel: se conserva.
    setDraft(draft.search ? { search: draft.search } : {});
  };

  const activeCount = Object.keys(draft).filter((key) => key !== 'search').length;
  const applyDisabled = inventoryRefreshing || previewCount === null;

  if (!shown) return null;

  return (
    <View style={styles.root}>
        <Animated.View pointerEvents="none" style={[styles.backdrop, { opacity: backdropOpacity }]} />
        <TouchableOpacity style={styles.dismissArea} activeOpacity={1} onPress={onClose} accessibilityLabel="Cerrar filtros" />
        <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.sheet, { height: sheetHeight, transform: [{ translateY }] }]}>
          <View style={styles.dragZone}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={styles.headerTitles}>
                <Text style={styles.title}>Filtros</Text>
                <Text style={styles.subtitle}>
                  {activeCount === 0 ? 'Sin filtros activos' : `${activeCount} ${activeCount === 1 ? 'filtro activo' : 'filtros activos'}`}
                </Text>
              </View>
              <TouchableOpacity onPress={handleReset} style={styles.resetButton} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button">
                <MaterialIcons name="restart-alt" size={16} color={LIST_COLORS.accent} />
                <Text style={styles.resetText}>Restablecer</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView ref={scrollRef} style={styles.body} contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            onScroll={handleScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never">
            {inventoryRefreshing ? (
              <View style={styles.notice}>
                <ActivityIndicator size="small" color={LIST_COLORS.accent} />
                <Text style={styles.noticeText}>Actualizando el inventario del cantón. El conteo se calculará al terminar.</Text>
              </View>
            ) : null}

            <Section title="Origen" icon="cloud-queue" first>
              <Segmented segments={SOURCE_SEGMENTS} value={draft.source} onChange={(v) => set('source', v)} />
            </Section>
            <Section title="Estado del registro" icon="fact-check">
              <Segmented segments={STATUS_SEGMENTS} value={draft.registrationStatus} onChange={(v) => set('registrationStatus', v)} />
            </Section>
            <Section title="Condición" icon="favorite-border">
              <Segmented segments={ALIVE_SEGMENTS} value={draft.alive} onChange={(v) => set('alive', v)} />
            </Section>
            <Section title="Nivel de riesgo" icon="warning-amber">
              <RiskLevelSelector levels={RISK_OPTIONS} value={draft.riesgo} onChange={(v) => set('riesgo', v)} />
            </Section>

            {options === null ? (
              <ActivityIndicator style={styles.optionsLoader} color={LIST_COLORS.accent} />
            ) : (
              <>
                {options.physicalProblems.length > 0 ? (
                  <Section title="Problemas físicos" icon="healing"
                    hint="Elige uno o varios: se muestran los árboles que tengan cualquiera de ellos.">
                    <MultiChipOptions options={options.physicalProblems} values={draft.problemasFisicos ?? []}
                      onToggle={togglePhysicalProblem} />
                  </Section>
                ) : null}
                {options.riskTypes.length > 0 ? (
                  <Section title="Riesgos potenciales" icon="report-problem"
                    hint="Cada riesgo elegido debe cumplirse; sin nivel, basta con que esté evaluado.">
                    <MultiChipOptions options={options.riskTypes.map((type) => type.label)}
                      values={(draft.riesgos ?? []).map((r) => r.tipo)} onToggle={toggleRisk} />
                    {selectedRisks.map((risk) => (
                      <View key={risk.tipo} style={styles.subSection}>
                        <Text style={styles.subSectionTitle}>Nivel de {risk.tipo.toLowerCase()}</Text>
                        <RiskLevelSelector levels={sortBySeverity(risk.option!.levels)} value={risk.nivel}
                          onChange={(v) => setRiskLevel(risk.tipo, v)} />
                      </View>
                    ))}
                  </Section>
                ) : null}
                <SearchableOptions title="Parroquia" icon="map" options={options.parishes}
                  value={draft.parroquia} onChange={(v) => set('parroquia', v)} />
              </>
            )}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.applyButton, (applyDisabled || previewCount === 0) && styles.applyButtonMuted]}
              onPress={handleApply}
              disabled={applyDisabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: applyDisabled }}
            >
              {applyDisabled ? (
                <View style={styles.applyLoading}>
                  <ActivityIndicator size="small" color="#0F2A1C" />
                  {inventoryRefreshing ? <Text style={styles.applyText}>Actualizando…</Text> : null}
                </View>
              ) : (
                <Text style={styles.applyText}>
                  {previewCount === 0 ? 'Sin resultados' : `Ver ${formatCount(previewCount)} ${previewCount === 1 ? 'árbol' : 'árboles'}`}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
        </GestureDetector>
    </View>
  );
}

const Section = ({ title, icon, hint, first, children }: {
  title: string; icon: keyof typeof MaterialIcons.glyphMap; hint?: string; first?: boolean; children: React.ReactNode;
}) => (
  <View style={[styles.section, first && styles.sectionFirst]}>
    <View style={styles.sectionHeader}>
      <MaterialIcons name={icon} size={16} color={LIST_COLORS.accent} />
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
    {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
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

/** Niveles de riesgo como semáforo: botones de igual ancho con el color del nivel. */
const RiskLevelSelector = ({ levels, value, onChange }: {
  levels: string[]; value?: string; onChange: (value: string | undefined) => void;
}) => (
  <View style={styles.riskRow}>
    {levels.map((level) => {
      const active = level === value;
      const color = getRiskColor(level) ?? LIST_COLORS.info;
      return (
        <TouchableOpacity
          key={level}
          style={[styles.riskButton, { borderColor: active ? color : `${color}66`, backgroundColor: active ? color : `${color}1A` }]}
          onPress={() => onChange(active ? undefined : level)}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
        >
          <View style={[styles.riskDot, { backgroundColor: active ? '#0F2A1C' : color }]} />
          <Text style={[styles.riskText, { color: active ? '#0F2A1C' : color }]} numberOfLines={1}>{level}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const ChipOptions = ({ options, value, onChange }: {
  options: string[]; value?: string; onChange: (value: string | undefined) => void;
}) => (
  <View style={styles.chips}>
    {options.map((option) => {
      const active = option === value;
      return (
        <TouchableOpacity key={option} style={[styles.chip, active && styles.chipActive]}
          onPress={() => onChange(active ? undefined : option)} accessibilityRole="button" accessibilityState={{ selected: active }}>
          {active ? <MaterialIcons name="check" size={14} color="#0F2A1C" /> : null}
          <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{option}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const MultiChipOptions = ({ options, values, onToggle }: {
  options: string[]; values: string[]; onToggle: (value: string) => void;
}) => (
  <View style={styles.chips}>
    {options.map((option) => {
      const active = values.includes(option);
      return (
        <TouchableOpacity key={option} style={[styles.chip, active && styles.chipActive]}
          onPress={() => onToggle(option)} accessibilityRole="checkbox" accessibilityState={{ checked: active }}>
          <MaterialIcons name={active ? 'check-box' : 'check-box-outline-blank'} size={15}
            color={active ? '#0F2A1C' : LIST_COLORS.textSubtle} />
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
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#13283A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: LIST_COLORS.cardBorder,
    overflow: 'hidden',
  },
  dragZone: {
    paddingBottom: spacing.xs,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    marginTop: spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerTitles: {
    gap: 2,
  },
  title: {
    color: LIST_COLORS.textStrong,
    fontSize: 21,
    fontWeight: '800',
  },
  subtitle: {
    color: LIST_COLORS.textSubtle,
    fontSize: 12,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(160, 230, 126, 0.12)',
  },
  resetText: {
    color: LIST_COLORS.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.3)',
  },
  noticeText: {
    flex: 1,
    color: LIST_COLORS.textStrong,
    fontSize: 12,
    lineHeight: 17,
  },
  optionsLoader: {
    marginVertical: spacing.lg,
  },
  section: {
    gap: spacing.base,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: LIST_COLORS.divider,
  },
  sectionFirst: {
    paddingTop: 0,
    borderTopWidth: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  sectionTitle: {
    color: LIST_COLORS.textMuted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sectionHint: {
    color: LIST_COLORS.textSubtle,
    fontSize: 11,
    lineHeight: 15,
    marginTop: -4,
  },
  subSection: {
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingLeft: spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: LIST_COLORS.divider,
  },
  subSectionTitle: {
    color: LIST_COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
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
    paddingVertical: 9,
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
  riskRow: {
    flexDirection: 'row',
    gap: spacing.base,
  },
  riskButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
  },
  riskDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  riskText: {
    fontSize: 13,
    fontWeight: '800',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.base,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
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
    backgroundColor: '#13283A',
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
  applyButtonMuted: {
    opacity: 0.6,
  },
  applyLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  applyText: {
    color: '#0F2A1C',
    fontSize: 15,
    fontWeight: '800',
  },
});
