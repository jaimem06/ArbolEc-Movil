import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, LayoutChangeEvent } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Select } from '../components/FormPrimitives';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { fetchCategoryTypes, groupCategoryTypesByKey, getCategoryOptionsFromDescriptions, hasMultipleFields } from '../data/selectService';
import { getLocalCategoryTypes } from '../data/localSelectService';
import { MultiSelectModal } from '../components/SelectModal';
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
  const [categoryData, setCategoryData] = useState<Record<number, { isMultiField: boolean; data: any }>>({});
  const [loading, setLoading] = useState(true);
  const [multiPicker, setMultiPicker] = useState<PickerState>({ open: false });

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  useEffect(() => {
    const loadCategoryTypes = async () => {
      setLoading(true);
      try {
        const results = await Promise.all(
          CATEGORIES.map(async (cat) => {
            if (useOnlineCatalogs) {
              try {
                return await fetchCategoryTypes(cat.id);
              } catch {
                return await getLocalCategoryTypes(cat.id);
              }
            }

            return await getLocalCategoryTypes(cat.id);
          })
        );

        const data = results.reduce((acc, result, index) => {
          const categoryId = CATEGORIES[index].id;
          const isMulti = hasMultipleFields(result);

          acc[categoryId] = {
            isMultiField: isMulti,
            data: isMulti
              ? groupCategoryTypesByKey(result)
              : getCategoryOptionsFromDescriptions(result)
          };
          return acc;
        }, {} as Record<number, { isMultiField: boolean; data: any }>);

        setCategoryData(data);
      } catch (error) {
        setCategoryData({});
      } finally {
        setLoading(false);
      }
    };

    loadCategoryTypes();
  }, [useOnlineCatalogs]);

  const createOptions = (options: string[]) =>
    (options || []).map(opt => ({ label: opt, value: opt }));

  const getSimpleOptions = (categoryId: number) =>
    !categoryData[categoryId]?.isMultiField ? categoryData[categoryId]?.data || [] : [];

  const getMultiFieldData = (categoryId: number) =>
    categoryData[categoryId]?.isMultiField ? categoryData[categoryId].data : {};

  const markAllAsGood = () => {
    const goodValues = PHYTOSANITARY_FIELDS.reduce((acc, field) => {
      const catalogData = fitosanitario?.[field.catalogKey] || {};
      const options: string[] = catalogData.options || [];
      acc[field.formField] = options.length > 0 ? options[0] : 'Bueno';
      return acc;
    }, {} as Record<string, string>);
    setForm((prev: any) => ({
      ...prev,
      fitosanitario: { ...prev.fitosanitario, ...goodValues },
    }));
  };

  const renderPhytosanitaryOptionCell = (fieldName: string, fitosanitario: any) => {
    const fieldConfig = PHYTOSANITARY_FIELD_MAP[fieldName as keyof typeof PHYTOSANITARY_FIELD_MAP];
    if (!fieldConfig) return null;

    const catalogData = fitosanitario?.[fieldConfig.catalogKey] || {};
    const fieldValue = form.fitosanitario?.[fieldConfig.formField] || '';

    return (
      <Col key={fieldConfig.formField} onLayout={handleFieldLayout(`fitosanitario.${fieldConfig.formField}`)}>
        <Label text={catalogData.description || fieldConfig.fallbackDescription} required={true} />
        <TrafficLightSelector
          value={fieldValue}
          onChange={(selected) => setF(`fitosanitario.${fieldConfig.formField}`, selected)}
          options={catalogData.options || []}
          fallbackLevels={['Bueno', 'Regular', 'Malo']}
          columns={1}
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
      <SectionCard title="Estado Fitosanitario" icon="healing" subtitle="Cargando información...">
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
      <SectionCard title="Enfermedades" icon="bug-report" subtitle="Presencia y ubicación de enfermedades">
        <Row>
          <Col onLayout={handleFieldLayout('enfermedades')}>
            <Label text="Presencia de enfermedades" />
            <Select
              value={form.enfermedades}
              placeholder="Seleccionar tipo"
              onPress={() => setMultiPicker({
                open: true,
                field: 'enfermedades',
                displayName: 'Presencia de Enfermedades',
                options: createOptions(getSimpleOptions(2)),
                multiSelect: true,
                optionLayout: 'grid',
                hideSearch: true,
              })}
            />
          </Col>
          <Col onLayout={handleFieldLayout('ubicEnfermedades')}>
            <Label text="Ubicación de enfermedades" />
            <Select
              value={form.ubicEnfermedades}
              placeholder="Seleccionar ubicación"
              onPress={() => setMultiPicker({
                open: true,
                field: 'ubicEnfermedades',
                displayName: 'Ubicación de Enfermedades',
                options: createOptions(getSimpleOptions(3)),
                multiSelect: true,
                optionLayout: 'grid',
                hideSearch: true,
              })}
            />
          </Col>
        </Row>
      </SectionCard>

      {/* Plagas */}
      <SectionCard title="Plagas" icon="pest-control" subtitle="Presencia y ubicación de plagas">
        <Row>
          <Col onLayout={handleFieldLayout('plagas')}>
            <Label text="Presencia de plagas" />
            <Select
              value={form.plagas}
              placeholder="Seleccionar tipo"
              onPress={() => setMultiPicker({
                open: true,
                field: 'plagas',
                displayName: 'Presencia de Plagas',
                options: createOptions(getSimpleOptions(4)),
                multiSelect: true,
                optionLayout: 'grid',
                hideSearch: true,
              })}
            />
          </Col>
          <Col onLayout={handleFieldLayout('ubicPlagas')}>
            <Label text="Ubicación de plagas" />
            <Select
              value={form.ubicPlagas}
              placeholder="Seleccionar ubicación"
              onPress={() => setMultiPicker({
                open: true,
                field: 'ubicPlagas',
                displayName: 'Ubicación de Plagas',
                options: createOptions(getSimpleOptions(5)),
                multiSelect: true,
                optionLayout: 'grid',
                hideSearch: true,
              })}
            />
          </Col>
        </Row>
      </SectionCard>

      {/* Estado Fitosanitario */}
      <SectionCard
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

      <MultiSelectModal
        picker={multiPicker}
        setPicker={setMultiPicker}
        setForm={setForm}
        form={form}
      />
    </View>
  );
}
