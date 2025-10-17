import React from 'react';
import { View, Text, Image, TouchableOpacity, ScrollView } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep1Selects } from '../hooks/useStep1Selects';
import { globalTextStyles, colors, spacing } from '@styles/theme';
import { Ionicons } from '@expo/vector-icons';

export default function StepGeneral({ form, setPicker, setF, onTakePhoto, onDeletePhoto }: any) {
  const { loading, error, familyOptions, specieOptions, commonNameOptions, parishOptions, siteTypeOptions, siteOptions, sectionOptions, acronymOptions } = useStep1Selects({ familyId: form.familiaId, specieId: form.especieId, parishId: form.parroquiaId, siteName: form.sitio, siteType: form.tipoSitio });
  
  const renderPhotoSection = () => (
    <SectionCard title="Fotografías del árbol">
      <ScrollView horizontal contentContainerStyle={{ gap: spacing.md, alignItems: 'center' }}>
        {(form.photoUris || []).map((uri: string) => (
          <View key={uri} style={{ position: 'relative' }}>
            <Image source={{ uri }} style={{ width: 100, height: 100, borderRadius: spacing.sm, backgroundColor: colors.background.dark }} />
            <TouchableOpacity onPress={() => onDeletePhoto(uri)} style={{ position: 'absolute', top: spacing.xs, right: spacing.xs, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 20, padding: spacing.xs }}>
              <Ionicons name="close" size={18} color="white" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity onPress={onTakePhoto} style={{ width: 100, height: 100, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.background.input, borderRadius: spacing.sm, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="camera" size={32} color={colors.text.secondary} />
          <Text style={[globalTextStyles.bodySmall, { color: colors.text.secondary, marginTop: spacing.xs }]}>Añadir foto</Text>
        </TouchableOpacity>
      </ScrollView>
    </SectionCard>
  );

  if (loading) {
    return (
      <>
        {renderPhotoSection()}
        <SectionCard title="Información general">
          <Text style={globalTextStyles.bodyMedium}>Cargando datos...</Text>
        </SectionCard>
      </>
    );
  }

  if (error) {
    return (
      <>
        {renderPhotoSection()}
        <SectionCard title="Información general">
          <Text style={[globalTextStyles.bodyMedium, { color: 'red' }]}>Error: {error}</Text>
        </SectionCard>
      </>
    );
  }

  return (
    <>
      {renderPhotoSection()}
      <SectionCard title="Información general">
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

        {/* Parroquia y Tipo de sitio */}
        <Row>
          <Col>
            <Label text="Parroquia" />
            <Select 
              value={form.parroquia} 
              placeholder="Seleccionar parroquia" 
              onPress={() => setPicker({
                open: true, 
                field: 'parroquia', 
                options: parishOptions,
                relatedFields: ['tipoSitio', 'sitio', 'seccion', 'acronimo']
              })}
            />
          </Col>
          <Col>
            <Label text="Tipo de sitio" />
            <Select 
              value={form.tipoSitio} 
              placeholder="Seleccionar tipo" 
              onPress={() => setPicker({
                open: true, 
                field: 'tipoSitio', 
                options: siteTypeOptions,
                relatedFields: ['sitio', 'seccion', 'acronimo']
              })}
            />
          </Col>
        </Row>

        {/* Sitio y Sección */}
        <Row>
          <Col>
            <Label text="Sitio" />
            <Select 
              value={form.sitio} 
              placeholder="Seleccionar sitio" 
              onPress={() => setPicker({
                open: true, 
                field: 'sitio', 
                options: siteOptions,
                relatedFields: ['seccion', 'acronimo']
              })}
            />
          </Col>
          <Col>
            <Label text="Sección" />
            <Select 
              value={form.seccion} 
              placeholder="Seleccionar sección" 
              onPress={() => setPicker({
                open: true, 
                field: 'seccion', 
                options: sectionOptions
              })}
            />
          </Col>
        </Row>

        {/* Acrónimo de ubicación */}
        <Label text="Acrónimo de ubicación" />
        <Select 
          value={form.acronimo} 
          placeholder="Seleccionar acrónimo" 
          onPress={() => setPicker({
            open: true, 
            field: 'acronimo', 
            options: [
              ...acronymOptions,
              { label: '+ Agregar nuevo acrónimo', value: '__ADD_NEW__' }
            ]
          })}
        />

        {/* Estados */}
        <Row>
          <Col>
            <Label text="Estado actual" />
            <Select 
              value={form.estadoActual} 
              placeholder="Seleccionar estado" 
              onPress={() => setPicker({
                open: true, 
                field: 'estadoActual', 
                options: [
                  { label: 'Vivo', value: 'Vivo' },
                  { label: 'Muerto', value: 'Muerto' },
                  { label: 'Desconocido', value: 'Desconocido' }
                ]
              })}
            />
          </Col>
          <Col>
            <Label text="Estado de registro" />
            <Select 
              value={form.estadoRegistro} 
              placeholder="Seleccionar estado" 
              onPress={() => setPicker({
                open: true, 
                field: 'estadoRegistro', 
                options: [
                  { label: 'No verificado', value: 'No verificado' },
                  { label: 'Verificado', value: 'Verificado' }
                ]
              })}
            />
          </Col>
        </Row>

        {/* Campos de texto */}
        <Label text="Nombre del colector" />
        <Input 
          value={form.colector} 
          onChangeText={(t: string) => setF('colector', t)} 
          placeholder="Quién registró" 
        />
        
        <Label text="Comentario" />
        <Input 
          value={form.comentario} 
          onChangeText={(t: string) => setF('comentario', t)} 
          placeholder="Observaciones" 
          multiline 
        />
      </SectionCard>
    </>
  );
}
