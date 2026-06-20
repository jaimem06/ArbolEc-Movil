import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ImageBackground, Modal, ScrollView, InteractionManager } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SuccessAlert, ErrorAlert, WarningAlert, ConfirmationAlert } from '@components/Alerts';
import HeaderBar from './components/HeaderBar';
import Stepper from './components/Stepper';
import SelectModal from './components/SelectModal';
import MapModal from './components/MapModal';
import FooterActions from './components/FooterActions';
import PhotoMarkerEditorModal from '@components/photoEditing/PhotoMarkerEditorModal';
import CropEditorModal from '@components/photoEditing/CropEditorModal';
import PhotoActionsSheet from '@components/photoEditing/PhotoActionsSheet';
import PhotoViewerModal from '@components/photoEditing/PhotoViewerModal';
import Loader from '@components/Loader/Loader';
import StepGeneral, { TaxonomySearchMode } from './steps/StepGeneral';
import { RegisterCatalogsProvider, useRegisterCatalogs } from './context/RegisterCatalogsContext';
import RegisterCatalogsGate from './components/RegisterCatalogsGate';
import { usePhotoMarkerQueue } from './hooks/usePhotoMarkerQueue';
import { useAutoAltitude } from './hooks/useAutoAltitude';
import {
  pickPhotosFromGallery,
  capturePhotoFromCamera,
  consumePendingCameraPhoto,
  hasRecentPendingCameraCapture,
} from '@services/treePhotoPicker';
import StepLocation from './steps/1_StepLocation/StepLocation';
import StepAdvanceMeasurement from './steps/StepAdvanceMeasurement';
import StepPhytosanitary from './steps/StepPhytosanitary';
import StepRisks from './steps/StepRisks';
import StepReview from './steps/StepReview';
import { spacing, globalComponentStyles, colors } from '@styles/theme';
import { RegisterTreeForm, PickerState } from './types';
import { REGISTRATION_STATUS, labelToEnum, hasRevisionObservations } from './utils/registrationStatus';
import { useNestedSetter } from './useNestedSetter';
import { findLiveTreeAtCoordinate } from './data/duplicateCoordinateService';

import * as Location from 'expo-location';
import {
  generateClientRequestId,
  getLocalTreeUuid,
  isMissingActiveTenantError,
  isServerBackedSyncStatus,
  markCorrectionSubmitted,
  saveLocalTree,
  savePhotoUploadPendingTree,
  saveSyncedLocalTree,
  syncLocalTree,
  updateLocalTree
} from './data/localTreeService';
import { isPendingPhotoUploadError, MAX_TREE_PHOTOS, MIN_TREE_PHOTOS, submitFullRegistration } from './data/registerService';
import { markLocalSiteVerifiedByName } from './data/localSelectService';
import { hasInternetConnection } from '../../../../../utils/networkService';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import { createRegisterTreeScreenStyles } from './RegisterTreeScreen.styles';
import { getCurrentTenantMapConfig, syncTenantBoundaryFromApi } from '@utils/tenantMapConfig';
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils';
import { invalidateDashboardCache } from '@utils/mapService';
import { StorageService } from '@utils/storage';
import { isAdmin } from '@modules/auth/data/authService';
import { resolveLocalTreeCode, type ResolvedTreeCode } from '@utils/treeCodeResolver';
import { validateCodeOnline } from '@utils/treeCodeValidator';
import { getAuthHeaders, isApiError } from '@utils/apiUtils';

const backgroundImage = require('@assets/backgrounds/screen_register.png');

const createDefaultForm = (): RegisterTreeForm => ({
  familia: '', especie: '', nombreComun: '', sitio: '',
  sitioEstadoValidacion: undefined,
  estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: '', comentario: '',
  photoUris: [],
  referencia_ubicacion: '', prioridadAtencion: '',
  ejeVerde: '', ejeVerdeId: undefined, emplazamiento: '', emplazamientoId: undefined,
  nivelRiesgoGeneral: '',
  codigoTemporal: '', codigoFinal: '', googleCode: '', googleCodeSuffix: '', codeMode: 'PLUS_CODE',
  familiaId: undefined, especieId: undefined, nombreComunId: undefined,
  altitud: '', lat: '', lng: '', circunferencia: '', diametro: '', alturaTotal: '',
  alturaComercial: '', copaNS: '', copaEO: '', bifurcaciones: '', inclArbol: '', compInclArbol: '',
  follaje: '', madurez: '', floracion: '', fructificacion: '',
  rectitud: '', espacioCrec: '',
  fitosanitario: { raiz: '', fuste: '', corteza: '', ramas: '', hojas: '', cima: '', copa: '' },
  tipoEnfermedad: '', enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
  riesgos: { caida: '', construcciones: '', circulacion: '', redesAereas: '', danoRaices: '', otros: '' },
  acciones: '',
});

const hydrateForm = (initialData?: Partial<RegisterTreeForm> | null): RegisterTreeForm => {
  const defaultForm = createDefaultForm();
  if (!initialData) return defaultForm;

  return {
    ...defaultForm,
    ...initialData,
    fitosanitario: {
      ...defaultForm.fitosanitario,
      ...(initialData.fitosanitario ?? {}),
    },
    riesgos: {
      ...defaultForm.riesgos,
      ...(initialData.riesgos ?? {}),
    },
  };
};

