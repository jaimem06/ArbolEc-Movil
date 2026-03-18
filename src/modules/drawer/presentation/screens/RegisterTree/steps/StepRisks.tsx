import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { fetchCategoryTypes, groupCategoryTypesByKey, getCategoryOptionsFromDescriptions, hasMultipleFields } from '../data/selectService';
import { getLocalCategoryTypes } from '../data/localSelectService';
import { MultiSelectModal } from '../components/SelectModal';
import { PickerState } from '../types';

// Configuración de categorías del paso 5
const CATEGORIES = [
  { id: 6, name: 'Problemas físicos' },
  { id: 7, name: 'Riesgos potenciales' },
  { id: 8, name: 'Acciones recomendadas' },
];

import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

const DEFAULT_RISK_LEVELS = ['Bajo', 'Medio', 'Alto'];
const RISK_LEVEL_DIM_ALPHA = 0.4;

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

const normalizeRiskValue = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const getRiskBucket = (value: string): 'bajo' | 'medio' | 'alto' | 'otro' => {
  const normalized = normalizeRiskValue(value);

  if (normalized.includes('alto') || normalized.includes('high') || normalized.includes('critic')) {
    return 'alto';
  }

  if (normalized.includes('medio') || normalized.includes('moderad') || normalized.includes('media')) {
    return 'medio';
  }

  if (normalized.includes('bajo') || normalized.includes('leve') || normalized.includes('minim')) {
    return 'bajo';
  }

  return 'otro';
};

const withAlpha = (color: string, alpha: number) => {
  if (color.startsWith('#')) {
    const normalizedHex = color.replace('#', '');
    const fullHex = normalizedHex.length === 3
      ? normalizedHex.split('').map((char) => char + char).join('')
      : normalizedHex;

    const red = parseInt(fullHex.slice(0, 2), 16);
    const green = parseInt(fullHex.slice(2, 4), 16);
    const blue = parseInt(fullHex.slice(4, 6), 16);

    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  const rgbaMatch = color.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\)$/i);
  if (!rgbaMatch) return color;

  const [, red, green, blue, currentAlpha] = rgbaMatch;
  const finalAlpha = currentAlpha ? Math.max(0, Math.min(1, parseFloat(currentAlpha) * alpha)) : alpha;
  return `rgba(${red}, ${green}, ${blue}, ${finalAlpha})`;
};

const getRiskLevelStyles = (level: string, isSelected: boolean) => {
  const bucket = getRiskBucket(level);

  if (bucket === 'alto') {
    return {
      backgroundColor: colors.status.error,
      textColor: colors.text.white,
    };
  }

  if (bucket === 'medio') {
    return {
      backgroundColor: colors.status.warning,
      textColor: colors.text.white,
    };
  }

  if (bucket === 'bajo') {
    return {
      backgroundColor: colors.status.success,
      textColor: colors.text.white,
    };
  }

  return {
    backgroundColor: 'rgba(160, 230, 126, 0.35)',
    textColor: colors.text.white,
  };
};

