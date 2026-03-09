import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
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

export default function StepRisks({ form, setF, setPicker, setForm }: any) {
  const [categoryData, setCategoryData] = useState<Record<number, { isMultiField: boolean; data: any }>>({});
  const [loading, setLoading] = useState(true);
  const { isTablet } = useScreenDimensions();
  const [multiPicker, setMultiPicker] = useState<PickerState>({ open: false });

  useEffect(() => {
    const loadCategoryTypes = async () => {
      setLoading(true);
      try {
        const results = await Promise.all(
          CATEGORIES.map(async (cat) => {
            try {
              return await fetchCategoryTypes(cat.id);
            } catch (err: any) {
              console.warn(`Online fetch failed for cat ${cat.id}, trying local DB`, err);
              try {
                return await getLocalCategoryTypes(cat.id);
              } catch (localErr) {
                console.error(`Local fetch failed for cat ${cat.id}`, localErr);
                return [];
              }
            }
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
        console.error('Error loading category types:', error);
      } finally {
        setLoading(false);
      }
    };

    loadCategoryTypes();
  }, []);

  const createOptions = (options: string[]) =>
    (options || []).map(opt => ({ label: opt, value: opt }));

  const getSimpleOptions = (categoryId: number) =>
    !categoryData[categoryId]?.isMultiField ? categoryData[categoryId]?.data || [] : [];

  const getMultiFieldData = (categoryId: number) =>
    categoryData[categoryId]?.isMultiField ? categoryData[categoryId].data : {};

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
        {isTablet ? (
          // Tablet Grid (3 columns where possible)
          <>
            <Row>
              <Col>
                <Label text={riesgos.rsgoCaida?.description || "Caída"} />
                <Select
                  value={form.riesgos?.caida}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.caida',
                    displayName: 'Riesgo de Caída',
                    options: createOptions(riesgos.rsgoCaida?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.rsgoAfeccionConstr?.description || "Afectación a construcciones"} />
                <Select
                  value={form.riesgos?.construcciones}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.construcciones',
                    displayName: 'Afectación a Construcciones',
                    options: createOptions(riesgos.rsgoAfeccionConstr?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.rsgoInterfCirculacion?.description || "Interferencia circulación"} />
                <Select
                  value={form.riesgos?.circulacion}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.circulacion',
                    displayName: 'Interferencia en Circulación',
                    options: createOptions(riesgos.rsgoInterfCirculacion?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={riesgos.rsgoRedesElectricas?.description || "Interferencia redes aéreas"} />
                <Select
                  value={form.riesgos?.redesAereas}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.redesAereas',
                    displayName: 'Interferencia en Redes Aéreas',
                    options: createOptions(riesgos.rsgoRedesElectricas?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.rsgoInfraestructura?.description || "Daño por raíces"} />
                <Select
                  value={form.riesgos?.danoRaices}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.danoRaices',
                    displayName: 'Daño por Raíces',
                    options: createOptions(riesgos.rsgoInfraestructura?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.riesgoOtros?.description || "Otros riesgos"} />
                <Input
                  value={form.riesgos?.otros}
                  onChangeText={(t: string) => setF('riesgos.otros', t)}
                  placeholder="Opcional"
                />
              </Col>
            </Row>
          </>
        ) : (
          // Mobile Layout (2 columns)
          <>
            <Row>
              <Col>
                <Label text={riesgos.rsgoCaida?.description || "Caída"} />
                <Select
                  value={form.riesgos?.caida}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.caida',
                    displayName: 'Riesgo de Caída',
                    options: createOptions(riesgos.rsgoCaida?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.rsgoAfeccionConstr?.description || "Afectación a construcciones"} />
                <Select
                  value={form.riesgos?.construcciones}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.construcciones',
                    displayName: 'Afectación a Construcciones',
                    options: createOptions(riesgos.rsgoAfeccionConstr?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={riesgos.rsgoInterfCirculacion?.description || "Interferencia circulación"} />
                <Select
                  value={form.riesgos?.circulacion}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.circulacion',
                    displayName: 'Interferencia en Circulación',
                    options: createOptions(riesgos.rsgoInterfCirculacion?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.rsgoRedesElectricas?.description || "Interferencia redes aéreas"} />
                <Select
                  value={form.riesgos?.redesAereas}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.redesAereas',
                    displayName: 'Interferencia en Redes Aéreas',
                    options: createOptions(riesgos.rsgoRedesElectricas?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={riesgos.rsgoInfraestructura?.description || "Daño por raíces"} />
                <Select
                  value={form.riesgos?.danoRaices}
                  placeholder="Riesgo"
                  onPress={() => setPicker({
                    open: true,
                    field: 'riesgos.danoRaices',
                    displayName: 'Daño por Raíces',
                    options: createOptions(riesgos.rsgoInfraestructura?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={riesgos.riesgoOtros?.description || "Otros riesgos"} />
                <Input
                  value={form.riesgos?.otros}
                  onChangeText={(t: string) => setF('riesgos.otros', t)}
                  placeholder="Opcional"
                />
              </Col>
            </Row>
          </>
        )}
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
