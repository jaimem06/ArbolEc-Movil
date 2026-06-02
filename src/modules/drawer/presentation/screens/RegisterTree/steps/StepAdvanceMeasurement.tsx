import React from 'react';
import { Text, View, StyleSheet, ActivityIndicator, LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import SliderInput from '../components/SliderInput';
import { useStep3Selects } from '../hooks/useStep3Selects';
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

  const handleChangeCircunferencia = (text: string) => {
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

  const handleChangeDiametro = (text: string) => {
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

  const normalizeDecimalText = (text: string) => {
    const normalized = text.replace(',', '.').replace(/[^0-9.]/g, '');
    const [integerPart, ...decimalParts] = normalized.split('.');
    if (decimalParts.length === 0) return integerPart;
    return `${integerPart}.${decimalParts.join('')}`;
  };

  const handleChangeBifurcaciones = (text: string) => {
    if (text === '') {
      setF('bifurcaciones', '');
      return;
    }
    if (!/^\d+$/.test(text)) return;
    const clamped = Math.min(10, Math.max(1, parseInt(text, 10)));
    setF('bifurcaciones', String(clamped));
  };

  const handleBlurBifurcaciones = () => {
    if (!String(form.bifurcaciones || '').trim()) {
      setF('bifurcaciones', '1');
    }
  };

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
              <Col style={styles.col} onLayout={handleFieldLayout('alturaTotal')}>
                <Label text="Altura total (m)" required={true} />
                <Input
                  value={form.alturaTotal}
                  onChangeText={(t: string) => setF('alturaTotal', t)}
                  placeholder="Ingresar Altura Total"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaComercial')}>
                <Label text="Alt. comercial (m)" required={true} />
                <Input
                  value={form.alturaComercial}
                  onChangeText={(t: string) => setF('alturaComercial', t)}
                  placeholder="Ingresar Altura Comercial"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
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
              <Col style={styles.colFull} onLayout={handleFieldLayout('bifurcaciones')}>
                <Label text="Bifurcaciones en raíz (nro)" required={true} />
                <Input
                  value={form.bifurcaciones}
                  onChangeText={handleChangeBifurcaciones}
                  onBlur={handleBlurBifurcaciones}
                  placeholder="1 a 10"
                  keyboardType="number-pad"
                  maxLength={2}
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
                  onChangeText={(t: string) => setF('copaNS', t)}
                  placeholder="Ingresar Copa N-S"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('copaEO')}>
                <Label text="Copa E-O (m)" required={true} />
                <Input
                  value={form.copaEO}
                  onChangeText={(t: string) => setF('copaEO', t)}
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
                    options: floracionOptions,
                    hideSearch: true,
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
                    options: fructificacionOptions,
                    hideSearch: true,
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
                  onChangeText={(t: string) => setF('alturaTotal', t)}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('alturaComercial')}>
                <Label text="Alt. comercial (m)" required={true} />
                <Input
                  value={form.alturaComercial}
                  onChangeText={(t: string) => setF('alturaComercial', t)}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
            </Row>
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
              <Col style={styles.colFull} onLayout={handleFieldLayout('bifurcaciones')}>
                <Label text="Bifurcaciones en raíz (nro)" required={true} />
                <Input
                  value={form.bifurcaciones}
                  onChangeText={handleChangeBifurcaciones}
                  onBlur={handleBlurBifurcaciones}
                  placeholder="1 a 10"
                  keyboardType="number-pad"
                  maxLength={2}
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
                  onChangeText={(t: string) => setF('copaNS', t)}
                  placeholder="Ingresar en metros"
                  keyboardType="numeric"
                />
              </Col>
              <Col style={styles.col} onLayout={handleFieldLayout('copaEO')}>
                <Label text="Copa E-O (m)" required={true} />
                <Input
                  value={form.copaEO}
                  onChangeText={(t: string) => setF('copaEO', t)}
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
                    options: floracionOptions,
                    hideSearch: true,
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
                    options: fructificacionOptions,
                    hideSearch: true,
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
