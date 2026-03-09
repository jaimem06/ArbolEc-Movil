import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Select } from '../components/FormPrimitives';
import { globalTextStyles, spacing, colors } from '@styles/theme';
import { fetchCategoryTypes, groupCategoryTypesByKey, getCategoryOptionsFromDescriptions, hasMultipleFields } from '../data/selectService';
import { getLocalCategoryTypes } from '../data/localSelectService';
import { MultiSelectModal } from '../components/SelectModal';
import { PickerState } from '../types';

// Configuración de categorías del paso 4
const CATEGORIES = [
  { id: 1, name: 'Estado fitosanitario' },
  { id: 2, name: 'Presencia de enfermedades' },
  { id: 3, name: 'Ubicación de enfermedades' },
  { id: 4, name: 'Tipos de Plagas' },
  { id: 5, name: 'Ubicación de plagas' },
];

import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

export default function StepPhytosanitary({ form, setF, setPicker, setForm }: any) {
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
      {/* Estado Fitosanitario */}
      <SectionCard title="Estado Fitosanitario" icon="healing" subtitle="Condición de las partes del árbol">
        {isTablet ? (
          // Tablet Grid (3 columns)
          <>
            <Row>
              <Col>
                <Label text={fitosanitario.calidadRaiz?.description || "Raíz"} />
                <Select
                  value={form.fitosanitario?.raiz}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.raiz',
                    displayName: 'Estado de Raíz',
                    options: createOptions(fitosanitario.calidadRaiz?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadFuste?.description || "Fuste"} />
                <Select
                  value={form.fitosanitario?.fuste}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.fuste',
                    displayName: 'Estado de Fuste',
                    options: createOptions(fitosanitario.calidadFuste?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadCorteza?.description || "Corteza"} />
                <Select
                  value={form.fitosanitario?.corteza}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.corteza',
                    displayName: 'Estado de Corteza',
                    options: createOptions(fitosanitario.calidadCorteza?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={fitosanitario.calidadRamas?.description || "Ramas"} />
                <Select
                  value={form.fitosanitario?.ramas}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.ramas',
                    displayName: 'Estado de Ramas',
                    options: createOptions(fitosanitario.calidadRamas?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadHojas?.description || "Hojas"} />
                <Select
                  value={form.fitosanitario?.hojas}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.hojas',
                    displayName: 'Estado de Hojas',
                    options: createOptions(fitosanitario.calidadHojas?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadCima?.description || "Cima"} />
                <Select
                  value={form.fitosanitario?.cima}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.cima',
                    displayName: 'Estado de Cima',
                    options: createOptions(fitosanitario.calidadCima?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={fitosanitario.calidadCopa?.description || "Copa"} />
                <Select
                  value={form.fitosanitario?.copa}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.copa',
                    displayName: 'Estado de Copa',
                    options: createOptions(fitosanitario.calidadCopa?.options || [])
                  })}
                />
              </Col>
              {/* Spacer cols to keep alignment if desired, or let it stretch */}
              <Col />
              <Col />
            </Row>
          </>
        ) : (
          // Mobile Layout (2 columns)
          <>
            <Row>
              <Col>
                <Label text={fitosanitario.calidadRaiz?.description || "Raíz"} />
                <Select
                  value={form.fitosanitario?.raiz}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.raiz',
                    displayName: 'Estado de Raíz',
                    options: createOptions(fitosanitario.calidadRaiz?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadFuste?.description || "Fuste"} />
                <Select
                  value={form.fitosanitario?.fuste}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.fuste',
                    displayName: 'Estado de Fuste',
                    options: createOptions(fitosanitario.calidadFuste?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={fitosanitario.calidadCorteza?.description || "Corteza"} />
                <Select
                  value={form.fitosanitario?.corteza}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.corteza',
                    displayName: 'Estado de Corteza',
                    options: createOptions(fitosanitario.calidadCorteza?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadRamas?.description || "Ramas"} />
                <Select
                  value={form.fitosanitario?.ramas}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.ramas',
                    displayName: 'Estado de Ramas',
                    options: createOptions(fitosanitario.calidadRamas?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Row>
              <Col>
                <Label text={fitosanitario.calidadHojas?.description || "Hojas"} />
                <Select
                  value={form.fitosanitario?.hojas}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.hojas',
                    displayName: 'Estado de Hojas',
                    options: createOptions(fitosanitario.calidadHojas?.options || [])
                  })}
                />
              </Col>
              <Col>
                <Label text={fitosanitario.calidadCima?.description || "Cima"} />
                <Select
                  value={form.fitosanitario?.cima}
                  placeholder="Estado"
                  onPress={() => setPicker({
                    open: true,
                    field: 'fitosanitario.cima',
                    displayName: 'Estado de Cima',
                    options: createOptions(fitosanitario.calidadCima?.options || [])
                  })}
                />
              </Col>
            </Row>
            <Label text={fitosanitario.calidadCopa?.description || "Copa"} />
            <Select
              value={form.fitosanitario?.copa}
              placeholder="Estado"
              onPress={() => setPicker({
                open: true,
                field: 'fitosanitario.copa',
                displayName: 'Estado de Copa',
                options: createOptions(fitosanitario.calidadCopa?.options || [])
              })}
            />
          </>
        )}
      </SectionCard>

      {/* Enfermedades */}
      <SectionCard title="Enfermedades" icon="bug-report" subtitle="Presencia y ubicación de enfermedades">
        <Row>
          <Col>
            <Label text="Presencia de enfermedades" />
            <Select
              value={form.enfermedades}
              placeholder="Seleccionar tipo"
              onPress={() => setMultiPicker({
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
              onPress={() => setMultiPicker({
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
      <SectionCard title="Plagas" icon="pest-control" subtitle="Presencia y ubicación de plagas">
        <Row>
          <Col>
            <Label text="Presencia de plagas" />
            <Select
              value={form.plagas}
              placeholder="Seleccionar tipo"
              onPress={() => setMultiPicker({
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
              onPress={() => setMultiPicker({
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

      <MultiSelectModal
        picker={multiPicker}
        setPicker={setMultiPicker}
        setForm={setForm}
        form={form}
      />
    </View>
  );
}
