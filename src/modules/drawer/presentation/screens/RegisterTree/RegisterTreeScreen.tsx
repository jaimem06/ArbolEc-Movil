import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ImageBackground, useWindowDimensions, Modal, ScrollView, InteractionManager } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CollabProvider, useCollabForm } from '../../../../../services/CollabProvider';
import CollabSessionModal from './components/CollabSessionModal';
import FloatingObservationButton from './components/FloatingObservationButton';
import { useCollabStore } from '../../../../../store/slices/collabSlice';
import { useSelector } from '@legendapp/state/react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SuccessAlert, ErrorAlert, WarningAlert, ConfirmationAlert, showAlert } from '@components/Alerts';
import { useFocusEffect } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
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
import { createRegisterTreeScreenStyles } from './RegisterTreeScreen.styles';
import { getCurrentTenantMapConfig, syncTenantBoundaryFromApi } from '@utils/tenantMapConfig';
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils';
import { invalidateDashboardCache } from '@utils/mapService';
import { StorageService } from '@utils/storage';
import { useMapStore } from '@store/index';

const backgroundImage = require('@assets/backgrounds/screen_register.png');

type RequiredFieldConfig = {
  keyPath: string;
  label: string;
  step: number;
  isMissing?: (source: RegisterTreeForm) => boolean;
};

