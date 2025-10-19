import React from 'react';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';

// Paso 3: Registro de árbol para Mediciones avanzadas
export default function StepAdvanceMeasurement({
  form, setF, setPicker
}: any) {
  return (
    <SectionCard title="Mediciones avanzadas">
      <Row>
        <Col><Label text="Alt. total (m)" /><Input value={form.alturaTotal} onChangeText={(t: string) => setF('alturaTotal', t)} placeholder="Ej. 12.5" keyboardType="decimal-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Circ. fuste (cm)" /><Input value={form.circunferencia} onChangeText={(t: string) => setF('circunferencia', t)} placeholder="Ej. 80" keyboardType="decimal-pad" /></Col>
        <Col><Label text="Diámetro (cm)" /><Input value={form.diametro} onChangeText={(t: string) => setF('diametro', t)} placeholder="Ej. 25" keyboardType="decimal-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Alt. comercial (m)" /><Input value={form.alturaComercial} onChangeText={(t: string) => setF('alturaComercial', t)} placeholder="Ej. 6" keyboardType="decimal-pad" /></Col>
        <Col><Label text="Tam. copa N-S (m)" /><Input value={form.copaNS} onChangeText={(t: string) => setF('copaNS', t)} placeholder="Ej. 4.5" keyboardType="decimal-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Tam. copa E-O (m)" /><Input value={form.copaEO} onChangeText={(t: string) => setF('copaEO', t)} placeholder="Ej. 4.0" keyboardType="decimal-pad" /></Col>
        <Col><Label text="% follaje" /><Input value={form.follaje} onChangeText={(t: string) => setF('follaje', t)} placeholder="0–100" keyboardType="number-pad" /></Col>
      </Row>
      <Row>
        <Col><Label text="Madurez" /><Select value={form.madurez} placeholder="Seleccione" onPress={() => setPicker({ open: true, field: 'madurez', displayName: 'Madurez', options: [{ label: 'Juvenil', value: 'Juvenil' }, { label: 'Maduro', value: 'Maduro' }] })} /></Col>
        <Col><Label text="Floración" /><Select value={form.floracion} placeholder="Seleccione" onPress={() => setPicker({ open: true, field: 'floracion', displayName: 'Floración', options: [{ label: 'Sí', value: 'Sí' }, { label: 'No', value: 'No' }] })} /></Col>
      </Row>
      <Row>
        <Col><Label text="Fructificación" /><Select value={form.fructificacion} placeholder="Seleccione" onPress={() => setPicker({ open: true, field: 'fructificacion', displayName: 'Fructificación', options: [{ label: 'Sí', value: 'Sí' }, { label: 'No', value: 'No' }] })} /></Col>
        <Col><Label text="Rectitud de fuste" /><Select value={form.rectitud} placeholder="Seleccione" onPress={() => setPicker({ open: true, field: 'rectitud', displayName: 'Rectitud de Fuste', options: [{ label: 'Recto', value: 'Recto' }, { label: 'Inclinado', value: 'Inclinado' }] })} /></Col>
      </Row>
      <Label text="Espacio de crecimiento" />
      <Select value={form.espacioCrec} placeholder="Seleccione" onPress={() => setPicker({ open: true, field: 'espacioCrec', displayName: 'Espacio de Crecimiento', options: [{ label: 'Adecuado', value: 'Adecuado' }, { label: 'Limitado', value: 'Limitado' }] })} />
    </SectionCard>
  );
}