const selectedLocationFromForm = (source: RegisterTreeForm): [number, number] | null => {
  const lat = Number(source.lat);
  const lng = Number(source.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [lng, lat];
};

type RequiredFieldConfig = {
  keyPath: string;
  label: string;
  step: number;
  isMissing?: (source: RegisterTreeForm) => boolean;
};

type ConfirmedOnlineTreeCode = ResolvedTreeCode & {
  lat: string;
  lng: string;
};

const normalizeCoordinateText = (value: string | number | null | undefined): string =>
  String(value ?? '').trim();

const stripConfirmedCodeCoordinates = (code: ConfirmedOnlineTreeCode): ResolvedTreeCode => {
  const { lat: _lat, lng: _lng, ...resolvedCode } = code;
  return resolvedCode;
};

const getActiveTenantId = async (): Promise<number | null> => {
  const { tenantId } = await StorageService.getSelectedTenantContext();
  return tenantId;
};

function RegisterTreeScreenInner({ navigation, onToggleDrawer, route }: any) {
  const localTreeId: number | undefined = route?.params?.localTreeId;
  const initialData = route?.params?.initialData;
  const preserveCode: boolean = route?.params?.preserveCode ?? false;
  const editSyncStatus: string | undefined = route?.params?.editSyncStatus;
  const [activeDraftId, setActiveDraftId] = useState<number | undefined>(localTreeId);
  const isEditMode = !!activeDraftId;
  // Edición de un árbol que ya existe en el servidor: no aplica "Guardar borrador"
  // (se edita el remoto y se confirma con "Registrar"). preserveCode es un belt
  // defensivo por si una ruta futura adopta un remoto sin propagar editSyncStatus.
  const isServerBackedEdit =
    isEditMode && (isServerBackedSyncStatus(editSyncStatus) || preserveCode);

  // Catálogos precargados local-first (fuente única para steps, lookups del modal y gate).
  const {
    status: catalogStatus,
    errorDetail: catalogErrorDetail,
    refreshCatalogs,
    lookupFamilyBySpecie,
    lookupSpecieByCommonName,
  } = useRegisterCatalogs();
  const { isTablet } = useScreenDimensions();
  const styles = useMemo(() => createRegisterTreeScreenStyles(isTablet), [isTablet]);
  const [step, setStep] = useState(0);
  // Modo del toggle de taxonomía (Step 1). Vive aquí —no en StepGeneral— porque el gate de
  // catálogos desmonta el step al refrescar (p. ej. tras crear familia/especie); así se conserva.
  const [searchMode, setSearchMode] = useState<TaxonomySearchMode>('especie');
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
  const submitLockRef = useRef(false);
  const startedAtRef = useRef<number>(Date.now());
  const [missingFields, setMissingFields] = useState<RequiredFieldConfig[]>([]);
  const [missingFieldsOpen, setMissingFieldsOpen] = useState(false);

  const [form, setForm] = useState<RegisterTreeForm>(
    () => (localTreeId && initialData ? hydrateForm(initialData) : createDefaultForm())
  );
  const [codeResolveSession, setCodeResolveSession] = useState(0);
  // Rol del usuario: el toggle "Corregido" y su gating de confirmación solo aplican al personal de
  // campo (no-admin). El admin gobierna el estado vía RegistrationStatusField.
  const [isUserAdmin, setIsUserAdmin] = useState(false);

  useEffect(() => {
    StorageService.getToken()
      .then(token => setIsUserAdmin(token ? isAdmin(token) : false))
      .catch(() => setIsUserAdmin(false));
  }, []);


  useEffect(() => {
    // Para registros synced en modo edición: el código ya fue asignado por el backend, no recalcular
    if (preserveCode) return;

    const lat = form.lat;
    const lng = form.lng;
    const latSnapshot = normalizeCoordinateText(lat);
    const lngSnapshot = normalizeCoordinateText(lng);

    if (!lat || !lng) {
      setIsResolvingCode(false);
      setCodeConfirmedOnline(false);
      setCodeConflictWarning(null);
      setConfirmedOnlineCode(null);
      return;
    }

    const requestId = ++codeResolveRequestRef.current;
    let isMounted = true;
    setIsResolvingCode(true);

    (async () => {
      try {
        const excludeId = activeDraftId ?? undefined;
        const tenantId = await getActiveTenantId();
        const localCode = await resolveLocalTreeCode(lat, lng, {
          tenantId,
          excludeDraftId: excludeId,
        });

        if (!isMounted || requestId !== codeResolveRequestRef.current) return;

        let serverCode = null;
        if (localCode) {
          const isOnline = await hasInternetConnection();
          if (isOnline) {
            try {
              const headers = await getAuthHeaders();
              serverCode = await validateCodeOnline(
                lat, lng,
                localCode.googleCodeSuffix,
                localCode.pendingLocalOccupiedSuffixes,
                headers,
              );
            } catch { /* falla silenciosa — usar código local */ }
          }
        }

        if (!isMounted || requestId !== codeResolveRequestRef.current) return;

        const mergedCode = serverCode
          ? { ...serverCode, allLocalOccupiedSuffixes: localCode!.allLocalOccupiedSuffixes }
          : localCode;

        setCodeConfirmedOnline(serverCode !== null);
        setCodeConflictWarning(serverCode?.codeConflictWarning ?? null);

        if (mergedCode) {
          setConfirmedOnlineCode(serverCode
            ? { ...mergedCode, lat: latSnapshot, lng: lngSnapshot }
            : null);
          setForm(prev => ({
            ...prev,
            googleCode: mergedCode.googleCode,
            googleCodeSuffix: mergedCode.googleCodeSuffix ?? undefined,
            codigoFinal: mergedCode.codigoFinal,
            codigoTemporal: mergedCode.googleCode,
          }));
        } else {
          setConfirmedOnlineCode(null);
        }
      } catch (err) {
        console.warn('[RegisterTree] Error resolviendo código del árbol:', err);
      } finally {
        if (isMounted && requestId === codeResolveRequestRef.current) {
          setIsResolvingCode(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.lat, form.lng, activeDraftId, codeResolveSession]);

  const setF = useNestedSetter(setForm);

  const {
    status: altitudeStatus,
    scheduleAltitudeFetch,
    onAltitudeManualChange,
  } = useAutoAltitude({
    lat: form.lat,
    lng: form.lng,
    setAltitude: useCallback((value: string) => setF('altitud', value), [setF]),
  });

  const prev = () => setStep(s => Math.max(s - 1, 0));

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

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResolvingCode, setIsResolvingCode] = useState(false);
  const [codeConfirmedOnline, setCodeConfirmedOnline] = useState(false);
  const [codeConflictWarning, setCodeConflictWarning] = useState<string | null>(null);
  const [confirmedOnlineCode, setConfirmedOnlineCode] = useState<ConfirmedOnlineTreeCode | null>(null);
  const codeResolveRequestRef = useRef(0);

  // Picker modal
  const [picker, setPicker] = useState<PickerState>({ open: false });

  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(
    () => (localTreeId && initialData ? selectedLocationFromForm(hydrateForm(initialData)) : null)
  );
  // Estados para alertas personalizadas
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [warningAlert, setWarningAlert] = useState<{ title: string; message: string } | null>(null);
  const [successAlert, setSuccessAlert] = useState<{ title: string; message: string; navigateTo?: 'MyRecords'; navigateParams?: { initialTab?: 'synced' | 'pending' | 'draft' } } | null>(null);
  const [confirmRegister, setConfirmRegister] = useState(false);
  // Diálogo de "punto ya ocupado por un árbol vivo": ofrece editar el existente o ajustar la ubicación.
  const [duplicateDialog, setDuplicateDialog] = useState<{ code: string | null } | null>(null);

  const [mapVisible, setMapVisible] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  // Procesamiento (resize/recompresión) de fotos recién elegidas: bloquea re-entrada y muestra feedback.
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const isProcessingPhotosRef = useRef(false);
  const beginPhotoProcessing = useCallback(() => {
    if (isProcessingPhotosRef.current) return false;
    isProcessingPhotosRef.current = true;
    setIsProcessingPhotos(true);
    return true;
  }, []);
  const endPhotoProcessing = useCallback(() => {
    isProcessingPhotosRef.current = false;
    setIsProcessingPhotos(false);
  }, []);
  const {
    activePhotoMarker,
    addPhotos,
    enqueuePhotoEdit,
    handleSaveEditedPhoto,
    handleCancelPhotoMarker,
  } = usePhotoMarkerQueue({ setForm, maxPhotos: MAX_TREE_PHOTOS });

  // Menú de 3 puntos y visor de fotos (montados a nivel de screen, no en StepGeneral).
  const [photoMenuIndex, setPhotoMenuIndex] = useState<number | null>(null);
  const [photoViewerIndex, setPhotoViewerIndex] = useState<number | null>(null);

  const handlePhotoMarkerError = useCallback((message: string) => {
    setErrorAlert(message);
  }, []);

  const handlePhotoMenuAction = useCallback((mode: 'crop' | 'pin' | 'delete' | 'principal') => {
    setPhotoMenuIndex(prev => {
      if (prev === null) return null;
      const uris = form.photoUris || [];
      const uri = uris[prev];
      if (!uri) return null; // el array cambió mientras el menú estaba abierto
      if (mode === 'delete') {
        setForm(f => {
          const nextUris = (f.photoUris || []).filter((_, i) => i !== prev);
          // Ajustar la principal: si se borró una anterior, decrementa; si era la principal, reset a 0.
          const current = f.principalPhotoIndex ?? 0;
          let nextPrincipal = current;
          if (prev < current) nextPrincipal = current - 1;
          else if (prev === current) nextPrincipal = 0;
          nextPrincipal = nextUris.length === 0 ? 0 : Math.min(Math.max(nextPrincipal, 0), nextUris.length - 1);
          return { ...f, photoUris: nextUris, principalPhotoIndex: nextPrincipal };
        });
      } else if (mode === 'principal') {
        setForm(f => ({ ...f, principalPhotoIndex: prev }));
      } else {
        enqueuePhotoEdit(uri, prev, mode);
      }
      return null;
    });
  }, [enqueuePhotoEdit, form.photoUris, setForm]);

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
      if (!locationValidation.ok) {
        setErrorAlert(locationValidation.message);
        return;
      }
    }

    setStep(s => Math.min(s + 1, total - 1));
  }, [step, total, validateCurrentFormLocation]);

  const handleStepPress = useCallback(async (targetStep: number) => {
    if (step === 0 && targetStep > 0) {
      const locationValidation = await validateCurrentFormLocation();
      if (!locationValidation.ok) {
        setErrorAlert(locationValidation.message);
        return;
      }
    }

    setStep(targetStep);
  }, [step, validateCurrentFormLocation]);

  const resolveFreshCode = async (localId?: number): Promise<ResolvedTreeCode> => {
    // Para registros synced: el código final ya fue asignado por el backend, preservarlo
    if (preserveCode && form.codigoFinal && form.googleCode) {
      return {
        googleCode: form.googleCode,
        googleCodeSuffix: (form.googleCodeSuffix || null) as string | null,
        codigoFinal: form.codigoFinal,
        allLocalOccupiedSuffixes: [],
        pendingLocalOccupiedSuffixes: [],
      };
    }

    const latText = normalizeCoordinateText(form.lat);
    const lngText = normalizeCoordinateText(form.lng);
    if (
      confirmedOnlineCode &&
      confirmedOnlineCode.lat === latText &&
      confirmedOnlineCode.lng === lngText
    ) {
      return stripConfirmedCodeCoordinates(confirmedOnlineCode);
    }

    const tenantId = await getActiveTenantId();
    const resolved = await resolveLocalTreeCode(form.lat, form.lng, {
      tenantId,
      excludeDraftId: localId,
    });
    if (resolved) return resolved;
    return {
      googleCode: form.googleCode || '',
      googleCodeSuffix: (form.googleCodeSuffix || null) as string | null,
      codigoFinal: form.codigoFinal || form.codigoTemporal || form.googleCode || '',
      allLocalOccupiedSuffixes: [],
      pendingLocalOccupiedSuffixes: [],
    };
  };

  const handleRegister = async () => {
    setConfirmRegister(false);
    // Validación admin: 'En revisión' exige al menos una observación (paridad con el backend,
    // que responde 400 si no hay observaciones). Acotada a admin: el investigador no edita el estado
    // ni las observaciones (panel read-only), así que un árbol 'En revisión' sin observaciones no
    // debe dejarlo bloqueado sin salida.
    if (
      isUserAdmin &&
      labelToEnum(form.estadoRegistro) === REGISTRATION_STATUS.EN_REVISION &&
      !hasRevisionObservations(form.observacionesRevision)
    ) {
      setErrorAlert('Agrega al menos una corrección para marcar el árbol En revisión.');
      return;
    }
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    let didSave = false;

    const MAX_DURATION_SEC = 1200; // 20 minutos — por encima se descarta (sesión abandonada)
    const rawDuracion = Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000));
    const formToSubmit: RegisterTreeForm = {
      ...form,
      duracionRegistroSeg: rawDuracion <= MAX_DURATION_SEC ? rawDuracion : undefined,
    };

    try {
      const locationValidation = await validateCurrentFormLocation();
      if (!locationValidation.ok) {
        setErrorAlert(locationValidation.message);
        return;
      }

      // Guard de punto ocupado: no permitir dos árboles vivos en la coordenada exacta. Solo en
      // registro nuevo (en edición el árbol conserva su propia coordenada). Fail-open: si la consulta
      // local falla, se continúa — el backend es la autoridad final del guard.
      if (!isEditMode) {
        try {
          const currentTreeUuid = activeDraftId != null ? await getLocalTreeUuid(activeDraftId) : null;
          const occupied = await findLiveTreeAtCoordinate(formToSubmit.lat, formToSubmit.lng, {
            excludeTreeIds: [currentTreeUuid],
          });
          if (occupied) {
            setDuplicateDialog({ code: occupied.code });
            return;
          }
        } catch (guardError) {
          console.warn('[handleRegister] Pre-check de coordenada falló; se continúa:', guardError);
        }
      }

      if (isEditMode && activeDraftId) {
        // Local edit mode: resolver código fresco excluyendo el borrador actual
        const freshCode = await resolveFreshCode(activeDraftId);
        const isOnline = await hasInternetConnection();
        await updateLocalTree(activeDraftId, formToSubmit, freshCode, { preserveCode });
        didSave = true;
        // Adopción (corrección o edición desde "Árboles"): marcar como enviada al presionar
        // Registrar (online u offline) para sacarla de su origen oculto y mostrarla en "Mis
        // Registros". El guard interno hace no-op si la fila no es una adopción.
        // Excepción: una corrección de campo (no-admin, árbol en_revision) solo se "envía" si el
        // usuario marcó el toggle "Corregido". Sin marcarlo, el árbol PERMANECE en "Por Corregir"
        // (no se confirma ni se oculta), aunque los datos editados sí se sincronicen.
        // Solo es una corrección de campo pendiente si además HAY correcciones: un árbol 'En revisión'
        // sin observaciones se trata como actualización común (se revela normalmente, sin exigir el
        // checkbox de aceptación, que tampoco se muestra en ese caso).
        const isFieldCorrectionPending =
          !isUserAdmin &&
          labelToEnum(formToSubmit.estadoRegistro) === REGISTRATION_STATUS.EN_REVISION &&
          hasRevisionObservations(formToSubmit.observacionesRevision);
        if (!isFieldCorrectionPending || formToSubmit.correccionRealizada === true) {
          await markCorrectionSubmitted(activeDraftId);
        }
        if (isOnline) {
          try {
            await syncLocalTree(activeDraftId);
            await refreshCatalogs();
            setSuccessAlert({ title: 'Éxito', message: 'Los cambios se guardaron y sincronizaron con el servidor.', navigateTo: 'MyRecords' });
          } catch (syncError: any) {
            if (isPendingPhotoUploadError(syncError)) {
              setWarningAlert({
                title: 'Fotos pendientes',
                message: `El árbol se creó en el servidor, pero falta confirmar ${syncError.pendingPhotoUris.length || syncError.expectedPhotoCount - syncError.confirmedPhotoCount} foto(s). Reintenta la sincronización desde Mis Registros.`,
              });
            } else {
              setSuccessAlert({ title: 'Cambios Guardados', message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.', navigateTo: 'MyRecords', navigateParams: { initialTab: 'pending' } });
            }
          }
        } else {
          setSuccessAlert({ title: 'Cambios Guardados', message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.', navigateTo: 'MyRecords', navigateParams: { initialTab: 'pending' } });
        }
        return;
      }

      const isOnline = await hasInternetConnection();
      if (isOnline) {
        // Clave de idempotencia estable: reusar el id_a del borrador si existe; si no, generar una y
        // (al fallar) persistir el borrador con ESA clave, para que el reintento envíe la misma.
        const clientRequestId = activeDraftId != null
          ? (await getLocalTreeUuid(activeDraftId)) ?? generateClientRequestId()
          : generateClientRequestId();
        try {
          // Pipeline pre-submit: resolver localmente + confirmar con servidor
          const localFresh = await resolveFreshCode(activeDraftId ?? undefined);
          let finalFresh = localFresh;
          try {
            const headers = await getAuthHeaders();
            const serverCode = await validateCodeOnline(
              formToSubmit.lat, formToSubmit.lng,
              localFresh.googleCodeSuffix,
              localFresh.pendingLocalOccupiedSuffixes,
              headers,
            );
            if (serverCode) {
              finalFresh = { ...serverCode, allLocalOccupiedSuffixes: localFresh.allLocalOccupiedSuffixes };
              if (serverCode.codeConflictWarning) {
                setCodeConflictWarning(serverCode.codeConflictWarning);
              }
            }
          } catch { /* usar código local si preview falla */ }

          const hasPhotos = (formToSubmit.photoUris || []).length > 0;
          const result = await submitFullRegistration(formToSubmit, finalFresh, { requirePhotoUpload: hasPhotos, clientRequestId });
          didSave = true;
          await markLocalSiteVerifiedByName(formToSubmit.sitio);
          await refreshCatalogs();
          if (result.codeConflictWarning) setCodeConflictWarning(result.codeConflictWarning);
          try {
            await saveSyncedLocalTree(formToSubmit, result);
            setSuccessAlert({
              title: 'Éxito',
              message: `${result.message} También se guardó en auditoría local como sincronizado.`,
              navigateTo: 'MyRecords',
            });
          } catch {
            // El árbol ya existe en el servidor. Si el guardado de auditoría local 'synced' falló,
            // persistir un respaldo con remoteTreeId para que la card aparezca en "Pendientes" y una
            // sincronización posterior reconcilie sin recrear el árbol.
            try {
              await savePhotoUploadPendingTree(formToSubmit, result.treeId, formToSubmit.photoUris, result);
              setSuccessAlert({
                title: 'Éxito',
                message: `${result.message} Quedó pendiente de confirmar en tu dispositivo; lo verás en "Pendientes".`,
                navigateTo: 'MyRecords',
                navigateParams: { initialTab: 'pending' },
              });
            } catch {
              setSuccessAlert({
                title: 'Éxito',
                message: `${result.message} El registro remoto fue exitoso, pero no se pudo guardar la auditoría local.`,
                navigateTo: 'MyRecords',
              });
            }
          }
        } catch (apiError: any) {
          if (isPendingPhotoUploadError(apiError)) {
            await markLocalSiteVerifiedByName(formToSubmit.sitio);
            await refreshCatalogs();
            await savePhotoUploadPendingTree(formToSubmit, apiError.treeId, apiError.pendingPhotoUris, apiError);
            didSave = true;
            setWarningAlert({
              title: 'Fotos pendientes',
              message: `El árbol se creó en el servidor, pero falta confirmar ${apiError.pendingPhotoUris.length || apiError.expectedPhotoCount - apiError.confirmedPhotoCount} foto(s). Reintenta la sincronización desde Mis Registros.`,
            });
            return;
          }

          // No reintentable (4xx de validación): no guardar como pendiente para no reintentar en bucle.
          if (isApiError(apiError) && !apiError.retryable) {
            // Punto ocupado por un árbol vivo (guard autoritativo del backend): mismo diálogo de
            // alternativas que el pre-check local, en vez de un error plano.
            if (apiError.body?.error === 'duplicateLiveCoordinate') {
              setDuplicateDialog({ code: apiError.body?.existingCodigo ?? null });
              return;
            }
            // No exponer el mensaje crudo del API (p. ej. "Error de API (400) al subir fotos…"):
            // usar el userMessage amable del backend o un fallback claro para el usuario.
            setErrorAlert(apiError.body?.userMessage || 'No se pudo registrar el árbol. Revisa los datos e inténtalo de nuevo.');
            return;
          }
          // Reintentable / outcome ambiguo (timeout, 5xx): persistir con la MISMA clave (clientRequestId)
          // para que el reintento deduplique en el backend (no crear un borrador con id_a nuevo).
          const freshCode = await resolveFreshCode(activeDraftId ?? undefined);
          const newId = await saveLocalTree(formToSubmit, freshCode, { forcedTreeId: clientRequestId });
          if (!activeDraftId) setActiveDraftId(newId);
          didSave = true;
          const ambiguousMessage = isApiError(apiError) && apiError.timeout
            ? 'No pudimos confirmar el envío por conexión inestable. Lo reintentaremos automáticamente.'
            : 'No se pudo completar el envío. El árbol se sincronizará automáticamente.';
          setSuccessAlert({
            title: 'Guardado Localmente',
            message: ambiguousMessage,
            navigateTo: 'MyRecords',
            navigateParams: { initialTab: 'pending' },
          });
        }
      } else {
        // Sin conexión — guardar localmente
        const freshCode = await resolveFreshCode(activeDraftId ?? undefined);
        const newId = await saveLocalTree(formToSubmit, freshCode);
        if (!activeDraftId) setActiveDraftId(newId);
        didSave = true;
        setSuccessAlert({ title: 'Guardado Localmente', message: 'Sin conexión a internet. El árbol se sincronizará cuando haya conexión.', navigateTo: 'MyRecords', navigateParams: { initialTab: 'pending' } });
      }
    } catch (error: any) {
      if (isMissingActiveTenantError(error)) {
        setErrorAlert(error.message);
      } else {
        console.error('Error en registro de árbol:', error);
        setErrorAlert(`No se pudo guardar el árbol: ${error.message}`);
      }
    } finally {
      try {
        if (didSave) {
          const tenantId = await getActiveTenantId();
          invalidateDashboardCache(tenantId);
        }
      } finally {
        submitLockRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  const confirmMapLocation = async (center?: [number, number]): Promise<void> => {
    if (center) {
      const validation = await validateLocationAgainstActiveBoundary(
        center,
        'La ubicación seleccionada está fuera de los límites permitidos para el registro.',
      );
      if (!validation.ok) {
        setErrorAlert(validation.message);
        return;
      }
      setF('lat', String(center[1]).substring(0, 24));
      setF('lng', String(center[0]).substring(0, 24));
      setSelectedLocation(center);
      scheduleAltitudeFetch();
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
        setErrorAlert('Permiso de ubicación denegado');
        return;
      }

      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });

      const capturedLocation: [number, number] = [coords.longitude, coords.latitude];
      const validation = await validateLocationAgainstActiveBoundary(
        capturedLocation,
        'La ubicación GPS actual no se encuentra dentro de los límites permitidos para el registro.',
      );
      if (!validation.ok) {
        setErrorAlert(validation.message);
        return;
      }

      const limitedLat = String(coords.latitude).substring(0, 24);
      const limitedLng = String(coords.longitude).substring(0, 24);
      const altitude = coords.altitude !== null ? String(Math.round(coords.altitude)) : '';

      setF('lat', limitedLat);
      setF('lng', limitedLng);
      setF('altitud', altitude);
      setSelectedLocation([parseFloat(limitedLng), parseFloat(limitedLat)]);
    } catch (error) {
      console.error('Error obteniendo ubicación GPS:', error);
      setErrorAlert('No se pudo obtener la ubicación GPS actual.');
    } finally {
      setIsLocating(false);
    }
  };

  const handleTakePhoto = async () => {
    if (!beginPhotoProcessing()) return; // anti doble-tap mientras se procesa
    if ((form.photoUris || []).length >= MAX_TREE_PHOTOS) {
      setErrorAlert(`Puedes agregar máximo ${MAX_TREE_PHOTOS} fotos por árbol.`);
      endPhotoProcessing();
      return;
    }

    try {
      const result = await capturePhotoFromCamera();
      if (result.status === 'ok') {
        addPhotos(result.uris);
      } else if (result.status !== 'canceled' && result.message) {
        setErrorAlert(result.message);
      }
    } finally {
      endPhotoProcessing();
    }
  };

  const handlePickImage = async () => {
    if (!beginPhotoProcessing()) return; // anti doble-tap mientras se procesa
    const currentCount = (form.photoUris || []).length;
    const availableSlots = MAX_TREE_PHOTOS - currentCount;
    if (availableSlots <= 0) {
      setErrorAlert(`Puedes agregar máximo ${MAX_TREE_PHOTOS} fotos por árbol.`);
      endPhotoProcessing();
      return;
    }

    try {
      const result = await pickPhotosFromGallery(availableSlots);
      if (result.status === 'ok') {
        const acceptedUris = result.uris.slice(0, availableSlots);
        if (acceptedUris.length < result.uris.length) {
          setErrorAlert(`Solo se agregaron ${acceptedUris.length} foto(s). El máximo permitido es ${MAX_TREE_PHOTOS}.`);
        }
        addPhotos(acceptedUris);
      } else if (result.status !== 'canceled' && result.message) {
        setErrorAlert(result.message);
      }
    } finally {
      endPhotoProcessing();
    }
  };

  const consumePendingCameraOnFocus = useCallback(async () => {
    if (!(await hasRecentPendingCameraCapture())) return;
    if (!beginPhotoProcessing()) return;

    try {
      const result = await consumePendingCameraPhoto();
      if (result.status === 'ok') {
        addPhotos(result.uris);
      } else if (result.status !== 'canceled' && result.message) {
        setErrorAlert(result.message);
      }
    } finally {
      endPhotoProcessing();
    }
  }, [addPhotos, beginPhotoProcessing, endPhotoProcessing]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const task = InteractionManager.runAfterInteractions(() => {
        if (isActive) {
          consumePendingCameraOnFocus();
        }
      });

      return () => {
        isActive = false;
        task.cancel?.();
      };
    }, [consumePendingCameraOnFocus])
  );

  const handleSaveDraft = async () => {
    // Árbol respaldado por servidor: no se guarda borrador (botón oculto). Guard
    // defensivo antes del lock para no dejar el formulario bloqueado.
    if (isServerBackedEdit) return;
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const locationValidation = await validateCurrentFormLocation();
      if (!locationValidation.ok) {
        setErrorAlert(locationValidation.message);
        return;
      }

      const freshCode = await resolveFreshCode(activeDraftId);
      if (activeDraftId) {
        await updateLocalTree(activeDraftId, form, freshCode, { isDraft: true, preserveCode });
        setSuccessAlert({ title: 'Cambios Guardados', message: 'Los cambios se han guardado localmente.', navigateTo: 'MyRecords', navigateParams: { initialTab: 'draft' } });
      } else {
        const newId = await saveLocalTree(form, freshCode, { isDraft: true });
        setActiveDraftId(newId);
        setSuccessAlert({ title: 'Borrador Guardado', message: 'Los datos se han guardado localmente.', navigateTo: 'MyRecords', navigateParams: { initialTab: 'draft' } });
      }
    } catch (error) {
      if (isMissingActiveTenantError(error)) {
        setErrorAlert(error.message);
      } else {
        console.error('Error saving draft:', error);
        setErrorAlert('No se pudo guardar los cambios.');
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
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
    const parsePositiveDecimal = (value: unknown): number | null => {
      const text = String(value ?? '').trim().replace(',', '.');
      if (!/^\d+(\.\d+)?$/.test(text)) return null;

      const numericValue = Number(text);
      return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : null;
    };
    const isPositiveDecimal = (value: unknown) => parsePositiveDecimal(value) !== null;

    const requiredFields: RequiredFieldConfig[] = [
      { keyPath: 'lat', label: 'Latitud', step: 0 },
      { keyPath: 'lng', label: 'Longitud', step: 0 },
      { keyPath: 'sitio', label: 'Sitio', step: 0 },
      { keyPath: 'referencia_ubicacion', label: 'Referencia de ubicación', step: 0 },
      { keyPath: 'ejeVerde', label: 'Eje Verde', step: 0 },
      { keyPath: 'emplazamiento', label: 'Emplazamiento', step: 0 },
      { keyPath: 'especie', label: 'Especie', step: 1 },
      { keyPath: 'familia', label: 'Familia', step: 1 },
      { keyPath: 'nombreComun', label: 'Nombre común', step: 1 },
      {
        keyPath: 'photoUris',
        label: `Fotografías (mínimo ${MIN_TREE_PHOTOS})`,
        step: 1,
        isMissing: (source: RegisterTreeForm) => (source.photoUris || []).length < MIN_TREE_PHOTOS,
      },
      { keyPath: 'colector', label: 'Colector', step: 1 },
      {
        keyPath: 'alturaTotal',
        label: 'Altura total',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.alturaTotal),
      },
      {
        keyPath: 'alturaComercial',
        label: 'Altura comercial',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.alturaComercial),
      },
      {
        keyPath: 'circunferencia',
        label: 'Circunferencia',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.circunferencia),
      },
      {
        keyPath: 'diametro',
        label: 'Diámetro',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.diametro),
      },
      {
        keyPath: 'bifurcaciones',
        label: 'Bifurcaciones en raíz',
        step: 2,
        // Rango 0–10: el servidor acepta 0 como valor válido. Sigue siendo obligatorio (vacío falta).
        isMissing: (source: RegisterTreeForm) => !isIntegerInRange(source.bifurcaciones, 0, 10),
      },
      {
        keyPath: 'inclArbol',
        label: 'Inclinación de fuste - grados',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isNonNegativeDecimal(source.inclArbol),
      },
      {
        keyPath: 'compInclArbol',
        label: 'Inclinación de fuste - compensación',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isNonNegativeDecimal(source.compInclArbol),
      },
      {
        keyPath: 'copaNS',
        label: 'Copa N-S',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.copaNS),
      },
      {
        keyPath: 'copaEO',
        label: 'Copa E-O',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.copaEO),
      },
      { keyPath: 'follaje', label: 'Follaje', step: 2 },
      { keyPath: 'fitosanitario.copa', label: 'Estado de copa', step: 2 },
      { keyPath: 'madurez', label: 'Madurez', step: 2 },
      { keyPath: 'floracion', label: 'Floración', step: 2 },
      { keyPath: 'fructificacion', label: 'Fructificación', step: 2 },
      { keyPath: 'rectitud', label: 'Rectitud', step: 2 },
      { keyPath: 'espacioCrec', label: 'Espacio de crecimiento', step: 2 },
      { keyPath: 'fitosanitario.raiz', label: 'Estado fitosanitario - raíz', step: 3 },
      { keyPath: 'fitosanitario.fuste', label: 'Estado fitosanitario - fuste', step: 3 },
      { keyPath: 'fitosanitario.corteza', label: 'Estado fitosanitario - corteza', step: 3 },
      { keyPath: 'fitosanitario.ramas', label: 'Estado fitosanitario - ramas', step: 3 },
      { keyPath: 'fitosanitario.hojas', label: 'Estado fitosanitario - hojas', step: 3 },
      { keyPath: 'fitosanitario.cima', label: 'Estado fitosanitario - cima', step: 3 },
      { keyPath: 'riesgos.danoRaices', label: 'Daño por raíces', step: 4 },
      { keyPath: 'riesgos.construcciones', label: 'Afectación a construcciones', step: 4 },
      { keyPath: 'riesgos.circulacion', label: 'Interferencia en circulación', step: 4 },
      { keyPath: 'riesgos.redesAereas', label: 'Interferencia en redes aéreas', step: 4 },
      { keyPath: 'riesgos.caida', label: 'Riesgo de caída', step: 4 },
      { keyPath: 'nivelRiesgoGeneral', label: 'Nivel de riesgos', step: 4 },
      { keyPath: 'prioridadAtencion', label: 'Prioridad de atención', step: 4 },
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

    const alturaTotal = parsePositiveDecimal(form.alturaTotal);
    const alturaComercial = parsePositiveDecimal(form.alturaComercial);
    if (alturaTotal !== null && alturaComercial !== null && alturaComercial > alturaTotal) {
      const targetField: RequiredFieldConfig = {
        keyPath: 'alturaComercial',
        label: 'Altura comercial',
        step: 2,
      };

      if (step !== targetField.step) {
        pendingNavigationRef.current = targetField;
        setStep(targetField.step);
      } else {
        const couldScroll = scrollToField(targetField.step, targetField.keyPath);
        if (!couldScroll) {
          scrollToPosition(0);
        }
      }

      setErrorAlert('La altura total debe ser mayor o igual a la altura comercial.');
      return;
    }

    const locationValidation = await validateCurrentFormLocation();
    if (!locationValidation.ok) {
      setErrorAlert(locationValidation.message);
      return;
    }

    setConfirmRegister(true);
  };


  const resetRegisterSession = useCallback(() => {
    startedAtRef.current = Date.now();
    setForm(createDefaultForm());
    setActiveDraftId(undefined);
    setStep(0);
    setSelectedLocation(null);
    setMissingFields([]);
    setMissingFieldsOpen(false);
    setCodeConflictWarning(null);
    setCodeConfirmedOnline(false);
    setConfirmedOnlineCode(null);
    setConfirmRegister(false);
    setMapVisible(false);
    setPicker({ open: false });
    setCodeResolveSession(s => s + 1);
    fieldLayoutsRef.current = {};
    pendingNavigationRef.current = null;
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
  }, []);

  useEffect(() => {
    const paramId = route?.params?.localTreeId;
    const paramData = route?.params?.initialData;
    if (paramId && paramData) {
      const hydratedForm = hydrateForm(paramData);
      resetRegisterSession();
      setActiveDraftId(paramId);
      setForm(hydratedForm);
      setSelectedLocation(selectedLocationFromForm(hydratedForm));
    } else {
      resetRegisterSession();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.localTreeId, route?.params?.formSessionKey]);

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
      <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title={isEditMode ? (editSyncStatus === 'synced' ? 'Actualizar Árbol' : 'Editar Árbol Local') : 'Registro de Árbol'} />
      <Stepper
        step={step}
        total={total}
        stepItems={stepItems}
        onSwipeNext={nextWithLocationValidation}
        onSwipePrev={prev}
        onStepPress={handleStepPress}
      />

      {catalogStatus !== 'ready' ? (
        // Gate offline-first: bloquea el formulario hasta tener catálogos locales listos.
        // Evita spinners por step y consultas online; guía a preparar el tenant o reintentar.
        <View style={{ flex: 1, width: '100%', maxWidth: isTablet ? '90%' : 800, alignSelf: 'center' }}>
          <RegisterCatalogsGate
            status={catalogStatus}
            errorDetail={catalogErrorDetail}
            onRetry={refreshCatalogs}
            onPrepareTenant={() => navigation.navigate('Settings', { requiredTenantSetup: true })}
            isTablet={isTablet}
          />
        </View>
      ) : (
        <>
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
                onCoordinateManualChange={scheduleAltitudeFetch}
                onAltitudeChange={onAltitudeManualChange}
                altitudeStatus={altitudeStatus}
                isEditMode={isEditMode}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(0, fieldKey, y)}
                isResolvingCode={isResolvingCode}
                codeConfirmedOnline={codeConfirmedOnline}
                codeConflictWarning={codeConflictWarning}
              />
            )}
            {step === 1 && (
              <StepGeneral
                form={form}
                setPicker={setPicker}
                setF={setF}
                onTakePhoto={handleTakePhoto}
                onPickImage={handlePickImage}
                onRequestPhotoMenu={(index: number) => setPhotoMenuIndex(index)}
                onRequestPhotoView={(index: number) => setPhotoViewerIndex(index)}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(1, fieldKey, y)}
                isServerBackedEdit={isServerBackedEdit}
                searchMode={searchMode}
                setSearchMode={setSearchMode}
              />
            )}
            {step === 2 && (
              <StepAdvanceMeasurement
                form={form}
                setF={setF}
                setPicker={setPicker}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(2, fieldKey, y)}
              />
            )}
            {step === 3 && (
              <StepPhytosanitary
                form={form}
                setF={setF}
                setPicker={setPicker}
                setForm={setForm}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(3, fieldKey, y)}
              />
            )}
            {step === 4 && (
              <StepRisks
                form={form}
                setF={setF}
                setPicker={setPicker}
                setForm={setForm}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(4, fieldKey, y)}
              />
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
            showSaveDraft={!isServerBackedEdit}
          />
        </>
      )}

      {/* Modales reutilizables */}
      <SelectModal
        picker={picker}
        setPicker={setPicker}
        setForm={setForm}
        form={form}
        lookupFamilyBySpecie={lookupFamilyBySpecie}
        lookupSpecieByCommonName={lookupSpecieByCommonName}
        onCatalogMutation={refreshCatalogs}
      />
      <MapModal
        visible={mapVisible}
        onClose={handleCloseMapModal}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
      />
      <PhotoMarkerEditorModal
        visible={!!activePhotoMarker && activePhotoMarker.mode === 'pin'}
        sourceUri={activePhotoMarker?.mode === 'pin' ? activePhotoMarker.uri : null}
        onSaveMarked={handleSaveEditedPhoto}
        onCancel={handleCancelPhotoMarker}
        onError={handlePhotoMarkerError}
      />
      <CropEditorModal
        visible={!!activePhotoMarker && activePhotoMarker.mode === 'crop'}
        sourceUri={activePhotoMarker?.mode === 'crop' ? activePhotoMarker.uri : null}
        onSave={handleSaveEditedPhoto}
        onCancel={handleCancelPhotoMarker}
        onError={handlePhotoMarkerError}
      />
      <PhotoActionsSheet
        visible={photoMenuIndex !== null}
        onCrop={() => handlePhotoMenuAction('crop')}
        onPin={() => handlePhotoMenuAction('pin')}
        onDelete={() => handlePhotoMenuAction('delete')}
        onSetPrincipal={() => handlePhotoMenuAction('principal')}
        isPrincipal={photoMenuIndex !== null && photoMenuIndex === (form.principalPhotoIndex ?? 0)}
        onClose={() => setPhotoMenuIndex(null)}
      />
      <PhotoViewerModal
        visible={photoViewerIndex !== null}
        uris={form.photoUris || []}
        index={photoViewerIndex ?? 0}
        onClose={() => setPhotoViewerIndex(null)}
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

      {/* Alerta de error general */}
      {errorAlert && (
        <ErrorAlert
          visible={!!errorAlert}
          title="Error"
          message={errorAlert}
          onClose={() => setErrorAlert(null)}
        />
      )}
      {warningAlert && (
        <WarningAlert
          visible={!!warningAlert}
          title={warningAlert.title}
          message={warningAlert.message}
          onClose={() => {
            const title = warningAlert.title;
            setWarningAlert(null);
            if (title === 'Fotos pendientes') {
              navigation.replace('MyRecords', { initialTab: 'pending' });
            }
          }}
        />
      )}
      {/* Alerta de éxito */}
      {successAlert && (
        <SuccessAlert
          visible={!!successAlert}
          title={successAlert.title}
          message={successAlert.message}
          onClose={() => {
            const nav = successAlert?.navigateTo;
            const navParams = successAlert?.navigateParams;
            setSuccessAlert(null);
            if (nav === 'MyRecords') {
              navigation.replace('MyRecords', navParams);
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
      {/* Punto geográfico ya ocupado por un árbol vivo */}
      {duplicateDialog && (
        <ConfirmationAlert
          visible={!!duplicateDialog}
          title="Punto ya ocupado"
          message={`Ya existe un árbol vivo en esta misma coordenada${duplicateDialog.code ? ` (código ${duplicateDialog.code})` : ''}. No es posible registrar dos árboles en el mismo punto geográfico mientras el otro está vivo. Puedes editar el árbol existente o ajustar la ubicación de este registro.`}
          onCancel={() => setDuplicateDialog(null)}
          onConfirm={() => {
            setDuplicateDialog(null);
            navigation.navigate('MyRecords', { initialTab: 'synced' });
          }}
          cancelText="Ajustar ubicación"
          confirmText="Editar existente"
          variant="warning"
        />
      )}

      {(isLocating || isSubmitting || isProcessingPhotos) && (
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
          {isProcessingPhotos && (
            <Text
              style={{
                marginTop: spacing.md,
                color: colors.primary.green,
                fontWeight: '600',
                textAlign: 'center',
              }}
            >
              Procesando fotos…
            </Text>
          )}
        </View>
      )}
    </ImageBackground>
  );
}

// El formulario de registro/edición consume catálogos vía useRegisterCatalogs (hooks de steps).
// Montamos el provider aquí para que TODA entrada al editor (registro nuevo, Mis Registros,
// Árboles, Por Corregir) tenga la fuente única de catálogos offline disponible.
export default function RegisterTreeScreen(props: any) {
  return (
    <RegisterCatalogsProvider>
      <RegisterTreeScreenInner {...props} />
    </RegisterCatalogsProvider>
  );
}
