import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, ScrollView, LayoutChangeEvent, TextInput, Keyboard, Modal } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep1Selects } from '../hooks/useStep1Selects';
import { globalTextStyles, colors, spacing } from '@styles/theme';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { StorageService } from '@utils/storage';
import { isAdmin, canCreateTaxonomy } from '@modules/auth/data/authService';
import { RegisterTreeForm } from '../types';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import AddNewItemModal from '../components/AddNewItemModal';
import { getLocalSpecies, insertLocalCommonName } from '../data/localSelectService';
import CustomToggle from '@components/CustomToggle';

interface StepGeneralProps {
  form: RegisterTreeForm;
  setPicker: (config: any) => void;
  setF: (field: string, value: any) => void;
  onTakePhoto: (askForMarker?: boolean) => void;
  onPickImage?: (askForMarker?: boolean) => void;
  onDeletePhoto: (uri: string) => void;
  onMarkPhoto?: (uri: string) => void;
  useOnlineCatalogs?: boolean;
  /** Modo corrección: oculta el control de estado de verificación (el estado lo gobierna el admin). */
  hideRegistrationStatus?: boolean;
  onFieldLayout?: (fieldKey: string, y: number) => void;
}

export default function StepGeneral({
  form,
  setPicker,
  setF,
  onTakePhoto,
  onPickImage,
  onDeletePhoto,
  onMarkPhoto,
  useOnlineCatalogs = false,
  hideRegistrationStatus = false,
  onFieldLayout,
}: StepGeneralProps) {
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
  const [askForMarker, setAskForMarker] = useState(false);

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
    if (form.especieId && !form.nombreComunId && !form.nombreComun && commonNameOptions.length === 1) {
      const singleCommonName = commonNameOptions[0];
      setF('nombreComun', singleCommonName.label);
      setF('nombreComunId', singleCommonName.value);
    }
  }, [form.especieId, commonNameOptions]);

  const renderPhotoSection = () => (
    <SectionCard section="step-1" title="Fotografías del Árbol" icon="photo-camera" subtitle={`${(form.photoUris || []).length} foto(s) agregada(s)`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm, paddingHorizontal: spacing.xs }}>
        <Text style={[globalTextStyles.bodySmall, { color: colors.text.medium }]}>Preguntar para marcar fotos</Text>
        <CustomToggle
          value={askForMarker}
          onValueChange={setAskForMarker}
          activeColor={colors.primary.green}
          inactiveColor={colors.background.dark}
          activeIcon="pin"
          inactiveIcon="pin-off"
          iconFamily="MaterialCommunityIcons"
        />
      </View>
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
            {onMarkPhoto && (
              <TouchableOpacity
                onPress={() => onMarkPhoto(uri)}
                style={{
                  position: 'absolute',
                  top: 4,
                  left: 4,
                  backgroundColor: 'rgba(244, 67, 54, 0.92)',
                  borderRadius: spacing.md,
                  padding: 3,
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.85)',
                }}>
                <MaterialCommunityIcons name="map-marker" size={16} color="white" />
              </TouchableOpacity>
            )}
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
          onPress={() => onTakePhoto(askForMarker)}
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
            onPress={() => onPickImage(askForMarker)}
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
      <SectionCard section="step-1" title="Información General:">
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
      <SectionCard section="step-1" title="Información General" icon="nature" subtitle="Datos de identificación del árbol">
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
            />
          </Col>
        </Row>

        {/* Sección Nombre Común Ultra-Minimalista */}
        <View onLayout={handleFieldLayout('nombreComun')} style={{ 
          backgroundColor: 'rgba(160, 230, 126, 0.08)', // Transparencia sutil
          borderRadius: 12, 
          paddingVertical: 10, 
          paddingHorizontal: 12,
          marginBottom: 12,
          borderWidth: 1,
          borderColor: 'rgba(160, 230, 126, 0.15)'
        }}>
          {/* Buscador Minimalista (Icono a la izquierda, sin texto extra) */}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: (displayedCommonNames.length > 0 || form.nombreComun || nombreComunQuery.trim().length > 0) ? 8 : 0 }}>
            <Ionicons name="search" size={16} color={colors.primary.green} style={{ marginRight: 8 }} />
            <TextInput
              placeholder="Nombre común *"
              placeholderTextColor="rgba(160, 230, 126, 0.6)"
              value={nombreComunQuery}
              onChangeText={setNombreComunQuery}
              style={{ flex: 1, color: colors.primary.white, fontSize: 13, paddingVertical: 0, fontWeight: '500' }}
              autoCapitalize="none"
            />
            {nombreComunQuery.length > 0 && (
              <TouchableOpacity onPress={() => setNombreComunQuery('')} style={{ padding: 2 }}>
                <Ionicons name="close-circle" size={16} color={colors.primary.green} />
              </TouchableOpacity>
            )}
          </View>

          <Modal visible={isAddingCommonName} transparent animationType="fade" onRequestClose={() => setIsAddingCommonName(false)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
              <View style={{ backgroundColor: colors.background.dark, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
                <Text style={{ color: colors.primary.green, fontSize: 18, fontWeight: 'bold', marginBottom: 16 }}>Agregar nombre común</Text>
                <AddNewItemModal 
                  fieldName="nuevo nombre común"
                  onAdd={async (val: any) => {
                    setF('nombreComun', val);
                    setF('nombreComunId', undefined);
                    
                    if (form?.especie) {
                      try {
                        const species = await getLocalSpecies();
                        const sp = species.find(s => s.scientificName.trim().toLowerCase() === String(form.especie).trim().toLowerCase());
                        if (sp) {
                          const estadoValidacion = isUserAdmin ? 'verificado' : 'pendiente';
                          await insertLocalCommonName(val, sp.id, estadoValidacion);
                        }
                      } catch (e) {
                        console.warn('Error saving local common name', e);
                      }
                    }

                    setNombreComunQuery('');
                    setIsAddingCommonName(false);
                  }}
                  onCancel={() => setIsAddingCommonName(false)}
                />
              </View>
            </View>
          </Modal>

          {(displayedCommonNames.length > 0 || form.nombreComun || nombreComunQuery.trim().length > 0) && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              
              {/* Fallback read-only chip */}
              {form.nombreComun && !displayedCommonNames.some((o: any) => o.label === form.nombreComun) && (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(160, 230, 126, 0.15)' }}>
                  <Text style={{ color: colors.primary.green, fontSize: 12, fontWeight: '700' }}>{form.nombreComun}</Text>
                </View>
              )}

              {displayedCommonNames.map((item: any) => {
                const isSelected = form.nombreComunId === item.value || form.nombreComun === item.label;
                const isSelectable = nombreComunQuery.trim().length > 0 && !isSelected;
                
                const content = (
                  <Text style={{ 
                    color: isSelected ? colors.primary.dark : colors.text.secondary, 
                    fontSize: 12, 
                    fontWeight: isSelected ? '700' : '500' 
                  }}>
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
                        paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.2)'
                      }}
                    >
                      <Text style={{ color: colors.primary.green, fontSize: 12, fontWeight: '500' }}>{item.label}</Text>
                    </TouchableOpacity>
                  );
                }

                return (
                  <View 
                    key={item.value} 
                    style={{
                      paddingHorizontal: isSelected ? 10 : 0, 
                      paddingVertical: isSelected ? 4 : 2, 
                      borderRadius: 10,
                      backgroundColor: isSelected ? colors.primary.green : 'transparent'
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
                  paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10,
                  backgroundColor: 'transparent',
                  borderWidth: 1, borderColor: 'rgba(160, 230, 126, 0.4)', borderStyle: 'dashed',
                  flexDirection: 'row', alignItems: 'center', gap: 4,
                  opacity: ((!form.especie && !form.familia) || (!!form.nombreComun && !form.nombreComunId)) ? 0.3 : 0.8
                }}
              >
                <Ionicons name="add" size={12} color={colors.primary.green} />
                <Text style={{ color: colors.primary.green, fontSize: 12, fontWeight: '600' }}>Agregar</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <Label text="Nombre del colector" required={true} />
        <Input
          value={form.colector}
          onChangeText={(t: string) => setF('colector', t)}
          placeholder="Quién registró"
          editable={true}
        />

        {/* Estado de Registro - Solo visible para administradores.
            En modo corrección se oculta: el estado 'en_revision' lo gobierna el admin en backend
            y el form no puede representarlo (solo Verificado/No verificado). */}
        {isUserAdmin && !hideRegistrationStatus && (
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
            />
          </>
        )}
      </SectionCard>
    </View>
  );
}
