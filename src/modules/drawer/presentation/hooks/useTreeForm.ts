import { useState, useCallback } from 'react';
import { showAlert, showConfirm } from '@components/Alerts';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { RegisterTreeForm, PickerState } from '../screens/RegisterTree/types';
import { useNestedSetter } from '../screens/RegisterTree/useNestedSetter';
import { PhotoMarkerQueueItem, usePhotoMarkerQueue } from '../screens/RegisterTree/hooks/usePhotoMarkerQueue';
import { saveLocalTree } from '../screens/RegisterTree/data/localTreeService';
import { MAX_TREE_PHOTOS } from '../screens/RegisterTree/data/registerService';
import { registerTree, updateTree, checkForConflicts, TreeServerData, ConflictData } from '../screens/TreeList/data/TreeApiService';
import { hasInternetConnection } from '../../../../utils/networkService';

export interface UseTreeFormOptions {
  initialData?: Partial<RegisterTreeForm>;
  isEditMode?: boolean;
  treeId?: string;
  originalVersion?: number;
  // Solo true cuando el formulario cargó el set actual de fotos del servidor.
  // Habilita la reconciliación de fotos en updateTree (evita borrados por carga fallida).
  reconcilePhotos?: boolean;
  onSuccess?: () => void;
  onSaveDraftSuccess?: () => void;
}

export interface UseTreeFormReturn {
  form: RegisterTreeForm;
  setForm: React.Dispatch<React.SetStateAction<RegisterTreeForm>>;
  setF: (field: string, value: any) => void;
  step: number;
  setStep: React.Dispatch<React.SetStateAction<number>>;
  totalSteps: number;
  picker: PickerState;
  setPicker: React.Dispatch<React.SetStateAction<PickerState>>;
  mapVisible: boolean;
  setMapVisible: React.Dispatch<React.SetStateAction<boolean>>;
  selectedLocation: [number, number] | null;
  setSelectedLocation: React.Dispatch<React.SetStateAction<[number, number] | null>>;
  cameraErrorAlert: boolean;
  setCameraErrorAlert: React.Dispatch<React.SetStateAction<boolean>>;
  isSubmitting: boolean;
  conflictData: ConflictData | null;
  setConflictData: React.Dispatch<React.SetStateAction<ConflictData | null>>;
  showConflictModal: boolean;
  setShowConflictModal: React.Dispatch<React.SetStateAction<boolean>>;
  next: () => void;
  prev: () => void;
  confirmMapLocation: (center?: [number, number]) => void;
  getCurrentLocation: () => Promise<void>;
  handleTakePhoto: () => Promise<void>;
  handlePickImage: () => Promise<void>;
  handleDeletePhoto: (uri: string) => void;
  photoMarkerItem: PhotoMarkerQueueItem | null;
  handleMarkPhoto: (uri: string) => void;
  handleSaveMarkedPhoto: (uri: string) => void;
  handleSaveOriginalPhoto: () => void;
  handleCancelPhotoMarker: () => void;
  handleSaveDraft: () => Promise<void>;
  handleSubmit: () => Promise<void>;
  handleResolveConflict: (useLocal: boolean) => void;
  validateRequiredFields: () => { ok: boolean; missing: string[] };
}

const defaultForm: RegisterTreeForm = {
  familia: '', especie: '', nombreComun: '', sitio: '',
  estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: '', comentario: '',
  photoUris: [],
  referencia_ubicacion: '', prioridadAtencion: '',
  ejeVerde: '', ejeVerdeId: undefined, emplazamiento: '', emplazamientoId: undefined,
  nivelRiesgoGeneral: '',
  codigoTemporal: '', codigoFinal: '', googleCode: '', googleCodeSuffix: '', codeMode: 'PLUS_CODE',
  familiaId: undefined, especieId: undefined, nombreComunId: undefined,
  altitud: '', lat: '', lng: '', circunferencia: '', diametro: '', alturaTotal: '',
  alturaComercial: '', copaNS: '', copaEO: '', bifurcaciones: '1', inclArbol: '', compInclArbol: '',
  follaje: '', madurez: '', floracion: '', fructificacion: '',
  rectitud: '', espacioCrec: '',
  fitosanitario: { raiz: '', fuste: '', corteza: '', ramas: '', hojas: '', cima: '', copa: '' },
  tipoEnfermedad: '', enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
  riesgos: { caida: '', construcciones: '', circulacion: '', redesAereas: '', danoRaices: '', otros: '' },
  acciones: '',
};

