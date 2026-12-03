import React, { useMemo } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, LayoutChangeEvent } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Select } from '../components/FormPrimitives';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { beginBatch, endBatch } from '@legendapp/state';
import { groupCategoryTypesByKey, getCategoryOptionsFromDescriptions, hasMultipleFields } from '../data/selectService';
import { useRegisterCatalogs } from '../context/RegisterCatalogsContext';
import TrafficLightSelector from '../components/TrafficLightSelector';
import { PickerState } from '../types';

// Configuración de categorías del paso 4
const CATEGORIES = [
  { id: 1, name: 'Estado fitosanitario' },
  { id: 2, name: 'Presencia de enfermedades' },
  { id: 3, name: 'Ubicación de enfermedades' },
  { id: 4, name: 'Tipos de Plagas' },
  { id: 5, name: 'Ubicación de plagas' },
];


const PHYTOSANITARY_FIELDS = [
  {
    formField: 'raiz',
    catalogKey: 'calidadRaiz',
    fallbackDescription: 'Raíz',
  },
  {
    formField: 'fuste',
    catalogKey: 'calidadFuste',
    fallbackDescription: 'Fuste',
  },
  {
    formField: 'corteza',
    catalogKey: 'calidadCorteza',
    fallbackDescription: 'Corteza',
  },
  {
    formField: 'ramas',
    catalogKey: 'calidadRamas',
    fallbackDescription: 'Ramas',
  },
  {
    formField: 'hojas',
    catalogKey: 'calidadHojas',
    fallbackDescription: 'Hojas',
  },
  {
    formField: 'cima',
    catalogKey: 'calidadCima',
    fallbackDescription: 'Cima',
  },
] as const;

const PHYTOSANITARY_FIELD_MAP = PHYTOSANITARY_FIELDS.reduce((acc, field) => {
  acc[field.formField] = field;
  return acc;
}, {} as Record<(typeof PHYTOSANITARY_FIELDS)[number]['formField'], (typeof PHYTOSANITARY_FIELDS)[number]>);

const PHYTOSANITARY_LAYOUT = [
  ['raiz'],
  ['fuste'],
  ['corteza'],
  ['ramas'],
  ['hojas'],
  ['cima'],
] as const;

