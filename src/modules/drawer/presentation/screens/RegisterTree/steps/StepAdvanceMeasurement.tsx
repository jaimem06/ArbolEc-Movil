import React from 'react';
import { Text, View, StyleSheet, ActivityIndicator, LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import BifurcacionesField from '../components/BifurcacionesField';
import SliderInput from '../components/SliderInput';
import { useStep3Selects } from '../hooks/useStep3Selects';
import { CrownSymmetryIcon } from '../components/SelectModal/CrownSymmetryIcon';
import { TreeMaturityIcon } from '../components/SelectModal/TreeMaturityIcon';
import { GrowthSpaceIcon } from '../components/SelectModal/GrowthSpaceIcon';
import { TrunkStraightnessIcon } from '../components/SelectModal/TrunkStraightnessIcon';
import { FloweringIcon } from '../components/SelectModal/FloweringIcon';
import { FruitingIcon } from '../components/SelectModal/FruitingIcon';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { getSuggestedCrownVariantByMeasurements } from '../utils/crownSuggestion';
import {
  getDefaultFruitingVariantForFlowering,
  getFloweringToneForFruiting,
  getFruitingToneForFlowering,
} from '../utils/phenologySuggestion';

const parsePositiveDecimalValue = (value: unknown): number | null => {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;

  const numericValue = Number(text);
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : null;
};

// Paso 3: Registro de árbol para Mediciones avanzadas
export default function StepAdvanceMeasurement({
  form, setF, setPicker, onFieldLayout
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
  } = useStep3Selects();

  const { isTablet } = useScreenDimensions();
  const lastAutoCopaSuggestionRef = React.useRef('');
  const lastAutoFructificacionSuggestionRef = React.useRef('');

  // Estado de Copa: 3 columnas (Irregular, Poco simétrica, Simétrica) con icono de copa por
  // variante. El value se mantiene igual (es el que se persiste/envía como calidadCopa).
  const iconSize = isTablet ? 46 : 38;
  const suggestedCopaValue = React.useMemo(() => {
    const suggestedVariant = getSuggestedCrownVariantByMeasurements(form.copaNS, form.copaEO);
    if (!suggestedVariant) return undefined;
    const suggestedOption = estadoCopaOptions.find(option => option.variant === suggestedVariant);
    return typeof suggestedOption?.value === 'string' ? suggestedOption.value : undefined;
  }, [estadoCopaOptions, form.copaEO, form.copaNS]);

  const estadoCopaIconOptions = React.useMemo(
    () =>
      estadoCopaOptions.map(option => ({
        label: option.label,
        value: option.value,
        icon: option.variant ? (
          <CrownSymmetryIcon variant={option.variant} size={iconSize} />
        ) : undefined,
      })),
    [estadoCopaOptions, iconSize]
  );

  React.useEffect(() => {
    const currentValue = form.fitosanitario?.copa || '';
    const lastAutoSuggestion = lastAutoCopaSuggestionRef.current;

    if (typeof suggestedCopaValue !== 'string' || suggestedCopaValue.trim() === '') {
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

  // Madurez: 3 columnas (Joven → Adulto → Viejo) con icono de árbol según el porte.
  const madurezIconOptions = React.useMemo(
    () =>
      madurezOptions.map(option => ({
        label: option.label,
        value: option.value,
        icon: option.variant ? (
          <TreeMaturityIcon variant={option.variant} size={iconSize} />
        ) : undefined,
      })),
    [madurezOptions, iconSize]
  );

  // Floracion: 4 columnas (Sin -> Iniciando -> En -> Terminando) con iconos por fase.
  const selectedFloracionVariant = React.useMemo(
    () => floracionOptions.find(option => option.value === form.floracion)?.variant,
    [floracionOptions, form.floracion],
  );
  const selectedFructificacionVariant = React.useMemo(
    () => fructificacionOptions.find(option => option.value === form.fructificacion)?.variant,
    [fructificacionOptions, form.fructificacion],
  );
  const suggestedFructificacionValue = React.useMemo(() => {
    const defaultVariant = getDefaultFruitingVariantForFlowering(selectedFloracionVariant);
    if (!defaultVariant) return undefined;
    const suggestedOption = fructificacionOptions.find(option => option.variant === defaultVariant);
    return typeof suggestedOption?.value === 'string' ? suggestedOption.value : undefined;
  }, [fructificacionOptions, selectedFloracionVariant]);

  React.useEffect(() => {
    const currentValue = form.fructificacion || '';
    const lastAutoSuggestion = lastAutoFructificacionSuggestionRef.current;

    if (typeof suggestedFructificacionValue !== 'string' || suggestedFructificacionValue.trim() === '') {
      return;
    }

    if (currentValue === suggestedFructificacionValue) {
      lastAutoFructificacionSuggestionRef.current = suggestedFructificacionValue;
      return;
    }

    if (currentValue === '' || currentValue === lastAutoSuggestion) {
      lastAutoFructificacionSuggestionRef.current = suggestedFructificacionValue;
      setF('fructificacion', suggestedFructificacionValue);
    }
  }, [form.fructificacion, setF, suggestedFructificacionValue]);

  const floracionIconOptions = React.useMemo(
    () =>
      floracionOptions.map(option => ({
        label: option.label,
        value: option.value,
        guidanceTone: getFloweringToneForFruiting(option.variant, selectedFructificacionVariant),
        icon: option.variant ? (
          <FloweringIcon variant={option.variant} size={iconSize} />
        ) : undefined,
      })),
    [floracionOptions, iconSize, selectedFructificacionVariant]
  );

  // Fructificacion: 4 columnas (Sin -> Iniciando -> En -> Terminando) con iconos por fase.
  const fructificacionIconOptions = React.useMemo(
    () =>
      fructificacionOptions.map(option => ({
        label: option.label,
        value: option.value,
        guidanceTone: getFruitingToneForFlowering(selectedFloracionVariant, option.variant),
        icon: option.variant ? (
          <FruitingIcon variant={option.variant} size={iconSize} />
        ) : undefined,
      })),
    [fructificacionOptions, iconSize, selectedFloracionVariant]
  );

  // Espacio de crecimiento: 3 columnas (Estrecho → Moderado → Amplio) con icono de árbol entre
  // barreras laterales según el espacio disponible.
  const espacioCrecIconOptions = React.useMemo(
    () =>
      espacioCrecOptions.map(option => ({
        label: option.label,
        value: option.value,
        icon: option.variant ? (
          <GrowthSpaceIcon variant={option.variant} size={iconSize} />
        ) : undefined,
      })),
    [espacioCrecOptions, iconSize]
  );

  // Rectitud de fuste: grid de 4 columnas (Recto → Inclinado → Muy inclinado → Torcido) con icono
  // según la forma del tronco.
  const rectitudIconOptions = React.useMemo(
    () =>
      rectitudOptions.map(option => ({
        label: option.label,
        value: option.value,
        icon: option.variant ? (
          <TrunkStraightnessIcon variant={option.variant} size={iconSize} />
        ) : undefined,
      })),
    [rectitudOptions, iconSize]
  );

  const PI = 3.14159265358979323846;

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  const alturaTotalValue = parsePositiveDecimalValue(form.alturaTotal);
  const alturaComercialValue = parsePositiveDecimalValue(form.alturaComercial);
  const hasInvalidHeightRelation =
    alturaTotalValue !== null &&
    alturaComercialValue !== null &&
    alturaComercialValue > alturaTotalValue;

  const heightRelationAlert = hasInvalidHeightRelation ? (
    <View style={styles.heightRelationAlert}>
      <MaterialIcons name="warning" size={16} color={colors.status.warning} />
      <Text style={styles.heightRelationAlertText}>
        La altura total debe ser mayor o igual a la altura comercial.
      </Text>
    </View>
  ) : null;

  const handleChangeCircunferencia = (text: string) => {
    const normalized = normalizeDecimalText(text);
    setF('circunferencia', normalized);
    const val = parseFloat(normalized);
    if (!isNaN(val) && val > 0) {
      // Diameter = Circumference / Pi
      const diametro = (val / PI).toFixed(2);
      setF('diametro', diametro);
    } else {
      setF('diametro', '');
    }
  };

  const handleChangeDiametro = (text: string) => {
    const normalized = normalizeDecimalText(text);
    setF('diametro', normalized);
    const val = parseFloat(normalized);
    if (!isNaN(val) && val > 0) {
      // Circumference = Diameter * Pi
      const circ = (val * PI).toFixed(2);
      setF('circunferencia', circ);
    } else {
      setF('circunferencia', '');
    }
  };

  const normalizeDecimalText = (text: string) => {
    const normalized = text.replace(',', '.').replace(/[^0-9.]/g, '');
    const [integerPart, ...decimalParts] = normalized.split('.');
    if (decimalParts.length === 0) return integerPart;
    return `${integerPart}.${decimalParts.join('')}`;
  };

  // ... (keep loading/error checks)
  if (loading) {
    return (
      <SectionCard title="Mediciones Avanzadas" icon="straighten" subtitle="Cargando información...">
        <View style={{ alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={[globalTextStyles.bodyMedium, { marginTop: spacing.md, color: colors.text.primary }]}>Cargando datos...</Text>
        </View>
      </SectionCard>
    );
  }

  if (error) {
    return (
      <SectionCard title="Mediciones Avanzadas" icon="error" subtitle="Error al cargar">
        <View style={{ alignItems: 'center' }}>
          <MaterialIcons name="error-outline" size={48} color={colors.status.error} />
          <Text style={[globalTextStyles.bodyMedium, { color: colors.status.error, marginTop: spacing.md, textAlign: 'center' }]}>Error: {error}</Text>
        </View>
      </SectionCard>
    );
  }

  return (
    <SectionCard title="Mediciones Avanzadas" icon="straighten" subtitle="Dimensiones y características del árbol">
      <View style={styles.formWrapper}>

        {/* Tablet: 4 columns for first few metrics */}
        {isTablet ? (
          <>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaTotal')}>
                <Label text="Altura total (m)" required={true} />
                <Input
                  value={form.alturaTotal}
                  onChangeText={(t: string) => setF('alturaTotal', normalizeDecimalText(t))}
                  placeholder="Ingresar Altura Total"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaComercial')}>
                <Label text="Alt. comercial (m)" required={true} />
                <Input
                  value={form.alturaComercial}
                  onChangeText={(t: string) => setF('alturaComercial', normalizeDecimalText(t))}
                  placeholder="Ingresar Altura Comercial"
                  keyboardType="decimal-pad"
                />
              </Col>
            </Row>
            {heightRelationAlert}
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('circunferencia')}>
                <Label text="Circ. fuste (cm)" required={true} />
                <Input
                  value={form.circunferencia}
                  onChangeText={handleChangeCircunferencia}
                  placeholder="Ingresar Circunferencia"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('diametro')}>
                <Label text="Diámetro (cm)" required={true} />
                <Input
                  value={form.diametro}
                  onChangeText={handleChangeDiametro}
                  placeholder="Ingresar Diámetro"
                  keyboardType="decimal-pad"
                />
              </Col>
            </Row>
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
            <View onLayout={handleFieldLayout('inclArbol')}>
              <Label text="Inclinación de Fuste (principal)" required={true} />
              <Row style={styles.row}>
                <Col style={styles.col}>
                  <Label text="Grados" required={true} />
                  <Input
                    value={form.inclArbol}
                    onChangeText={(t: string) => setF('inclArbol', normalizeDecimalText(t))}
                    placeholder="Grados decimales"
                    keyboardType="decimal-pad"
                  />
                </Col>
                <Col style={styles.col} onLayout={handleFieldLayout('compInclArbol')}>
                  <Label text="Compensación (m)" required={true} />
                  <Input
                    value={form.compInclArbol}
                    onChangeText={(t: string) => setF('compInclArbol', normalizeDecimalText(t))}
                    placeholder="Metros"
                    keyboardType="decimal-pad"
                  />
                </Col>
              </Row>
            </View>

            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('copaNS')}>
                <Label text="Copa N-S (m)" required={true} />
                <Input
                  value={form.copaNS}
                  onChangeText={(t: string) => setF('copaNS', normalizeDecimalText(t))}
                  placeholder="Ingresar Copa N-S"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('copaEO')}>
                <Label text="Copa E-O (m)" required={true} />
                <Input
                  value={form.copaEO}
                  onChangeText={(t: string) => setF('copaEO', normalizeDecimalText(t))}
                  placeholder="Ingresar Copa E-O"
                  keyboardType="decimal-pad"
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
                    options: estadoCopaIconOptions,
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
                    options: rectitudIconOptions,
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
                    options: madurezIconOptions,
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
                    options: floracionIconOptions,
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
                    options: fructificacionIconOptions,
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
                    options: espacioCrecIconOptions,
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
              <Col style={styles.col} onLayout={handleFieldLayout('alturaTotal')}>
                <Label text="Altura total (m)" required={true} />
                <Input
                  value={form.alturaTotal}
                  onChangeText={(t: string) => setF('alturaTotal', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaComercial')}>
                <Label text="Alt. comercial (m)" required={true} />
                <Input
                  value={form.alturaComercial}
                  onChangeText={(t: string) => setF('alturaComercial', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="decimal-pad"
                />
              </Col>
            </Row>
            {heightRelationAlert}
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('circunferencia')}>
                <Label text="Circ. fuste (cm)" required={true} />
                <Input
                  value={form.circunferencia}
                  onChangeText={handleChangeCircunferencia}
                  placeholder="Ingresar en centímetros"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('diametro')}>
                <Label text="Diámetro (cm)" required={true} />
                <Input
                  value={form.diametro}
                  onChangeText={handleChangeDiametro}
                  placeholder="Ingresar en centímetros"
                  keyboardType="decimal-pad"
                />
              </Col>
            </Row>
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
            <View onLayout={handleFieldLayout('inclArbol')}>
              <Label text="Inclinación de Fuste (principal)" required={true} />
              <Row style={styles.row}>
                <Col style={styles.col}>
                  <Label text="Grados" required={true} />
                  <Input
                    value={form.inclArbol}
                    onChangeText={(t: string) => setF('inclArbol', normalizeDecimalText(t))}
                    placeholder="Grados decimales"
                    keyboardType="decimal-pad"
                  />
                </Col>
                <Col style={styles.col} onLayout={handleFieldLayout('compInclArbol')}>
                  <Label text="Compensación (m)" required={true} />
                  <Input
                    value={form.compInclArbol}
                    onChangeText={(t: string) => setF('compInclArbol', normalizeDecimalText(t))}
                    placeholder="Metros"
                    keyboardType="decimal-pad"
                  />
                </Col>
              </Row>
            </View>
            <Row style={styles.row}>
              <Col style={styles.col} onLayout={handleFieldLayout('copaNS')}>
                <Label text="Copa N-S (m)" required={true} />
                <Input
                  value={form.copaNS}
                  onChangeText={(t: string) => setF('copaNS', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="decimal-pad"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('copaEO')}>
                <Label text="Copa E-O (m)" required={true} />
                <Input
                  value={form.copaEO}
                  onChangeText={(t: string) => setF('copaEO', normalizeDecimalText(t))}
                  placeholder="Ingresar en metros"
                  keyboardType="decimal-pad"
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
                    options: estadoCopaIconOptions,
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
                    options: rectitudIconOptions,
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
                    options: madurezIconOptions,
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
                    options: floracionIconOptions,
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
                    options: fructificacionIconOptions,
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
                    options: espacioCrecIconOptions,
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
  heightRelationAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: -spacing.xs,
    marginHorizontal: spacing.xs,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${colors.status.warning}66`,
    backgroundColor: `${colors.status.warning}18`,
  },
  heightRelationAlertText: {
    flex: 1,
    color: colors.status.warningDark,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
});
