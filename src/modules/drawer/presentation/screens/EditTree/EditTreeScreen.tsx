import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { View, Text, ScrollView, ImageBackground, useWindowDimensions, ActivityIndicator, TouchableOpacity } from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import HeaderBar from '../RegisterTree/components/HeaderBar';
import Stepper from '../RegisterTree/components/Stepper';
import OptionSelectModal from '../RegisterTree/components/OptionSelectModal';
import MapModal from '../RegisterTree/components/MapModal';
import PhotoMarkerEditorModal from '../RegisterTree/components/PhotoMarkerEditorModal';
import FooterActionsEdit from './components/FooterActionsEdit';
import StepGeneral from '../RegisterTree/steps/StepGeneral';
import StepLocation from '../RegisterTree/steps/1_StepLocation/StepLocation';
import StepAdvanceMeasurement from '../RegisterTree/steps/StepAdvanceMeasurement';
import StepPhytosanitary from '../RegisterTree/steps/StepPhytosanitary';
import StepRisks from '../RegisterTree/steps/StepRisks';
import StepReview from '../RegisterTree/steps/StepReview';
import ConflictResolutionModal from '../../components/ConflictResolutionModal';
import { spacing, globalComponentStyles, colors } from '@styles/theme';
import { RegisterTreeForm, PickerState } from '../RegisterTree/types';
import { useTreeForm } from '../../hooks/useTreeForm';
import { ErrorAlert, showAlert, showConfirm } from '@components/Alerts';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import { TreeDataItem } from '../TreeList/data/treeListService';
import { getTreeById, transformServerToForm, TreeServerData, validateTreeCode } from '../TreeList/data/TreeApiService';
import { getTreePhotos } from '../RegisterTree/data/registerService';
import { hasInternetConnection } from '../../../../../utils/networkService';
import { styles, emptyStateStyles, offlineStyles } from './EditTreeScreen.styles';


type EditTreeRouteParams = {
  EditTree: {
    treeData: TreeDataItem;
    treeId?: string;
  };
};

interface EditTreeScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