function RegisterTreeContent({ navigation, onToggleDrawer, route }: any) {
  const localTreeId: number | undefined = route?.params?.localTreeId;
  const initialData = route?.params?.initialData;
  const isEditMode = !!localTreeId;

  const { setInventoryCameraState } = useMapStore();
  // Para pasar funciones de lookup al modal
  const {
    lookupFamilyBySpecie,
    lookupSpecieByCommonName
  } = useStep1Selects({}, true); // true: usar online para asegurar catálogo completo
  const { isTablet } = useScreenDimensions();
  const styles = useMemo(() => createRegisterTreeScreenStyles(isTablet), [isTablet]);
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
  const scrollRef = useRef<any>(null);
  const fieldLayoutsRef = useRef<Record<number, Record<string, number>>>({});
  const pendingNavigationRef = useRef<RequiredFieldConfig | null>(null);
  const [missingFields, setMissingFields] = useState<RequiredFieldConfig[]>([]);
  const [missingFieldsOpen, setMissingFieldsOpen] = useState(false);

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
    tipoEnfermedad: '', enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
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

  const prev = useCallback(() => setStep(s => Math.max(s - 1, 0)), []);

  const scrollToPosition = useCallback((y: number) => {
    const scrollTarget = Math.max(y, 0);
    if (scrollRef.current?.scrollTo) {
      scrollRef.current.scrollTo({ y: scrollTarget, animated: true });
      return;
    }
    if (scrollRef.current?.getScrollResponder) {
      const responder = scrollRef.current.getScrollResponder();
      responder?.scrollTo?.({ y: scrollTarget, animated: true });
    }
  }, []);

  const registerFieldLayout = useCallback((stepIndex: number, fieldKey: string, y: number) => {
    fieldLayoutsRef.current[stepIndex] = {
      ...(fieldLayoutsRef.current[stepIndex] || {}),
      [fieldKey]: y,
    };
  }, []);

  const scrollToField = useCallback((targetStep: number, fieldKey: string) => {
    const stepLayouts = fieldLayoutsRef.current[targetStep] || {};
    const y = stepLayouts[fieldKey];
    if (typeof y !== 'number') return false;

    const topOffset = isTablet ? 28 : 20;
    scrollToPosition(y - topOffset);
    return true;
  }, [isTablet, scrollToPosition]);

  const handleGoToField = useCallback((field: RequiredFieldConfig) => {
    setMissingFieldsOpen(false);

    if (step !== field.step) {
      pendingNavigationRef.current = field;
      setStep(field.step);
      return;
    }

    const couldScroll = scrollToField(field.step, field.keyPath);
    if (!couldScroll) {
      scrollToPosition(0);
    }
  }, [step, scrollToField, scrollToPosition]);

  const scrollToPosition = useCallback((y: number) => {
    const scrollTarget = Math.max(y, 0);
    if (scrollRef.current?.scrollTo) {
      scrollRef.current.scrollTo({ y: scrollTarget, animated: true });
      return;
    }
    if (scrollRef.current?.getScrollResponder) {
      const responder = scrollRef.current.getScrollResponder();
      responder?.scrollTo?.({ y: scrollTarget, animated: true });
    }
  }, []);

  const registerFieldLayout = useCallback((stepIndex: number, fieldKey: string, y: number) => {
    fieldLayoutsRef.current[stepIndex] = {
      ...(fieldLayoutsRef.current[stepIndex] || {}),
      [fieldKey]: y,
    };
  }, []);

  const scrollToField = useCallback((targetStep: number, fieldKey: string) => {
    const stepLayouts = fieldLayoutsRef.current[targetStep] || {};
    const y = stepLayouts[fieldKey];
    if (typeof y !== 'number') return false;

    const topOffset = isTablet ? 28 : 20;
    scrollToPosition(y - topOffset);
    return true;
  }, [isTablet, scrollToPosition]);

  const handleGoToField = useCallback((field: RequiredFieldConfig) => {
    setMissingFieldsOpen(false);

    if (step !== field.step) {
      pendingNavigationRef.current = field;
      setStep(field.step);
      return;
    }

    const couldScroll = scrollToField(field.step, field.keyPath);
    if (!couldScroll) {
      scrollToPosition(0);
    }
  }, [step, scrollToField, scrollToPosition]);

  // Alerta de error de cámara
  const [cameraErrorAlert, setCameraErrorAlert] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Picker modal
  const [picker, setPicker] = useState<PickerState>({ open: false });

  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  const [confirmRegister, setConfirmRegister] = useState(false);

  const [mapVisible, setMapVisible] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [useOnlineCatalogs, setUseOnlineCatalogs] = useState<boolean | null>(null);

  const [collabModalVisible, setCollabModalVisible] = useState(false);
  const { role } = useCollabStore();

  const resolveActiveBoundaryGeoJson = useCallback(async () => {
    const tenantConfig = await getCurrentTenantMapConfig({ allowDefaultFallback: false });

    if (!tenantConfig.tenantId) {
      return {
        ok: false as const,
        message: 'No hay un tenant activo válido. Activa un tenant antes de capturar la ubicación.',
      };
    }

    let boundaryGeoJson = tenantConfig.boundaryGeoJson;
    if (!boundaryGeoJson) {
      boundaryGeoJson = await syncTenantBoundaryFromApi(tenantConfig.tenantId, {
        requireAreaBoundary: true,
      });
    }

    if (!boundaryGeoJson) {
      return {
        ok: false as const,
        message: 'No se pudo validar la ubicación porque el tenant activo no tiene un boundary_geojson poligonal configurado.',
      };
    }

    return {
      ok: true as const,
      tenantConfig,
      boundaryGeoJson,
    };
  }, []);

  const validateLocationAgainstActiveBoundary = useCallback(async (
    location: [number, number],
    outsideMessage = 'La ubicación no se encuentra dentro de los límites permitidos para el registro.',
  ) => {
    if (!isValidLngLat(location)) {
      return {
        ok: false as const,
        message: 'Las coordenadas capturadas no son válidas.',
      };
    }

    const boundaryResult = await resolveActiveBoundaryGeoJson();
    if (!boundaryResult.ok) return boundaryResult;

    const isInsideBoundary = isPointInsideBoundary(location, boundaryResult.boundaryGeoJson);
    if (!isInsideBoundary) {
      return {
        ok: false as const,
        message: outsideMessage,
      };
    }

    return { ok: true as const };
  }, [resolveActiveBoundaryGeoJson]);

  const validateCurrentFormLocation = useCallback(async () => {
    const latRaw = String(form.lat ?? '').trim();
    const lngRaw = String(form.lng ?? '').trim();

    if (!latRaw && !lngRaw) {
      return { ok: true as const };
    }

    if (!latRaw || !lngRaw) {
      return {
        ok: false as const,
        message: 'Latitud y longitud deben estar completas para validar la ubicación.',
      };
    }

    const lat = Number(latRaw);
    const lng = Number(lngRaw);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {
        ok: false as const,
        message: 'Latitud y longitud deben ser números válidos.',
      };
    }

    return validateLocationAgainstActiveBoundary(
      [lng, lat],
      'Las coordenadas del formulario están fuera de los límites permitidos para el registro.',
    );
  }, [form.lat, form.lng, validateLocationAgainstActiveBoundary]);

  const nextWithLocationValidation = useCallback(async () => {
    if (step === 0) {
      const locationValidation = await validateCurrentFormLocation();
      if (locationValidation.ok === false) {
        setErrorAlert((locationValidation as any).message);
        return;
      }
    }

    setStep(s => Math.min(s + 1, total - 1));
  }, [step, total, validateCurrentFormLocation]);

  const handleStepPress = useCallback(async (targetStep: number) => {
    if (step === 0 && targetStep > 0) {
      const locationValidation = await validateCurrentFormLocation();
      if (locationValidation.ok === false) {
        setErrorAlert((locationValidation as any).message);
        return;
      }
    }

    setStep(targetStep);
  }, [step, validateCurrentFormLocation]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

    if (!tenantConfig.tenantId) {
      return {
        ok: false as const,
        message: 'No hay un tenant activo válido. Activa un tenant antes de capturar la ubicación.',
      };
    }

    let boundaryGeoJson = tenantConfig.boundaryGeoJson;
    if (!boundaryGeoJson) {
      boundaryGeoJson = await syncTenantBoundaryFromApi(tenantConfig.tenantId, {
        requireAreaBoundary: true,
      });
    }

      const unsubscribeNetInfo = NetInfo.addEventListener(state => {
        const isOnline = Boolean(state.isConnected) && state.isInternetReachable !== false;
        if (mounted) setUseOnlineCatalogs(isOnline);
      });
return () => {
  mounted = false;
  unsubscribeNetInfo();
};
}, [])
);

  // OPTIMIZACIÓN: Detectar ubicación automáticamente al abrir por primera vez (solo si es nuevo registro)
  useEffect(() => {
    if (!isEditMode && step === 0 && !form.lat) {
      getCurrentLocation();
    }
  }, []);

  const handleRegister = async () => {
    setConfirmRegister(false);
    setIsSubmitting(true);
    let didSave = false;
    try {
      const locationValidation = await validateCurrentFormLocation();
      if (locationValidation.ok === false) {
        setErrorAlert((locationValidation as any).message);
        return;
      }

      if (isEditMode && localTreeId) {
        // Local edit mode: update existing record
        const isOnline = await hasInternetConnection();
        await updateLocalTree(localTreeId, form);
        didSave = true;
        if (isOnline) {
          try {
            await submitFullRegistration(form);
            showAlert({
              variant: 'success',
              title: 'Éxito',
              message: 'Los cambios se guardaron y sincronizaron con el servidor.',
              onClose: () => navigation.navigate('MyRecords'),
            });
          } catch {
            showAlert({
              variant: 'success',
              title: 'Cambios Guardados',
              message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.',
              onClose: () => navigation.navigate('MyRecords'),
            });
          }
        } else {
          showAlert({
            variant: 'success',
            title: 'Cambios Guardados',
            message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.',
            onClose: () => navigation.navigate('MyRecords'),
          });
        }
        return;
      }

      const isOnline = await hasInternetConnection();
      if (isOnline) {
        try {
          const result = await submitFullRegistration(form);
          didSave = true;
          try {
            await saveSyncedLocalTree(form);
            showAlert({
              variant: 'success',
              title: 'Éxito',
              message: `${result} También se guardó en auditoría local como sincronizado.`,
              onClose: () => navigation.navigate('MyRecords'),
            });
          } catch {
            showAlert({
              variant: 'success',
              title: 'Éxito',
              message: `${result} El registro remoto fue exitoso, pero no se pudo guardar la auditoría local.`,
              onClose: () => navigation.navigate('MyRecords'),
            });
          }
        } catch (apiError: any) {
          // Server failed, save locally
          await saveLocalTree(form);
          didSave = true;
          showAlert({
            variant: 'success',
            title: 'Guardado Localmente',
            message: `Error del servidor: ${apiError.message}. El árbol se sincronizará cuando haya conexión.`,
            onClose: () => navigation.navigate('MyRecords'),
          });
        }
      } else {
        // No connection, save locally
        await saveLocalTree(form);
        didSave = true;
        showAlert({
          variant: 'success',
          title: 'Guardado Localmente',
          message: 'Sin conexión a internet. El árbol se sincronizará cuando haya conexión.',
          onClose: () => navigation.navigate('MyRecords'),
        });
      }
    } catch (error: any) {
      console.error('Error en registro de árbol:', error);
      showAlert({
        variant: 'error',
        title: 'Error de registro',
        message: `No se pudo guardar el árbol: ${error.message}`,
      });
    } finally {
      if (didSave) {
        const tenantId = await StorageService.getSelectedTenantId();
        invalidateDashboardCache(tenantId);
      }
      setIsSubmitting(false);
    }
  };

  const confirmMapLocation = async (center?: [number, number]): Promise<void> => {
    if (center) {
      const validation = await validateLocationAgainstActiveBoundary(
        center,
        'La ubicación seleccionada está fuera de los límites permitidos para el registro institucional.',
      );
      if (validation.ok === false) {
        showAlert({
          variant: 'warning',
          title: 'Fuera de límite',
          message: (validation as any).message,
        });
        return;
      }
      setF('lat', String(center[1]).substring(0, 24));
      setF('lng', String(center[0]).substring(0, 24));
      setSelectedLocation(center);
    }
    InteractionManager.runAfterInteractions(() => {
      setMapVisible(false);
    });
  };

  const handleCloseMapModal = useCallback(() => {
    InteractionManager.runAfterInteractions(() => {
      setMapVisible(false);
    });
  }, []);

  useEffect(() => {
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);

    const nextLocation: [number, number] = [lng, lat];
    if (isValidLngLat(nextLocation)) {
      setSelectedLocation(nextLocation);
      return;
    }

    setSelectedLocation(null);
  }, [form.lat, form.lng]);

  useEffect(() => {
    const pending = pendingNavigationRef.current;
    if (!pending || pending.step !== step) return;

    let isCancelled = false;
    let attempts = 0;

    const tryScroll = () => {
      if (isCancelled) return;
      attempts += 1;

      const couldScroll = scrollToField(pending.step, pending.keyPath);
      if (couldScroll || attempts >= 6) {
        pendingNavigationRef.current = null;
        if (!couldScroll) {
          scrollToPosition(0);
        }
        return;
      }

      setTimeout(tryScroll, 120);
    };

    const timeoutId = setTimeout(tryScroll, 120);
    return () => {
      isCancelled = true;
      clearTimeout(timeoutId);
    };
  }, [step, scrollToField, scrollToPosition]);

  const getCurrentLocation = async () => {
    setIsLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        showAlert({
          variant: 'error',
          title: 'Permiso denegado',
          message: 'Se necesita permiso para acceder a la ubicación.',
        });
        return;
      }

      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });

      const capturedLocation: [number, number] = [coords.longitude, coords.latitude];
      const validation = await validateLocationAgainstActiveBoundary(
        capturedLocation,
        'La ubicación GPS actual no se encuentra dentro de los límites permitidos para el registro institucional.',
      );
      
      if (validation.ok === false) {
        showAlert({
          variant: 'warning',
          title: 'Fuera de límite',
          message: (validation as any).message,
        });
        return;
      }

      const limitedLat = String(coords.latitude).substring(0, 24);
      const limitedLng = String(coords.longitude).substring(0, 24);
      const altitude = coords.altitude !== null ? String(Math.round(coords.altitude)) : '';

      const nextCoords: [number, number] = [parseFloat(limitedLng), parseFloat(limitedLat)];
      
      setInventoryCameraState({
        center: nextCoords,
        zoom: 18,
        pitch: 0,
        bearing: 0,
      });

      setF('lat', limitedLat);
      setF('lng', limitedLng);
      setF('altitud', altitude);
      setSelectedLocation(nextCoords);
    } catch (error) {
      console.error('Error obteniendo ubicación GPS:', error);
      showAlert({
        variant: 'error',
        title: 'Error GPS',
        message: 'No se pudo obtener la ubicación GPS actual.',
      });
    } finally {
      setIsLocating(false);
    }
  };

  const handleTakePhoto = useCallback(async () => {
    // Verificar si el módulo nativo está disponible
    if (!ImagePicker.launchCameraAsync) {
      setCameraErrorAlert(true);
      return;
    }

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showAlert({
        variant: 'error',
        title: 'Permiso denegado',
        message: 'Se necesita permiso para acceder a la cámara.',
      });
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
      showAlert({
        variant: 'error',
        title: 'Permiso denegado',
        message: 'Se necesita permiso para acceder a la galería.',
      });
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
      const locationValidation = await validateCurrentFormLocation();
      if (!locationValidation.ok) {
        setErrorAlert(locationValidation.message);
        return;
      }

      if (isEditMode && localTreeId) {
        await updateLocalTree(localTreeId, form);
        showAlert({
          variant: 'success',
          title: 'Cambios Guardados',
          message: 'Los cambios se han guardado localmente.',
        });
      } else {
        await saveLocalTree(form);
        showAlert({
          variant: 'success',
          title: 'Borrador Guardado',
          message: 'Los datos se han guardado localmente.',
        });
      }
    } catch (error) {
      console.error('Error saving draft:', error);
      showAlert({
        variant: 'error',
        title: 'Error',
        message: 'No se pudo guardar los cambios.',
      });
    }
  }, [isEditMode, localTreeId, form]);

  const handleSubmit = async () => {
    const requiredFields: RequiredFieldConfig[] = [
      { keyPath: 'lat', label: 'Latitud', step: 0 },
      { keyPath: 'lng', label: 'Longitud', step: 0 },
      { keyPath: 'sitio', label: 'Sitio', step: 0 },
      { keyPath: 'familia', label: 'Familia', step: 1 },
      { keyPath: 'especie', label: 'Especie', step: 1 },
      { keyPath: 'nombreComun', label: 'Nombre común', step: 1 },
      { keyPath: 'colector', label: 'Colector', step: 1 },
      { keyPath: 'alturaTotal', label: 'Altura total', step: 2 },
      { keyPath: 'circunferencia', label: 'Circunferencia', step: 2 },
      { keyPath: 'diametro', label: 'Diámetro', step: 2 },
      { keyPath: 'alturaComercial', label: 'Altura comercial', step: 2 },
      { keyPath: 'copaNS', label: 'Copa N-S', step: 2 },
      { keyPath: 'copaEO', label: 'Copa E-O', step: 2 },
      { keyPath: 'follaje', label: 'Follaje', step: 2 },
      { keyPath: 'fitosanitario.copa', label: 'Estado de copa', step: 2 },
      { keyPath: 'madurez', label: 'Madurez', step: 2 },
      { keyPath: 'floracion', label: 'Floración', step: 2 },
      { keyPath: 'fructificacion', label: 'Fructificación', step: 2 },
      { keyPath: 'rectitud', label: 'Rectitud', step: 2 },
      { keyPath: 'espacioCrec', label: 'Espacio de crecimiento', step: 2 },
      {
        keyPath: 'riesgos',
        label: 'Riesgos Potenciales',
        step: 4,
        isMissing: (source: RegisterTreeForm) => {
          const riskValues = source?.riesgos;
          if (!riskValues) return true;

          const requiredRiskKeys: Array<keyof RegisterTreeForm['riesgos']> = [
            'caida',
            'construcciones',
            'circulacion',
            'redesAereas',
            'danoRaices',
          ];

          return requiredRiskKeys.some((riskKey) => {
            const riskValue = riskValues[riskKey];
            return typeof riskValue !== 'string' || riskValue.trim() === '';
          });
        },
      },
    ];

    const getValueByPath = (source: any, path: string) =>
      path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source);

    const missing = requiredFields.filter(({ keyPath, isMissing }) => {
      if (isMissing) {
        return isMissing(form);
      }

      const v = getValueByPath(form, keyPath);
      if (v === null || v === undefined) return true;
      if (typeof v === 'string') return v.toString().trim() === '';
      if (Array.isArray(v)) return v.length === 0;
      return false;
    });

    if (missing.length > 0) {
      setMissingFields(missing);
      setMissingFieldsOpen(true);
      return;
    }

    const locationValidation = await validateCurrentFormLocation();
    if (locationValidation.ok === false) {
      showAlert({
        variant: 'warning',
        title: 'Ubicación inválida',
        message: (locationValidation as any).message,
      });
      return;
    }

    setConfirmRegister(true);
  };


  // Tabs del paso 3
  const [tab, setTab] = useState(0);

  // Altura dinámica del footer:
  const { height } = useWindowDimensions();
  const footerHeight = height < 700 ? 60 : 70;
  const missingByStep = useMemo(() => {
    return stepItems
      .map((item, stepIndex) => ({
        stepIndex,
        stepLabel: item.label,
        fields: missingFields.filter(field => field.step === stepIndex),
      }))
      .filter(group => group.fields.length > 0);
  }, [missingFields, stepItems]);

  return (
    <ImageBackground source={backgroundImage} style={globalComponentStyles.container} resizeMode="cover">
      <HeaderBar
        onMenu={onToggleDrawer}
        onBack={() => navigation.goBack()}
        title={isEditMode ? 'Editar Árbol Local' : 'Registro de Árbol'}
        rightAction={
          <TouchableOpacity onPress={() => setCollabModalVisible(true)}>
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
        onSwipeNext={nextWithLocationValidation}
        onSwipePrev={prev}
        onStepPress={handleStepPress}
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
        ref={scrollRef}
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
            onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(0, fieldKey, y)}
          />
        )}
        {step === 1 && (
          <StepGeneral
            form={form}
            setPicker={setPicker}
            setF={setF}
            onTakePhoto={handleTakePhoto}
            onPickImage={handlePickImage}
            onDeletePhoto={handleDeletePhoto}
            useOnlineCatalogs={useOnlineCatalogs === true}
            onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(1, fieldKey, y)}
          />
        )}
        {step === 2 && (
          <StepAdvanceMeasurement
            form={form}
            setF={setF}
            setPicker={setPicker}
            useOnlineCatalogs={useOnlineCatalogs === true}
            onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(2, fieldKey, y)}
          />
        )}
        {step === 3 && (
          <StepPhytosanitary form={form} setF={setF} setPicker={setPicker} setForm={setForm} useOnlineCatalogs={useOnlineCatalogs === true} />
        )}
        {step === 4 && (
          <StepRisks form={form} setF={setF} setPicker={setPicker} setForm={setForm} useOnlineCatalogs={useOnlineCatalogs === true} />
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
        onNext={nextWithLocationValidation}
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
        onClose={handleCloseMapModal}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
      />

      <Modal
        transparent
        visible={missingFieldsOpen}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setMissingFieldsOpen(false)}
      >
        <View style={globalComponentStyles.overlay}>
          <View style={[globalComponentStyles.modal, styles.missingModalContainer]}>
            <Text style={styles.missingModalTitle}>
              Campos obligatorios incompletos
            </Text>
            <Text style={styles.missingModalDescription}>
              Selecciona “Ir a campo” para navegar al lugar exacto que falta completar.
            </Text>

            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={styles.missingListContent}
              showsVerticalScrollIndicator={false}
            >
              {missingByStep.map(group => (
                <View
                  key={`missing-step-${group.stepIndex}`}
                  style={styles.missingStepCard}
                >
                  <Text style={styles.missingStepTitle}>
                    {group.stepLabel}
                  </Text>

                  {group.fields.map(field => (
                    <View
                      key={`missing-field-${group.stepIndex}-${field.keyPath}`}
                      style={styles.missingFieldRow}
                    >
                      <Text style={styles.missingFieldText}>
                        • {field.label}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleGoToField(field)}
                        activeOpacity={0.8}
                        style={styles.goToFieldButton}
                      >
                        <Text style={styles.goToFieldButtonText}>
                          Ir a campo
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>

            <View style={styles.missingModalFooter}>
              <TouchableOpacity
                onPress={() => setMissingFieldsOpen(false)}
                activeOpacity={0.85}
                style={styles.closeModalButton}
              >
                <Text style={styles.closeModalButtonText}>Entendido</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Alerta de Error de cámara */}
      <ErrorAlert
        visible={cameraErrorAlert}
        title="Error"
        message="El módulo de cámara no está disponible. Asegúrate de haber reconstruido tu app de desarrollo después de instalar expo-image-picker."
        onClose={() => setCameraErrorAlert(false)}
      />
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