export default function StepPhytosanitary({ form, setF, setPicker, setForm, useOnlineCatalogs = false, onFieldLayout }: any) {
  // Catálogos precargados por RegisterCatalogsProvider (offline-first, en memoria): navegar a este
  // step no dispara fetch ni spinner. Se derivan las categorías fitosanitarias sincrónicamente.
  const { categoryTypesById, status } = useRegisterCatalogs();
  const loading = status === 'loading';

  // Registra la posicion Y de cada campo para que el modal de "campos faltantes" pueda saltar a el.
  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  const categoryData = useMemo(() => {
    return CATEGORIES.reduce((acc, cat) => {
      const result = categoryTypesById[cat.id] || [];
      const isMulti = hasMultipleFields(result);
      acc[cat.id] = {
        isMultiField: isMulti,
        data: isMulti
          ? groupCategoryTypesByKey(result)
          : getCategoryOptionsFromDescriptions(result),
      };
      return acc;
    }, {} as Record<number, { isMultiField: boolean; data: any }>);
  }, [categoryTypesById]);

  const createOptions = (options: string[]) =>
    (options || []).map(opt => ({ label: opt, value: opt }));

  const getSimpleOptions = (categoryId: number) =>
    !categoryData[categoryId]?.isMultiField ? categoryData[categoryId]?.data || [] : [];

  const getMultiFieldData = (categoryId: number) =>
    categoryData[categoryId]?.isMultiField ? categoryData[categoryId].data : {};

  const markAllAsGood = () => {
    beginBatch();
    PHYTOSANITARY_FIELDS.forEach((field) => {
      const catalogData = fitosanitario?.[field.catalogKey] || {};
      const options: string[] = catalogData.options || [];
      const goodVal = options.length > 0 ? options[0] : 'Bueno';
      setF(`fitosanitario.${field.formField}`, goodVal);
    });
    endBatch();
  };

  const renderPhytosanitaryOptionCell = (fieldName: string, fitosanitario: any) => {
    const fieldConfig = PHYTOSANITARY_FIELD_MAP[fieldName as keyof typeof PHYTOSANITARY_FIELD_MAP];
    if (!fieldConfig) return null;

    const catalogData = fitosanitario?.[fieldConfig.catalogKey] || {};
    const fieldValue = form.fitosanitario?.[fieldConfig.formField] || '';

    return (
      <Col key={fieldConfig.formField} onLayout={handleFieldLayout(`fitosanitario.${fieldConfig.formField}`)}>
        <Label text={catalogData.description || fieldConfig.fallbackDescription} />
        <TrafficLightSelector
          value={fieldValue}
          onChange={(selected) => setF(`fitosanitario.${fieldConfig.formField}`, selected)}
          options={catalogData.options || []}
          fallbackLevels={['Bueno', 'Regular', 'Malo']}
          columns={1}
          section="step-4"
        />
      </Col>
    );
  };

  const renderPhytosanitaryRows = (layout: readonly (readonly string[])[], fitosanitario: any) => {
    return layout.map((row, rowIndex) => (
      <Row key={`phytosanitary-row-${rowIndex}`}>
        {row.map((fieldName) => renderPhytosanitaryOptionCell(fieldName, fitosanitario))}
      </Row>
    ));
  };

  if (loading) {
    return (
      <SectionCard section="step-3" title="Estado Fitosanitario" icon="healing" subtitle="Cargando información...">
        <View style={{ padding: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={[globalTextStyles.bodyMedium, { marginTop: spacing.md, color: colors.text.primary }]}>Cargando datos...</Text>
        </View>
      </SectionCard>
    );
  }

  const fitosanitario = getMultiFieldData(1);

  return (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {/* Enfermedades */}
      <SectionCard section="step-3" title="Enfermedades" icon="bug-report" subtitle="Presencia y ubicación de enfermedades">
        <Row>
          <Col>
            <Label text="Presencia de enfermedades" />
            <Select
              value={form.enfermedades}
              placeholder="Seleccionar tipo"
              onPress={() => setPicker({
                open: true,
                field: 'enfermedades',
                displayName: 'Presencia de Enfermedades',
                options: createOptions(getSimpleOptions(2)),
                multiSelect: true
              })}
            />
          </Col>
          <Col>
            <Label text="Ubicación de enfermedades" />
            <Select
              value={form.ubicEnfermedades}
              placeholder="Seleccionar ubicación"
              onPress={() => setPicker({
                open: true,
                field: 'ubicEnfermedades',
                displayName: 'Ubicación de Enfermedades',
                options: createOptions(getSimpleOptions(3)),
                multiSelect: true
              })}
            />
          </Col>
        </Row>
      </SectionCard>

      {/* Plagas */}
      <SectionCard section="step-3" title="Plagas" icon="pest-control" subtitle="Presencia y ubicación de plagas">
        <Row>
          <Col>
            <Label text="Presencia de plagas" />
            <Select
              value={form.plagas}
              placeholder="Seleccionar tipo"
              onPress={() => setPicker({
                open: true,
                field: 'plagas',
                displayName: 'Presencia de Plagas',
                options: createOptions(getSimpleOptions(4)),
                multiSelect: true
              })}
            />
          </Col>
          <Col>
            <Label text="Ubicación de plagas" />
            <Select
              value={form.ubicPlagas}
              placeholder="Seleccionar ubicación"
              onPress={() => setPicker({
                open: true,
                field: 'ubicPlagas',
                displayName: 'Ubicación de Plagas',
                options: createOptions(getSimpleOptions(5)),
                multiSelect: true
              })}
            />
          </Col>
        </Row>
      </SectionCard>

      {/* Estado Fitosanitario */}
      <SectionCard
        section="step-3"
        title="Estado Fitosanitario"
        icon="healing"
        subtitle="Condición de las partes del árbol"
        right={
          <TouchableOpacity
            onPress={markAllAsGood}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 10,
              backgroundColor: colors.primary.light,
            }}
          >
            <Text style={{ fontSize: 11, color: colors.text.white, fontWeight: '700' }}>✓ Todo Bueno</Text>
          </TouchableOpacity>
        }
      >
        {renderPhytosanitaryRows(PHYTOSANITARY_LAYOUT, fitosanitario)}
      </SectionCard>
    </View>
  );
}