export function useTreeForm(options: UseTreeFormOptions = {}): UseTreeFormReturn {
  const { initialData, isEditMode = false, treeId, originalVersion, reconcilePhotos = false, onSuccess, onSaveDraftSuccess } = options;
  const totalSteps = 6;

  // Merge initial data with defaults
  const mergedInitialData: RegisterTreeForm = {
    ...defaultForm,
    ...initialData,
    fitosanitario: { ...defaultForm.fitosanitario, ...initialData?.fitosanitario },
    riesgos: { ...defaultForm.riesgos, ...initialData?.riesgos },
  };

  const [form, setForm] = useState<RegisterTreeForm>(mergedInitialData);
  const [step, setStep] = useState(0);
  const setF = useNestedSetter(setForm);
  const {
    activePhotoMarker,
    enqueuePhotoMarkers,
    enqueuePhotoReplacement,
    handleSaveMarkedPhoto,
    handleSaveOriginalPhoto,
    handleCancelPhotoMarker,
  } = usePhotoMarkerQueue({ setForm, maxPhotos: MAX_TREE_PHOTOS });

  // Modal states
  const [picker, setPicker] = useState<PickerState>({ open: false });
  const [mapVisible, setMapVisible] = useState(false);
  const [cameraErrorAlert, setCameraErrorAlert] = useState(false);

  // Location state
  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(() => {
    if (initialData?.lat && initialData?.lng) {
      const lat = parseFloat(initialData.lat);
      const lng = parseFloat(initialData.lng);
      if (!isNaN(lat) && !isNaN(lng)) {
        return [lng, lat];
      }
    }
    return null;
  });

  // Submission states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conflictData, setConflictData] = useState<ConflictData | null>(null);
  const [showConflictModal, setShowConflictModal] = useState(false);

  // Navigation
  const next = useCallback(() => setStep(s => Math.min(s + 1, totalSteps - 1)), []);
  const prev = useCallback(() => setStep(s => Math.max(s - 1, 0)), []);

  // Map location
  const confirmMapLocation = useCallback((center?: [number, number]): void => {
    if (center) {
      setF('lat', String(center[1]).substring(0, 24));
      setF('lng', String(center[0]).substring(0, 24));
      setSelectedLocation(center);
    }
    setMapVisible(false);
  }, [setF]);

  const getCurrentLocation = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      showAlert({ title: 'Permiso Denegado', message: 'Se necesita permiso de ubicación', variant: 'error' });
      return;
    }
    const { coords } = await Location.getCurrentPositionAsync({});
    const limitedLat = String(coords.latitude).substring(0, 24);
    const limitedLng = String(coords.longitude).substring(0, 24);
    setF('lat', limitedLat);
    setF('lng', limitedLng);
    setSelectedLocation([parseFloat(limitedLng), parseFloat(limitedLat)]);
  }, [setF]);

  // Photo handling
  const handleTakePhoto = useCallback(async () => {
    if ((form.photoUris || []).length >= MAX_TREE_PHOTOS) {
      showAlert({ title: 'Límite de fotos', message: `Puedes agregar máximo ${MAX_TREE_PHOTOS} fotos por árbol.`, variant: 'warning' });
      return;
    }
    if (!ImagePicker.launchCameraAsync) {
      setCameraErrorAlert(true);
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showAlert({ title: 'Permiso Denegado', message: 'Se necesita permiso para acceder a la cámara.', variant: 'error' });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      enqueuePhotoMarkers([result.assets[0].uri]);
    }
  }, [enqueuePhotoMarkers, form.photoUris]);

  const handlePickImage = useCallback(async () => {
    const currentCount = (form.photoUris || []).length;
    const availableSlots = MAX_TREE_PHOTOS - currentCount;
    if (availableSlots <= 0) {
      showAlert({ title: 'Límite de fotos', message: `Puedes agregar máximo ${MAX_TREE_PHOTOS} fotos por árbol.`, variant: 'warning' });
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert({ title: 'Permiso Denegado', message: 'Se necesita permiso para acceder a la galería.', variant: 'error' });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
      allowsMultipleSelection: true,
      selectionLimit: availableSlots,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      const newUris = result.assets.map(asset => asset.uri).slice(0, availableSlots);
      enqueuePhotoMarkers(newUris);
    }
  }, [enqueuePhotoMarkers, form.photoUris]);

  const handleDeletePhoto = useCallback((uri: string) => {
    setForm(prev => ({ ...prev, photoUris: (prev.photoUris || []).filter(item => item !== uri) }));
  }, []);

  // Save draft locally
  const handleSaveDraft = useCallback(async () => {
    try {
      await saveLocalTree(form);
      showAlert({ title: 'Borrador Guardado', message: 'Los datos se han guardado localmente.', variant: 'success', onClose: onSaveDraftSuccess });
    } catch (error) {
      console.error('Error saving draft:', error);
      showAlert({ title: 'Error', message: 'No se pudo guardar el borrador.', variant: 'error' });
    }
  }, [form, onSaveDraftSuccess]);

  // Validation function for required fields (used by screens and final guard)
  const validateRequiredFields = useCallback(() => {
    const isIntegerInRange = (value: unknown, min: number, max: number) => {
      const text = String(value ?? '').trim();
      if (!/^\d+$/.test(text)) return false;
      const numericValue = Number(text);
      return numericValue >= min && numericValue <= max;
    };
    const isNonNegativeDecimal = (value: unknown) => {
      const text = String(value ?? '').trim();
      return /^\d+(\.\d+)?$/.test(text) && Number(text) >= 0;
    };
    const getValueByPath = (source: any, path: string) =>
      path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source);

    const requiredFields: Array<{
      keyPath: string;
      isMissing?: (source: RegisterTreeForm) => boolean;
    }> = [
      { keyPath: 'familia' },
      { keyPath: 'especie' },
      { keyPath: 'nombreComun' },
      { keyPath: 'colector' },
      { keyPath: 'lat' },
      { keyPath: 'lng' },
      { keyPath: 'sitio' },
      { keyPath: 'referencia_ubicacion' },
      { keyPath: 'ejeVerde' },
      { keyPath: 'emplazamiento' },
      { keyPath: 'alturaTotal' },
      { keyPath: 'alturaComercial' },
      { keyPath: 'circunferencia' },
      { keyPath: 'diametro' },
      {
        keyPath: 'bifurcaciones',
        isMissing: (source: RegisterTreeForm) => !isIntegerInRange(source.bifurcaciones, 1, 10),
      },
      {
        keyPath: 'inclArbol',
        isMissing: (source: RegisterTreeForm) => !isNonNegativeDecimal(source.inclArbol),
      },
      {
        keyPath: 'compInclArbol',
        isMissing: (source: RegisterTreeForm) => !isNonNegativeDecimal(source.compInclArbol),
      },
      { keyPath: 'copaNS' },
      { keyPath: 'copaEO' },
      { keyPath: 'follaje' },
      { keyPath: 'fitosanitario.copa' },
      { keyPath: 'madurez' },
      { keyPath: 'floracion' },
      { keyPath: 'fructificacion' },
      { keyPath: 'rectitud' },
      { keyPath: 'espacioCrec' },
      { keyPath: 'fitosanitario.raiz' },
      { keyPath: 'fitosanitario.fuste' },
      { keyPath: 'fitosanitario.corteza' },
      { keyPath: 'fitosanitario.ramas' },
      { keyPath: 'fitosanitario.hojas' },
      { keyPath: 'fitosanitario.cima' },
      { keyPath: 'riesgos.danoRaices' },
      { keyPath: 'riesgos.construcciones' },
      { keyPath: 'riesgos.circulacion' },
      { keyPath: 'riesgos.redesAereas' },
      { keyPath: 'riesgos.caida' },
      { keyPath: 'nivelRiesgoGeneral' },
      { keyPath: 'prioridadAtencion' },
    ];

    const missing = requiredFields.filter(({ keyPath, isMissing }) => {
      if (isMissing) return isMissing(form);

      const v = getValueByPath(form, keyPath);
      if (v === null || v === undefined) return true;
      if (typeof v === 'string') return v.toString().trim() === '';
      if (Array.isArray(v)) return v.length === 0;
      return false;
    }).map(({ keyPath }) => keyPath);

    return { ok: missing.length === 0, missing };
  }, [form]);

  // Submit form (register or update)
  const handleSubmit = useCallback(async () => {
    // Final guard: validate required fields
    const validation = validateRequiredFields();
    if (!validation.ok) {
      showAlert({
        title: 'Datos incompletos',
        message: 'Faltan campos obligatorios marcados con *. Por favor complételos antes de continuar.',
        variant: 'warning',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const isOnline = await hasInternetConnection();

      if (isEditMode && treeId) {
        // Edit mode - check for conflicts first
        if (isOnline && originalVersion !== undefined) {
          const conflicts = await checkForConflicts(treeId, form, originalVersion);
          if (conflicts?.hasConflict) {
            setConflictData(conflicts);
            setShowConflictModal(true);
            setIsSubmitting(false);
            return;
          }
        }

        // Try to update on server
        if (isOnline) {
          const result = await updateTree(treeId, form, originalVersion, reconcilePhotos);

          if (result.success) {
            showAlert({ title: 'Éxito', message: 'Árbol actualizado correctamente.', variant: 'success', onClose: onSuccess });
          } else if (result.error === 'CONFLICT') {
            // Handle conflict from server
            setConflictData({
              hasConflict: true,
              localData: form,
              serverData: result.data as TreeServerData,
              differences: [],
            });
            setShowConflictModal(true);
          } else {
            // Save locally for later sync
            await saveLocalTree(form);
            showAlert({
              title: 'Guardado Localmente',
              message: `${result.message} Los cambios se sincronizarán cuando haya conexión.`,
              variant: 'success',
              onClose: onSuccess,
            });
          }
        } else {
          // No connection - save locally
          await saveLocalTree(form);
          showAlert({
            title: 'Guardado Localmente',
            message: 'Sin conexión. Los cambios se sincronizarán cuando haya conexión.',
            variant: 'success',
            onClose: onSuccess,
          });
        }
      } else {
        // Register mode
        if (isOnline) {
          const result = await registerTree(form);
          
          if (result.success) {
            showAlert({ title: 'Éxito', message: 'Árbol registrado correctamente.', variant: 'success', onClose: onSuccess });
          } else {
            // Save locally
            await saveLocalTree(form);
            showAlert({
              title: 'Guardado Localmente',
              message: `${result.message} El árbol se sincronizará cuando haya conexión.`,
              variant: 'success',
              onClose: onSuccess,
            });
          }
        } else {
          // No connection - save locally
          await saveLocalTree(form);
          showAlert({
            title: 'Guardado Localmente',
            message: 'Sin conexión. El árbol se sincronizará cuando haya conexión.',
            variant: 'success',
            onClose: onSuccess,
          });
        }
      }
    } catch (error) {
      console.error('Submit error:', error);
      showAlert({ title: 'Error', message: 'No se pudo procesar la solicitud. Por favor intenta de nuevo.', variant: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  }, [form, isEditMode, treeId, originalVersion, reconcilePhotos, onSuccess]);

  // Handle conflict resolution
  const handleResolveConflict = useCallback((useLocal: boolean) => {
    setShowConflictModal(false);
    
    if (useLocal) {
      // Force update with local data, ignoring server version
      void showConfirm({
        title: 'Confirmar',
        message: '¿Estás seguro de que deseas sobrescribir los datos del servidor con tus cambios locales?',
        cancelText: 'Cancelar',
        confirmText: 'Sí, sobrescribir',
        variant: 'warning',
        onConfirm: async () => {
          setIsSubmitting(true);
          try {
            if (treeId) {
              const result = await updateTree(treeId, form, undefined, reconcilePhotos);
              if (result.success) {
                showAlert({ title: 'Éxito', message: 'Árbol actualizado correctamente.', variant: 'success', onClose: onSuccess });
              } else {
                showAlert({ title: 'Error', message: result.message || 'No se pudo actualizar.', variant: 'error' });
              }
            }
          } finally {
            setIsSubmitting(false);
            setConflictData(null);
          }
        },
      });
    } else {
      // Use server data
      if (conflictData?.serverData) {
        const { transformServerToForm } = require('../screens/TreeList/data/TreeApiService');
        const serverForm = transformServerToForm(conflictData.serverData);
        // Preservar las fotos reales ya cargadas (/tree-photos): transformServerToForm
        // las trae del campo legacy (vacío) y pisarlas borraría las fotos al re-guardar.
        setForm(prev => ({ ...serverForm, photoUris: prev.photoUris }));
        showAlert({ title: 'Datos Actualizados', message: 'Se han cargado los datos más recientes del servidor.', variant: 'success' });
      }
      setConflictData(null);
    }
  }, [form, treeId, conflictData, reconcilePhotos, onSuccess]);

  return {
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
    setConflictData,
    showConflictModal,
    setShowConflictModal,
    next,
    prev,
    confirmMapLocation,
    getCurrentLocation,
    handleTakePhoto,
    handlePickImage,
    handleDeletePhoto,
    photoMarkerItem: activePhotoMarker,
    handleMarkPhoto: enqueuePhotoReplacement,
    handleSaveMarkedPhoto,
    handleSaveOriginalPhoto,
    handleCancelPhotoMarker,
    handleSaveDraft,
    handleSubmit,
    handleResolveConflict,
    validateRequiredFields,
  };
}
