import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ImageBackground, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CollabProvider, useCollabForm } from '../../../../../services/CollabProvider';
import CollabSessionModal from './components/CollabSessionModal';
import FloatingObservationButton from './components/FloatingObservationButton';
import { useCollabStore } from '../../../../../store/slices/collabSlice';
import { useSelector } from '@legendapp/state/react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SuccessAlert, ErrorAlert, WarningAlert, ConfirmationAlert, showAlert } from '@components/Alerts';
import { useFocusEffect } from '@react-navigation/native';
import HeaderBar from './components/HeaderBar';
import Stepper from './components/Stepper';
import SelectModal from './components/SelectModal';
import MapModal from './components/MapModal';
import FooterActions from './components/FooterActions';
import Loader from '@components/Loader/Loader';
import StepGeneral from './steps/StepGeneral';
import { useStep1Selects } from './hooks/useStep1Selects';
import StepLocation from './steps/1_StepLocation/StepLocation';
import StepAdvanceMeasurement from './steps/StepAdvanceMeasurement';
import StepPhytosanitary from './steps/StepPhytosanitary';
import StepRisks from './steps/StepRisks';
import StepReview from './steps/StepReview';
import { spacing, globalComponentStyles, colors } from '@styles/theme';
import { RegisterTreeForm, PickerState } from './types';
import { useNestedSetter } from './useNestedSetter';

import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { saveLocalTree, saveSyncedLocalTree, updateLocalTree } from './data/localTreeService';
import { submitFullRegistration } from './data/registerService';
import { hasInternetConnection } from '../../../../../utils/networkService';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';

const backgroundImage = require('@assets/backgrounds/screen_register.png');

