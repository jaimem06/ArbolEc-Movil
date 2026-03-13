import React from 'react';
import { Text, View, StyleSheet, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import SliderInput from '../components/SliderInput';
import { useStep3Selects } from '../hooks/useStep3Selects';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

// Paso 3: Registro de árbol para Mediciones avanzadas
export default function StepAdvanceMeasurement({
  form, setF, setPicker, useOnlineCatalogs = false
}: any) {
  const {
    loading,
    error,
    madurezOptions,
    floracionOptions,
    fructificacionOptions,
    rectitudOptions,
    espacioCrecOptions
  } = useStep3Selects(useOnlineCatalogs);

  const { isTablet } = useScreenDimensions();

  const PI = 3.14159265358979323846;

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
              <Col style={styles.colFull}>
                <Label text="Altura total (m)" required={true} />
                <SliderInput
                  value={form.alturaTotal}
                  onChange={(t: string) => setF('alturaTotal', t)}
                  placeholder="Ingresar Altura Total"
                  min={0}
                  max={90}
                  step={0.1}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Circ. fuste (cm)" required={true} />
                <SliderInput
                  value={form.circunferencia}
                  onChange={handleChangeCircunferencia}
                  placeholder="Ingresar Circunferencia"
                  min={0}
                  max={1600}
                  step={1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Diámetro (cm)" required={true} />
                <SliderInput
                  value={form.diametro}
                  onChange={handleChangeDiametro}
                  placeholder="Ingresar Diámetro"
                  min={0}
                  max={509}
                  step={0.1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Alt. comercial (m)" required={true} />
                <SliderInput
                  value={form.alturaComercial}
                  onChange={(t: string) => setF('alturaComercial', t)}
                  placeholder="Ingresar Altura Comercial"
                  min={0}
                  max={50}
                  step={0.1}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Copa N-S (m)" required={true} />
                <SliderInput
                  value={form.copaNS}
                  onChange={(t: string) => setF('copaNS', t)}
                  placeholder="Ingresar Copa N-S"
                  min={0}
                  max={60}
                  step={0.1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Copa E-O (m)" required={true} />
                <SliderInput
                  value={form.copaEO}
                  onChange={(t: string) => setF('copaEO', t)}
                  placeholder="Ingresar Copa E-O"
                  min={0}
                  max={60}
                  step={0.1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="% Follaje" required={true} />
                <SliderInput
                  value={form.follaje}
                  onChange={(t: string) => setF('follaje', t)}
                  placeholder="Ingresar % Follaje"
                  min={0}
                  max={100}
                  step={1}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col}>
                <Label text="Madurez" required={true} />
                <Select
                  value={form.madurez}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'madurez',
                    displayName: 'Madurez',
                    options: madurezOptions
                  })}
                />
              </Col>
              <Col style={styles.col}>
                <Label text="Floración" required={true} />
                <Select
                  value={form.floracion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'floracion',
                    displayName: 'Floración',
                    options: floracionOptions
                  })}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Fructificación" required={true} />
                <Select
                  value={form.fructificacion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fructificacion',
                    displayName: 'Fructificación',
                    options: fructificacionOptions
                  })}
                />
              </Col>
            </Row>
          </>
        ) : (
          // Mobile Layout (Existing)
          <>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Altura total (m)" required={true} />
                <SliderInput
                  value={form.alturaTotal}
                  onChange={(t: string) => setF('alturaTotal', t)}
                  placeholder="Ej: 15.5"
                  min={0}
                  max={90}
                  step={0.1}
                />
              </Col>
            </Row>
            {/* ... other mobile rows ... */}
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Circ. fuste (cm)" required={true} />
                <SliderInput
                  value={form.circunferencia}
                  onChange={handleChangeCircunferencia}
                  placeholder="Ej: 80"
                  min={0}
                  max={1600}
                  step={1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Diámetro (cm)" required={true} />
                <SliderInput
                  value={form.diametro}
                  onChange={handleChangeDiametro}
                  placeholder="Ej: 25"
                  min={0}
                  max={500}
                  step={0.1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Alt. comercial (m)" required={true} />
                <SliderInput
                  value={form.alturaComercial}
                  onChange={(t: string) => setF('alturaComercial', t)}
                  placeholder="Ej: 8.5"
                  min={0}
                  max={50}
                  step={0.1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Copa N-S (m)" required={true} />
                <SliderInput
                  value={form.copaNS}
                  onChange={(t: string) => setF('copaNS', t)}
                  placeholder="Ej: 4.2"
                  min={0}
                  max={60}
                  step={0.1}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="Copa E-O (m)" required={true} />
                <SliderInput
                  value={form.copaEO}
                  onChange={(t: string) => setF('copaEO', t)}
                  placeholder="Ej: 3.8"
                  min={0}
                  max={60}
                  step={0.1}
                />
              </Col>
            </Row>
            <Row style={styles.row}>
              <Col style={styles.colFull}>
                <Label text="% Follaje" required={true} />
                <SliderInput
                  value={form.follaje}
                  onChange={(t: string) => setF('follaje', t)}
                  placeholder="Ej: 75"
                  min={0}
                  max={100}
                  step={1}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col}>
                <Label text="Madurez" required={true} />
                <Select
                  value={form.madurez}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'madurez',
                    displayName: 'Madurez',
                    options: madurezOptions
                  })}
                />
              </Col>
              <Col style={styles.col}>
                <Label text="Floración" required={true} />
                <Select
                  value={form.floracion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'floracion',
                    displayName: 'Floración',
                    options: floracionOptions
                  })}
                />
              </Col>
            </Row>

            <Row style={styles.row}>
              <Col style={styles.col}>
                <Label text="Fructificación" required={true} />
                <Select
                  value={form.fructificacion}
                  placeholder="Seleccione"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fructificacion',
                    displayName: 'Fructificación',
                    options: fructificacionOptions
                  })}
                />
              </Col>
              {/* Added placeholder col to maintain grid if needed or leave as is */}
            </Row>
          </>
        )}

        <Row style={styles.row}>
          <Col style={styles.col}>
            <Label text="Rectitud fuste" required={true} />
            <Select
              value={form.rectitud}
              placeholder="Seleccione"
              onPress={() => setPicker({
                open: true,
                field: 'rectitud',
                displayName: 'Rectitud de Fuste',
                options: rectitudOptions
              })}
            />
          </Col>
          <Col style={styles.col}>
            <Label text="Espacio de crecimiento" required={true} />
            <Select
              value={form.espacioCrec}
              placeholder="Seleccione"
              onPress={() => setPicker({
                open: true,
                field: 'espacioCrec',
                displayName: 'Espacio de Crecimiento',
                options: espacioCrecOptions
              })}
            />
          </Col>
        </Row>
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