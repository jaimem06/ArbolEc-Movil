import React from 'react';
import { Text } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep3Selects } from '../hooks/useStep3Selects';
import { globalTextStyles } from '@styles/theme';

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
    <SectionCard title="Mediciones avanzadas">
      <Row>
        <Col><Label text="Alt. total (m)" /><Input value={form.alturaTotal} onChangeText={(t: string) => setF('alturaTotal', t)} placeholder="Ingrese la altura total en metros" keyboardType="decimal-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Circ. fuste (cm)" /><Input value={form.circunferencia} onChangeText={(t: string) => setF('circunferencia', t)} placeholder="Circ. Fuste en cm" keyboardType="decimal-pad" /></Col>
        <Col><Label text="Diámetro (cm)" /><Input value={form.diametro} onChangeText={(t: string) => setF('diametro', t)} placeholder="Diámetro en cm" keyboardType="decimal-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Alt. comercial (m)" /><Input value={form.alturaComercial} onChangeText={(t: string) => setF('alturaComercial', t)} placeholder="Alt. comercial" keyboardType="decimal-pad" /></Col>
        <Col><Label text="Tam. copa N-S (m)" /><Input value={form.copaNS} onChangeText={(t: string) => setF('copaNS', t)} placeholder="Tam. de copa N-S" keyboardType="decimal-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Tam. copa E-O (m)" /><Input value={form.copaEO} onChangeText={(t: string) => setF('copaEO', t)} placeholder="Tam. de copa E-O" keyboardType="decimal-pad" /></Col>
        <Col><Label text="% follaje" /><Input value={form.follaje} onChangeText={(t: string) => setF('follaje', t)} placeholder="Porcentaje de Hojas" keyboardType="number-pad" /></Col>
      </Row>
      <Row>
        <Col>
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
        <Col>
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
      <Row>
        <Col>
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
        <Col>
          <Label text="Rectitud de fuste" />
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
    </SectionCard>
  );
}