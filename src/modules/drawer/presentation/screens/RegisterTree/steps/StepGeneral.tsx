import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, ScrollView, LayoutChangeEvent, TextInput, Keyboard, Modal } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep1Selects } from '../hooks/useStep1Selects';
import { globalTextStyles, colors, spacing } from '@styles/theme';
import { Ionicons } from '@expo/vector-icons';
import { StorageService } from '@utils/storage';
import { isAdmin, canCreateTaxonomy } from '@modules/auth/data/authService';
import { RegisterTreeForm } from '../types';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import AddNewItemModal from '../components/AddNewItemModal';

export default function StepGeneral({ form, setPicker, setF, onTakePhoto, onPickImage, onDeletePhoto, useOnlineCatalogs = false, onFieldLayout }: any) {
  const {
    loading, error,
    familyOptions, specieOptions, allSpecieOptions, commonNameOptions, allCommonNameOptions,
    lookupFamilyBySpecie, lookupSpecieByCommonName,
    families, species
  } = useStep1Selects({ familyId: form.familiaId, specieId: form.especieId }, useOnlineCatalogs);
  const { isTablet } = useScreenDimensions();
  const [isUserAdmin, setIsUserAdmin] = useState(false);
  const [canUserCreateTaxonomy, setCanUserCreateTaxonomy] = useState(false);

  const [nombreComunQuery, setNombreComunQuery] = useState('');
  const [isAddingCommonName, setIsAddingCommonName] = useState(false);

  const displayedCommonNames = useMemo(() => {
    if (!nombreComunQuery.trim()) {
      if (!form.especie && !form.familia) return [];
      return commonNameOptions.slice(0, 10);
    }
    const lowerQ = nombreComunQuery.toLowerCase();
    return allCommonNameOptions.filter((o: any) => o.label.toLowerCase().includes(lowerQ)).slice(0, 10);
  }, [nombreComunQuery, commonNameOptions, allCommonNameOptions, form.especie, form.familia]);

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  useEffect(() => {
    const checkUserRoles = async () => {
      try {
        const token = await StorageService.getToken();
        if (token) {
          setIsUserAdmin(isAdmin(token));
          setCanUserCreateTaxonomy(canCreateTaxonomy(token));
        }
      } catch (error) {
        console.error('Error checking user roles:', error);
        setIsUserAdmin(false);
        setCanUserCreateTaxonomy(false);
      }
    };

    checkUserRoles();
  }, []);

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
  }, []);

  useEffect(() => {
    if (form.especieId && !form.familiaId) {
      const family = lookupFamilyBySpecie(form.especieId);
      if (family) {
        setF('familia', family.name);
        setF('familiaId', family.id);
      }
    }
  }, [form.especieId]);

  useEffect(() => {
    if (form.nombreComunId) {
      const specie = lookupSpecieByCommonName(form.nombreComunId);
      if (specie && specie.id !== form.especieId) {
        setF('especie', specie.scientificName);
        setF('especieId', specie.id);

        const family = lookupFamilyBySpecie(specie.id);
        if (family) {
          setF('familia', family.name);
          setF('familiaId', family.id);
        }
      }
    }
  }, [form.nombreComunId, form.especieId]);

  useEffect(() => {
    if (form.familiaId && !form.especieId && specieOptions.length === 1) {
      const singleSpecie = specieOptions[0];
      setF('especie', singleSpecie.label);
      setF('especieId', singleSpecie.value);
    }
  }, [form.familiaId, specieOptions]);

  useEffect(() => {
    if (form.especieId && !form.nombreComunId && commonNameOptions.length === 1) {
      const singleCommonName = commonNameOptions[0];
      setF('nombreComun', singleCommonName.label);
      setF('nombreComunId', singleCommonName.value);
    }
  }, [form.especieId, commonNameOptions]);

  const renderPhotoSection = () => (
    <SectionCard title="Fotografías del Árbol" icon="photo-camera" subtitle={`${(form.photoUris || []).length} foto(s) agregada(s)`}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, alignItems: 'center', paddingVertical: spacing.xs }}>
        {(form.photoUris || []).map((uri: string, index: number) => (
          <View key={uri} style={{ position: 'relative' }}>
            <Image
              source={{ uri }}
              style={{
                width: 100,
                height: 100,
                borderRadius: spacing.md,
                backgroundColor: colors.background.dark,
                borderWidth: 2,
                borderColor: colors.primary.green,
              }}
            />
            <View style={{
              position: 'absolute',
              bottom: 4,
              left: 4,
              backgroundColor: 'rgba(160, 230, 126, 0.9)',
              borderRadius: spacing.sm,
              paddingHorizontal: spacing.xs,
              paddingVertical: 2,
            }}>
              <Text style={[globalTextStyles.caption, { color: colors.primary.dark, fontWeight: '700', fontSize: 10 }]}>#{index + 1}</Text>
            </View>
            <TouchableOpacity
              onPress={() => onDeletePhoto(uri)}
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                backgroundColor: 'rgba(176, 0, 32, 0.9)',
                borderRadius: spacing.md,
                padding: 3,
              }}>
              <Ionicons name="close" size={16} color="white" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity
          onPress={onTakePhoto}
          activeOpacity={0.7}
          style={{
            width: 100,
            height: 100,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: colors.primary.green,
            borderRadius: spacing.md,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(160, 230, 126, 0.1)',
          }}>
          <Ionicons name="camera" size={32} color={colors.primary.green} />
          <Text style={[
            globalTextStyles.bodySmall,
            {
              color: colors.primary.green,
              marginTop: isTablet ? 2 : spacing.xs,
              fontSize: 11,
              fontWeight: '600'
            }
          ]}>
            Cámara
          </Text>
        </TouchableOpacity>
        {onPickImage && (
          <TouchableOpacity
            onPress={onPickImage}
            activeOpacity={0.7}
            style={{
              width: 100,
              height: 100,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: colors.accent?.blue || colors.primary.green,
              borderRadius: spacing.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(33, 150, 243, 0.1)',
            }}>
            <Ionicons name="images" size={32} color={colors.accent?.blue || colors.primary.green} />
            <Text style={[
              globalTextStyles.bodySmall,
              {
                color: colors.accent?.blue || colors.primary.green,
                marginTop: isTablet ? 2 : spacing.xs,
                fontSize: 11,
                fontWeight: '600'
              }
            ]}>
              Galería
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SectionCard>
  );

  const renderLoadingOrError = (message: string, isError = false) => (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {renderPhotoSection()}
      <SectionCard title="Información General:">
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
      <SectionCard title="Información General" icon="nature" subtitle="Datos de identificación del árbol">
        <Row>
          <Col onLayout={handleFieldLayout('especie')}>
            <Label text="Especie" required={true} />
            <Select
              value={form.especie}
              placeholder="Seleccionar especie"
              onPress={() => setPicker({
                open: true,
                field: 'especie',
                options: (form.familiaId || form.familia)
                  ? [...specieOptions, { label: '+ Agregar nueva especie', value: '__ADD_NEW__' }]
                  : [...allSpecieOptions, { label: '+ Agregar nueva especie', value: '__ADD_NEW__' }],
                allOptions: [...allSpecieOptions, { label: '+ Agregar nueva especie', value: '__ADD_NEW__' }],
                relatedFields: (form.familiaId || form.familia) ? ['nombreComun'] : [],
                isAdminField: isUserAdmin,
                allowAddNew: true,
                parentId: form.familiaId,
              })}
              section="step-2"
            />
          </Col>
          <Col onLayout={handleFieldLayout('familia')}>
            <Label text="Familia" required={true} />
            <Select
              value={form.familia}
              placeholder="Seleccionar familia"
              onPress={() => setPicker({
                open: true,
                field: 'familia',
                options: [...familyOptions, { label: '+ Agregar nueva familia', value: '__ADD_NEW__' }],
                relatedFields: ['especie', 'nombreComun'],
                isAdminField: isUserAdmin,
                allowAddNew: true,
                allOptions: [...familyOptions, { label: '+ Agregar nueva familia', value: '__ADD_NEW__' }],
              })}
              section="step-2"
            />
          </Col>
        </Row>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
          <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
            <Label text="Nombre común" required={true} />
            <Modal visible={isAddingCommonName} transparent animationType="fade" onRequestClose={() => setIsAddingCommonName(false)}>
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
                <View style={{ backgroundColor: colors.background.dark, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
                  <Text style={{ color: colors.primary.green, fontSize: 18, fontWeight: 'bold', marginBottom: 16 }}>Agregar nombre común</Text>
                  <AddNewItemModal 
                    fieldName="nuevo nombre común"
                    onAdd={(val: any) => {
                      setF('nombreComun', val);
                      setF('nombreComunId', undefined);
                      setNombreComunQuery('');
                      setIsAddingCommonName(false);
                    }}
                    onCancel={() => setIsAddingCommonName(false)}
                  />
                </View>
              </View>
            </Modal>
          </View>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, height: 36 }}>
            <Ionicons name="search" size={16} color={colors.text.medium} style={{ marginRight: 6 }} />
            <TextInput
              value={nombreComunQuery}
              onChangeText={setNombreComunQuery}
              placeholder="Buscar o agregar..."
              placeholderTextColor={colors.text.medium}
              style={{ flex: 1, color: colors.primary.white, fontSize: 13, paddingVertical: 0 }}
            />
            {nombreComunQuery.length > 0 && (
              <TouchableOpacity onPress={() => setNombreComunQuery('')} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={16} color={colors.text.tertiary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {(displayedCommonNames.length > 0 || form.nombreComun || nombreComunQuery.trim().length > 0) && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 16, alignItems: 'center' }}>
            {form.nombreComun && !displayedCommonNames.some((o: any) => o.label === form.nombreComun) && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(160, 230, 126, 0.1)' }}>
                <Text style={{ color: colors.primary.green, fontSize: 12, fontWeight: '600' }}>{form.nombreComun}</Text>
              </View>
            )}

            {displayedCommonNames.map((item: any) => {
              const isSelected = form.nombreComunId === item.value || form.nombreComun === item.label;
              const isSelectable = nombreComunQuery.trim().length > 0 && !isSelected;
              
              const content = (
                <Text style={{ color: isSelected ? colors.primary.green : colors.text.secondary, fontSize: 12, fontWeight: isSelected ? '600' : '400' }}>
                  {item.label}
                </Text>
              );
              
              if (isSelectable) {
                return (
                  <TouchableOpacity
                    key={item.value}
                    onPress={() => {
                      setF('nombreComunId', item.value);
                      setF('nombreComun', item.label);
                      setNombreComunQuery('');
                      Keyboard.dismiss();
                    }}
                    activeOpacity={0.7}
                    style={{
                      paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
                      backgroundColor: 'rgba(255,255,255,0.05)',
                      borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)'
                    }}
                  >
                    {content}
                  </TouchableOpacity>
                );
              }

              return (
                <View 
                  key={item.value} 
                  style={{
                    paddingHorizontal: isSelected ? 8 : 0, paddingVertical: 2, borderRadius: 6,
                    backgroundColor: isSelected ? 'rgba(160, 230, 126, 0.1)' : 'transparent'
                  }}
                >
                  {content}
                </View>
              );
            })}
        
          <TouchableOpacity 
            onPress={() => setIsAddingCommonName(true)}
            disabled={(!form.especie && !form.familia) || (!!form.nombreComun && !form.nombreComunId)}
            style={{
              paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
              backgroundColor: 'transparent',
              borderWidth: 1, borderColor: 'rgba(160, 230, 126, 0.4)', borderStyle: 'dashed',
              flexDirection: 'row', alignItems: 'center', gap: 4,
              opacity: ((!form.especie && !form.familia) || (!!form.nombreComun && !form.nombreComunId)) ? 0.3 : 1
            }}
          >
            <Ionicons name="add" size={14} color={colors.primary.green} />
            <Text style={{ color: colors.primary.green, fontSize: 12, fontWeight: '600' }}>Agregar</Text>
          </TouchableOpacity>
          </View>
        )}

        <Label text="Nombre del colector" required={true} />
        <Input
          value={form.colector}
          onChangeText={(t: string) => setF('colector', t)}
          placeholder="Quién registró"
          editable={true}
          section="step-2"
        />

        {/* Estado de Registro - Solo visible para administradores */}
        {isUserAdmin && (
          <>
            <Label text="Estado de registro" />
            <Select
              value={form.estadoRegistro || 'No verificado'}
              placeholder="Seleccionar estado"
              onPress={() => setPicker({
                open: true,
                field: 'estadoRegistro',
                options: [
                  { label: 'Verificado', value: 'Verificado' },
                  { label: 'No verificado', value: 'No verificado' },
                ],
              })}
              section="step-2"
            />
          </>
        )}
      </SectionCard>
    </View>
  );
}
