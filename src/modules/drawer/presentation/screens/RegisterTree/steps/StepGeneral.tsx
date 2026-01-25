import React, { useEffect, useState } from 'react';
import { View, Text, Image, TouchableOpacity, ScrollView } from 'react-native';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import { useStep1Selects } from '../hooks/useStep1Selects';
import { globalTextStyles, colors, spacing } from '@styles/theme';
import { Ionicons } from '@expo/vector-icons';
import { StorageService } from '@utils/storage';
import { isAdmin } from '@modules/auth/data/authService';

// ... imports
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

export default function StepGeneral({ form, setPicker, setF, onTakePhoto, onPickImage, onDeletePhoto }: any) {
  const {
    loading, error,
    familyOptions, specieOptions, allSpecieOptions, commonNameOptions, allCommonNameOptions,
    lookupFamilyBySpecie, lookupSpecieByCommonName,
    families, species
  } = useStep1Selects({ familyId: form.familiaId, specieId: form.especieId });
  const { isTablet } = useScreenDimensions();
  const [isUserAdmin, setIsUserAdmin] = useState(false);

  // Verificar si el usuario es administrador al montar el componente
  useEffect(() => {
    const checkAdminStatus = async () => {
      try {
        const token = await StorageService.getToken();
        if (token) {
          setIsUserAdmin(isAdmin(token));
        }
      } catch (error) {
        console.error('Error checking admin status:', error);
        setIsUserAdmin(false);
      }
    };

    checkAdminStatus();
  }, []);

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

  // Lookup inverso: cuando se selecciona una especie, auto-seleccionar la familia
  useEffect(() => {
    if (form.especieId && !form.familiaId) {
      const family = lookupFamilyBySpecie(form.especieId);
      if (family) {
        setF('familia', family.name);
        setF('familiaId', family.id);
      }
    }
  }, [form.especieId]);

  // Lookup inverso: cuando se selecciona un nombre común, auto-seleccionar especie y familia
  useEffect(() => {
    if (form.nombreComunId && !form.especieId) {
      const specie = lookupSpecieByCommonName(form.nombreComunId);
      if (specie) {
        setF('especie', specie.scientificName);
        setF('especieId', specie.id);

        // También auto-seleccionar la familia
        const family = lookupFamilyBySpecie(specie.id);
        if (family) {
          setF('familia', family.name);
          setF('familiaId', family.id);
        }
      }
    }
  }, [form.nombreComunId]);

  // Auto-selección: si solo hay una especie para la familia seleccionada, seleccionarla automáticamente
  useEffect(() => {
    if (form.familiaId && !form.especieId && specieOptions.length === 1) {
      const singleSpecie = specieOptions[0];
      setF('especie', singleSpecie.label);
      setF('especieId', singleSpecie.value);
    }
  }, [form.familiaId, specieOptions]);

  // Auto-selección: si solo hay un nombre común para la especie seleccionada, seleccionarlo automáticamente
  useEffect(() => {
    if (form.especieId && !form.nombreComunId && commonNameOptions.length === 1) {
      const singleCommonName = commonNameOptions[0];
      setF('nombreComun', singleCommonName.label);
      setF('nombreComunId', singleCommonName.value);
    }
  }, [form.especieId, commonNameOptions]);

  // Auto-selección inversa: si solo hay una familia para la especie (ya está cubierto por lookupFamilyBySpecie)
  // Auto-selección inversa: si solo hay una especie para un nombre común (ya está cubierto por lookupSpecieByCommonName)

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
              marginTop: isTablet ? 2 : spacing.xs, // Reduce gap on tablet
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
        {/* Familia y Especie - Already in Row, keep it */}
        <Row>
          <Col>
            <Label text="Familia" required={true} />
            <Select
              value={form.familia}
              placeholder="Seleccionar familia"
              onPress={() => setPicker({
                open: true,
                field: 'familia',
                options: isUserAdmin
                  ? [...familyOptions, { label: '+ Agregar nueva familia', value: '__ADD_NEW__' }]
                  : familyOptions,
                relatedFields: ['especie', 'nombreComun'],
                isAdminField: isUserAdmin,
              })}
            />
          </Col>
          <Col>
            <Label text="Especie" required={true} />
            <Select
              value={form.especie}
              placeholder="Seleccionar especie"
              onPress={() => setPicker({
                open: true,
                field: 'especie',
                // Si hay familia seleccionada, mostrar solo especies de esa familia
                // Si no, mostrar todas las especies para permitir búsqueda inversa
                options: form.familiaId
                  ? (isUserAdmin
                    ? [...specieOptions, { label: '+ Agregar nueva especie', value: '__ADD_NEW__' }]
                    : specieOptions)
                  : allSpecieOptions,
                relatedFields: form.familiaId ? ['nombreComun'] : [], // No resetear familia si viene de búsqueda inversa
                isAdminField: isUserAdmin,
                parentId: form.familiaId,
              })}
            />
          </Col>
        </Row>

        {/* Nombre común */}
        <Label text="Nombre común" required={true} />
        <Select
          value={form.nombreComun}
          placeholder="Seleccionar nombre común"
          onPress={() => setPicker({
            open: true,
            field: 'nombreComun',
            // Si hay especie seleccionada, mostrar solo nombres de esa especie
            // Si no, mostrar todos los nombres comunes para permitir búsqueda inversa
            options: form.especieId
              ? (isUserAdmin
                ? [...commonNameOptions, { label: '+ Agregar nuevo nombre común', value: '__ADD_NEW__' }]
                : commonNameOptions)
              : allCommonNameOptions,
            relatedFields: form.especieId ? [] : [], // No resetear especie/familia si viene de búsqueda inversa
            isAdminField: isUserAdmin,
            parentId: form.especieId,
          })}
        />

        {/* Colector y Comentarios - Responsive Grid */}
        {isTablet ? (
          <Row>
            <Col>
              <Label text="Nombre del colector" required={true} />
              <Input
                value={form.colector}
                onChangeText={(t: string) => setF('colector', t)}
                placeholder="Quién registró"
                editable={true}
              />
            </Col>
            <Col>
              <Label text="Comentario" />
              <Input
                value={form.comentario}
                onChangeText={(t: string) => setF('comentario', t)}
                placeholder="Observaciones"
                multiline={false}
              />
            </Col>
          </Row>
        ) : (
          <>
            <Label text="Nombre del colector" required={true} />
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
          </>
        )}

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
            />
          </>
        )}
      </SectionCard>
    </View>
  );
}
