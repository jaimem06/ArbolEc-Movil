import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, LayoutChangeEvent } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { fetchCategoryTypes, groupCategoryTypesByKey, getCategoryOptionsFromDescriptions, hasMultipleFields } from '../data/selectService';
import { getLocalCategoryTypes } from '../data/localSelectService';
import { MultiSelectModal } from '../components/SelectModal';
import { PickerState } from '../types';
import TrafficLightSelector from '../components/TrafficLightSelector';
import { getTrafficTone } from '../components/trafficLightUtils';

// Configuración de categorías del paso 5
const CATEGORIES = [
  { id: 6, name: 'Problemas físicos' },
  { id: 7, name: 'Riesgos potenciales' },
  { id: 8, name: 'Acciones recomendadas' },
];

import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

const RISK_FIELDS = [
  {
    formField: 'danoRaices',
    catalogKey: 'rsgoInfraestructura',
    displayName: 'Daño por Raíces',
    fallbackDescription: 'Daño por raíces',
  },
  {
    formField: 'construcciones',
    catalogKey: 'rsgoAfeccionConstr',
    displayName: 'Afectación a Construcciones',
    fallbackDescription: 'Afectación a construcciones',
  },
  {
    formField: 'circulacion',
    catalogKey: 'rsgoInterfCirculacion',
    displayName: 'Interferencia en Circulación',
    fallbackDescription: 'Interferencia circulación',
  },
  {
    formField: 'redesAereas',
    catalogKey: 'rsgoRedesElectricas',
    displayName: 'Interferencia en Redes Aéreas',
    fallbackDescription: 'Interferencia redes aéreas',
  },
  {
    formField: 'caida',
    catalogKey: 'rsgoCaida',
    displayName: 'Riesgo de Caída',
    fallbackDescription: 'Caída',
  },
] as const;

const RISK_FIELD_MAP = RISK_FIELDS.reduce((acc, field) => {
  acc[field.formField] = field;
  return acc;
}, {} as Record<(typeof RISK_FIELDS)[number]['formField'], (typeof RISK_FIELDS)[number]>);

const TABLET_RISK_LAYOUT = [
  ['danoRaices', 'construcciones', 'circulacion'],
  ['redesAereas', 'caida', 'otros'],
] as const;

const MOBILE_RISK_LAYOUT = [
  ['danoRaices', 'construcciones'],
  ['circulacion', 'redesAereas'],
  ['caida', 'otros'],
] as const;


