import React from 'react';
import { Text, View, StyleSheet, ActivityIndicator, LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import BifurcacionesField from '../components/BifurcacionesField';
import SliderInput from '../components/SliderInput';
import { useStep3Selects } from '../hooks/useStep3Selects';
import { getSuggestedCrownVariantByMeasurements, matchCrownVariantFromLabel } from '../utils/crownSuggestion';
import {
  getDefaultFruitingVariantForFlowering,
  matchFloweringVariantFromLabel,
  matchFruitingVariantFromLabel,
  getFloweringToneForFruiting,
  getFruitingToneForFlowering,
} from '../utils/phenologySuggestion';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

// Paso 3: Registro de árbol para Mediciones avanzadas
export default function StepAdvanceMeasurement({
  form, setF, setPicker, useOnlineCatalogs = false, onFieldLayout
}: any) {
  const {
    loading,
    error,
    madurezOptions,
    floracionOptions,
    fructificacionOptions,
    rectitudOptions,
    espacioCrecOptions,
    estadoCopaLabel,
    estadoCopaOptions
  } = useStep3Selects(useOnlineCatalogs);

  const { isTablet } = useScreenDimensions();

  const PI = 3.14159265358979323846;

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  // Normaliza texto numérico: coma → punto, descarta no-numéricos y colapsa múltiples puntos. Estandariza
  // el separador decimal (el backend y los cálculos esperan punto).
  const normalizeDecimalText = (text: string) => {
    const normalized = text.replace(',', '.').replace(/[^0-9.]/g, '');
    const [integerPart, ...decimalParts] = normalized.split('.');
    if (decimalParts.length === 0) return integerPart;
    return `${integerPart}.${decimalParts.join('')}`;
  };

  const parsePositiveDecimal = (value: unknown): number | null => {
    const normalized = String(value ?? '').trim().replace(',', '.');
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const handleChangeCircunferencia = (raw: string) => {
    const text = normalizeDecimalText(raw);
    setF('circunferencia', text);
    const val = parseFloat(text);
    if (!isNaN(val) && val !== 0) {
      // Diameter = Circumference / Pi
      const diametro = (val / PI).toFixed(2);
      setF('diametro', diametro);
    } else if (text === '') {
      setF('diametro', '');
    }
  };

  const handleChangeDiametro = (raw: string) => {
    const text = normalizeDecimalText(raw);
    setF('diametro', text);
    const val = parseFloat(text);
    if (!isNaN(val) && val !== 0) {
      // Circumference = Diameter * Pi
      const circ = (val * PI).toFixed(2);
      setF('circunferencia', circ);
    } else if (text === '') {
      setF('circunferencia', '');
    }
  };

  // Copa-auto: sugiere el estado de copa según la asimetría copa N-S vs E-O y lo aplica mientras el
  // usuario no lo cambie manualmente. El guard (ref) solo pisa el campo vacío o su propia sugerencia
  // anterior; si el usuario elige otra opción, no se sobreescribe.
  const lastAutoCopaSuggestionRef = React.useRef('');
  const suggestedCopaValue = React.useMemo(() => {
    const variant = getSuggestedCrownVariantByMeasurements(form.copaNS, form.copaEO);
    if (!variant) return undefined;
    // Cada opción se casa con su variante por keyword (sin tildes, orden poco→simetr); se elige la que
    // corresponde a la variante sugerida, evitando la colisión "Poco simétrica" ↔ "Simétrica".
    const option = estadoCopaOptions.find(
      (o: { label: string; value: any }) => matchCrownVariantFromLabel(o.label) === variant,
    );
    return typeof option?.value === 'string' ? option.value : undefined;
  }, [estadoCopaOptions, form.copaNS, form.copaEO]);

  React.useEffect(() => {
    const currentValue = form.fitosanitario?.copa || '';
    const lastAutoSuggestion = lastAutoCopaSuggestionRef.current;
    if (typeof suggestedCopaValue !== 'string' || suggestedCopaValue.trim() === '') {
      // Sin sugerencia (falta alguna medida): si el valor actual venía de la sugerencia automática, lo
      // limpiamos; si es manual, se respeta.
      if (lastAutoSuggestion && currentValue === lastAutoSuggestion) {
        lastAutoCopaSuggestionRef.current = '';
        setF('fitosanitario.copa', '');
      }
      return;
    }
    if (currentValue === suggestedCopaValue) {
      lastAutoCopaSuggestionRef.current = suggestedCopaValue;
      return;
    }
    if (currentValue === '' || currentValue === lastAutoSuggestion) {
      lastAutoCopaSuggestionRef.current = suggestedCopaValue;
      setF('fitosanitario.copa', suggestedCopaValue);
    }
  }, [form.fitosanitario?.copa, setF, suggestedCopaValue]);

  // Tono de guía por opción (coherencia floración↔fructificación): el selector desalienta
  // visualmente combinaciones fenológicas raras (plena floración + fructificación terminando),
  // sin bloquearlas. Los tonos se recalculan al cambiar el campo contrario.
  const selectedFloweringVariant = React.useMemo(
    () => matchFloweringVariantFromLabel(form.floracion),
    [form.floracion],
  );
  const selectedFruitingVariant = React.useMemo(
    () => matchFruitingVariantFromLabel(form.fructificacion),
    [form.fructificacion],
  );
  const floracionTonedOptions = React.useMemo(
    () => floracionOptions.map((option: { label: string; value: any }) => ({
      ...option,
      guidanceTone: getFloweringToneForFruiting(
        matchFloweringVariantFromLabel(option.label),
        selectedFruitingVariant,
      ),
    })),
    [floracionOptions, selectedFruitingVariant],
  );
  const fructificacionTonedOptions = React.useMemo(
    () => fructificacionOptions.map((option: { label: string; value: any }) => ({
      ...option,
      guidanceTone: getFruitingToneForFlowering(
        selectedFloweringVariant,
        matchFruitingVariantFromLabel(option.label),
      ),
    })),
    [fructificacionOptions, selectedFloweringVariant],
  );

  // Fructificación-auto: según la floración seleccionada sugiere la fructificación por defecto (p.ej.
  // "Iniciando"/"En floración" → "Sin fructificación") sin pisar una elección manual. Mismo guard por ref.
  const lastAutoFructificacionRef = React.useRef('');
  const suggestedFructificacionValue = React.useMemo(() => {
    const floweringVariant = matchFloweringVariantFromLabel(form.floracion);
    const defaultFruiting = getDefaultFruitingVariantForFlowering(floweringVariant);
    if (!defaultFruiting) return undefined;
    const option = fructificacionOptions.find(
      (o: { label: string; value: any }) => matchFruitingVariantFromLabel(o.label) === defaultFruiting,
    );
    return typeof option?.value === 'string' ? option.value : undefined;
  }, [fructificacionOptions, form.floracion]);

  React.useEffect(() => {
    const currentValue = form.fructificacion || '';
    const lastAutoSuggestion = lastAutoFructificacionRef.current;
    if (typeof suggestedFructificacionValue !== 'string' || suggestedFructificacionValue.trim() === '') {
      return;
    }
    if (currentValue === suggestedFructificacionValue) {
      lastAutoFructificacionRef.current = suggestedFructificacionValue;
      return;
    }
    if (currentValue === '' || currentValue === lastAutoSuggestion) {
      lastAutoFructificacionRef.current = suggestedFructificacionValue;
      setF('fructificacion', suggestedFructificacionValue);
    }
  }, [form.fructificacion, setF, suggestedFructificacionValue]);

  // Relación de alturas: la comercial no puede superar la total. Se avisa aquí y se bloquea el avance
  // en RegisterTreeScreen. null si falta alguna o no son positivas → no se valida hasta tener ambas.
  const alturaTotalValue = parsePositiveDecimal(form.alturaTotal);
  const alturaComercialValue = parsePositiveDecimal(form.alturaComercial);
  const hasInvalidHeightRelation =
    alturaTotalValue !== null &&
    alturaComercialValue !== null &&
    alturaComercialValue > alturaTotalValue;

  const heightRelationAlert = hasInvalidHeightRelation ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs }}>
      <MaterialIcons name="warning" size={16} color={colors.status.warning} />
      <Text style={[globalTextStyles.caption, { color: colors.status.warning, flex: 1 }]}>
        La altura total debe ser mayor o igual a la altura comercial.
      </Text>
    </View>
  ) : null;

  // ... (keep loading/error checks)
  if (loading) {
    return (
      <SectionCard section="step-2" title="Mediciones Avanzadas" icon="straighten" subtitle="Cargando información...">
        <View style={{ alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={[globalTextStyles.bodyMedium, { marginTop: spacing.md, color: colors.text.primary }]}>Cargando datos...</Text>
        </View>
      </SectionCard>
    );
  }

  if (error) {
    return (
      <SectionCard section="step-2" title="Mediciones Avanzadas" icon="error" subtitle="Error al cargar">
        <View style={{ alignItems: 'center' }}>
          <MaterialIcons name="error-outline" size={48} color={colors.status.error} />
          <Text style={[globalTextStyles.bodyMedium, { color: colors.status.error, marginTop: spacing.md, textAlign: 'center' }]}>Error: {error}</Text>
        </View>
      </SectionCard>
    );
  }

  return (
    <SectionCard section="step-2" title="Mediciones Avanzadas" icon="straighten" subtitle="Dimensiones y características del árbol">
      <View style={styles.formWrapper}>

        {/* Tablet: 4 columns for first few metrics */}
        {isTablet ? (
          <>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('circunferencia')}>
                <Label text="Circ. fuste (cm)" required={true} />
                <Input
                  value={form.circunferencia}
                  onChangeText={handleChangeCircunferencia}
                  placeholder="Ingresar Circunferencia"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('diametro')}>
                <Label text="Diámetro (cm)" required={true} />
                <Input
                  value={form.diametro}
                  onChangeText={handleChangeDiametro}
                  placeholder="Ingresar Diámetro"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaTotal')}>
                <Label text="Altura total (m)" required={true} />
                <Input
                  value={form.alturaTotal}
                  onChangeText={(t: string) => setF('alturaTotal', normalizeDecimalText(t))}
                  placeholder="Ingresar Altura Total"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaComercial')}>
                <Label text="Alt. comercial (m)" required={true} />
                <Input
                  value={form.alturaComercial}
                  onChangeText={(t: string) => setF('alturaComercial', normalizeDecimalText(t))}
                  placeholder="Ingresar Altura Comercial"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
            {heightRelationAlert}

            <Row style={styles.row}>
              <Col style={styles.colFull} onLayout={handleFieldLayout('bifurcaciones')}>
                <BifurcacionesField
                  label="Bifurcaciones de fuste"
                  required={true}
                  value={form.bifurcaciones}
                  onChange={(v: string) => setF('bifurcaciones', v)}
                />
              </Col>
            </Row>
            {/* Inclinación de fuste: obligatoria en requiredFields (paridad con la app v1); los
                inputs se perdieron en el refactor de bifurcaciones de junio de 2026 y el formulario
                quedaba bloqueado en "campos faltantes" sin forma de llenarlos. */}
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('inclArbol')}>
                <Label text="Inclinación de fuste (°)" required={true} />
                <Input
                  value={form.inclArbol}
                  onChangeText={(t: string) => setF('inclArbol', normalizeDecimalText(t))}
                  placeholder="Ingresar grados"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('compInclArbol')}>
                <Label text="Compensación de inclinación (m)" required={true} />
                <Input
                  value={form.compInclArbol}
                  onChangeText={(t: string) => setF('compInclArbol', normalizeDecimalText(t))}
                  placeholder="Ingresar metros"
                  keyboardType="decimal-pad"
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('copaNS')}>
                <Label text="Copa N-S (m)" required={true} />
                <Input
                  value={form.copaNS}
                  onChangeText={(t: string) => setF('copaNS', normalizeDecimalText(t))}
                  placeholder="Ingresar Copa N-S"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('copaEO')}>
                <Label text="Copa E-O (m)" required={true} />
                <Input
                  value={form.copaEO}
                  onChangeText={(t: string) => setF('copaEO', normalizeDecimalText(t))}
                  placeholder="Ingresar Copa E-O"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull} onLayout={handleFieldLayout('follaje')}>
                <Label text="% Follaje" required={true} />
                <SliderInput
                  value={form.follaje}
                  onChange={(t: string) => setF('follaje', t)}
                  placeholder="Ingresar % Follaje"
                  min={0}
                  max={100}
                  step={5}
                  showPercentageScale
                  enableTrackGesture
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('fitosanitario.copa')}>
                <Label text={estadoCopaLabel || 'Estado de Copa'} required={true} />
                <Select
                  value={form.fitosanitario?.copa}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.copa',
                    displayName: 'Estado de Copa',
                    options: estadoCopaOptions,
                    hideSearch: true,
                    optionLayout: 'grid3',
                  })}
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('rectitud')}>
                <Label text="Rectitud fuste" required={true} />
                <Select
                  value={form.rectitud}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'rectitud',
                    displayName: 'Rectitud de Fuste',
                    options: rectitudOptions,
                    hideSearch: true,
                    optionLayout: 'grid4',
                  })}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('madurez')}>
                <Label text="Madurez" required={true} />
                <Select
                  value={form.madurez}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'madurez',
                    displayName: 'Madurez',
                    options: madurezOptions,
                    hideSearch: true,
                    optionLayout: 'grid3',
                  })}
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('floracion')}>
                <Label text="Floración" required={true} />
                <Select
                  value={form.floracion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'floracion',
                    displayName: 'Floración',
                    options: floracionTonedOptions,
                    hideSearch: true,
                    optionLayout: 'grid4',
                  })}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('fructificacion')}>
                <Label text="Fructificación" required={true} />
                <Select
                  value={form.fructificacion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fructificacion',
                    displayName: 'Fructificación',
                    options: fructificacionTonedOptions,
                    hideSearch: true,
                    optionLayout: 'grid4',
                  })}
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('espacioCrec')}>
                <Label text="Espacio de crecimiento" required={true} />
                <Select
                  value={form.espacioCrec}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'espacioCrec',
                    displayName: 'Espacio de Crecimiento',
                    options: espacioCrecOptions,
                    hideSearch: true,
                    optionLayout: 'grid3',
                  })}
                />
              </Col>
            </Row>
          </>
        ) : (
          // Mobile Layout (Existing)
          <>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('circunferencia')}>
                <Label text="Circ. fuste (cm)" required={true} />
                <Input
                  value={form.circunferencia}
                  onChangeText={handleChangeCircunferencia}
                  placeholder="Ingresar en centímetros"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('diametro')}>
                <Label text="Diámetro (cm)" required={true} />
                <Input
                  value={form.diametro}
                  onChangeText={handleChangeDiametro}
                  placeholder="Ingresar en centímetros"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaTotal')}>
                <Label text="Altura total (m)" required={true} />
                <Input
                  value={form.alturaTotal}
                  onChangeText={(t: string) => setF('alturaTotal', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaComercial')}>
                <Label text="Alt. comercial (m)" required={true} />
                <Input
                  value={form.alturaComercial}
                  onChangeText={(t: string) => setF('alturaComercial', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
            {heightRelationAlert}
            <Row style={styles.row}>
              <Col style={styles.colFull} onLayout={handleFieldLayout('bifurcaciones')}>
                <BifurcacionesField
                  label="Bifurcaciones de fuste"
                  required={true}
                  value={form.bifurcaciones}
                  onChange={(v: string) => setF('bifurcaciones', v)}
                />
              </Col>
            </Row>
            {/* Inclinación de fuste: obligatoria en requiredFields (paridad con la app v1); los
                inputs se perdieron en el refactor de bifurcaciones de junio de 2026 y el formulario
                quedaba bloqueado en "campos faltantes" sin forma de llenarlos. */}
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('inclArbol')}>
                <Label text="Inclinación de fuste (°)" required={true} />
                <Input
                  value={form.inclArbol}
                  onChangeText={(t: string) => setF('inclArbol', normalizeDecimalText(t))}
                  placeholder="Ingresar en grados"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('compInclArbol')}>
                <Label text="Compensación de inclinación (m)" required={true} />
                <Input
                  value={form.compInclArbol}
                  onChangeText={(t: string) => setF('compInclArbol', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="decimal-pad"
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('copaNS')}>
                <Label text="Copa N-S (m)" required={true} />
                <Input
                  value={form.copaNS}
                  onChangeText={(t: string) => setF('copaNS', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('copaEO')}>
                <Label text="Copa E-O (m)" required={true} />
                <Input
                  value={form.copaEO}
                  onChangeText={(t: string) => setF('copaEO', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.colFull} onLayout={handleFieldLayout('follaje')}>
                <Label text="% Follaje" required={true} />
                <SliderInput
                  value={form.follaje}
                  onChange={(t: string) => setF('follaje', t)}
                  placeholder="Ej: 75"
                  min={0}
                  max={100}
                  step={5}
                  showPercentageScale
                  enableTrackGesture
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('fitosanitario.copa')}>
                <Label text={estadoCopaLabel || 'Estado de Copa'} required={true} />
                <Select
                  value={form.fitosanitario?.copa}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.copa',
                    displayName: 'Estado de Copa',
                    options: estadoCopaOptions,
                    hideSearch: true,
                    optionLayout: 'grid3',
                  })}
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('rectitud')}>
                <Label text="Rectitud fuste" required={true} />
                <Select
                  value={form.rectitud}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'rectitud',
                    displayName: 'Rectitud de Fuste',
                    options: rectitudOptions,
                    hideSearch: true,
                    optionLayout: 'grid4',
                  })}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('madurez')}>
                <Label text="Madurez" required={true} />
                <Select
                  value={form.madurez}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'madurez',
                    displayName: 'Madurez',
                    options: madurezOptions,
                    hideSearch: true,
                    optionLayout: 'grid3',
                  })}
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('floracion')}>
                <Label text="Floración" required={true} />
                <Select
                  value={form.floracion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'floracion',
                    displayName: 'Floración',
                    options: floracionTonedOptions,
                    hideSearch: true,
                    optionLayout: 'grid4',
                  })}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('fructificacion')}>
                <Label text="Fructificación" required={true} />
                <Select
                  value={form.fructificacion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fructificacion',
                    displayName: 'Fructificación',
                    options: fructificacionTonedOptions,
                    hideSearch: true,
                    optionLayout: 'grid4',
                  })}
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('espacioCrec')}>
                <Label text="Espacio de crecimiento" required={true} />
                <Select
                  value={form.espacioCrec}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'espacioCrec',
                    displayName: 'Espacio de Crecimiento',
                    options: espacioCrecOptions,
                    hideSearch: true,
                    optionLayout: 'grid3',
                  })}
                />
              </Col>
            </Row>
          </>
        )}
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  formWrapper: {
    width: '100%',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  colFull: {
    width: '100%',
  },
  fullWidth: {
    width: '100%',
  },
  sectionDivider: {
    height: 1,
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
  },
});
