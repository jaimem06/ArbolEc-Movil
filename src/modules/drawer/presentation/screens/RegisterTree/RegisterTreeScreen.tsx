import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ImageBackground, useWindowDimensions, Modal, ScrollView, KeyboardAvoidingView, Platform, InteractionManager } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CollabProvider, useCollabForm } from '../../../../../services/CollabProvider';
import CollabSessionModal from './components/CollabSessionModal';
import FloatingObservationButton from './components/FloatingObservationButton';
import { useCollabStore } from '../../../../../store/slices/collabSlice';
import { useSelector } from '@legendapp/state/react';
import CollabManager from '../../../../collab/CollabManager';
// import removed
import { SuccessAlert, ErrorAlert, WarningAlert, ConfirmationAlert, showAlert } from '@components/Alerts';
import { useFocusEffect } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
import HeaderBar from './components/HeaderBar';
import Stepper from './components/Stepper';
import OptionSelectModal from './components/OptionSelectModal';
import MapModal from './components/MapModal';
import FooterActions from './components/FooterActions';
import PhotoMarkerEditorModal from './components/PhotoMarkerEditorModal';
import CropEditorModal from '@components/photoEditing/CropEditorModal';
import PhotoActionsSheet from '@components/photoEditing/PhotoActionsSheet';
import PhotoViewerModal from '@components/photoEditing/PhotoViewerModal';
import Loader from '@components/Loader/Loader';
import StepGeneral, { type TaxonomySearchMode } from './steps/StepGeneral';
import { RegisterCatalogsProvider, useRegisterCatalogs } from './context/RegisterCatalogsContext';
import RegisterCatalogsGate from './components/RegisterCatalogsGate';
import TenantPreparationGate from './components/TenantPreparationGate';
import { useTenantPreparationStore, selectBlocksRegistration } from '@store/index';
import { useStep1Selects } from './hooks/useStep1Selects';
import { usePhotoMarkerQueue } from './hooks/usePhotoMarkerQueue';
import { useAutoAltitude } from './hooks/useAutoAltitude';
import StepLocation from './steps/1_StepLocation/StepLocation';
import StepAdvanceMeasurement from './steps/StepAdvanceMeasurement';
import StepPhytosanitary from './steps/StepPhytosanitary';
import StepRisks from './steps/StepRisks';
import StepReview from './steps/StepReview';
import PipelineReviewStep from './steps/PipelineReviewStep';
import TreeQueueBar from './components/TreeQueueBar';
import { spacing, globalComponentStyles, colors } from '@styles/theme';
import { RegisterTreeForm, PickerState } from './types';
import { useNestedSetter } from './useNestedSetter';
import { TreeQueueItem } from '@modules/collab/treeQueue';

import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import {
  pickPhotosFromGallery,
  capturePhotoFromCamera,
  consumePendingPickerPhotos,
  hasRecentPendingPicker,
  NATIVE_UNAVAILABLE_MESSAGE,
} from '@services/treePhotoPicker';
import {
  saveLocalTree,
  saveSyncedLocalTree,
  updateLocalTree,
  markCorrectionSubmitted,
  syncLocalTree,
  savePhotoUploadPendingTree,
  isMissingActiveTenantError,
  getLocalTreeUuid,
  generateClientRequestId,
} from './data/localTreeService';
import { isPendingPhotoUploadError } from './data/registerService';
import { markLocalSiteVerifiedByName } from './data/localSelectService';
import { findLiveTreeAtCoordinate } from './data/duplicateCoordinateService';
import { isAdmin } from '@modules/auth/data/authService';
import {
  REGISTRATION_STATUS,
  labelToEnum,
  hasRevisionObservations,
} from './utils/registrationStatus';
import { submitFullRegistration, MAX_TREE_PHOTOS, MIN_TREE_PHOTOS } from './data/registerService';
import { hasInternetConnection } from '../../../../../utils/networkService';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import { createRegisterTreeScreenStyles } from './RegisterTreeScreen.styles';
import { getCurrentTenantMapConfig, syncTenantBoundaryFromApi } from '@utils/tenantMapConfig';
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils';
import { invalidateDashboardCache } from '@utils/mapService';
import { StorageService } from '@utils/storage';
import { useMapStore, useMeasureStore } from '@store/index';
import { resolveLocalTreeCode, type ResolvedTreeCode } from '@utils/treeCodeResolver';
import { generatePlusCodeFromStrings } from '@utils/plusCode';
import { validateCodeOnline } from '@utils/treeCodeValidator';
import { getAuthHeaders, isApiError } from '@utils/apiUtils';