function RegisterTreeContent({ navigation, onToggleDrawer, route }: any) {
  const localTreeId: number | undefined = route?.params?.localTreeId;
  const initialData = route?.params?.initialData;
  const isEditMode = !!localTreeId;

  // Para pasar funciones de lookup al modal
  const {
    lookupFamilyBySpecie,
    lookupSpecieByCommonName
  } = useStep1Selects({}, true); // true: usar online para asegurar catálogo completo
  const { isTablet } = useScreenDimensions();
  const [step, setStep] = useState(0);
  const stepItems = useMemo(
    () => [
      {
        label: 'Ubicación Geográfica',
        icon: <MaterialCommunityIcons key="step-location" name="map-marker" size={22} color={colors.primary.dark} />,
      },
      {
        label: 'Información General',
        icon: <MaterialCommunityIcons key="step-info" name="information-outline" size={22} color={colors.primary.dark} />,
      },
      {
        label: 'Mediciones Avanzadas',
        icon: <MaterialCommunityIcons key="step-measure" name="ruler-square-compass" size={22} color={colors.primary.dark} />,
      },
      {
        label: 'Estado Fitosanitario',
        icon: <MaterialCommunityIcons key="step-phytosanitary" name="bug" size={22} color={colors.primary.dark} />,
      },
      {
        label: 'Riesgos del Árbol',
        icon: <MaterialCommunityIcons key="step-risk" name="alert-outline" size={22} color={colors.primary.dark} />,
      },
      {
        label: 'Revisión de Datos',
        icon: <MaterialCommunityIcons key="step-review" name="clipboard-check-outline" size={22} color={colors.primary.dark} />,
      },
    ],
    []
  );
  const total = stepItems.length;

  const defaultForm: RegisterTreeForm = {
    familia: '', especie: '', nombreComun: '', sitio: '',
    estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: '', comentario: '',
    photoUris: [],
    referencia_ubicacion: '', prioridadAtencion: '',
    familiaId: undefined, especieId: undefined, nombreComunId: undefined,
    altitud: '', lat: '', lng: '', circunferencia: '', diametro: '', alturaTotal: '',
    alturaComercial: '', copaNS: '', copaEO: '', follaje: '', madurez: '', floracion: '', fructificacion: '',
    rectitud: '', espacioCrec: '',
    fitosanitario: { raiz: '', fuste: '', corteza: '', ramas: '', hojas: '', cima: '', copa: '' },
    enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
    riesgos: { caida: '', construcciones: '', circulacion: '', redesAereas: '', danoRaices: '', otros: '' },
    acciones: '',
  };

  const { form$ } = useCollabForm();
  const form = useSelector(form$);

  const setForm = useCallback((updater: React.SetStateAction<RegisterTreeForm>) => {
    if (typeof updater === 'function') {
      form$.set(updater(form$.get()));
    } else {
      form$.set(updater);
    }
  }, [form$]);

  useEffect(() => {
    if (localTreeId && initialData) {
      setForm({ ...defaultForm, ...initialData });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localTreeId]);

  const setF = useNestedSetter(setForm);

  const next = useCallback(() => setStep(s => Math.min(s + 1, total - 1)), [total]);
  const prev = useCallback(() => setStep(s => Math.max(s - 1, 0)), []);

  // Alerta de error de cámara
  const [cameraErrorAlert, setCameraErrorAlert] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Picker modal
  const [picker, setPicker] = useState<PickerState>({ open: false });

  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  // Estados para alertas personalizadas
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [successAlert, setSuccessAlert] = useState<{ title: string; message: string } | null>(null);
  const [confirmRegister, setConfirmRegister] = useState(false);
  const [mapVisible, setMapVisible] = useState(false);
  const [useOnlineCatalogs, setUseOnlineCatalogs] = useState<boolean | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  
  const [collabModalVisible, setCollabModalVisible] = useState(false);
  const { role } = useCollabStore();

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      const checkConnectivity = async () => {
        const isOnline = await hasInternetConnection();
        if (mounted) {
          setUseOnlineCatalogs(isOnline);
        }
      };

      void checkConnectivity();

      return () => {
        mounted = false;
      };
    }, [])
  );

  // OPTIMIZACIÓN: Detectar ubicación automáticamente al abrir por primera vez (solo si es nuevo registro)
  useEffect(() => {
    if (!isEditMode && step === 0 && !form.lat) {
      getCurrentLocation();
    }
  }, []);

  const handleRegister = useCallback(async () => {
    setConfirmRegister(false);
    setIsSubmitting(true);
    try {
      if (isEditMode && localTreeId) {
        // Local edit mode: update existing record
        const isOnline = await hasInternetConnection();
        await updateLocalTree(localTreeId, form);
        if (isOnline) {
          try {
            await submitFullRegistration(form);
            setSuccessAlert({ title: 'Éxito', message: 'Los cambios se guardaron y sincronizaron con el servidor.' });
          } catch {
            setSuccessAlert({ title: 'Cambios Guardados', message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.' });
          }
        } else {
          setSuccessAlert({ title: 'Cambios Guardados', message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.' });
        }
        return;
      }

      const isOnline = await hasInternetConnection();
      if (isOnline) {
        try {
          const result = await submitFullRegistration(form);
          try {
            await saveSyncedLocalTree(form);
            setSuccessAlert({
              title: 'Éxito',
              message: `${result} También se guardó en auditoría local como sincronizado.`,
            });
          } catch {
            setSuccessAlert({
              title: 'Éxito',
              message: `${result} El registro remoto fue exitoso, pero no se pudo guardar la auditoría local.`,
            });
          }
        } catch (apiError: any) {
          // Server failed, save locally
          await saveLocalTree(form);
          setSuccessAlert({
            title: 'Guardado Localmente',
            message: `Error del servidor: ${apiError.message}. El árbol se sincronizará cuando haya conexión.`
          });
        }
      } else {
        // No connection, save locally
        await saveLocalTree(form);
        setSuccessAlert({ title: 'Guardado Localmente', message: 'Sin conexión a internet. El árbol se sincronizará cuando haya conexión.' });
      }
    } catch (error: any) {
      console.error('Error en registro de árbol:', error);
      setErrorAlert(`No se pudo guardar el árbol: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  }, [isEditMode, localTreeId, form]);

  const confirmMapLocation = useCallback((center?: [number, number]): void => {
    if (center) {
      setF('lat', String(center[1]).substring(0, 24));
      setF('lng', String(center[0]).substring(0, 24));
      setSelectedLocation(center);
    }
    setMapVisible(false);
  }, [setF]);

  useEffect(() => {
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);

    if (!isNaN(lat) && !isNaN(lng)) {
      setSelectedLocation([lng, lat]);
    }
  }, [form.lat, form.lng]);

  const getCurrentLocation = useCallback(async () => {
    setIsLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorAlert('Permiso de ubicación denegado');
        return;
      }

      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });

      const limitedLat = String(coords.latitude).substring(0, 24);
      const limitedLng = String(coords.longitude).substring(0, 24);
      const altitude = coords.altitude !== null ? String(Math.round(coords.altitude)) : '';

      setF('lat', limitedLat);
      setF('lng', limitedLng);
      setF('altitud', altitude);
      setSelectedLocation([parseFloat(limitedLng), parseFloat(limitedLat)]);
    } finally {
      setIsLocating(false);
    }
  }, [setF]);

  const handleTakePhoto = useCallback(async () => {
    // Verificar si el módulo nativo está disponible
    if (!ImagePicker.launchCameraAsync) {
      setCameraErrorAlert(true);
      return;
    }

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      setErrorAlert('Se necesita permiso para acceder a la cámara.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setForm((prev: RegisterTreeForm) => ({ ...prev, photoUris: [...(prev.photoUris || []), result.assets[0].uri] }));
    }
  }, []);

  const handleDeletePhoto = useCallback((uri: string) => {
    setForm((prev: RegisterTreeForm) => ({ ...prev, photoUris: (prev.photoUris || []).filter((item: string) => item !== uri) }));
  }, []);

  const handlePickImage = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      setErrorAlert('Se necesita permiso para acceder a la galería.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.5,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      const newUris = result.assets.map(asset => asset.uri);
      setForm((prev: RegisterTreeForm) => ({ ...prev, photoUris: [...(prev.photoUris || []), ...newUris] }));
    }
  }, []);

  const handleSaveDraft = useCallback(async () => {
    try {
      if (isEditMode && localTreeId) {
        await updateLocalTree(localTreeId, form);
        setSuccessAlert({ title: 'Cambios Guardados', message: 'Los cambios se han guardado localmente.' });
      } else {
        await saveLocalTree(form);
        setSuccessAlert({ title: 'Borrador Guardado', message: 'Los datos se han guardado localmente.' });
      }
    } catch (error) {
      console.error('Error saving draft:', error);
      setErrorAlert('No se pudo guardar los cambios.');
    }
  }, [isEditMode, localTreeId, form]);

  const handleSubmit = useCallback(() => {
    const requiredFields: { keyPath: string; label: string }[] = [
      { keyPath: 'familia', label: 'Familia' },
      { keyPath: 'especie', label: 'Especie' },
      { keyPath: 'nombreComun', label: 'Nombre común' },
      { keyPath: 'colector', label: 'Colector' },
      { keyPath: 'lat', label: 'Latitud' },
      { keyPath: 'lng', label: 'Longitud' },
      { keyPath: 'sitio', label: 'Sitio' },
      { keyPath: 'alturaTotal', label: 'Altura total' },
      { keyPath: 'circunferencia', label: 'Circunferencia' },
      { keyPath: 'diametro', label: 'Diámetro' },
      { keyPath: 'alturaComercial', label: 'Altura comercial' },
      { keyPath: 'copaNS', label: 'Copa N-S' },
      { keyPath: 'copaEO', label: 'Copa E-O' },
      { keyPath: 'follaje', label: 'Follaje' },
      { keyPath: 'fitosanitario.copa', label: 'Estado de copa' },
      { keyPath: 'madurez', label: 'Madurez' },
      { keyPath: 'floracion', label: 'Floración' },
      { keyPath: 'fructificacion', label: 'Fructificación' },
      { keyPath: 'rectitud', label: 'Rectitud' },
      { keyPath: 'espacioCrec', label: 'Espacio de crecimiento' },
    ];

    const getValueByPath = (source: any, path: string) =>
      path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source);

    const missing = requiredFields.filter(({ keyPath }) => {
      const v = getValueByPath(form, keyPath);
      if (v === null || v === undefined) return true;
      if (typeof v === 'string') return v.toString().trim() === '';
      if (Array.isArray(v)) return v.length === 0;
      return false;
    }).map((field) => field.label);

    if (missing.length > 0) {
      showAlert({
        title: 'Datos incompletos',
        message: `Faltan campos obligatorios: ${missing.join(', ')}`,
        variant: 'warning',
      });
      return;
    }

    setConfirmRegister(true);
  }, [form]);


  // Tabs del paso 3
  const [tab, setTab] = useState(0);

  // Altura dinámica del footer:
  const { height } = useWindowDimensions();
  const footerHeight = height < 700 ? 60 : 70;

  return (
    <ImageBackground source={backgroundImage} style={globalComponentStyles.container} resizeMode="cover">
      <HeaderBar 
        onMenu={onToggleDrawer} 
        onBack={() => navigation.goBack()} 
        title={isEditMode ? 'Editar Árbol Local' : 'Registro de Árbol'}
        rightAction={
          <TouchableOpacity onPress={() => setCollabModalVisible(true)} style={{ marginRight: spacing.md }}>
            <MaterialCommunityIcons 
              name="account-group" 
              size={24} 
              color={role !== 'none' ? colors.primary.green : colors.primary.white} 
            />
          </TouchableOpacity>
        }
      />
      <Stepper
        step={step}
        total={total}
        stepItems={stepItems}
        onSwipeNext={next}
        onSwipePrev={prev}
        onStepPress={(index) => setStep(index)}
      />

      <View style={{
        width: '100%',
        maxWidth: isTablet ? '90%' : 800,
        alignSelf: 'center',
        marginTop: spacing.sm,
        paddingHorizontal: spacing.lg,
      }}>
        <View style={{
          borderRadius: 10,
          paddingVertical: 8,
          paddingHorizontal: 12,
          backgroundColor: useOnlineCatalogs
            ? 'rgba(76, 175, 80, 0.15)'
            : 'rgba(255, 152, 0, 0.15)',
          borderWidth: 1,
          borderColor: useOnlineCatalogs
            ? 'rgba(76, 175, 80, 0.45)'
            : 'rgba(255, 152, 0, 0.45)',
        }}>
          <Text style={{
            color: useOnlineCatalogs ? colors.primary.dark : colors.text.dark,
            fontSize: isTablet ? 14 : 12,
            fontWeight: '600',
          }}>
            {useOnlineCatalogs === null
              ? 'Verificando conectividad para catálogos...'
              : useOnlineCatalogs
                ? 'Catálogos: modo online (con respaldo local)'
                : 'Catálogos: modo local offline'}
          </Text>
        </View>
      </View>

      <KeyboardAwareScrollView
        style={{
          flex: 1,
          width: '100%',
          maxWidth: isTablet ? '90%' : 800,
          alignSelf: 'center',
          marginTop: isTablet ? spacing.lg : 0,
        }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, paddingBottom: spacing.lg }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={40}
      >
        {step === 0 && (
          <StepLocation
            form={form}
            setF={setF}
            setPicker={setPicker}
            selectedLocation={selectedLocation}
            setMapVisible={setMapVisible}
            mapVisible={mapVisible}
            getCurrentLocation={getCurrentLocation}
            useOnlineCatalogs={useOnlineCatalogs === true}
            isEditMode={isEditMode}
            section="location"
          />
        )}
        {step === 1 && <StepGeneral form={form} setPicker={setPicker} setF={setF} onTakePhoto={handleTakePhoto} onPickImage={handlePickImage} onDeletePhoto={handleDeletePhoto} useOnlineCatalogs={useOnlineCatalogs === true} section="general" />}
        {step === 2 && (
          <StepAdvanceMeasurement form={form} setF={setF} setPicker={setPicker} useOnlineCatalogs={useOnlineCatalogs === true} section="measurements" />
        )}
        {step === 3 && (
          <StepPhytosanitary form={form} setF={setF} setPicker={setPicker} setForm={setForm} useOnlineCatalogs={useOnlineCatalogs === true} section="phytosanitary" />
        )}
        {step === 4 && (
          <StepRisks form={form} setF={setF} setPicker={setPicker} setForm={setForm} useOnlineCatalogs={useOnlineCatalogs === true} section="risks" />
        )}
        {step === 5 && (
          <StepReview form={form} />
        )}
      </KeyboardAwareScrollView>

      {/* Footer con acciones */}
      <FooterActions
        step={step}
        totalSteps={total}
        onPrevious={prev}
        onNext={next}
        onSaveDraft={handleSaveDraft}
        onSubmit={handleSubmit}
        disabled={isSubmitting}
      />

      {/* Modales reutilizables */}
      <SelectModal
        picker={picker}
        setPicker={setPicker}
        setForm={setForm}
        form={form}
        lookupFamilyBySpecie={lookupFamilyBySpecie}
        lookupSpecieByCommonName={lookupSpecieByCommonName}
      />
      <MapModal
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
      />

      {/* Alerta de Error de cámara */}
      <ErrorAlert
        visible={cameraErrorAlert}
        title="Error"
        message="El módulo de cámara no está disponible. Asegúrate de haber reconstruido tu app de desarrollo después de instalar expo-image-picker."
        onClose={() => setCameraErrorAlert(false)}
      />
      {/* Alerta de error general */}
      {errorAlert && (
        <ErrorAlert
          visible={!!errorAlert}
          title="Error"
          message={errorAlert}
          onClose={() => setErrorAlert(null)}
        />
      )}
      {/* Alerta de éxito */}
      {successAlert && (
        <SuccessAlert
          visible={!!successAlert}
          title={successAlert.title}
          message={successAlert.message}
          onClose={() => {
            const title = successAlert.title;
            setSuccessAlert(null);
            if (isEditMode && (title === 'Éxito' || title === 'Cambios Guardados')) {
              navigation.navigate('MyRecords');
            } else if (!isEditMode && (title === 'Éxito' || title === 'Guardado Localmente')) {
              navigation.navigate('MyRecords');
            }
          }}
        />
      )}
      {/* Confirmación de registro */}
      {confirmRegister && (
        <ConfirmationAlert
          visible={confirmRegister}
          title={isEditMode ? 'Confirmar Cambios' : 'Confirmar Registro'}
          message={isEditMode ? '¿Deseas guardar los cambios en este árbol?' : '¿Estás seguro de que deseas registrar este árbol con los datos proporcionados?'}
          onCancel={() => setConfirmRegister(false)}
          onConfirm={handleRegister}
          cancelText="Cancelar"
          confirmText={isEditMode ? 'Sí, Guardar' : 'Sí, Registrar'}
          variant="warning"
        />
      )}

      {(useOnlineCatalogs === null || isLocating || isSubmitting) && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: colors.primary.light + 'CC',
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: spacing.lg,
          }}
        >
          <Loader />
        </View>
      )}
      <CollabSessionModal 
        visible={collabModalVisible} 
        onClose={() => setCollabModalVisible(false)} 
      />

      <FloatingObservationButton 
        value={form.comentario} 
        onChange={(text) => setF('comentario', text)} 
      />
    </ImageBackground>
  );
}

export default function RegisterTreeScreen(props: any) {
  return (
    <CollabProvider>
      <RegisterTreeContent {...props} />
    </CollabProvider>
  );
}
