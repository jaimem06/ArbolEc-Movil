import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Row, Col, Label, Input, Select, Accordion } from '../components/FormPrimitives';
import { globalTextStyles, spacing } from '@styles/theme';
import { fetchCategoryTypes, groupCategoryTypesByKey, getCategoryOptionsFromDescriptions, hasMultipleFields } from '../data/selectService';

// Configuración de categorías a cargar
const CATEGORIES = [
  { id: 1, name: 'Estado fitosanitario' },
  { id: 2, name: 'Presencia de enfermedades' },
  { id: 3, name: 'Ubicación de enfermedades' },
  { id: 4, name: 'Tipos de Plagas' },
  { id: 5, name: 'Ubicación de plagas' },
  { id: 6, name: 'Problemas físicos' },
  { id: 7, name: 'Riesgos potenciales' },
  { id: 8, name: 'Acciones recomendadas' },
];

//Paso 4: Registro de arbol para datos fitosanitario, problemas y riesgos:
export default function StepHealthRisks({ form, setF, setPicker }: any) {
  const [categoryData, setCategoryData] = useState<Record<number, { isMultiField: boolean; data: any }>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadCategoryTypes = async () => {
      try {
        setLoading(true);
        const results = await Promise.all(
          CATEGORIES.map(cat => fetchCategoryTypes(cat.id))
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

  const createOptionsWithAdd = (options: string[]) => [
    ...createOptions(options),
    {value: '__ADD_NEW__' }
  ];

  const getSimpleOptions = (categoryId: number) =>
    !categoryData[categoryId]?.isMultiField ? categoryData[categoryId]?.data || [] : [];

  const getMultiFieldData = (categoryId: number) =>
    categoryData[categoryId]?.isMultiField ? categoryData[categoryId].data : {};

  if (loading) {
    return (
      <View style={{ padding: spacing.lg, alignItems: 'center' }}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: spacing.md }}>Cargando datos...</Text>
      </View>
    );
  }

  const fitosanitario = getMultiFieldData(1);
  const riesgos = getMultiFieldData(7);

  return (
    <View>
      <Text style={[globalTextStyles.heading2, { marginBottom: spacing.lg }]}>Fitosanitario, problemas y riesgos</Text>

      <Accordion title="Estado fitosanitario">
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
                options: createOptionsWithAdd(fitosanitario.calidadRaiz?.options || [])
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
                options: createOptionsWithAdd(fitosanitario.calidadFuste?.options || [])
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
                options: createOptionsWithAdd(fitosanitario.calidadCorteza?.options || [])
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
                options: createOptionsWithAdd(fitosanitario.calidadRamas?.options || [])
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
                options: createOptionsWithAdd(fitosanitario.calidadHojas?.options || [])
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
                options: createOptionsWithAdd(fitosanitario.calidadCima?.options || [])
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
            options: createOptionsWithAdd(fitosanitario.calidadCopa?.options || [])
          })}
        />
      </Accordion>

      <Accordion title="Presencia de enfermedades">
        <Label text="Tipo de enfermedad detectada" help="Selecciona el tipo de enfermedad observada" />
        <Select
          value={form.tipoEnfermedad}
          placeholder="Seleccionar tipo"
          onPress={() => setPicker({
            open: true,
            field: 'tipoEnfermedad',
            displayName: 'Tipo de Enfermedad',
            options: createOptionsWithAdd(getSimpleOptions(2))
          })}
        />
      </Accordion>

      <Accordion title="Ubicación de enfermedades">
        <Label text="Ubicación de las enfermedades" />
        <Select
          value={form.ubicEnfermedades}
          placeholder="Seleccionar ubicación"
          onPress={() => setPicker({
            open: true,
            field: 'ubicEnfermedades',
            displayName: 'Ubicación de Enfermedades',
            options: createOptionsWithAdd(getSimpleOptions(3))
          })}
        />
      </Accordion>

      <Accordion title="Presencia de plagas">
        <Label text="Tipo de plaga detectada" />
        <Select
          value={form.plagas}
          placeholder="Seleccionar tipo"
          onPress={() => setPicker({
            open: true,
            field: 'plagas',
            displayName: 'Tipo de Plaga',
            options: createOptionsWithAdd(getSimpleOptions(4))
          })}
        />
      </Accordion>

      <Accordion title="Ubicación de plagas">
        <Label text="Ubicación de las plagas" />
        <Select
          value={form.ubicPlagas}
          placeholder="Seleccionar ubicación"
          onPress={() => setPicker({
            open: true,
            field: 'ubicPlagas',
            displayName: 'Ubicación de Plagas',
            options: createOptionsWithAdd(getSimpleOptions(5))
          })}
        />
      </Accordion>

      <Accordion title="Problemas físicos">
        <Label text="Tipo de problema físico" />
        <Select
          value={form.problemasFisicos}
          placeholder="Seleccionar tipo"
          onPress={() => setPicker({
            open: true,
            field: 'problemasFisicos',
            displayName: 'Problemas Físicos',
            options: createOptionsWithAdd(getSimpleOptions(6))
          })}
        />
      </Accordion>

      <Accordion title="Riesgos potenciales">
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
                options: createOptionsWithAdd(riesgos.rsgoCaida?.options || [])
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
                options: createOptionsWithAdd(riesgos.rsgoAfeccionConstr?.options || [])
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
                options: createOptionsWithAdd(riesgos.rsgoInterfCirculacion?.options || [])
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
                options: createOptionsWithAdd(riesgos.rsgoRedesElectricas?.options || [])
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
                options: createOptionsWithAdd(riesgos.rsgoInfraestructura?.options || [])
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
      </Accordion>

      <Accordion title="Acciones recomendadas">
        <Label text="Acciones recomendadas" />
        <Select
          value={form.acciones}
          placeholder="Seleccionar acción"
          onPress={() => setPicker({
            open: true,
            field: 'acciones',
            displayName: 'Acciones Recomendadas',
            options: createOptionsWithAdd(getSimpleOptions(8))
          })}
        />
      </Accordion>
    </View>
  );
}