const createDefaultForm = (): RegisterTreeForm => ({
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

// Índice del step de medición avanzada (donde viven altura total/comercial). Coincide con el orden de
// stepItems (location=0, info=1, measure=2...).
const MEASURE_STEP_INDEX = 2;

const parsePositiveDecimalValue = (value: unknown): number | null => {
  const normalized = String(value ?? '').trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

// Regla del backend: la altura comercial no puede superar la total. Solo valida cuando ambas están
// presentes y son positivas (mientras falte alguna, no bloquea).
const isCommercialHeightAboveTotal = (form: RegisterTreeForm): boolean => {
  const total = parsePositiveDecimalValue(form.alturaTotal);
  const comercial = parsePositiveDecimalValue(form.alturaComercial);
  return total !== null && comercial !== null && comercial > total;
};

/**
 * Congela el subárbol de un step keep-alive montado-oculto: mientras `active` es false, React.memo
 * OMITE su re-render (no vuelve a renderizar al tipear en otro step → cero costo de fondo). Al
 * reactivarse recibe `children` frescos (con el form actual) y se re-renderiza una vez, en el mismo
 * commit del cambio de step. Esto aligera ese commit (los steps ocultos no participan), reduciendo el
 * parpadeo en blanco al navegar, sin tocar los componentes de step.
 */
const FrozenStep = React.memo(
  ({ children }: { active: boolean; children: React.ReactNode }) => <>{children}</>,
  (prev, next) => !prev.active && !next.active,
);

// Steps LIVIANOS con keep-alive + pre-montaje en segundo plano. NO incluye location (mapa Mapbox) ni
// info (fotos): esos siguen condicionales para no retener contexto GL ni bitmaps decodificados.
const KEEP_ALIVE_STEP_IDS = ['measure', 'phyto', 'risk'];
// Separación entre pre-montajes: cada step se monta en su propio frame de reposo para no encadenar el
// costo en un solo salto (evita jank mientras el usuario llena el primer step).
const WARMUP_STAGGER_MS = 350;

type RequiredFieldConfig = {
  keyPath: string;
  label: string;
  step: number;
  isMissing?: (source: RegisterTreeForm) => boolean;
};

// Baseline del código del servidor para edición synced. Los entry points no siempre hidratan
// `googleCode` en initialData (p. ej. "Árboles" solo trae `codigoFinal`=item.code), así que la celda
// Plus Code original se deriva de las coordenadas y, si hace falta, se reconstruyen googleCode/sufijo
// desde codigoFinal. `cell` sirve para detectar si la ubicación cruzó a otra celda; el resto para
// preservar/restaurar el código sin re-resolver (que auto-colisionaría en la misma celda).
type OriginalTreeCode = {
  cell: string;
  googleCode: string;
  googleCodeSuffix: string | null;
  codigoFinal: string;
};

const deriveOriginalTreeCode = (initialData?: Partial<RegisterTreeForm> | null): OriginalTreeCode => {
  if (!initialData) return { cell: '', googleCode: '', googleCodeSuffix: null, codigoFinal: '' };
  const hydratedGoogle = String(initialData.googleCode ?? '').trim().toUpperCase();
  const codigoFinal = String(initialData.codigoFinal ?? '');
  const derivedCell = generatePlusCodeFromStrings(initialData.lat, initialData.lng) || '';
  const cell = hydratedGoogle || derivedCell;
  const googleCode = hydratedGoogle || (cell && codigoFinal.startsWith(cell) ? cell : '');
  let googleCodeSuffix: string | null = initialData.googleCodeSuffix
    ? String(initialData.googleCodeSuffix)
    : null;
  if (
    googleCodeSuffix === null &&
    googleCode &&
    codigoFinal.startsWith(googleCode) &&
    codigoFinal.length > googleCode.length
  ) {
    googleCodeSuffix = codigoFinal.slice(googleCode.length);
  }
  return { cell, googleCode, googleCodeSuffix, codigoFinal };
};

function RegisterTreeContent({ navigation, onToggleDrawer, route }: any) {
  const localTreeId: number | undefined = route?.params?.localTreeId;
  const initialData = route?.params?.initialData;
  const preserveCode: boolean = route?.params?.preserveCode ?? false;
  const editSyncStatus: string | undefined = route?.params?.editSyncStatus;
  const fromCorrection: boolean = route?.params?.fromCorrection ?? false;
  const [activeDraftId, setActiveDraftId] = useState<number | undefined>(localTreeId);
  const isEditMode = !!activeDraftId;
  // Edición de un árbol respaldado por el servidor (estado de registro autoritativo). Las entradas de
  // edición server-backed (MyRecords/Árboles/Por Corregir) navegan con editSyncStatus='synced'.
  const isServerBackedEdit = editSyncStatus === 'synced';
  const [isUserAdmin, setIsUserAdmin] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await StorageService.getToken();
        if (active) setIsUserAdmin(token ? isAdmin(token) : false);
      } catch {
        if (active) setIsUserAdmin(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsReady(true);
    }, 250);
    return () => clearTimeout(timer);
  }, []);

  // La medición de distancia es efímera a la sesión de registro/edición: se limpia
  // al desmontar para no arrastrar la referencia a la siguiente sesión.
  useEffect(() => {
    return () => {
      useMeasureStore.getState().clearMeasurement();
    };
  }, []);

  const { setInventoryCameraState } = useMapStore();
  // Para pasar funciones de lookup al modal
  const {
    lookupFamilyBySpecie,
    lookupSpecieByCommonName
  } = useStep1Selects({}); // catálogos precargados por RegisterCatalogsProvider (offline-first)
  const { isTablet } = useScreenDimensions();
  const styles = useMemo(() => createRegisterTreeScreenStyles(isTablet), [isTablet]);

  // Estado de los catálogos precargados (offline-first): gatea el formulario con RegisterCatalogsGate
  // cuando no están listos (empty/error) para guiar a preparar el tenant o reintentar.
  const { status: catalogStatus, errorDetail: catalogErrorDetail, refreshCatalogs } = useRegisterCatalogs();
  const [step, setStep] = useState(0);
  // Modo del toggle de taxonomía (Común/Especie/Familia) — elevado aquí para sobrevivir al remonte del step.
  const [searchMode, setSearchMode] = useState<TaxonomySearchMode>('comun');
  const { sessionActive, pipelineMode, specializedRole } = useCollabStore();

  const stepItems = useMemo(() => {
    const defaultSteps = [
      { id: 'location', label: 'Ubicación Geográfica', icon: <MaterialCommunityIcons key="step-location" name="map-marker" size={22} color={colors.primary.dark} /> },
      { id: 'info', label: 'Información General', icon: <MaterialCommunityIcons key="step-info" name="information-outline" size={22} color={colors.primary.dark} /> },
      { id: 'measure', label: 'Mediciones Avanzadas', icon: <MaterialCommunityIcons key="step-measure" name="ruler-square-compass" size={22} color={colors.primary.dark} /> },
      { id: 'phyto', label: 'Estado Fitosanitario', icon: <MaterialCommunityIcons key="step-phytosanitary" name="bug" size={22} color={colors.primary.dark} /> },
      { id: 'risk', label: 'Riesgos del Árbol', icon: <MaterialCommunityIcons key="step-risk" name="alert-outline" size={22} color={colors.primary.dark} /> },
      { id: 'review', label: 'Revisión de Datos', icon: <MaterialCommunityIcons key="step-review" name="clipboard-check-outline" size={22} color={colors.primary.dark} /> },
    ];

    return defaultSteps;
  }, [pipelineMode, specializedRole]);

  const total = stepItems.length;
  const scrollRef = useRef<any>(null);
  const fieldLayoutsRef = useRef<Record<number, Record<string, number>>>({});
  const pendingNavigationRef = useRef<RequiredFieldConfig | null>(null);

  const [missingFields, setMissingFields] = useState<RequiredFieldConfig[]>([]);
  const [missingFieldsOpen, setMissingFieldsOpen] = useState(false);
  const [showNextTreePrompt, setShowNextTreePrompt] = useState(false);

  // States for tree code resolution
  const [isResolvingCode, setIsResolvingCode] = useState(false);
  const [codeConfirmedOnline, setCodeConfirmedOnline] = useState(false);
  const [codeConflictWarning, setCodeConflictWarning] = useState<string | null>(null);
  const [confirmedOnlineCode, setConfirmedOnlineCode] = useState<ConfirmedOnlineTreeCode | null>(null);
  const codeResolveRequestRef = useRef(0);
  const [codeResolveSession, setCodeResolveSession] = useState(0);
  // Baseline del código del servidor (solo edición synced): decide si la ubicación cruzó a otra celda
  // Plus Code (recalcular) o sigue en la original (preservar/restaurar el código asignado por backend).
  const originalCodeRef = useRef<OriginalTreeCode>(
    deriveOriginalTreeCode(localTreeId && initialData ? initialData : null)
  );
  const submitLockRef = useRef(false);
  const startedAtRef = useRef<number>(Date.now());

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
    if (activeDraftId && initialData) {
      setForm(hydrateForm(initialData));
    } else if (!form$.get().familia && !activeDraftId) {
      setForm(createDefaultForm());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDraftId]);

  useEffect(() => {
    const lat = form.lat;
    const lng = form.lng;

    // Edición de árbol synced: preservar el código asignado por el backend salvo que la ubicación
    // cruce a otra celda Plus Code. Si sigue en la celda original (o el usuario regresó a ella),
    // restaurar en el formulario el código original del servidor.
    if (preserveCode && !computeMovedCell(form)) {
      const original = originalCodeRef.current;
      if ((form.codeMode ?? 'PLUS_CODE') === 'PLUS_CODE' && original.codigoFinal) {
        setForm(prev =>
          prev.codigoFinal === original.codigoFinal &&
          prev.googleCode === original.googleCode &&
          (prev.googleCodeSuffix || null) === original.googleCodeSuffix
            ? prev
            : {
                ...prev,
                googleCode: original.googleCode,
                googleCodeSuffix: original.googleCodeSuffix ?? undefined,
                codigoFinal: original.codigoFinal,
                codigoTemporal: original.googleCode || original.codigoFinal,
              });
      }
      return;
    }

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
        const tenantId = await StorageService.getSelectedTenantId();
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
  const {
    activePhotoMarker,
    addPhotos,
    enqueuePhotoEdit,
    handleSaveEditedPhoto,
    handleCancelPhotoMarker,
  } = usePhotoMarkerQueue({ setForm, maxPhotos: MAX_TREE_PHOTOS });

  // Índice de la foto cuyo menú de acciones (recortar/pin/principal/eliminar) está abierto.
  const [photoMenuIndex, setPhotoMenuIndex] = useState<number | null>(null);
  // Índice de la foto abierta en el visor a pantalla completa.
  const [photoViewerIndex, setPhotoViewerIndex] = useState<number | null>(null);

  const handlePhotoMarkerError = useCallback((message: string) => {
    showAlert({ title: 'Foto sin marcar', message, variant: 'warning' });
  }, []);

  // Acción elegida en el menú de una foto. `crop`/`pin` encolan la edición; `principal` fija la
  // foto principal por índice; `delete` la quita y reajusta el índice principal para que siga
  // apuntando a la foto correcta. El índice se lee del estado `photoMenuIndex` (foto activa).
  const handlePhotoMenuAction = useCallback((mode: 'crop' | 'pin' | 'delete' | 'principal') => {
    setPhotoMenuIndex(prev => {
      if (prev === null) return null;
      const uris = form.photoUris || [];
      const uri = uris[prev];
      if (!uri) return null; // el array cambió mientras el menú estaba abierto
      if (mode === 'delete') {
        setForm(f => {
          const nextUris = (f.photoUris || []).filter((_, i) => i !== prev);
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
      return null; // cierra el menú
    });
  }, [enqueuePhotoEdit, form.photoUris, setForm]);

  const [collabModalVisible, setCollabModalVisible] = useState(false);
  const { networkRole } = useCollabStore();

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
        showAlert({ variant: 'error', title: 'Error', message: (locationValidation as any).message });
        return;
      }
    }

    // Al salir del step de medición: bloquear si la altura comercial supera la total.
    if (step === MEASURE_STEP_INDEX && isCommercialHeightAboveTotal(form)) {
      showAlert({
        variant: 'error',
        title: 'Altura inválida',
        message: 'La altura total debe ser mayor o igual a la altura comercial. Corrige las alturas para continuar.',
      });
      return;
    }

    setStep(s => Math.min(s + 1, total - 1));
  }, [step, total, validateCurrentFormLocation, form]);

  const handleStepPress = useCallback(async (targetStep: number) => {
    if (step === 0 && targetStep > 0) {
      const locationValidation = await validateCurrentFormLocation();
      if (locationValidation.ok === false) {
        showAlert({ variant: 'error', title: 'Error', message: (locationValidation as any).message });
        return;
      }
    }

    // Bloquear el salto hacia adelante desde medición si la altura comercial supera la total.
    if (step === MEASURE_STEP_INDEX && targetStep > MEASURE_STEP_INDEX && isCommercialHeightAboveTotal(form)) {
      showAlert({
        variant: 'error',
        title: 'Altura inválida',
        message: 'La altura total debe ser mayor o igual a la altura comercial. Corrige las alturas para continuar.',
      });
      return;
    }

    setStep(targetStep);
  }, [step, validateCurrentFormLocation, form]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;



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

  // Determina si, en edición synced (PLUS_CODE), la ubicación cruzó a otra celda Plus Code respecto a
  // la original del servidor. Solo entonces se recalcula el código; si sigue en la misma celda se
  // preserva el código asignado por el backend (que además él mismo re-deriva al mover coordenadas).
  const computeMovedCell = (source: RegisterTreeForm): boolean => {
    if (!preserveCode) return false;
    if ((source.codeMode ?? 'PLUS_CODE') !== 'PLUS_CODE') return false;
    const currentCell = generatePlusCodeFromStrings(source.lat, source.lng);
    const originalCell = originalCodeRef.current.cell;
    return !!currentCell && !!originalCell && currentCell !== originalCell;
  };

  const resolveFreshCode = async (localId?: number): Promise<ResolvedTreeCode> => {
    // Para registros synced: el código final ya fue asignado por el backend, preservarlo —salvo que la
    // ubicación haya cruzado a otra celda Plus Code, donde se recalcula desde las coordenadas nuevas.
    // Se devuelve el baseline original (no valores del form) para no re-resolver en la misma celda
    // (auto-colisionaría con la propia fila del árbol) ni arrastrar un código de una celda intermedia.
    if (preserveCode && originalCodeRef.current.codigoFinal && !computeMovedCell(form)) {
      const original = originalCodeRef.current;
      return {
        googleCode: original.googleCode,
        googleCodeSuffix: original.googleCodeSuffix,
        codigoFinal: original.codigoFinal,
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

    const tenantId = await StorageService.getSelectedTenantId();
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

  const handlePostSave = useCallback((landingTab?: 'pending' | 'draft') => {
    // Guarda: onClose de las alertas puede invocar sin argumento (o con un evento). Solo aceptamos los
    // tabs válidos; cualquier otra cosa cae a undefined (tab por defecto de MyRecords).
    const tab = landingTab === 'pending' || landingTab === 'draft' ? landingTab : undefined;
    const store = useCollabStore.getState();
    if (store.sessionActive && store.networkRole === 'master') {
      setShowNextTreePrompt(true);
    } else {
      if (store.sessionActive) {
        CollabManager.sendMessage({ type: 'FINISH_SESSION' });
        store.resetSession();
      }
      setForm(createDefaultForm());
      setStep(0);
      navigation.navigate('MyRecords', tab ? { initialTab: tab } : undefined);
    }
  }, [setForm, navigation]);

  const handleNextTreeConfirm = useCallback(() => {
    setShowNextTreePrompt(false);
    CollabManager.sendMessage({ type: 'NEXT_TREE' });
    useCollabStore.getState().clearObservations();
    setForm(createDefaultForm());
    setStep(0);
    // Reiniciar el cronómetro de duración: el siguiente árbol no debe heredar el tiempo del anterior.
    startedAtRef.current = Date.now();
  }, [setForm]);

  const handleNextTreeCancel = useCallback(() => {
    setShowNextTreePrompt(false);
    CollabManager.sendMessage({ type: 'FINISH_SESSION' });
    useCollabStore.getState().resetSession();
    setForm(createDefaultForm());
    setStep(0);
    navigation.navigate('MyRecords');
  }, [setForm, navigation]);

  const handleRegister = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setConfirmRegister(false);
    setIsSubmitting(true);
    let didSave = false;

    try {
      const locationValidation = await validateCurrentFormLocation();
      if (locationValidation.ok === false) {
        showAlert({ variant: 'error', title: 'Error', message: (locationValidation as any).message });
        return;
      }

      const formToSubmit = { ...form };
      // Cap de 20 min (1200 s): por encima se descarta como sesión abandonada (formulario dejado abierto).
      const MAX_DURATION_SEC = 1200;
      const rawDuracion = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
      formToSubmit.duracionRegistroSeg = rawDuracion <= MAX_DURATION_SEC ? rawDuracion : undefined;

      const obs = useCollabStore.getState().observations;
      if (obs && obs.length > 0) {
        const obsText = obs.map(o => o.text).join(', ');
        formToSubmit.comentario = formToSubmit.comentario ? `${formToSubmit.comentario}, ${obsText}` : obsText;
      }

      const isOnline = await hasInternetConnection();
      const freshCode = await resolveFreshCode(activeDraftId);

      // Si tenemos freshCode, actualizar los campos en el form antes de guardar
      formToSubmit.googleCode = freshCode.googleCode;
      formToSubmit.googleCodeSuffix = freshCode.googleCodeSuffix || undefined;
      formToSubmit.codigoFinal = freshCode.codigoFinal;

      // Guard de punto ocupado: no permitir dos árboles VIVOS en la coordenada exacta. Solo en registro
      // nuevo (en edición el árbol conserva su propia coordenada; !isEditMode ⇒ no hay fila local que
      // auto-excluir). Fail-open: si la consulta local falla, se continúa — el backend es la autoridad
      // final del guard y responde 400 si el punto está ocupado.
      if (!isEditMode) {
        try {
          const occupied = await findLiveTreeAtCoordinate(formToSubmit.lat, formToSubmit.lng);
          if (occupied) {
            showAlert({
              variant: 'error',
              title: 'Punto ya ocupado',
              message: `Ya hay un árbol vivo registrado en esta coordenada exacta${occupied.code ? ` (código ${occupied.code})` : ''}. Ajusta la ubicación para registrar un árbol nuevo.`,
            });
            return;
          }
        } catch (guardError) {
          console.warn('[handleRegister] Pre-check de coordenada falló; se continúa:', guardError);
        }
      }

      // Guard de observación de revisión: el backend exige >=1 observación no vacía cuando un admin
      // marca 'En revisión' (register-complete/update-tree responden 400). Espejamos la regla aquí para
      // no dejar el árbol atascado en needs_attention (offline mostraría "Guardado" pero nunca subiría).
      if (
        isUserAdmin &&
        labelToEnum(formToSubmit.estadoRegistro) === REGISTRATION_STATUS.EN_REVISION &&
        !hasRevisionObservations(formToSubmit.observacionesRevision)
      ) {
        showAlert({
          variant: 'error',
          title: 'Falta observación',
          message: 'Agrega al menos una observación para marcar el registro como "En revisión".',
        });
        return;
      }

      if (isEditMode && localTreeId) {
        // Local edit mode: update existing record
        // Escribir las columnas de código en el espejo local cuando la ubicación cruzó a otra celda
        // Plus Code (o es registro/borrador normal); si no cambió de celda, se preservan las del backend.
        const codeChanged = computeMovedCell(formToSubmit);
        await updateLocalTree(localTreeId, formToSubmit, freshCode, {
          preserveCode,
          writeCode: !preserveCode || codeChanged,
        });
        didSave = true;
        // Adopción desde "Por Corregir": marcarla como enviada al presionar Registrar (online u
        // offline) para sacarla de "Por Corregir" y mostrarla en "Mis Registros". El guard interno
        // hace no-op si la fila no es una adopción (fromCorrection).
        // Excepción: una corrección de campo pendiente (no-admin, 'En revisión' CON correcciones) solo
        // se "envía" si el técnico marcó el checkbox de aceptación. Sin marcarlo, los datos editados sí
        // se sincronizan pero el árbol PERMANECE en "Por Corregir". Un árbol 'En revisión' sin
        // correcciones se trata como actualización común (se envía normalmente).
        const isFieldCorrectionPending =
          !isUserAdmin &&
          labelToEnum(formToSubmit.estadoRegistro) === REGISTRATION_STATUS.EN_REVISION &&
          hasRevisionObservations(formToSubmit.observacionesRevision);
        if (!isFieldCorrectionPending || formToSubmit.correccionRealizada === true) {
          await markCorrectionSubmitted(localTreeId);
        }
        if (isOnline) {
          try {
            // syncLocalTree, NUNCA submitFullRegistration: la fila ya quedó pending_update/
            // pending_full arriba, y register-complete crearía un SEGUNDO árbol en el servidor
            // (el push posterior del SyncManager mandaría además la misma fila como update).
            await syncLocalTree(localTreeId);
            showAlert({
              variant: 'success',
              title: 'Éxito',
              message: 'Los cambios se guardaron y sincronizaron con el servidor.',
              onClose: handlePostSave,
            });
          } catch (syncError: any) {
            if (isPendingPhotoUploadError(syncError)) {
              showAlert({
                variant: 'warning',
                title: 'Fotos pendientes',
                message: 'El árbol se actualizó en el servidor, pero faltan fotos por confirmar. Reintenta la sincronización desde Mis Registros.',
                onClose: handlePostSave,
              });
            } else {
              showAlert({
                variant: 'success',
                title: 'Cambios Guardados',
                message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.',
                onClose: handlePostSave,
              });
            }
          }
        } else {
          showAlert({
            variant: 'success',
            title: 'Cambios Guardados',
            message: 'Los cambios se guardaron localmente. Se sincronizarán cuando haya conexión.',
            onClose: handlePostSave,
          });
        }
        return;
      }

      if (isOnline) {
        // Clave de idempotencia estable: reusar el id_a del borrador si existe; si no, generar una
        // y, al fallar, persistir el borrador con ESA clave para que el reintento envíe la misma
        // (el backend deduplica por UNIQUE clientRequestId).
        const clientRequestId = localTreeId != null
          ? (await getLocalTreeUuid(localTreeId)) ?? generateClientRequestId()
          : generateClientRequestId();
        try {
          const hasPhotos = (formToSubmit.photoUris || []).length > 0;
          const result = await submitFullRegistration(formToSubmit, freshCode, {
            requirePhotoUpload: hasPhotos,
            clientRequestId,
          });
          didSave = true;
          // El servidor creó el árbol y su sitio: promover el sitio local pendiente a verificado.
          await markLocalSiteVerifiedByName(formToSubmit.sitio);
          try {
            await saveSyncedLocalTree(formToSubmit, result);
            showAlert({
              variant: 'success',
              title: 'Éxito',
              message: `El registro remoto fue exitoso. También se guardó en auditoría local.`,
              onClose: handlePostSave,
            });
          } catch {
            // El árbol YA existe en el servidor: si la auditoría 'synced' falló, guardar un
            // respaldo con remoteTreeId para que aparezca en Pendientes y el sync reconcilie
            // sin recrear el árbol.
            try {
              await savePhotoUploadPendingTree(formToSubmit, result.treeId, formToSubmit.photoUris, result);
              showAlert({
                variant: 'success',
                title: 'Éxito',
                message: `El registro remoto fue exitoso. Quedó pendiente de confirmar en tu dispositivo; lo verás en "Pendientes".`,
                onClose: () => handlePostSave('pending'),
              });
            } catch {
              showAlert({
                variant: 'success',
                title: 'Éxito',
                message: `El registro remoto fue exitoso, pero no se pudo guardar la auditoría local.`,
                onClose: handlePostSave,
              });
            }
          }
        } catch (apiError: any) {
          // Árbol creado pero fotos sin confirmar: NO es fallo total — persistir como
          // pending_photos para que el retry SOLO suba fotos (recrear duplicaría el árbol).
          if (isPendingPhotoUploadError(apiError)) {
            // El árbol (y su sitio) SÍ se crearon en el servidor; solo faltan fotos.
            await markLocalSiteVerifiedByName(formToSubmit.sitio);
            await savePhotoUploadPendingTree(formToSubmit, apiError.treeId, apiError.pendingPhotoUris, apiError);
            didSave = true;
            showAlert({
              variant: 'warning',
              title: 'Fotos pendientes',
              message: 'El árbol se creó en el servidor, pero faltan fotos por confirmar. Reintenta la sincronización desde Mis Registros.',
              onClose: () => handlePostSave('pending'),
            });
            return;
          }
          // 4xx de validación (no reintentable): guardar pending solo quemaría los 5 reintentos
          // contra el mismo error. Mostrar el userMessage del backend y dejar al usuario corregir.
          if (isApiError(apiError) && !apiError.retryable) {
            showAlert({
              variant: 'error',
              title: 'No se pudo registrar',
              message: apiError.message || 'Revisa los datos e inténtalo de nuevo.',
            });
            return;
          }
          // Reintentable / ambiguo (timeout, 5xx): persistir con la MISMA clave para que el
          // reintento deduplique en el backend (no crear un borrador con id_a nuevo).
          await saveLocalTree(formToSubmit, freshCode, { forcedTreeId: clientRequestId });
          didSave = true;
          showAlert({
            variant: 'success',
            title: 'Guardado Localmente',
            message: isApiError(apiError) && apiError.timeout
              ? 'No pudimos confirmar el envío por conexión inestable. Lo reintentaremos automáticamente.'
              : 'No se pudo completar el envío. El árbol se sincronizará automáticamente.',
            onClose: () => handlePostSave('pending'),
          });
        }
      } else {
        // No connection, save locally
        await saveLocalTree(formToSubmit, freshCode);
        didSave = true;
        showAlert({
          variant: 'success',
          title: 'Guardado Localmente',
          message: 'Sin conexión a internet. El árbol se sincronizará cuando haya conexión.',
          onClose: () => handlePostSave('pending'),
        });
      }
    } catch (error: any) {
      console.error('Error en registro de árbol:', error);
      showAlert({
        variant: 'error',
        title: isMissingActiveTenantError(error) ? 'Tenant requerido' : 'Error de registro',
        message: isMissingActiveTenantError(error)
          ? error.message
          : `No se pudo guardar el árbol: ${error.message}`,
      });
    } finally {
      if (didSave) {
        const tenantId = await StorageService.getSelectedTenantId();
        invalidateDashboardCache(tenantId);
      }
      setIsSubmitting(false);
      submitLockRef.current = false;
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
    setTimeout(() => {
      setMapVisible(false);
    }, 0);
  };

  const handleCloseMapModal = useCallback(() => {
    setTimeout(() => {
      setMapVisible(false);
    }, 0);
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
    if ((form.photoUris || []).length >= MAX_TREE_PHOTOS) {
      showAlert({
        variant: 'warning',
        title: 'Límite de fotos',
        message: `Ya tienes ${MAX_TREE_PHOTOS} fotos. Elimina una para agregar otra.`,
      });
      return;
    }
    // Captura blindada + resize/recompresión (OOM) vía servicio compartido. Recortar es opcional
    // luego vía el menú por foto; aquí la foto entra tal cual (ya redimensionada).
    const result = await capturePhotoFromCamera();
    if (result.status === 'ok') {
      addPhotos(result.uris);
      return;
    }
    if (result.status === 'canceled') return;
    if (result.status === 'error' && result.message === NATIVE_UNAVAILABLE_MESSAGE) {
      setCameraErrorAlert(true);
      return;
    }
    showAlert({
      variant: 'error',
      title: result.status === 'permission-denied' ? 'Permiso denegado' : 'Error',
      message: result.message ?? 'No se pudo tomar la foto.',
    });
  }, [addPhotos, form.photoUris]);

  const handlePickImage = useCallback(async () => {
    const currentCount = (form.photoUris || []).length;
    // Math.max(0): con el tope alcanzado NO se abre el picker. Con max(1) se abría, el usuario
    // elegía una 7ª foto y addPhotos la recortaba en silencio — parecía un bug de guardado.
    const availableSlots = Math.max(0, MAX_TREE_PHOTOS - currentCount);
    if (availableSlots <= 0) {
      showAlert({
        variant: 'warning',
        title: 'Límite de fotos',
        message: `Ya tienes ${MAX_TREE_PHOTOS} fotos. Elimina una para agregar otra.`,
      });
      return;
    }
    // Selección múltiple blindada + resize/recompresión (OOM) vía servicio compartido.
    const result = await pickPhotosFromGallery(availableSlots);
    if (result.status === 'ok') {
      addPhotos(result.uris.slice(0, availableSlots));
      return;
    }
    if (result.status === 'canceled') return;
    showAlert({
      variant: 'error',
      title: result.status === 'permission-denied' ? 'Permiso denegado' : 'Error',
      message: result.message ?? 'No se pudieron cargar las fotos.',
    });
  }, [addPhotos, form.photoUris]);

  // Recupera el resultado pendiente de CUALQUIER picker (cámara o galería) tras recreación de la
  // MainActivity en Android (memoria baja al volver de WhatsApp): al remontar la pantalla se drena
  // el resultado con `getPendingResultAsync` y se agregan las fotos que se hubieran perdido.
  // El ref evita reentradas mientras la recuperación async está en curso.
  const isConsumingPendingRef = useRef(false);
  const consumePendingPickerOnFocus = useCallback(async () => {
    if (isConsumingPendingRef.current) return;
    if (!(await hasRecentPendingPicker())) return;
    isConsumingPendingRef.current = true;
    try {
      const result = await consumePendingPickerPhotos();
      if (result.status === 'ok') {
        addPhotos(result.uris);
      } else if (result.status !== 'canceled' && result.message) {
        showAlert({ variant: 'error', title: 'Error', message: result.message });
      }
    } finally {
      isConsumingPendingRef.current = false;
    }
  }, [addPhotos]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const task = InteractionManager.runAfterInteractions(() => {
        if (isActive) consumePendingPickerOnFocus();
      });
      return () => {
        isActive = false;
        task.cancel?.();
      };
    }, [consumePendingPickerOnFocus]),
  );

  const handleSaveDraft = useCallback(async () => {
    // Árbol respaldado por servidor: no se guarda borrador (botón oculto). Guard defensivo antes del
    // lock para no dejar el formulario bloqueado si una ruta futura invoca esto igual.
    if (isServerBackedEdit) return;
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const locationValidation = await validateCurrentFormLocation();
      if (!locationValidation.ok) {
        showAlert({ variant: 'error', title: 'Error', message: locationValidation.message });
        return;
      }

      const freshCode = await resolveFreshCode(activeDraftId);

      if (isEditMode && localTreeId) {
        await updateLocalTree(localTreeId, form, freshCode, { isDraft: true, preserveCode });
        showAlert({
          variant: 'success',
          title: 'Cambios Guardados',
          message: 'Los cambios se han guardado localmente.',
          onClose: () => navigation.navigate('MyRecords', { initialTab: 'draft' }),
        });
      } else {
        const newId = await saveLocalTree(form, freshCode, { isDraft: true });
        setActiveDraftId(newId);
        showAlert({
          variant: 'success',
          title: 'Borrador Guardado',
          message: 'Los datos se han guardado localmente.',
          onClose: () => navigation.navigate('MyRecords', { initialTab: 'draft' }),
        });
      }
    } catch (error) {
      console.error('Error saving draft:', error);
      showAlert({
        variant: 'error',
        title: 'Error',
        message: 'No se pudo guardar los cambios.',
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }, [isEditMode, localTreeId, form, activeDraftId, preserveCode, isServerBackedEdit]);

  const handleSubmit = async () => {
    // Validadores estrictos (regex-anclados): "abc", "0", "-3" o "1e5" pasaban el chequeo de
    // "string no vacío" y llegaban al backend como parseFloat(...)||0.
    const isIntegerInRange = (value: unknown, min: number, max: number) => {
      const text = String(value ?? '').trim();
      if (!/^\d+$/.test(text)) return false;
      const numericValue = Number(text);
      return numericValue >= min && numericValue <= max;
    };
    const isNonNegativeDecimal = (value: unknown) => {
      const text = String(value ?? '').trim().replace(',', '.');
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
      { keyPath: 'familia', label: 'Familia', step: 1 },
      { keyPath: 'especie', label: 'Especie', step: 1 },
      { keyPath: 'nombreComun', label: 'Nombre común', step: 1 },
      {
        // Sin este mínimo aquí, un árbol offline con menos fotos se guardaba bien y luego el
        // sync fallaba con "Se requieren al menos 5 fotos" en CADA reintento hasta agotarlos.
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
        keyPath: 'alturaComercial',
        label: 'Altura comercial',
        step: 2,
        isMissing: (source: RegisterTreeForm) => !isPositiveDecimal(source.alturaComercial),
      },
      {
        keyPath: 'bifurcaciones',
        label: 'Bifurcaciones en raíz',
        step: 2,
        // Rango 0-10: el servidor acepta 0 como valor válido. Vacío sigue faltando.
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
      // Fitosanitario y riesgos granulares: un solo item agrupado no dejaba ver CUAL falta ni
      // permitia saltar al campo, porque el modal de faltantes navega por (step, keyPath).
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

    // Regla del backend re-chequeada EN SUBMIT (no solo en la transición de step): con salto al
    // campo ofensor, igual que el modal de faltantes.
    const alturaTotalValue = parsePositiveDecimal(form.alturaTotal);
    const alturaComercialValue = parsePositiveDecimal(form.alturaComercial);
    if (alturaTotalValue !== null && alturaComercialValue !== null && alturaComercialValue > alturaTotalValue) {
      handleGoToField({ keyPath: 'alturaComercial', label: 'Altura comercial', step: 2 });
      showAlert({
        variant: 'error',
        title: 'Altura inválida',
        message: 'La altura total debe ser mayor o igual a la altura comercial.',
      });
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

  const handlePipelineSubmit = async () => {
    if (specializedRole === 'georreferencial') {
      const locationValidation = await validateCurrentFormLocation();
      if (!locationValidation.ok) {
        showAlert({ variant: 'error', title: 'Error', message: (locationValidation as any).message });
        return;
      }
      
      const newQueueId = Date.now().toString();
      const newItem: TreeQueueItem = {
        queueId: newQueueId,
        form: { ...form },
        stage: 'queued' as const,
        label: form.nombreComun || 'Árbol ' + newQueueId.slice(-4),
        completedSections: { georreferencial: true, dasometrico: false, fitosanitario: false },
        activeEditors: [],
        createdAt: Date.now()
      };
      
      useCollabStore.getState().pushToQueue(newItem);
      CollabManager.sendMessage({ type: 'QUEUE_PUSH', data: { item: newItem } });
      
      showAlert({ variant: 'success', title: 'Árbol a la cola', message: 'Se ha añadido el árbol a la cola colaborativa.' });
      
      setForm(createDefaultForm());
      setStep(0);
    } else {
      const queueId = useCollabStore.getState().activeQueueId;
      if (queueId) {
        useCollabStore.getState().markSectionComplete(queueId, specializedRole!);
        CollabManager.sendMessage({ type: 'QUEUE_SECTION_DONE', data: { queueId, role: specializedRole! } });
        CollabManager.sendMessage({ type: 'QUEUE_EDIT_END', data: { queueId, editor: useCollabStore.getState().myName } });
        useCollabStore.getState().setActiveQueueId(null);
        
        showAlert({ variant: 'success', title: 'Sección completada', message: 'Has terminado tu parte para este árbol.' });
        setForm(createDefaultForm());
        setStep(0);
      } else {
        showAlert({ variant: 'warning', title: 'Atención', message: 'No tienes ningún árbol activo en la cola.' });
      }
    }
  };

  const onFinalSubmit = pipelineMode ? handlePipelineSubmit : handleSubmit;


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

  const currentStepId = stepItems[step]?.id;

  // Keep-alive de steps LIVIANOS (medición/fitosanitario/riesgos): quedan montados ocultos
  // (display:none) para que navegar a ellos sea instantáneo (sin unmount+mount del árbol) y frozen
  // mientras están inactivos (React.memo).
  const [mountedLightSteps, setMountedLightSteps] = useState<Set<string>>(() => new Set());
  const markStepMounted = useCallback((id: string) => {
    setMountedLightSteps(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  // Fallback: si el usuario llega a un step liviano antes de que el pre-montaje lo alcance, se monta ya.
  useEffect(() => {
    if (KEEP_ALIVE_STEP_IDS.includes(currentStepId)) markStepMounted(currentStepId);
  }, [currentStepId, markStepMounted]);

  // Pre-montaje EN SEGUNDO PLANO: el usuario suele tardar segundos/minutos en avanzar del step 1, así
  // que cuando el hilo JS queda libre (requestIdleCallback) se montan los steps livianos de a uno,
  // escalonados, para que ya estén listos y "no se sientan" al llegar. No bloquea el arranque: el primer
  // step ya se pintó.
  useEffect(() => {
    if (!isReady) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // requestIdleCallback (con timeout de respaldo) en vez de InteractionManager (deprecado): arranca el
    // pre-montaje cuando el hilo JS queda libre, o a los 800ms como máximo si nunca queda del todo ocioso.
    const idle = requestIdleCallback(
      () => {
        KEEP_ALIVE_STEP_IDS.forEach((id, i) => {
          timers.push(setTimeout(() => markStepMounted(id), i * WARMUP_STAGGER_MS));
        });
      },
      { timeout: 800 },
    );
    return () => {
      cancelIdleCallback(idle);
      timers.forEach(clearTimeout);
    };
  }, [isReady, markStepMounted]);

  const handleSelectTreeQueue = (queueId: string) => {
    useCollabStore.getState().setActiveQueueId(queueId);
    const item = useCollabStore.getState().treeQueue.find(i => i.queueId === queueId);
    if (item) {
      setForm(item.form);
      setStep(0);
      CollabManager.sendMessage({ type: 'QUEUE_EDIT_START', data: { queueId, editor: useCollabStore.getState().myName } });
    }
  };

  const handleBatchSave = async () => {
    if (networkRole !== 'master') return;
    const treeQueue = useCollabStore.getState().treeQueue;

    if (treeQueue.length === 0) {
        showAlert({ variant: 'warning', title: 'Cola Vacía', message: 'No hay árboles para guardar.' });
        return;
    }

    setIsSubmitting(true);
    let savedCount = 0;
    let draftCount = 0;

    try {
        for (const item of treeQueue) {
            const isComplete = item.completedSections.georreferencial && item.completedSections.dasometrico && item.completedSections.fitosanitario;
            const freshCode = await resolveLocalTreeCode(item.form.lat, item.form.lng, { tenantId: await StorageService.getSelectedTenantId() });
            const finalCode = freshCode || { googleCode: '', googleCodeSuffix: null, codigoFinal: '', allLocalOccupiedSuffixes: [], pendingLocalOccupiedSuffixes: [] };
            
            const formToSubmit = { ...item.form };
            const obs = useCollabStore.getState().observations;
            if (obs && obs.length > 0) {
                const obsText = obs.map(o => o.text).join(', ');
                formToSubmit.comentario = formToSubmit.comentario ? `${formToSubmit.comentario}, ${obsText}` : obsText;
            }

            await saveLocalTree(formToSubmit, finalCode, { isDraft: !isComplete });
            if (isComplete) savedCount++;
            else draftCount++;
        }

        CollabManager.sendMessage({ type: 'BATCH_SAVE', data: { savedCount, draftCount } });
        useCollabStore.getState().clearQueue();
        useCollabStore.getState().clearObservations();
        setForm(createDefaultForm());
        setStep(0);
        
        showAlert({ variant: 'success', title: 'Lote Guardado', message: `Se han guardado ${savedCount} completos y ${draftCount} borradores.` });

    } catch (e) {
        showAlert({ variant: 'error', title: 'Error', message: 'Ocurrió un error al guardar los árboles.' });
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
      <HeaderBar
        onMenu={onToggleDrawer}
        onBack={() => navigation.goBack()}
        title={isEditMode ? 'Editar Árbol Local' : 'Registro de Árbol'}
        rightAction={
          <TouchableOpacity onPress={() => setCollabModalVisible(true)}>
            <MaterialCommunityIcons 
              name={networkRole !== 'none' ? 'account-group' : 'account-group-outline'} 
              size={26} 
              color={networkRole !== 'none' ? colors.primary.green : colors.primary.white} 
            />
          </TouchableOpacity>
        }
      />
      
      <TreeQueueBar onSelectTree={handleSelectTreeQueue} onBatchSave={handleBatchSave} />

      {isReady && (
        <>

      <Stepper
        step={step}
        total={total}
        stepItems={stepItems}
        onSwipeNext={nextWithLocationValidation}
        onSwipePrev={prev}
        onStepPress={handleStepPress}
      />

      {catalogStatus !== 'ready' ? (
        // Gate offline-first: bloquea el formulario hasta tener catálogos locales listos. Evita
        // spinners por step y consultas online; guía a preparar el tenant o reintentar.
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
      <KeyboardAvoidingView
        style={{ flex: 1, width: '100%', maxWidth: isTablet ? '90%' : 800, alignSelf: 'center', marginTop: isTablet ? spacing.lg : 0 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, paddingBottom: spacing.lg + 40 }}
          keyboardShouldPersistTaps="handled"
        >
        {currentStepId === 'location' && (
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
            useOnlineCatalogs={useOnlineCatalogs === true}
            isEditMode={isEditMode}
            onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(0, fieldKey, y)}
          />
        )}
        {currentStepId === 'info' && (
          <StepGeneral
            form={form}
            setPicker={setPicker}
            setF={setF}
            onTakePhoto={handleTakePhoto}
            onPickImage={handlePickImage}
            onRequestPhotoMenu={(index: number) => setPhotoMenuIndex(index)}
            onRequestPhotoView={(index: number) => setPhotoViewerIndex(index)}
            hideRegistrationStatus={fromCorrection}
            isServerBackedEdit={isServerBackedEdit}
            searchMode={searchMode}
            setSearchMode={setSearchMode}
            onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(1, fieldKey, y)}
          />
        )}
        {mountedLightSteps.has('measure') && (
          <View style={{ display: currentStepId === 'measure' ? 'flex' : 'none' }}>
            <FrozenStep active={currentStepId === 'measure'}>
              <StepAdvanceMeasurement
                form={form}
                setF={setF}
                setPicker={setPicker}
                useOnlineCatalogs={useOnlineCatalogs === true}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(2, fieldKey, y)}
              />
            </FrozenStep>
          </View>
        )}
        {mountedLightSteps.has('phyto') && (
          <View style={{ display: currentStepId === 'phyto' ? 'flex' : 'none' }}>
            <FrozenStep active={currentStepId === 'phyto'}>
              <StepPhytosanitary
                form={form}
                setF={setF}
                setPicker={setPicker}
                setForm={setForm}
                useOnlineCatalogs={useOnlineCatalogs === true}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(3, fieldKey, y)}
              />
            </FrozenStep>
          </View>
        )}
        {mountedLightSteps.has('risk') && (
          <View style={{ display: currentStepId === 'risk' ? 'flex' : 'none' }}>
            <FrozenStep active={currentStepId === 'risk'}>
              <StepRisks
                form={form}
                setF={setF}
                setPicker={setPicker}
                setForm={setForm}
                useOnlineCatalogs={useOnlineCatalogs === true}
                onFieldLayout={(fieldKey: string, y: number) => registerFieldLayout(4, fieldKey, y)}
              />
            </FrozenStep>
          </View>
        )}
        {currentStepId === 'review' && (
          pipelineMode && specializedRole ? (
            <PipelineReviewStep form={form} role={specializedRole} />
          ) : (
            <StepReview form={form} />
          )
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Footer con acciones */}
      <FooterActions
        step={step}
        totalSteps={total}
        onPrevious={prev}
        onNext={nextWithLocationValidation}
        onSaveDraft={handleSaveDraft}
        onSubmit={onFinalSubmit}
        disabled={isSubmitting}
        allowSaveDraft={!isServerBackedEdit}
      />
        </>
      )}

      {/* Modales reutilizables */}
      <OptionSelectModal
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
      {/* Los editores/visor de foto usan Reanimated (worklets + gestos). Se montan SOLO cuando se usan:
          antes se renderizaban siempre y sus hooks corrían en cada entrada a la pantalla aunque no
          hubiera ninguna foto abierta. Al desmontarlos se resetea zoom/recorte, que es lo deseable. */}
      {activePhotoMarker?.mode === 'pin' && (
        <PhotoMarkerEditorModal
          visible
          sourceUri={activePhotoMarker.uri}
          onSaveMarked={handleSaveEditedPhoto}
          onCancel={handleCancelPhotoMarker}
          onError={handlePhotoMarkerError}
        />
      )}
      {activePhotoMarker?.mode === 'crop' && (
        <CropEditorModal
          visible
          sourceUri={activePhotoMarker.uri}
          onSave={handleSaveEditedPhoto}
          onCancel={handleCancelPhotoMarker}
          onError={handlePhotoMarkerError}
        />
      )}
      <PhotoActionsSheet
        visible={photoMenuIndex !== null}
        onCrop={() => handlePhotoMenuAction('crop')}
        onPin={() => handlePhotoMenuAction('pin')}
        onDelete={() => handlePhotoMenuAction('delete')}
        onSetPrincipal={() => handlePhotoMenuAction('principal')}
        isPrincipal={photoMenuIndex !== null && photoMenuIndex === (form.principalPhotoIndex ?? 0)}
        onClose={() => setPhotoMenuIndex(null)}
      />
      {photoViewerIndex !== null && (
        <PhotoViewerModal
          visible
          uris={form.photoUris || []}
          index={photoViewerIndex}
          onClose={() => setPhotoViewerIndex(null)}
        />
      )}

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

      {/* Confirmación de siguiente árbol colaborativo */}
      {showNextTreePrompt && (
        <ConfirmationAlert
          visible={showNextTreePrompt}
          title="Árbol Registrado"
          message="Árbol guardado con éxito. ¿Deseas registrar un nuevo árbol manteniendo al mismo equipo conectado?"
          onCancel={handleNextTreeCancel}
          onConfirm={handleNextTreeConfirm}
          cancelText="No, finalizar sesión"
          confirmText="Sí, siguiente árbol"
          variant="warning"
        />
      )}

      </>
      )}

      {(!isReady || useOnlineCatalogs === null || isLocating || isSubmitting) && (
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
          <Loader text={!isReady ? "Preparando interfaz..." : undefined} />
        </View>
      )}
      <CollabSessionModal
        visible={collabModalVisible}
        onClose={() => setCollabModalVisible(false)}
      />

      <FloatingObservationButton />
    </View>
  );
}

export default function RegisterTreeScreen(props: any) {
  const blocksRegistration = useTenantPreparationStore(selectBlocksRegistration);
  // Solo puede pasar de bloqueado a desbloqueado: si la preparación arranca con el formulario ya
  // abierto (p. ej. el usuario fue a Configuración y volvió), no se desmonta para no perder lo escrito.
  const [gated, setGated] = useState(blocksRegistration);
  useEffect(() => {
    if (!blocksRegistration) setGated(false);
  }, [blocksRegistration]);

  // Tenant ya preparado antes: se puede registrar con los catálogos actuales, pero se avisa.
  useEffect(() => {
    const { status, hadPreviousPreparation } = useTenantPreparationStore.getState();
    if (status === 'running' && hadPreviousPreparation) {
      showAlert({
        variant: 'warning',
        title: 'Preparación en curso',
        message:
          'Se están actualizando los datos del tenant. Puedes registrar con los catálogos actuales; los cambios llegarán al terminar.',
      });
    }
  }, []);

  if (gated) {
    return (
      <TenantPreparationGate
        onMenu={() => props.onToggleDrawer?.()}
        onBack={() => props.navigation.goBack()}
        onOpenSettings={() => props.navigation.navigate('Settings')}
      />
    );
  }

  return (
    <CollabProvider>
      <RegisterCatalogsProvider>
        <RegisterTreeContent {...props} />
      </RegisterCatalogsProvider>
    </CollabProvider>
  );
}
