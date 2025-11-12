import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep3Selects } from '../hooks/useStep3Selects';
import { globalTextStyles, spacing } from '@styles/theme';

// Paso 3: Registro de árbol para Mediciones avanzadas
export default function StepAdvanceMeasurement({
  form, setF, setPicker
}: any) {
  const {
    loading,
    error,
    madurezOptions,
    floracionOptions,
    fructificacionOptions,
    rectitudOptions,
    espacioCrecOptions
  } = useStep3Selects();

  if (loading) {
    return (
      <SectionCard title="Mediciones avanzadas">
        <Text style={globalTextStyles.bodyMedium}>Cargando datos...</Text>
      </SectionCard>
    );
  }

  if (error) {
    return (
      <SectionCard title="Mediciones avanzadas">
        <Text style={[globalTextStyles.bodyMedium, { color: 'red' }]}>Error: {error}</Text>
      </SectionCard>
    );
  }

  return (
    <SectionCard title="Mediciones Avanzadas:">
      <View style={styles.formWrapper}>
        <Row style={styles.row}>
          <Col style={styles.colFull}>
            <Label text="Altura total (m)" />
            <Input
              value={form.alturaTotal}
              onChangeText={(t: string) => setF('alturaTotal', t)}
              placeholder="Ej: 15.5"
              keyboardType="decimal-pad"
            />
          </Col>
        </Row>

        <Row style={styles.row}>
          <Col style={styles.col}>
            <Label text="Circ. fuste (cm)" />
            <Input
              value={form.circunferencia}
              onChangeText={(t: string) => setF('circunferencia', t)}
              placeholder="Ej: 80"
              keyboardType="decimal-pad"
            />
          </Col>
          <Col style={styles.col}>
            <Label text="Diámetro (cm)" />
            <Input
              value={form.diametro}
              onChangeText={(t: string) => setF('diametro', t)}
              placeholder="Ej: 25"
              keyboardType="decimal-pad"
            />
          </Col>
        </Row>

        <Row style={styles.row}>
          <Col style={styles.col}>
            <Label text="Alt. comercial (m)" />
            <Input
              value={form.alturaComercial}
              onChangeText={(t: string) => setF('alturaComercial', t)}
              placeholder="Ej: 8.5"
              keyboardType="decimal-pad"
            />
          </Col>
          <Col style={styles.col}>
            <Label text="Copa N-S (m)" />
            <Input
              value={form.copaNS}
              onChangeText={(t: string) => setF('copaNS', t)}
              placeholder="Ej: 4.2"
              keyboardType="decimal-pad"
            />
          </Col>
        </Row>

        <Row style={styles.row}>
          <Col style={styles.col}>
            <Label text="Copa E-O (m)" />
            <Input
              value={form.copaEO}
              onChangeText={(t: string) => setF('copaEO', t)}
              placeholder="Ej: 3.8"
              keyboardType="decimal-pad"
            />
          </Col>
          <Col style={styles.col}>
            <Label text="% Follaje" />
            <Input
              value={form.follaje}
              onChangeText={(t: string) => setF('follaje', t)}
              placeholder="Ej: 75"
              keyboardType="number-pad"
            />
          </Col>
        </Row>

        <Row style={styles.row}>
          <Col style={styles.col}>
            <Label text="Madurez" />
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
            <Label text="Floración" />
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
            <Label text="Fructificación" />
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
          <Col style={styles.col}>
            <Label text="Rectitud fuste" />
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
        </Row>

        <View style={styles.fullWidth}>
          <Label text="Espacio de crecimiento" />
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
        </View>
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  formWrapper: {
    width: '100%',
    gap: spacing.base,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.sm,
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
    marginTop: spacing.xs,
  },
});