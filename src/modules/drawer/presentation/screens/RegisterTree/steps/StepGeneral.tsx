import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import SectionCard from '../components/SectionCard';
import { Label, Input, Select, CommonNameChipSelect, CatalogChip, SegmentedToggle, ChipOptionsSelect, CommonNameInfoChips } from '../components/FormPrimitives';
import { useStep1Selects } from '../hooks/useStep1Selects';
import type { Specie } from '../data/selectService';
import { globalTextStyles, globalComponentStyles, colors, spacing } from '@styles/theme';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { StorageService } from '@utils/storage';
import { isAdmin, canCreateTaxonomy, decodeJWT } from '@modules/auth/data/authService';
import { RegisterTreeForm } from '../types';
import RegistrationStatusField from '../components/RegistrationStatusField/RegistrationStatusField';
import { REGISTRATION_STATUS, labelToEnum, cleanRevisionObservations } from '../utils/registrationStatus';
import type { RevisionObservation } from '../utils/registrationStatus';
import { MAX_TREE_PHOTOS, MIN_TREE_PHOTOS } from '../data/registerService';
import { resolvePrincipalIndex } from '../data/photoPrincipal';

// ... imports
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

export type TaxonomySearchMode = 'comun' | 'especie' | 'familia';

interface StepGeneralProps {
  form: RegisterTreeForm;
  setPicker: (config: any) => void;
  setF: (field: string, value: any) => void;
  onTakePhoto: () => void;
  onPickImage?: () => void;
  onRequestPhotoMenu: (index: number) => void;
  onRequestPhotoView: (index: number) => void;
  onFieldLayout?: (fieldKey: string, y: number) => void;
  // El modo del toggle vive en RegisterTreeScreen: el gate de catálogos (catalogStatus !== 'ready')
  // desmonta este step al refrescar, así que un estado local se perdería tras crear un catálogo.
  searchMode: TaxonomySearchMode;
  setSearchMode: (mode: TaxonomySearchMode) => void;
}

