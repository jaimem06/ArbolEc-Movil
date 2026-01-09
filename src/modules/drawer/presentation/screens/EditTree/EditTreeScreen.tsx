import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, ScrollView, ImageBackground, useWindowDimensions, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import HeaderBar from '../RegisterTree/components/HeaderBar';
import Stepper from '../RegisterTree/components/Stepper';
import SelectModal from '../RegisterTree/components/SelectModal';
import MapModal from '../RegisterTree/components/MapModal';
import FooterActionsEdit from './components/FooterActionsEdit';
import StepGeneral from '../RegisterTree/steps/StepGeneral';
import StepLocation from '../RegisterTree/steps/StepLocation';
import StepAdvanceMeasurement from '../RegisterTree/steps/StepAdvanceMeasurement';
import StepPhytosanitary from '../RegisterTree/steps/StepPhytosanitary';
import StepRisks from '../RegisterTree/steps/StepRisks';
import StepReview from '../RegisterTree/steps/StepReview';
import ConflictResolutionModal from '../../components/ConflictResolutionModal';
import { spacing, globalComponentStyles, colors } from '@styles/theme';
import { RegisterTreeForm, PickerState } from '../RegisterTree/types';
import { useTreeForm } from '../../hooks/useTreeForm';
import { ErrorAlert } from '@components/Alerts';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import { TreeDataItem } from '../TreeList/data/treeListService';
import { getTreeById, transformServerToForm, TreeServerData, validateTreeCode } from '../TreeList/data/TreeApiService';
import { hasInternetConnection } from '../../../../../utils/networkService';

const backgroundImage = require('@assets/backgrounds/screen_edit.png');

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
  const [serverPhotos, setServerPhotos] = useState<string[]>([]);

  // Convert TreeDataItem to initial form data
  const initialFormData = useMemo((): Partial<RegisterTreeForm> => {
    if (!treeData) return {};
    
    return {
      familia: treeData.familyName || '',
      especie: treeData.specieName || '',
      nombreComun: treeData.pseudonym || '',
      sitio: treeData.siteName || '',
      tipoSitio: treeData.siteType || '',
      seccion: treeData.siteSection || '',
      parroquia: treeData.siteParish || '',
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
    handleSaveDraft,
    handleSubmit,
    handleResolveConflict,
  } = useTreeForm({
    initialData: initialFormData,
    isEditMode: true,
    treeId: treeId || treeData?.code,
    originalVersion,
    onSuccess: () => navigation.navigate('TreeList'),
  });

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
          setServerPhotos(serverData.fotos || []);
          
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
      <ImageBackground source={backgroundImage} style={globalComponentStyles.container} resizeMode="cover">
        <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={{ color: colors.text.primary, marginTop: spacing.md }}>
            Cargando datos del árbol...
          </Text>
        </View>
      </ImageBackground>
    );
  }

  if (loadError) {
    const isOfflineError = loadError.includes('Sin conexión');
    const iconName = isOfflineError ? 'wifi-off' : 'alert-circle-outline';
    const title = isOfflineError ? 'Sin conexión' : 'Error al cargar';
    
    return (
      <ImageBackground source={backgroundImage} style={globalComponentStyles.container} resizeMode="cover">
        <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
        <View style={emptyStateStyles.container}>
          <View style={emptyStateStyles.card}>
            <View style={emptyStateStyles.iconContainer}>
              <MaterialCommunityIcons name={iconName} size={64} color={isOfflineError ? colors.status.warning : colors.status.error} />
            </View>
            <Text style={emptyStateStyles.title}>{title}</Text>
            <Text style={emptyStateStyles.message}>
              {loadError}
            </Text>
            <Text style={emptyStateStyles.hint}>
              {isOfflineError 
                ? 'Conéctate a internet e intenta de nuevo.'
                : 'Para editar un árbol, selecciónalo desde la lista de árboles registrados.'}
            </Text>
            <TouchableOpacity
              style={emptyStateStyles.button}
              onPress={() => navigation.navigate('TreeList')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="format-list-bulleted" size={20} color={colors.primary.dark} />
              <Text style={emptyStateStyles.buttonText}>Ir a Lista de Árboles</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ImageBackground>
    );
  }

  return (
    <ImageBackground source={backgroundImage} style={globalComponentStyles.container} resizeMode="cover">
      <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Editar Árbol" />
      <Stepper step={step} total={totalSteps} />

      <ScrollView
        style={{
          flex: 1,
          width: '100%',
          maxWidth: isTablet ? '90%' : 800,
          alignSelf: 'center',
          marginTop: isTablet ? spacing.lg : 0,
          marginBottom: isTablet ? footerHeight + spacing.lg : footerHeight,
        }}
        contentContainerStyle={{ 
          paddingHorizontal: spacing.lg, 
          paddingVertical: spacing.lg, 
          paddingBottom: spacing.lg 
        }}
      >
        {step === 0 && (
          <StepLocation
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
      <FooterActionsEdit
        step={step}
        totalSteps={totalSteps}
        onPrevious={prev}
        onNext={next}
        onSaveDraft={handleSaveDraft}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
      />

      {/* Modals */}
      <SelectModal picker={picker} setPicker={setPicker} setForm={setForm} form={form} />
      <MapModal
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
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
    </ImageBackground>
  );
}

const emptyStateStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: 'rgba(38, 61, 81, 0.95)',
    borderRadius: 20,
    padding: spacing.xl,
    alignItems: 'center',
    maxWidth: 340,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text.primary,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: colors.status.warning,
    textAlign: 'center',
    marginBottom: spacing.md,
    fontWeight: '500',
  },
  hint: {
    fontSize: 13,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: 20,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: 12,
    gap: spacing.sm,
    shadowColor: colors.primary.green,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary.dark,
  },
});
