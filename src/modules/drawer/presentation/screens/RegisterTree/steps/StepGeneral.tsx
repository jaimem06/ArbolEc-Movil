import React, { useEffect } from 'react';
import { View, Text, Image, TouchableOpacity, ScrollView } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep1Selects } from '../hooks/useStep1Selects';
import { globalTextStyles, colors, spacing } from '@styles/theme';
import { Ionicons } from '@expo/vector-icons';
import { StorageService } from '@utils/storage';

export default function StepGeneral({ form, setPicker, setF, onTakePhoto, onDeletePhoto }: any) {
  const { loading, error, familyOptions, specieOptions, commonNameOptions } = useStep1Selects({ familyId: form.familiaId, specieId: form.especieId });

  // Cargar datos del usuario al montar el componente
  useEffect(() => {
    const loadUserData = async () => {
      try {
        const userData = await StorageService.getUserData();
        if (userData && !form.colector) {
          const fullName = `${userData.nombre} ${userData.apellido}`.trim();
          setF('colector', fullName);
        }
      } catch (error) {
        console.error('Error loading user data for collector field:', error);
      }
    };

    loadUserData();
  }, []); // Solo ejecutar al montar el componente

  const renderPhotoSection = () => (
    <SectionCard title="Fotografías del árbol">
      <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm, alignItems: 'center' }}>
        {(form.photoUris || []).map((uri: string) => (
          <View key={uri} style={{ position: 'relative' }}>
            <Image source={{ uri }} style={{ width: 80, height: 80, borderRadius: spacing.xs, backgroundColor: colors.background.dark }} />
            <TouchableOpacity onPress={() => onDeletePhoto(uri)} style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 12, padding: 4 }}>
              <Ionicons name="close" size={14} color="white" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity onPress={onTakePhoto} style={{ width: 80, height: 80, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary.green, borderRadius: spacing.xs, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="camera" size={24} color={colors.primary.green} />
          <Text style={[globalTextStyles.bodySmall, { color: colors.primary.green, marginTop: 2, fontSize: 10 }]}>Añadir Foto</Text>
        </TouchableOpacity>
      </ScrollView>
    </SectionCard>
  );

  const renderLoadingOrError = (message: string, isError = false) => (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {renderPhotoSection()}
      <SectionCard title="Información general">
        <Text style={[globalTextStyles.bodyMedium, isError && { color: 'red' }]}>{message}</Text>
      </SectionCard>
    </View>
  );

  if (loading) {
    return renderLoadingOrError('Cargando datos...');
  }

  if (error) {
    return renderLoadingOrError(`Error: ${error}`, true);
  }

  return (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {renderPhotoSection()}
      <SectionCard title="Información general">
        <ScrollView>
          {/* Familia y Especie */}
          <Row>
            <Col>
              <Label text="Familia" />
              <Select
                value={form.familia}
                placeholder="Seleccionar familia"
                onPress={() => setPicker({
                  open: true,
                  field: 'familia',
                  options: familyOptions,
                  relatedFields: ['especie', 'nombreComun']
                })}
              />
            </Col>
            <Col>
              <Label text="Especie" />
              <Select
                value={form.especie}
                placeholder="Seleccionar especie"
                onPress={() => setPicker({
                  open: true,
                  field: 'especie',
                  options: specieOptions,
                  relatedFields: ['nombreComun']
                })}
              />
            </Col>
          </Row>

          {/* Nombre común */}
          <Label text="Nombre común" />
          <Select
            value={form.nombreComun}
            placeholder="Seleccionar nombre común"
            onPress={() => setPicker({
              open: true,
              field: 'nombreComun',
              options: [
                ...commonNameOptions,
                { label: '+ Agregar nuevo nombre común', value: '__ADD_NEW__' }
              ]
            })}
          />

          {/* Campos de texto */}
          <Label text="Nombre del colector" />
          <Input
            value={form.colector}
            onChangeText={(t: string) => setF('colector', t)}
            placeholder="Quién registró"
            editable={true}
          />

          <Label text="Comentario" />
          <Input
            value={form.comentario}
            onChangeText={(t: string) => setF('comentario', t)}
            placeholder="Observaciones"
            multiline
          />
        </ScrollView>
      </SectionCard>
    </View>
  );
}