export default function EditTreeScreen({ navigation, onToggleDrawer }: EditTreeScreenProps) {
  const route = useRoute<RouteProp<EditTreeRouteParams, 'EditTree'>>();
  const { treeData, treeId } = route.params || {};

  const { isTablet } = useScreenDimensions();
  const { height } = useWindowDimensions();
  const footerHeight = height < 700 ? 70 : 80;

  // Loading state for fetching full tree data
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [originalVersion, setOriginalVersion] = useState<number | undefined>(undefined);
  const [photosLoaded, setPhotosLoaded] = useState(false);
  const [serverPhotos, setServerPhotos] = useState<string[]>([]);

  // Convert TreeDataItem to initial form data
  const initialFormData = useMemo((): Partial<RegisterTreeForm> => {
    if (!treeData) return {};

    return {
      familia: treeData.familyName || '',
      especie: treeData.specieName || '',
      nombreComun: treeData.pseudonym || '',
      sitio: treeData.siteName || '',
      diametro: String(treeData.dap || ''),
      alturaTotal: String(treeData.ht || ''),
      alturaComercial: String(treeData.hc || ''),
      copaNS: String(treeData.copaNS || ''),
      copaEO: String(treeData.copaEW || ''),
      madurez: treeData.madurez || '',
      rectitud: treeData.fusteRectitud || '',
      espacioCrec: treeData.espaciamiento || '',
      comentario: treeData.commit || '',
    };
  }, [treeData]);

  // Use the tree form hook
  const {
    form,
    setForm,
    setF,
    step,
    setStep,
    totalSteps,
    picker,
    setPicker,
    mapVisible,
    setMapVisible,
    selectedLocation,
    setSelectedLocation,
    cameraErrorAlert,
    setCameraErrorAlert,
    isSubmitting,
    conflictData,
    showConflictModal,
    setShowConflictModal,
    next,
    prev,
    confirmMapLocation,
    getCurrentLocation,
    handleTakePhoto,
    handlePickImage,
    handleDeletePhoto,
    photoMarkerItem,
    handleMarkPhoto,
    handleSaveMarkedPhoto,
    handleSaveOriginalPhoto,
    handleCancelPhotoMarker,
    handleSaveDraft,
    handleSubmit,
    handleResolveConflict,
    validateRequiredFields,
  } = useTreeForm({
    initialData: initialFormData,
    isEditMode: true,
    treeId: treeId || (treeData?.code ?? undefined),
    originalVersion,
    reconcilePhotos: photosLoaded,
    onSuccess: () => navigation.navigate('TreeList', { refreshAt: Date.now() }),
    onSaveDraftSuccess: () => navigation.replace('MyRecords', { initialTab: 'draft' }),
  });

  const handlePhotoMarkerError = useCallback((message: string) => {
    showAlert({ title: 'Foto sin marcar', message, variant: 'warning' });
  }, []);

  // Fetch complete tree data from server on mount
  useEffect(() => {
    const fetchTreeData = async () => {
      setIsLoading(true);
      setLoadError(null);

      try {
        // Use code for validation, UUID for feature endpoint
        const treeCode = treeId || treeData?.code;
        const treeUuid = treeData?.id; // UUID from local database

        if (!treeCode) {
          setLoadError('No se proporcionó ID del árbol');
          setIsLoading(false);
          return;
        }

        const isOnline = await hasInternetConnection();

        if (!isOnline) {
          // Show offline error - editing requires internet connection
          setLoadError('Sin conexión a internet. Se requiere conexión para editar árboles.');
          setIsLoading(false);
          return;
        }

        // Validate tree
        const validation = await validateTreeCode(treeCode);

        if (validation.valid === true && validation.enabled === false) {
          setLoadError('Este árbol está deshabilitado y no puede ser editado.');
          setIsLoading(false);
          return;
        }

        // Fetch tree data using UUID, fallback to code
        const idForFeature = treeUuid || treeCode;
        const result = await getTreeById(idForFeature);

        if (result.success && result.data) {
          const serverData = result.data as TreeServerData;
          const formData = transformServerToForm(serverData);

          // Merge data - only override if server has non-empty value
          const mergeWithPriority = (prev: any, serverForm: any): any => {
            const merged = { ...prev };
            for (const key of Object.keys(serverForm)) {
              const serverVal = serverForm[key];
              const prevVal = prev[key];

              if (serverVal && typeof serverVal === 'object' && !Array.isArray(serverVal)) {
                merged[key] = mergeWithPriority(prevVal || {}, serverVal);
              }
              else if (serverVal !== '' && serverVal !== null && serverVal !== undefined && serverVal !== 0) {
                merged[key] = serverVal;
              }
              else if (prevVal !== '' && prevVal !== null && prevVal !== undefined) {
                merged[key] = prevVal;
              }
            }
            return merged;
          };

          setForm(prev => mergeWithPriority(prev, formData));
          setOriginalVersion(serverData.version);

          // Cargar las fotos reales del árbol (/tree-photos) como fuente única del form.
          // Sus url son absolutas y renderizables; permiten ver, agregar y quitar.
          // Se usa el UUID confirmado del servidor (no `idForFeature`, que puede ser el
          // code): el endpoint filtra por id_a y un code devolvería [] sin error, lo que
          // borraría todas las fotos al reconciliar. photosLoaded habilita esa reconciliación.
          if (serverData.id) {
            try {
              const photos = await getTreePhotos(serverData.id);
              setForm(prev => ({ ...prev, photoUris: photos.map(p => p.url) }));
              setPhotosLoaded(true);
            } catch (photoError) {
              console.error('Error loading tree photos:', photoError);
              setPhotosLoaded(false);
            }
          }

          if (serverData.ubicacion?.latitud && serverData.ubicacion?.longitud) {
            setSelectedLocation([
              serverData.ubicacion.longitud,
              serverData.ubicacion.latitud
            ]);
          }
        } else {
          if (!treeData) {
            setLoadError(result.message || 'No se pudieron cargar los datos del árbol.');
          }
        }
      } catch (error) {
        console.error('Error fetching tree data:', error);
        setLoadError('Error al cargar los datos del árbol. Intenta de nuevo.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchTreeData();
  }, [treeId, treeData?.id, treeData?.code]);

  // Combine server photos with new photos
  const allPhotos = useMemo(() => {
    const formPhotos = form.photoUris || [];
    // Filter out duplicates
    const combined = [...serverPhotos];
    formPhotos.forEach(uri => {
      if (!combined.includes(uri)) {
        combined.push(uri);
      }
    });
    return combined;
  }, [serverPhotos, form.photoUris]);

  // Handle photo deletion (including server photos)
  const handleDeletePhotoWithServer = (uri: string) => {
    // Remove from server photos if present
    if (serverPhotos.includes(uri)) {
      setServerPhotos(prev => prev.filter(p => p !== uri));
    }
    // Remove from form photos
    handleDeletePhoto(uri);
  };

  if (isLoading) {
    return (
    <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
        <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
        <View style={[styles.loadingContainer, isTablet && styles.loadingContainerTablet]}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={[styles.loadingText, isTablet && styles.loadingTextTablet]}>
            Cargando datos del árbol...
          </Text>
        </View>
      </View>
    );
  }

  if (loadError) {
    const isOfflineError = loadError.includes('Sin conexión');

    if (isOfflineError) {
      return (
        <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
          <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
          <View style={[offlineStyles.container, isTablet && offlineStyles.containerTablet]}>
            <View style={[offlineStyles.card, isTablet && offlineStyles.cardTablet]}>
              <View style={[offlineStyles.iconContainer, isTablet && offlineStyles.iconContainerTablet]}>
                <MaterialCommunityIcons name="wifi-off" size={isTablet ? 64 : 48} color={colors.status.warning} />
              </View>
              <Text style={[offlineStyles.title, isTablet && offlineStyles.titleTablet]}>Sin conexión</Text>
              <Text style={[offlineStyles.message, isTablet && offlineStyles.messageTablet]}>{loadError}</Text>
              <Text style={[offlineStyles.hint, isTablet && offlineStyles.hintTablet]}>
                Conéctate a internet e intenta de nuevo.
              </Text>
              <TouchableOpacity
                style={[offlineStyles.button, isTablet && offlineStyles.buttonTablet]}
                onPress={() => navigation.navigate('TreeList')}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="format-list-bulleted" size={isTablet ? 24 : 20} color={colors.primary.dark} />
                <Text style={[offlineStyles.buttonText, isTablet && offlineStyles.buttonTextTablet]}>Ir a Lista de Árboles</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      );
    }

    // Friendly empty state for no tree selected
    return (
      <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
        <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            emptyStateStyles.container,
            isTablet && emptyStateStyles.containerTablet
          ]}
        >
          <View style={[emptyStateStyles.card, isTablet && emptyStateStyles.cardTablet]}>
            <View style={[emptyStateStyles.iconContainer, isTablet && emptyStateStyles.iconContainerTablet]}>
              <View style={[emptyStateStyles.iconInnerCircle, isTablet && emptyStateStyles.iconInnerCircleTablet]}>
                <MaterialCommunityIcons name="tree-outline" size={isTablet ? 64 : 48} color={colors.primary.medium} />
              </View>
            </View>

            <Text style={[emptyStateStyles.title, isTablet && emptyStateStyles.titleTablet]}>Selecciona un Árbol</Text>
            <Text style={[emptyStateStyles.subtitle, isTablet && emptyStateStyles.subtitleTablet]}>Para comenzar a editar</Text>

            <Text style={[emptyStateStyles.message, isTablet && emptyStateStyles.messageTablet]}>
              Para editar la información de un árbol, primero debes seleccionarlo desde la lista de árboles registrados.
            </Text>

            <View style={[emptyStateStyles.stepsContainer, isTablet && emptyStateStyles.stepsContainerTablet]}>
              <Text style={[emptyStateStyles.stepsTitle, isTablet && emptyStateStyles.stepsTitleTablet]}>¿Cómo editar un árbol?</Text>

              <View style={[emptyStateStyles.stepItem, isTablet && emptyStateStyles.stepItemTablet]}>
                <View style={[emptyStateStyles.stepNumber, isTablet && emptyStateStyles.stepNumberTablet]}>
                  <Text style={[emptyStateStyles.stepNumberText, isTablet && emptyStateStyles.stepNumberTextTablet]}>1</Text>
                </View>
                <Text style={[emptyStateStyles.stepText, isTablet && emptyStateStyles.stepTextTablet]}>Ve a la lista de árboles</Text>
              </View>

              <View style={[emptyStateStyles.stepItem, isTablet && emptyStateStyles.stepItemTablet]}>
                <View style={[emptyStateStyles.stepNumber, isTablet && emptyStateStyles.stepNumberTablet]}>
                  <Text style={[emptyStateStyles.stepNumberText, isTablet && emptyStateStyles.stepNumberTextTablet]}>2</Text>
                </View>
                <Text style={[emptyStateStyles.stepText, isTablet && emptyStateStyles.stepTextTablet]}>Busca el árbol que deseas modificar</Text>
              </View>

              <View style={[emptyStateStyles.stepItem, isTablet && emptyStateStyles.stepItemTablet]}>
                <View style={[emptyStateStyles.stepNumber, isTablet && emptyStateStyles.stepNumberTablet]}>
                  <Text style={[emptyStateStyles.stepNumberText, isTablet && emptyStateStyles.stepNumberTextTablet]}>3</Text>
                </View>
                <Text style={[emptyStateStyles.stepText, isTablet && emptyStateStyles.stepTextTablet]}>Toca sobre él para seleccionarlo</Text>
              </View>

              <View style={[emptyStateStyles.stepItem, isTablet && emptyStateStyles.stepItemTablet]}>
                <View style={[emptyStateStyles.stepNumber, isTablet && emptyStateStyles.stepNumberTablet]}>
                  <Text style={[emptyStateStyles.stepNumberText, isTablet && emptyStateStyles.stepNumberTextTablet]}>4</Text>
                </View>
                <Text style={[emptyStateStyles.stepText, isTablet && emptyStateStyles.stepTextTablet]}>Presiona el botón "Editar"</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[emptyStateStyles.button, isTablet && emptyStateStyles.buttonTablet]}
              onPress={() => navigation.navigate('TreeList')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="format-list-bulleted" size={isTablet ? 26 : 22} color={colors.primary.dark} />
              <Text style={[emptyStateStyles.buttonText, isTablet && emptyStateStyles.buttonTextTablet]}>Ir a Lista de Árboles</Text>
            </TouchableOpacity>

            <View style={[emptyStateStyles.tipContainer, isTablet && emptyStateStyles.tipContainerTablet]}>
              <MaterialCommunityIcons name="lightbulb-outline" size={isTablet ? 30 : 16} color={colors.primary.green} />
              <Text style={[emptyStateStyles.tipText, isTablet && emptyStateStyles.tipTextTablet]}>Tip: Usa el buscador para encontrar árboles rápidamente</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
      <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
      <View style={isTablet ? { maxWidth: 900, alignSelf: 'center', width: '100%' } : undefined}>
        <Stepper step={step} total={totalSteps} />
      </View>

      <ScrollView
        style={{
          flex: 1,
          width: '100%',
          maxWidth: isTablet ? 900 : 800,
          alignSelf: 'center',
          marginTop: isTablet ? spacing.lg : 0,
          marginBottom: isTablet ? footerHeight + spacing.lg : footerHeight,
        }}
        contentContainerStyle={{
          paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
          paddingVertical: isTablet ? spacing.xl : spacing.lg,
          paddingBottom: isTablet ? spacing.xl : spacing.lg
        }}
      >
        {step === 0 && (
          <StepLocation
            useOnlineCatalogs={true}
            form={form}
            setF={(k: string, v: any) => {
              setF(k, v);
              if (k === 'lat' || k === 'lng') {
                const lat = parseFloat(k === 'lat' ? v : form.lat);
                const lng = parseFloat(k === 'lng' ? v : form.lng);
                if (!isNaN(lat) && !isNaN(lng)) setSelectedLocation([lng, lat]);
              }
            }}
            setPicker={setPicker}
            selectedLocation={selectedLocation}
            setMapVisible={setMapVisible}
            getCurrentLocation={getCurrentLocation}
          />
        )}
        {step === 1 && (
          <StepGeneral
            form={{ ...form, photoUris: allPhotos }}
            setPicker={setPicker}
            setF={setF}
            onTakePhoto={handleTakePhoto}
            onPickImage={handlePickImage}
            onDeletePhoto={handleDeletePhotoWithServer}
            onMarkPhoto={handleMarkPhoto}
          />
        )}
        {step === 2 && (
          <StepAdvanceMeasurement form={form} setF={setF} setPicker={setPicker} />
        )}
        {step === 3 && (
          <StepPhytosanitary form={form} setF={setF} setPicker={setPicker} />
        )}
        {step === 4 && (
          <StepRisks form={form} setF={setF} setPicker={setPicker} />
        )}
        {step === 5 && (
          <StepReview form={{ ...form, photoUris: allPhotos }} />
        )}
      </ScrollView>

      {/* Footer with actions */}
      <View style={isTablet ? { maxWidth: 900, alignSelf: 'center', width: '100%' } : undefined}>
        <FooterActionsEdit
          step={step}
          totalSteps={totalSteps}
          onPrevious={prev}
          onNext={next}
          onSaveDraft={handleSaveDraft}
          onSubmit={() => {
            const v = validateRequiredFields();
            if (!v.ok) {
              showAlert({ title: 'Datos incompletos', message: 'Faltan campos importantes marcados con *. Revisa los campos requeridos e intenta nuevamente.', variant: 'warning' });
              return;
            }
            if ((form.photoUris || []).length === 0) {
              void showConfirm({
                title: 'Sin fotografías',
                message: 'Este árbol quedará sin fotografías. ¿Deseas continuar?',
                cancelText: 'Cancelar',
                confirmText: 'Sí, guardar',
                variant: 'warning',
                onConfirm: () => handleSubmit(),
              });
              return;
            }
            handleSubmit();
          }}
          isSubmitting={isSubmitting}
        />
      </View>

      {/* Modals */}
      <OptionSelectModal picker={picker} setPicker={setPicker} setForm={setForm} form={form} />
      <MapModal
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
      />
      <PhotoMarkerEditorModal
        visible={!!photoMarkerItem}
        sourceUri={photoMarkerItem?.uri}
        onSaveMarked={handleSaveMarkedPhoto}
        onSaveOriginal={handleSaveOriginalPhoto}
        onCancel={handleCancelPhotoMarker}
        onError={handlePhotoMarkerError}
      />

      {/* Conflict Resolution Modal */}
      <ConflictResolutionModal
        visible={showConflictModal}
        conflictData={conflictData}
        onUseLocal={() => handleResolveConflict(true)}
        onUseServer={() => handleResolveConflict(false)}
        onCancel={() => setShowConflictModal(false)}
      />

      {/* Camera Error Alert */}
      <ErrorAlert
        visible={cameraErrorAlert}
        title="Error"
        message="El módulo de cámara no está disponible. Asegúrate de haber reconstruido tu app de desarrollo después de instalar expo-image-picker."
        onClose={() => setCameraErrorAlert(false)}
      />
    </View>
  );
}