export default function StepGeneral({
  form,
  setPicker,
  setF,
  onTakePhoto,
  onPickImage,
  onRequestPhotoMenu,
  onRequestPhotoView,
  onFieldLayout,
  searchMode,
  setSearchMode,
}: StepGeneralProps) {
  const {
    loading, error,
    familyOptions, specieOptions, allSpecieOptions, commonNameOptions, allCommonNameOptions,
    lookupFamilyBySpecie, lookupSpeciesByCommonNameText, resolveCommonNameId,
    families, species
  } = useStep1Selects({ familyId: form.familiaId, specieId: form.especieId });
  const { isTablet } = useScreenDimensions();
  const [isUserAdmin, setIsUserAdmin] = useState(false);
  const [canUserCreateTaxonomy, setCanUserCreateTaxonomy] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  // Especies candidatas cuando un nombre común buscado pertenece a varias especies (desambiguación).
  const [specieCandidates, setSpecieCandidates] = useState<Specie[]>([]);
  // Modo de búsqueda de taxonomía (Común/Especie/Familia): elevado a RegisterTreeScreen para que
  // sobreviva al desmontaje por el gate de catálogos. Cambiarlo NO toca el form.

  // Especies que comparten el nombre común tecleado (modo Común). Derivado (no estado) para que
  // persista tras seleccionar y permita cambiar entre ellas. Vacío fuera de Común o sin nombre común.
  const comunSpecieCandidates = useMemo(
    () => (searchMode === 'comun' && form.nombreComun ? lookupSpeciesByCommonNameText(form.nombreComun) : []),
    [searchMode, form.nombreComun, species],
  );
  const comunCandidateOptions = useMemo(
    () => comunSpecieCandidates.map(candidate => ({ label: candidate.scientificName, value: candidate.id })),
    [comunSpecieCandidates],
  );

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y);
  };

  // Reset en cascada de la taxonomía: limpiar un campo invalida sus dependientes
  // (familia → especie → nombre común), igual que al seleccionar en SelectModal.
  const handleResetTaxonomy = (field: 'familia' | 'especie' | 'nombreComun') => {
    if (field === 'familia') {
      setF('familia', '');
      setF('familiaId', undefined);
    }
    if (field === 'familia' || field === 'especie') {
      setF('especie', '');
      setF('especieId', undefined);
    }
    setF('nombreComun', '');
    setF('nombreComunId', undefined);
  };

  // Verificar roles del usuario al montar el componente
  useEffect(() => {
    const checkUserRoles = async () => {
      try {
        const token = await StorageService.getToken();
        if (token) {
          setIsUserAdmin(isAdmin(token));
          setCanUserCreateTaxonomy(canCreateTaxonomy(token));
          setCurrentUserId(decodeJWT(token)?.user?.id ?? null);
        }
      } catch (error) {
        console.error('Error checking user roles:', error);
        setIsUserAdmin(false);
        setCanUserCreateTaxonomy(false);
        setCurrentUserId(null);
      }
    };

    checkUserRoles();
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

  // Aplica una especie (desde chip candidato o autoselección): fija especie, autollena familia y
  // resuelve el id_ps del nombre común buscado. Limpia las candidatas.
  const selectSpecieFromCommonName = (specie: Specie) => {
    setF('especie', specie.scientificName);
    setF('especieId', specie.id);
    const family = lookupFamilyBySpecie(specie.id);
    if (family) {
      setF('familia', family.name);
      setF('familiaId', family.id);
    }
    const commonNameId = resolveCommonNameId(form.nombreComun, specie.id);
    if (commonNameId != null) setF('nombreComunId', commonNameId);
    setSpecieCandidates([]);
  };

  // Selección/cambio de especie en modo Común (desde chip o slice): fija especie+familia, resuelve el
  // id_ps para el nombre común tecleado y NO borra el nombre común (es el primario). No deselecciona:
  // re-tocar la especie ya elegida re-aplica sin apagarla.
  const handleSelectCandidateComun = (option: { label: string; value: number | string }) => {
    const specieId = Number(option.value);
    setF('especie', option.label);
    setF('especieId', specieId);
    const family = lookupFamilyBySpecie(specieId);
    if (family) {
      setF('familia', family.name);
      setF('familiaId', family.id);
    }
    const commonNameId = resolveCommonNameId(form.nombreComun, specieId);
    setF('nombreComunId', commonNameId != null ? commonNameId : undefined);
  };

  // Búsqueda inversa por NOMBRE COMÚN (texto): si pertenece a una sola especie, autoseleccionar;
  // si a varias, exponer chips de especies candidatas para que el usuario elija (desambiguación).
  // Corre en Común y Especie; en Familia la familia manda y no debe pisarse con otra.
  useEffect(() => {
    if (searchMode === 'familia' || form.especieId || !form.nombreComun) {
      if (specieCandidates.length) setSpecieCandidates([]);
      return;
    }
    const candidates = lookupSpeciesByCommonNameText(form.nombreComun);
    if (candidates.length === 1) {
      selectSpecieFromCommonName(candidates[0]);
    } else {
      setSpecieCandidates(candidates);
    }
  }, [form.nombreComun, form.especieId, searchMode]);

  // Selección de especie por chip (modo Familia): fija la especie, resetea el nombre común y deja
  // que el autocompletado de nombre común único dispare. La familia ya está fijada.
  const handleSelectSpecieOption = (option: { label: string; value: number | string }) => {
    if (option.value === form.especieId) {
      // Tocar la especie ya seleccionada la deselecciona (conserva la familia).
      handleResetTaxonomy('especie');
      return;
    }
    setF('especie', option.label);
    setF('especieId', option.value);
    setF('nombreComun', '');
    setF('nombreComunId', undefined);
    setSpecieCandidates([]);
  };

  // Auto-selección: si solo hay una especie para la familia seleccionada, seleccionarla automáticamente
  useEffect(() => {
    if (form.familiaId && !form.especieId && specieOptions.length === 1) {
      const singleSpecie = specieOptions[0];
      setF('especie', singleSpecie.label);
      setF('especieId', singleSpecie.value);
    }
  }, [form.familiaId, specieOptions]);

  // Auto-uso del PRIMER nombre común (modos Especie/Familia, donde es informativo): satisface el
  // requerido y la visualización sin que el usuario elija. Guard `!form.nombreComun` (vacío total),
  // NO `!nombreComunId`, para no pisar un nombre recién agregado (queda con nombreComunId=undefined).
  // En modo Común el usuario lo elige al buscar; no se auto-asigna.
  useEffect(() => {
    if (searchMode !== 'comun' && form.especieId && !form.nombreComun && commonNameOptions.length >= 1) {
      const first = commonNameOptions[0];
      setF('nombreComun', first.label);
      setF('nombreComunId', first.value);
    }
  }, [form.especieId, commonNameOptions, searchMode, form.nombreComun]);

  // Auto-selección inversa: si solo hay una familia para la especie (ya está cubierto por lookupFamilyBySpecie)
  // Auto-selección inversa: si solo hay una especie para un nombre común (ya está cubierto por lookupSpecieByCommonName)

  const renderPhotoSection = () => {
    const photoUris = form.photoUris || [];
    const photoCount = photoUris.length;
    const canAddPhoto = photoCount < MAX_TREE_PHOTOS;
    const principalIdx = resolvePrincipalIndex(photoUris, photoUris[form.principalPhotoIndex ?? 0], form.principalPhotoIndex ?? 0);

    return (
    <View onLayout={handleFieldLayout('photoUris')}>
    <SectionCard title="Fotografías del Árbol" icon="photo-camera" subtitle={`${photoCount}/${MAX_TREE_PHOTOS} foto(s) agregada(s) · mínimo ${MIN_TREE_PHOTOS}`}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, alignItems: 'center', paddingVertical: spacing.xs }}>
        {photoUris.map((uri: string, index: number) => {
          const isPrincipal = index === principalIdx;
          return (
          <View key={`${uri}-${index}`} style={{ position: 'relative' }}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => onRequestPhotoView(index)}>
              <Image
                source={{ uri }}
                contentFit="cover"
                recyclingKey={uri}
                cachePolicy="memory-disk"
                style={{
                  width: 100,
                  height: 100,
                  borderRadius: spacing.md,
                  backgroundColor: colors.background.dark,
                  borderWidth: 2,
                  borderColor: isPrincipal ? '#FFC107' : colors.primary.green,
                }}
              />
            </TouchableOpacity>
            {/* Badge estrella con el nº de foto: clara = principal, oscura = no principal */}
            <View style={{
              position: 'absolute',
              bottom: 2,
              left: 2,
              width: 26,
              height: 26,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <MaterialCommunityIcons
                name="star"
                size={26}
                color={isPrincipal ? '#FFC107' : 'rgba(30, 59, 79, 0.88)'}
                style={{ textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}
              />
              <Text style={[globalTextStyles.caption, {
                position: 'absolute',
                color: isPrincipal ? colors.primary.dark : '#fff',
                fontWeight: '800',
                fontSize: 10,
              }]}>{index + 1}</Text>
            </View>
            <TouchableOpacity
              onPress={() => onRequestPhotoMenu(index)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                backgroundColor: 'rgba(30, 59, 79, 0.92)',
                borderRadius: spacing.md,
                padding: 3,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.85)',
              }}>
              <MaterialCommunityIcons name="dots-vertical" size={18} color="white" />
            </TouchableOpacity>
          </View>
          );
        })}
        {canAddPhoto && (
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
        )}
        {canAddPhoto && onPickImage && (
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
        {!canAddPhoto && (
          <View style={{ width: 130, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark-circle" size={28} color={colors.primary.green} />
            <Text style={[globalTextStyles.bodySmall, { color: colors.primary.green, marginTop: spacing.xs, textAlign: 'center', fontWeight: '600' }]}>
              Máximo alcanzado
            </Text>
          </View>
        )}
      </ScrollView>
    </SectionCard>
    </View>
    );
  };

  const renderLoadingOrError = (message: string, isError = false) => (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {renderPhotoSection()}
      <SectionCard title="Información General:">
        <Text style={[globalTextStyles.bodyMedium, isError && { color: 'red' }]}>{message}</Text>
      </SectionCard>
    </View>
  );

  // Campo Nombre común con config por-modo: en Común es solo búsqueda (sin crear) y al limpiar
  // resetea todo (es el primario); en Especie/Familia conserva crear y limpia solo el nombre común.
  const renderNombreComun = () => {
    // Modo Común: nombre común = búsqueda primaria (identifica la especie). Solo buscar (sin crear).
    if (searchMode === 'comun') {
      return (
        <View onLayout={handleFieldLayout('nombreComun')}>
          <Label text="Nombre común" required={true} />
          <CommonNameChipSelect
            value={form.nombreComun}
            placeholder="Seleccionar nombre común"
            searchActionLabel="Buscar"
            lockedOptions={commonNameOptions.map(option => option.label)}
            onClear={() => handleResetTaxonomy('familia')}
            onPress={() => setPicker({
              open: true,
              field: 'nombreComun',
              displayName: 'Nombre Común',
              options: (form.especieId || form.especie) ? commonNameOptions : allCommonNameOptions,
              allOptions: allCommonNameOptions,
              relatedFields: [],
              isAdminField: false,
              allowAddNew: false,
              parentId: form.especieId,
            })}
          />
        </View>
      );
    }
    // Modo Especie/Familia: informativo (chips, todos válidos) + "+ Agregar" para crear uno nuevo.
    // Deshabilitado hasta elegir especie (sin especie no hay nombres comunes ni se puede crear).
    return (
      <View onLayout={handleFieldLayout('nombreComun')}>
        <Label text="Nombre común" required={true} />
        <CommonNameInfoChips
          options={commonNameOptions}
          disabled={!form.especieId}
          onMore={() => setPicker({
            open: true,
            field: 'nombreComun',
            displayName: 'Nombre Común',
            options: commonNameOptions,
            allOptions: commonNameOptions,
            relatedFields: [],
            isAdminField: isUserAdmin,
            allowAddNew: canUserCreateTaxonomy,
            addNewLabel: 'Agregar nuevo nombre común',
            parentId: form.especieId,
            searchPlaceholder: 'Crear nuevo',
            markOptionsSelected: true,
          })}
        />
      </View>
    );
  };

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
        {/* Toggle de modo: Común/Especie = "Buscar por", Familia = "Buscar o crear por" */}
        <View style={{ marginBottom: spacing.base }}>
          <Label text={searchMode === 'familia' ? 'Buscar o crear por' : 'Buscar por'} />
          <SegmentedToggle
            value={searchMode}
            options={[
              { label: 'Común', value: 'comun' },
              { label: 'Especie', value: 'especie' },
              { label: 'Familia', value: 'familia' },
            ]}
            onChange={(mode) => setSearchMode(mode as 'comun' | 'especie' | 'familia')}
          />
        </View>

        {searchMode === 'comun' ? (
          /* MODO COMÚN: nombre común primero; especie y familia como resultado (derivados) */
          <>
            {renderNombreComun()}
            {/* Especie (siempre) + Familia (solo cuando ya hay especie) en la misma fila */}
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }} onLayout={handleFieldLayout('especie')}>
                <Label text="Especie" required={true} />
                {comunSpecieCandidates.length >= 2 ? (
                  /* El nombre común pertenece a varias especies: chips intercambiables (sin deseleccionar)
                     + abrir el slice como input. Al elegir, conserva el nombre común. */
                  <ChipOptionsSelect
                    options={comunCandidateOptions}
                    selectedValue={form.especie}
                    onSelect={handleSelectCandidateComun}
                    addEnabled={false}
                    onMore={() => setPicker({
                      open: true,
                      field: 'especie',
                      displayName: 'Especie',
                      options: comunCandidateOptions,
                      allOptions: comunCandidateOptions,
                      isAdminField: false,
                      allowAddNew: false,
                      onSelectOption: handleSelectCandidateComun,
                    })}
                  />
                ) : (
                  <View
                    style={[
                      globalComponentStyles.inputContainer,
                      { minHeight: isTablet ? 64 : 56, paddingVertical: spacing.sm, alignItems: 'flex-start', justifyContent: 'center' },
                    ]}>
                    {form.especie ? (
                      <CatalogChip label={form.especie} selected size="sm" />
                    ) : (
                      <Text style={[globalTextStyles.bodySmall, { color: colors.text.medium }]}>
                        Elige un nombre común.
                      </Text>
                    )}
                  </View>
                )}
              </View>
              {!!form.especie && (
                <View style={{ flex: 1, minWidth: 0 }} onLayout={handleFieldLayout('familia')}>
                  <Label text="Familia" required={true} />
                  <View
                    style={[
                      globalComponentStyles.inputContainer,
                      { minHeight: isTablet ? 64 : 56, paddingVertical: spacing.sm, alignItems: 'flex-start', justifyContent: 'center' },
                    ]}>
                    {form.familia ? (
                      <CatalogChip label={form.familia} selected size="sm" />
                    ) : (
                      <Text style={[globalTextStyles.bodySmall, { color: colors.text.medium }]}>
                        Derivada de la especie.
                      </Text>
                    )}
                  </View>
                </View>
              )}
            </View>
          </>
        ) : searchMode === 'especie' ? (
          /* MODO ESPECIE: busca entre todas las especies; familia derivada como subtítulo */
          <View onLayout={handleFieldLayout('especie')}>
            <Label text="Especie" required={true} />
            <Select
              value={form.especie}
              showValueAsChip={true}
              placeholder="Buscar y seleccionar especie"
              onClear={() => handleResetTaxonomy('familia')}
              onPress={() => setPicker({
                open: true,
                field: 'especie',
                displayName: 'Especie',
                options: allSpecieOptions,
                allOptions: allSpecieOptions,
                relatedFields: ['nombreComun'],
                isAdminField: false,
                allowAddNew: false,
                parentId: form.familiaId,
              })}
            />
            {!!form.familia && (
              <Text style={[globalTextStyles.caption, { color: colors.text.tertiary, marginTop: 4 }]}>
                Familia: {form.familia}
              </Text>
            )}
            {!form.especieId && specieCandidates.length > 1 && (
              <View style={{ marginTop: spacing.xs }}>
                <Text style={[globalTextStyles.caption, { color: colors.text.tertiary, marginBottom: 4 }]}>
                  "{form.nombreComun}" pertenece a varias especies. Elige una:
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {specieCandidates.map(candidate => (
                    <CatalogChip
                      key={candidate.id}
                      label={candidate.scientificName}
                      onPress={() => selectSpecieFromCommonName(candidate)}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>
        ) : (
          /* MODO FAMILIA: elegir familia y, debajo, la especie por chips de esa familia */
          <>
            <View onLayout={handleFieldLayout('familia')}>
              <Label text="Familia" required={true} />
              <Select
                value={form.familia}
                showValueAsChip={true}
                placeholder="Buscar y seleccionar familia"
                onClear={() => handleResetTaxonomy('familia')}
                onPress={() => setPicker({
                  open: true,
                  field: 'familia',
                  displayName: 'Familia',
                  options: familyOptions,
                  relatedFields: ['especie', 'nombreComun'],
                  isAdminField: isUserAdmin,
                  allowAddNew: canUserCreateTaxonomy,
                  addNewLabel: 'Agregar nueva familia',
                  allOptions: familyOptions,
                })}
              />
            </View>
            {(form.familiaId || form.familia) ? (
              <View onLayout={handleFieldLayout('especie')} style={{ marginTop: spacing.sm }}>
                <Label text="Especie" required={true} />
                <ChipOptionsSelect
                  options={specieOptions}
                  selectedValue={form.especie}
                  onSelect={handleSelectSpecieOption}
                  addEnabled={canUserCreateTaxonomy}
                  emptyText="Sin especies en esta familia. Usa Buscar / Agregar."
                  onMore={() => setPicker({
                    open: true,
                    field: 'especie',
                    displayName: 'Especie',
                    options: specieOptions,
                    allOptions: specieOptions,
                    relatedFields: ['nombreComun'],
                    isAdminField: isUserAdmin,
                    allowAddNew: canUserCreateTaxonomy,
                    addNewLabel: 'Agregar nueva especie',
                    parentId: form.familiaId,
                  })}
                />
              </View>
            ) : null}
          </>
        )}


        {/* Nombre común — en Especie/Familia va aquí; en Común ya se renderizó arriba (primero) */}
        {searchMode !== 'comun' && renderNombreComun()}

        <Label text="Observaciones" />
        <Input
          value={form.comentario}
          onChangeText={(t: string) => setF('comentario', t)}
          placeholder="Observaciones adicionales sobre el Árbol"
          multiline={true}
        />

        {/* Colector - Full width always since Comment moved up */}
        <View onLayout={handleFieldLayout('colector')}>
          <Label text="Nombre del colector" required={true} />
          <Input
            value={form.colector}
            onChangeText={(t: string) => setF('colector', t)}
            placeholder="Quién registró"
            editable={true}
          />
        </View>

        {/* Estado de Registro - Solo para administradores, SIEMPRE visible (registro y edición,
            incluido modo corrección). Permite los 3 estados (No verificado / En revisión /
            Verificado) y edita las observaciones de revisión, como el panel del web. El técnico
            no-admin no lo ve (corrige campos; el estado lo gobierna el admin). */}
        {isUserAdmin && (
          <RegistrationStatusField
            estadoRegistro={form.estadoRegistro || 'No verificado'}
            observaciones={form.observacionesRevision || []}
            userId={currentUserId}
            onChangeEstado={(label: string) => setF('estadoRegistro', label)}
            onChangeObservaciones={(obs: RevisionObservation[]) =>
              setF('observacionesRevision', obs)
            }
          />
        )}

        {/* Correcciones para el personal de campo (no-admin): lista de observaciones en SOLO LECTURA
            + un único toggle "Corregido". El técnico no edita ni elimina las correcciones; solo las
            marca como realizadas. Marcar el toggle confirma la corrección (sale de "Por Corregir" y el
            mapa la pinta como corregida tras sincronizar). Sin marcarlo, los datos se guardan pero el
            árbol permanece pendiente. Solo se muestra para árboles 'En revisión'. */}
        {!isUserAdmin &&
          labelToEnum(form.estadoRegistro) === REGISTRATION_STATUS.EN_REVISION && (
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <Label text="Correcciones a realizar" help="Indicadas por el revisor; corrígelas y marca Corregido" />
              {cleanRevisionObservations(form.observacionesRevision || []).length === 0 ? (
                <Text style={[globalTextStyles.caption, { color: colors.text.secondary }]}>
                  No hay correcciones registradas.
                </Text>
              ) : (
                cleanRevisionObservations(form.observacionesRevision || []).map((item, index) => (
                  <Text
                    key={item.id || index}
                    style={[globalTextStyles.bodyMedium, { color: colors.text.primary }]}>
                    {index + 1}. {item.texto}
                  </Text>
                ))
              )}

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setF('correccionRealizada', !(form.correccionRealizada === true))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: form.correccionRealizada === true }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  marginTop: spacing.xs,
                  paddingVertical: spacing.sm,
                  paddingHorizontal: spacing.md,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: form.correccionRealizada === true ? '#14b8a6' : colors.border?.medium ?? '#cbd5e1',
                  backgroundColor: form.correccionRealizada === true ? 'rgba(20,184,166,0.10)' : 'transparent',
                }}>
                <MaterialCommunityIcons
                  name={form.correccionRealizada === true ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={isTablet ? 28 : 24}
                  color={form.correccionRealizada === true ? '#14b8a6' : (colors.text.secondary as string)}
                />
                <Text
                  style={[
                    globalTextStyles.bodyMedium,
                    {
                      fontWeight: '700',
                      color: form.correccionRealizada === true ? '#0f766e' : colors.text.primary,
                      fontSize: isTablet ? 16 : 14,
                    },
                  ]}>
                  Corregido
                </Text>
              </TouchableOpacity>
            </View>
          )}
      </SectionCard>
    </View>
  );
}