export default function StepRisks({ form, setF, setPicker, setForm, useOnlineCatalogs = false }: any) {
  const [categoryData, setCategoryData] = useState<Record<number, { isMultiField: boolean; data: any }>>({});
  const [loading, setLoading] = useState(true);
  const { isTablet } = useScreenDimensions();
  const [multiPicker, setMultiPicker] = useState<PickerState>({ open: false });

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

  const getRiskLevels = (options: string[]) => {
    const incoming = (options || []).filter((opt) => !!opt && opt.trim() !== '');
    if (incoming.length === 0) return DEFAULT_RISK_LEVELS;

    const uniqueByNormalized = new Map<string, string>();
    incoming.forEach((opt) => {
      const key = normalizeRiskValue(opt);
      if (!uniqueByNormalized.has(key)) {
        uniqueByNormalized.set(key, opt.trim());
      }
    });

    const grouped = {
      bajo: [] as string[],
      medio: [] as string[],
      alto: [] as string[],
      otro: [] as string[],
    };

    Array.from(uniqueByNormalized.values()).forEach((opt) => {
      grouped[getRiskBucket(opt)].push(opt);
    });

    const ordered = [...grouped.bajo, ...grouped.medio, ...grouped.alto, ...grouped.otro];
    return ordered.length > 0 ? ordered : DEFAULT_RISK_LEVELS;
  };

  const renderRiskQuickOptions = (
    value: string,
    onChange: (selectedValue: string) => void,
    options: string[]
  ) => {
    const levels = getRiskLevels(options);
    const hasSelectedValue = (value || '').trim().length > 0;

    return (
      <View
        style={{
          flexDirection: 'row',
          borderRadius: 14,
          paddingHorizontal: 2,
          paddingVertical: 2,
          overflow: 'visible',
          borderWidth: 1,
          borderColor: 'rgba(0,0,0,0.14)',
        }}
      >
        {levels.map((level, index) => {
          const isSelected = normalizeRiskValue(value || '') === normalizeRiskValue(level);
          const tone = getRiskLevelStyles(level, isSelected);
          const effectiveBackgroundColor = !isSelected && hasSelectedValue
            ? withAlpha(tone.backgroundColor, RISK_LEVEL_DIM_ALPHA)
            : tone.backgroundColor;
          const isFirst = index === 0;
          const isLast = index === levels.length - 1;
          const dividerLeftWidth = isSelected ? (isFirst ? 2 : undefined) : (index === 0 ? 0 : 1);
          const dividerLeftColor = isSelected ? colors.primary.white : 'rgba(0,0,0,0.18)';

          return (
            <TouchableOpacity
              key={level}
              activeOpacity={0.9}
              onPress={() => onChange(level)}
              style={{
                flex: 1,
                height: isTablet ? 46 : 42,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: effectiveBackgroundColor,
                borderLeftWidth: dividerLeftWidth,
                borderLeftColor: dividerLeftColor,
                borderTopLeftRadius: isFirst ? 13 : 0,
                borderBottomLeftRadius: isFirst ? 13 : 0,
                borderTopRightRadius: isLast ? 13 : 0,
                borderBottomRightRadius: isLast ? 13 : 0,
                transform: [{ scale: isSelected ? 1.08 : 1 }],
                zIndex: isSelected ? 2 : 1,
                borderWidth: isSelected ? 2 : 0,
                borderColor: isSelected ? colors.primary.white : 'transparent',
              }}
            >
              <Text
                style={{
                  ...globalTextStyles.caption,
                  color: tone.textColor,
                  fontWeight: isSelected ? '700' : '600',
                  fontSize: isTablet ? (isSelected ? 15 : 14) : (isSelected ? 13 : 12),
                }}
              >
                {level}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderRiskLabel = (text: string, compact: boolean = false) => (
    <View style={{ minHeight: compact ? (isTablet ? 40 : 36) : (isTablet ? 54 : 50), justifyContent: 'flex-end' }}>
      <Label text={text} />
    </View>
  );

  const renderRiskOptionCell = (fieldName: string, riesgos: any) => {
    if (fieldName === 'otros') {
      return (
        <Col key="otros">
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
      <Col key={fieldConfig.formField}>
        {renderRiskLabel(catalogData.description || fieldConfig.fallbackDescription, fieldConfig.formField === 'caida')}
        {renderRiskQuickOptions(
          fieldValue,
          (selected) => setF(`riesgos.${fieldConfig.formField}`, selected),
          catalogData.options || []
        )}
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
            multiSelect: true
          })}
        />
      </SectionCard>

      {/* Riesgos Potenciales */}
      <SectionCard title="Riesgos Potenciales" icon="warning" subtitle="Evaluación de riesgos y amenazas">
        {renderRiskRows(isTablet ? TABLET_RISK_LAYOUT : MOBILE_RISK_LAYOUT, riesgos)}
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
            multiSelect: true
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