export default function StepRisks({ form, setF, setPicker, setForm, useOnlineCatalogs = false, onFieldLayout }: any) {
  const [categoryData, setCategoryData] = useState<Record<number, { isMultiField: boolean; data: any }>>({});
  const [loading, setLoading] = useState(true);
  const { isTablet } = useScreenDimensions();
  const [multiPicker, setMultiPicker] = useState<PickerState>({ open: false });

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  useEffect(() => {
    const loadCategoryTypes = async () => {
      setLoading(true);
      try {
        const loadCategoryById = async (categoryId: number) => {
          if (useOnlineCatalogs) {
            try {
              return await fetchCategoryTypes(categoryId);
            } catch {
              return await getLocalCategoryTypes(categoryId);
            }
          }

          return await getLocalCategoryTypes(categoryId);
        };

        const results = await Promise.all(
          CATEGORIES.map((cat) => loadCategoryById(cat.id))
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

  const markAllAsLow = () => {
    const lowValues = RISK_FIELDS.reduce((acc, field) => {
      const catalogData = riesgos?.[field.catalogKey] || {};
      const options: string[] = catalogData.options || [];
      const lowOption = options.find(
        (opt, idx) => getTrafficTone(opt, idx, options.length) === 'success'
      );
      acc[field.formField] = lowOption ?? (options.length > 0 ? options[0] : 'Bajo');
      return acc;
    }, {} as Record<string, string>);
    setForm((prev: any) => ({
      ...prev,
      riesgos: { ...prev.riesgos, ...lowValues },
    }));
  };

  const renderRiskLabel = (text: string, compact: boolean = false, required: boolean = false) => (
    <View style={{ minHeight: compact ? (isTablet ? 40 : 36) : (isTablet ? 54 : 50), justifyContent: 'flex-end' }}>
      <Label text={text} required={required} />
    </View>
  );

  const renderRiskOptionCell = (fieldName: string, riesgos: any) => {
    if (fieldName === 'otros') {
      return (
        <Col key="otros" onLayout={handleFieldLayout('riesgos.otros')}>
          {renderRiskLabel(riesgos.riesgoOtros?.description || 'Otros riesgos', true)}
          <Input
            value={form.riesgos?.otros}
            onChangeText={(t: string) => setF('riesgos.otros', t)}
            placeholder="Opcional"
          />
        </Col>
      );
    }

    const fieldConfig = RISK_FIELD_MAP[fieldName as keyof typeof RISK_FIELD_MAP];
    if (!fieldConfig) return null;

    const catalogData = riesgos?.[fieldConfig.catalogKey] || {};
    const fieldValue = form.riesgos?.[fieldConfig.formField] || '';

    return (
      <Col key={fieldConfig.formField} onLayout={handleFieldLayout(`riesgos.${fieldConfig.formField}`)}>
        {renderRiskLabel(
          catalogData.description || fieldConfig.fallbackDescription,
          fieldConfig.formField === 'caida',
          true
        )}
        <TrafficLightSelector
          value={fieldValue}
          onChange={(selected) => setF(`riesgos.${fieldConfig.formField}`, selected)}
          options={catalogData.options || []}
          fallbackLevels={['Bajo', 'Medio', 'Alto']}
        />
      </Col>
    );
  };

  const renderRiskRows = (layout: readonly (readonly string[])[], riesgos: any) => {
    return layout.map((row, rowIndex) => (
      <Row key={`risk-row-${rowIndex}`}>
        {row.map((fieldName) => renderRiskOptionCell(fieldName, riesgos))}
      </Row>
    ));
  };

  if (loading) {
    return (
      <SectionCard title="Problemas y Riesgos" icon="warning" subtitle="Cargando información...">
        <View style={{ padding: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={[globalTextStyles.bodyMedium, { marginTop: spacing.md, color: colors.text.primary }]}>Cargando datos...</Text>
        </View>
      </SectionCard>
    );
  }

  const riesgos = getMultiFieldData(7);

  return (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {/* Riesgos Potenciales */}
      <SectionCard
        title="Riesgos Potenciales"
        icon="warning"
        subtitle="Evaluación de riesgos y amenazas"
        right={
          <TouchableOpacity
            onPress={markAllAsLow}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 10,
              backgroundColor: colors.primary.light,
            }}
          >
            <Text style={{ fontSize: 11, color: colors.text.white, fontWeight: '700' }}>✓ Todo Bajo</Text>
          </TouchableOpacity>
        }
      >
        {renderRiskRows(isTablet ? TABLET_RISK_LAYOUT : MOBILE_RISK_LAYOUT, riesgos)}
      </SectionCard>

      {/* Problemas Físicos */}
      <SectionCard title="Problemas Físicos" icon="report-problem" subtitle="Daños y defectos estructurales">
        <Label text="Tipo de problema físico" />
        <Select
          value={form.problemasFisicos}
          placeholder="Seleccionar tipo"
          onPress={() => setMultiPicker({
            open: true,
            field: 'problemasFisicos',
            displayName: 'Problemas Físicos',
            options: createOptions(getSimpleOptions(6)),
            multiSelect: true,
            optionLayout: 'grid',
            hideSearch: true,
          })}
        />
      </SectionCard>

      {/* Evaluación de Riesgos */}
      <SectionCard title="Evaluación de Riesgos" icon="assessment" subtitle="Nivel de riesgo y prioridad de atención">
        <View onLayout={handleFieldLayout('nivelRiesgoGeneral')}>
          <Label text="Nivel de Riesgos" required={true} />
          <TrafficLightSelector
            value={form.nivelRiesgoGeneral || ''}
            onChange={val => setF('nivelRiesgoGeneral', val)}
            options={riesgos?.nivelRiesgoGeneral?.options || []}
            fallbackLevels={['Bajo', 'Medio', 'Alto', 'Crítico']}
          />
        </View>
        <View onLayout={handleFieldLayout('prioridadAtencion')}>
          <Label text="Prioridad de atención" required={true} />
          <TrafficLightSelector
            value={form.prioridadAtencion || ''}
            onChange={val => setF('prioridadAtencion', val)}
            fallbackLevels={['Baja', 'Media', 'Alta', 'Urgente']}
          />
        </View>
      </SectionCard>

      {/* Acciones Recomendadas */}
      <SectionCard title="Acciones Recomendadas" icon="build" subtitle="Medidas de manejo y corrección">
        <Label text="Acciones recomendadas" />
        <Select
          value={form.acciones}
          placeholder="Seleccionar acción"
          onPress={() => setMultiPicker({
            open: true,
            field: 'acciones',
            displayName: 'Acciones Recomendadas',
            options: createOptions(getSimpleOptions(8)),
            multiSelect: true,
            optionLayout: 'grid',
            hideSearch: true,
          })}
        />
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
