import React from 'react';
import { Text, View, StyleSheet, ActivityIndicator, LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import SliderInput from '../components/SliderInput';
import { useStep3Selects } from '../hooks/useStep3Selects';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import type { RegisterTreeForm, PickerState } from '../types';

type SelectOption = { label: string; value: any };

type FieldConfig = {
  field: keyof RegisterTreeForm;
  label: string;
  placeholder: string;
  onChangeText?: (text: string) => void;
};

type SelectFieldConfig = {
  field: string;
  value: string;
  label: string;
  displayName: string;
  options: SelectOption[];
};

interface StepAdvanceMeasurementProps {
  form: RegisterTreeForm;
  setF: (field: string, value: any) => void;
  setPicker: (value: PickerState) => void;
  useOnlineCatalogs?: boolean;
  onFieldLayout?: (fieldKey: string, y: number) => void;
}

// Paso 3: Registro de árbol para Mediciones avanzadas
export default function StepAdvanceMeasurement({
  form, setF, setPicker, useOnlineCatalogs = false, onFieldLayout
}: StepAdvanceMeasurementProps) {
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

  const sanitizeNumericInput = (text: string) => text.replace(/[^0-9.]/g, '');

  const syncDerivedMetric = (text: string, sourceField: 'circunferencia' | 'diametro') => {
    const cleanText = sanitizeNumericInput(text);
    setF(sourceField, cleanText);

    const parsedValue = parseFloat(cleanText);
    if (isNaN(parsedValue) || parsedValue <= 0) {
      if (cleanText === '') {
        setF(sourceField === 'circunferencia' ? 'diametro' : 'circunferencia', '');
      }
      return;
    }

    const derivedValue = sourceField === 'circunferencia'
      ? (parsedValue / Math.PI).toFixed(2)
      : (parsedValue * Math.PI).toFixed(2);

    setF(sourceField === 'circunferencia' ? 'diametro' : 'circunferencia', derivedValue);
  };

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  const handleChangeCircunferencia = (text: string) => {
    syncDerivedMetric(text, 'circunferencia');
  };

  const handleChangeDiametro = (text: string) => {
    syncDerivedMetric(text, 'diametro');
  };

  const openSelectPicker = (field: string, displayName: string, options: SelectOption[]) => {
    setPicker({
      open: true,
      field,
      displayName,
      options,
    });
  };

  const renderInputField = ({ field, label, placeholder, onChangeText }: FieldConfig) => (
    <Col
      style={styles.col}
      key={String(field)}
      onLayout={(e: LayoutChangeEvent) => onFieldLayout?.(String(field), e.nativeEvent.layout.y)}
    >
      <Label text={label} required={true} />
      <Input
        value={form[field] as string}
        onChangeText={onChangeText || ((text: string) => setF(String(field), text))}
        placeholder={placeholder}
        keyboardType="numeric"
        section="step-3"
      />
    </Col>
  );

  const renderSelectField = ({ field, value, label, displayName, options }: SelectFieldConfig) => (
    <Col
      style={styles.col}
      key={field}
      onLayout={(e: LayoutChangeEvent) => onFieldLayout?.(field, e.nativeEvent.layout.y)}
    >
      <Label text={label} required={true} />
      <Select
        value={value}
        placeholder="Seleccione"
        onPress={() => openSelectPicker(field, displayName, options)}
        section="step-3"
      />
    </Col>
  );

  const measurementRows: FieldConfig[][] = isTablet
    ? [
      [
        { field: 'alturaTotal', label: 'Altura total (m)', placeholder: 'Ingresar Altura Total' },
        { field: 'alturaComercial', label: 'Alt. comercial (m)', placeholder: 'Ingresar Altura Comercial' },
      ],
      [
        {
          field: 'diametro',
          label: 'Diámetro (cm)',
          placeholder: 'Ingresar Diámetro',
          onChangeText: handleChangeDiametro,
        },
        {
          field: 'circunferencia',
          label: 'Circ. fuste (cm)',
          placeholder: 'Ingresar Circunferencia',
          onChangeText: handleChangeCircunferencia,
        },
      ],
      [
        { field: 'copaNS', label: 'Copa N-S (m)', placeholder: 'Ingresar Copa N-S' },
        { field: 'copaEO', label: 'Copa E-O (m)', placeholder: 'Ingresar Copa E-O' },
      ],
    ]
    : [
      [
        { field: 'alturaTotal', label: 'Altura total (m)', placeholder: 'Ingresar en metros' },
        { field: 'alturaComercial', label: 'Alt. comercial (m)', placeholder: 'Ingresar en metros' },
      ],
      [
        {
          field: 'circunferencia',
          label: 'Circ. fuste (cm)',
          placeholder: 'Ingresar en centímetros',
          onChangeText: handleChangeCircunferencia,
        },
        {
          field: 'diametro',
          label: 'Diámetro (cm)',
          placeholder: 'Ingresar en centímetros',
          onChangeText: handleChangeDiametro,
        },
      ],
      [
        { field: 'copaNS', label: 'Copa N-S (m)', placeholder: 'Ingresar en metros' },
        { field: 'copaEO', label: 'Copa E-O (m)', placeholder: 'Ingresar en metros' },
      ],
    ];

  const selectRows: SelectFieldConfig[][] = [
    [
      {
        field: 'fitosanitario.copa',
        value: form.fitosanitario?.copa || '',
        label: estadoCopaLabel || 'Estado de Copa',
        displayName: 'Estado de Copa',
        options: estadoCopaOptions,
      },
      {
        field: 'rectitud',
        value: form.rectitud,
        label: 'Rectitud fuste',
        displayName: 'Rectitud de Fuste',
        options: rectitudOptions,
      },
    ],
    [
      {
        field: 'madurez',
        value: form.madurez,
        label: 'Madurez',
        displayName: 'Madurez',
        options: madurezOptions,
      },
      {
        field: 'floracion',
        value: form.floracion,
        label: 'Floración',
        displayName: 'Floración',
        options: floracionOptions,
      },
    ],
    [
      {
        field: 'fructificacion',
        value: form.fructificacion,
        label: 'Fructificación',
        displayName: 'Fructificación',
        options: fructificacionOptions,
      },
      {
        field: 'espacioCrec',
        value: form.espacioCrec,
        label: 'Espacio de crecimiento',
        displayName: 'Espacio de Crecimiento',
        options: espacioCrecOptions,
      },
    ],
  ];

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
        {measurementRows.map((row, rowIndex) => (
          <Row style={styles.row} key={`measurement-row-${rowIndex}`}>
            {row.map(renderInputField)}
          </Row>
        ))}

        <Row style={styles.row}>
          <Col style={styles.colFull}>
            <Label text="% Follaje" required={true} />
            <SliderInput
              value={form.follaje}
              onChange={(text: string) => setF('follaje', text)}
              placeholder={isTablet ? 'Ingresar % Follaje' : 'Ej: 75'}
              min={0}
              max={100}
              step={5}
            />
          </Col>
        </Row>

        {selectRows.map((row, rowIndex) => (
          <Row style={styles.row} key={`select-row-${rowIndex}`}>
            {row.map(renderSelectField)}
          </Row>
        ))}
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
});
