import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  InteractionManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { showAlert, showConfirm } from '@components/Alerts';
import PhotoViewerModal from '@components/photoEditing/PhotoViewerModal';
import type { RootStackParamList } from '@navigation/AppNavigator';
import {
  capturePhotoFromCamera,
  consumePendingPickerPhotos,
  hasRecentPendingPicker,
  pickPhotosFromGallery,
  type PickResult,
} from '@services/treePhotoPicker';
import { colors, spacing } from '@styles/theme';
import { scale } from '@styles/utils';
import { haversineMeters } from '@utils/distanceUtils';
import { hasInternetConnection } from '@utils/networkService';
import {
  checkReportEligibility,
  fetchProblemCatalog,
  MissingReportPhotoError,
  recordSentReport,
  submitCitizenReport,
  type ProblemCatalogCategory,
} from '../../data/citizenReportService';
import {
  isReportableTreeId,
  mapReportError,
  REPORT_LIMITS,
  sanitizeNameInput,
  validateCitizenForm,
  validateContact,
} from '../../domain/reportRules';
import { reportUi, styles } from './CitizenReportScreen.styles';

type CitizenReportRoute = RouteProp<RootStackParamList, 'CitizenReport'>;
type SectionKey = 'problemas' | 'descripcion' | 'fotos' | 'contacto';

/** Distancia a partir de la cual se avisa que quizá no es el árbol correcto (solo informativo). */
const FAR_FROM_TREE_METERS = 200;
const LAST_POSITION_MAX_AGE_MS = 2 * 60 * 1000;

const CitizenReportScreen: React.FC = () => {
  const route = useRoute<CitizenReportRoute>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { treeId, treeCode, specieName, treeLat, treeLng } = route.params;

  const [catalog, setCatalog] = useState<ProblemCatalogCategory[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [descripcion, setDescripcion] = useState('');
  const [nombre, setNombre] = useState('');
  const [contacto, setContacto] = useState('');
  const [contactTouched, setContactTouched] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const scrollRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Partial<Record<SectionKey, number>>>({});
  const submittingRef = useRef(false);
  /** El último envío terminó por red o timeout: el servidor pudo haberlo recibido. */
  const ambiguousRef = useRef(false);
  /** Salida permitida sin confirmar (tras enviar con éxito). */
  const allowLeaveRef = useRef(false);
  const consumingPendingRef = useRef(false);

  const hasContent =
    selectedIds.length > 0 ||
    descripcion.trim().length > 0 ||
    nombre.trim().length > 0 ||
    contacto.trim().length > 0 ||
    photos.length > 0;
  const hasContentRef = useRef(hasContent);
  hasContentRef.current = hasContent;

  const validation = useMemo(
    () => validateCitizenForm({ problemIds: selectedIds, descripcion, nombre, contacto, photoCount: photos.length }),
    [selectedIds, descripcion, nombre, contacto, photos.length],
  );
  const contactError = showErrors || contactTouched ? validateContact(contacto) : null;
  const remainingPhotos = REPORT_LIMITS.maxPhotos - photos.length;

  // ---- Catálogo ----

  const loadCatalog = useCallback(async (force = false) => {
    setCatalogStatus('loading');
    try {
      const data = await fetchProblemCatalog({ force });
      setCatalog(data);
      // Descarta selecciones que el catálogo ya no ofrece.
      const validIds = new Set(data.flatMap((category) => category.tipos.map((tipo) => tipo.id)));
      setSelectedIds((current) => current.filter((id) => validIds.has(id)));
      setCatalogStatus('ready');
    } catch {
      setCatalogStatus('error');
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const toggleProblem = useCallback((id: number) => {
    setSelectedIds((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }, []);

  // ---- Distancia al árbol (informativa; no pide permiso de ubicación) ----

  useEffect(() => {
    if (typeof treeLat !== 'number' || typeof treeLng !== 'number') return;
    let cancelled = false;
    (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== 'granted') return;
        const position =
          (await Location.getLastKnownPositionAsync({ maxAge: LAST_POSITION_MAX_AGE_MS })) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (cancelled || !position) return;
        setDistance(
          Math.round(haversineMeters([position.coords.longitude, position.coords.latitude], [treeLng, treeLat])),
        );
      } catch {
        // Sin GPS: la distancia solo es una ayuda.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [treeLat, treeLng]);

  // ---- Fotos ----

  const addPhotos = useCallback((uris: string[]) => {
    setPhotos((current) => Array.from(new Set([...current, ...uris])).slice(0, REPORT_LIMITS.maxPhotos));
  }, []);

  const applyPickResult = useCallback(
    (result: PickResult) => {
      if (result.status === 'ok') {
        addPhotos(result.uris);
      } else if (result.status !== 'canceled' && result.message) {
        showAlert({ variant: 'error', title: 'Fotos', message: result.message });
      }
    },
    [addPhotos],
  );

  const runPicker = useCallback(
    async (pick: () => Promise<PickResult>) => {
      if (picking || remainingPhotos <= 0) return;
      setPicking(true);
      try {
        applyPickResult(await pick());
      } finally {
        setPicking(false);
      }
    },
    [applyPickResult, picking, remainingPhotos],
  );

  const handleCamera = () => runPicker(() => capturePhotoFromCamera('citizenReport'));
  const handleGallery = () => runPicker(() => pickPhotosFromGallery(remainingPhotos, 'citizenReport'));
  const removePhoto = (uri: string) => setPhotos((current) => current.filter((value) => value !== uri));

  // Android puede destruir la Activity mientras la cámara está abierta: al volver se recupera la foto.
  const consumePendingOnFocus = useCallback(async () => {
    if (consumingPendingRef.current) return;
    if (!(await hasRecentPendingPicker('citizenReport'))) return;
    consumingPendingRef.current = true;
    try {
      applyPickResult(await consumePendingPickerPhotos({ owner: 'citizenReport' }));
    } finally {
      consumingPendingRef.current = false;
    }
  }, [applyPickResult]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const task = InteractionManager.runAfterInteractions(() => {
        if (active) consumePendingOnFocus();
      });
      return () => {
        active = false;
        task.cancel?.();
      };
    }, [consumePendingOnFocus]),
  );

  // ---- Teclado y desplazamiento ----

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const rememberOffset = (key: SectionKey) => (event: { nativeEvent: { layout: { y: number } } }) => {
    sectionOffsets.current[key] = event.nativeEvent.layout.y;
  };

  /** Lleva la sección al borde superior para que el teclado no tape el campo. */
  const scrollToSection = useCallback((key: SectionKey) => {
    setTimeout(() => {
      const y = sectionOffsets.current[key];
      if (typeof y === 'number') scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
    }, 180);
  }, []);

  // ---- Salida con datos sin enviar ----

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (allowLeaveRef.current) return;
      if (submittingRef.current) {
        event.preventDefault();
        return;
      }
      if (!hasContentRef.current) return;
      event.preventDefault();
      showConfirm({
        title: 'Descartar reporte',
        message: 'Se perderán las fotos y los datos que ingresaste.',
        confirmText: 'Descartar',
        cancelText: 'Seguir editando',
        variant: 'warning',
      }).then((confirmed) => {
        if (!confirmed) return;
        allowLeaveRef.current = true;
        navigation.dispatch(event.data.action);
      });
    });
    return unsubscribe;
  }, [navigation]);

  const leaveScreen = useCallback(() => {
    allowLeaveRef.current = true;
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('MainTabs', { screen: 'Map' });
  }, [navigation]);

  const finishWithSuccess = useCallback(
    (message: string) => {
      allowLeaveRef.current = true;
      showAlert({ variant: 'success', title: 'Reporte enviado', message, buttonText: 'Listo', onClose: leaveScreen });
    },
    [leaveScreen],
  );

  // ---- Envío ----

  const handleSubmit = async () => {
    if (submittingRef.current) return;
    Keyboard.dismiss();

    if (!validation.ok) {
      setShowErrors(true);
      const firstField = (['problemas', 'descripcion', 'fotos', 'nombre', 'contacto'] as const).find(
        (field) => validation.errors[field],
      );
      if (firstField) scrollToSection(firstField === 'nombre' ? 'contacto' : firstField);
      showAlert({ variant: 'warning', title: 'Revisa tu reporte', message: validation.firstError ?? '' });
      return;
    }
    if (!isReportableTreeId(treeId)) {
      showAlert({
        variant: 'error',
        title: 'No se puede reportar',
        message: 'Este árbol todavía no está registrado en el servidor.',
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setProgress(null);
    try {
      if (!(await hasInternetConnection())) {
        showAlert({
          variant: 'warning',
          title: 'Sin conexión',
          message: 'Necesitas internet para enviar el reporte. Tus datos y fotos se conservan en esta pantalla.',
        });
        return;
      }
      const eligibility = await checkReportEligibility(treeId);
      if (!eligibility.ok) {
        showAlert({ variant: 'warning', title: 'No se puede enviar', message: eligibility.message });
        return;
      }

      const report = await submitCitizenReport(
        {
          treeId,
          problemIds: selectedIds,
          descripcion: descripcion.trim() || undefined,
          nombreReportante: nombre.trim() || undefined,
          contactoReportante: contacto.trim() || undefined,
          photoUris: photos,
        },
        { onProgress: setProgress },
      );
      ambiguousRef.current = false;
      await recordSentReport(treeId, report.id);
      finishWithSuccess(
        `Tu reporte N.º ${report.id} fue enviado. El equipo municipal lo revisará pronto. ¡Gracias por cuidar el arbolado!`,
      );
    } catch (error) {
      if (error instanceof MissingReportPhotoError) {
        showAlert({ variant: 'error', title: 'Foto no disponible', message: error.message });
        return;
      }
      const mapped = mapReportError(error, { ambiguousRetry: ambiguousRef.current });
      if (mapped.alreadyReceived) {
        ambiguousRef.current = false;
        await recordSentReport(treeId, 0);
        finishWithSuccess('Tu reporte ya había llegado al servidor. ¡Gracias por cuidar el arbolado!');
        return;
      }
      if (mapped.kind === 'offline') ambiguousRef.current = true;
      // El servidor ya tiene un reporte de este árbol desde este teléfono: no volver a subir fotos.
      if (mapped.code === 'treeCooldown' || mapped.code === 'duplicateOpenReport') {
        await recordSentReport(treeId, 0);
      }
      if (mapped.kind === 'refresh') loadCatalog(true);
      showAlert({
        variant: mapped.kind === 'offline' || mapped.kind === 'retryable' ? 'warning' : 'error',
        title: mapped.kind === 'offline' ? 'Sin conexión' : 'No se pudo enviar',
        message: mapped.message,
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setProgress(null);
    }
  };

  const submitLabel = !submitting
    ? 'Enviar reporte'
    : progress === null
      ? 'Preparando fotos…'
      : progress >= 1
        ? 'Procesando…'
        : `Enviando… ${Math.round(progress * 100)} %`;

  const isFar = distance !== null && distance > FAR_FROM_TREE_METERS;

  return (
    <View style={styles.container}>
      <View style={[styles.headerBar, { paddingTop: insets.top + spacing.base, minHeight: insets.top + scale(56) }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <MaterialIcons name="arrow-back" size={scale(20)} color={reportUi.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} pointerEvents="none">
          Reportar un problema
        </Text>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scale(32) + keyboardHeight }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            <View style={styles.treeHeader}>
              <View style={styles.treeIcon}>
                <MaterialCommunityIcons name="tree" size={scale(22)} color={reportUi.accent} />
              </View>
              <View style={styles.treeInfo}>
                <Text style={styles.treeLabel}>Árbol reportado</Text>
                <View style={styles.treeTitleRow}>
                  <Text style={styles.treeCode}>{treeCode || 'Sin código'}</Text>
                  {!!specieName && specieName !== 'N/A' && (
                    <Text style={styles.treeSpecie} numberOfLines={1}>{specieName}</Text>
                  )}
                </View>
                {distance !== null && (
                  <Text style={[styles.treeDistance, { color: isFar ? reportUi.warning : reportUi.textSubtle }]}>
                    {isFar
                      ? `Estás a unos ${distance} m de este árbol: verifica que sea el correcto.`
                      : `Estás a unos ${distance} m del árbol.`}
                  </Text>
                )}
              </View>
            </View>

            {/* Problemas */}
            <View style={styles.section} onLayout={rememberOffset('problemas')}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionStep}><Text style={styles.sectionStepText}>1</Text></View>
                <Text style={styles.sectionTitle}>¿Qué observas?</Text>
              </View>
              <Text style={styles.sectionHint}>Marca uno o varios problemas.</Text>
              {catalogStatus === 'loading' && catalog.length === 0 && (
                <View style={styles.stateBox}>
                  <ActivityIndicator color={reportUi.textMuted} />
                  <Text style={styles.stateText}>Cargando la lista de problemas…</Text>
                </View>
              )}
              {catalogStatus === 'error' && catalog.length === 0 && (
                <TouchableOpacity style={styles.stateBox} onPress={() => loadCatalog(true)} activeOpacity={0.7}>
                  <MaterialIcons name="refresh" size={scale(18)} color={reportUi.textMuted} />
                  <Text style={styles.stateText}>
                    No se pudo cargar la lista. Toca para reintentar, o describe el problema abajo.
                  </Text>
                </TouchableOpacity>
              )}
              {catalog.map((category) => (
                <View key={category.idCategoria} style={styles.categoryBlock}>
                  <Text style={styles.categoryTitle}>{category.categoria}</Text>
                  <View style={styles.chipWrap}>
                    {category.tipos.map((tipo) => {
                      const selected = selectedIds.includes(tipo.id);
                      return (
                        <TouchableOpacity
                          key={tipo.id}
                          style={[styles.chip, selected && styles.chipSelected]}
                          onPress={() => toggleProblem(tipo.id)}
                          activeOpacity={0.75}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selected }}
                        >
                          {selected && <MaterialIcons name="check" size={scale(14)} color={colors.primary.dark} />}
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{tipo.descripcion}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))}
              {showErrors && !!validation.errors.problemas && (
                <Text style={styles.fieldError}>{validation.errors.problemas}</Text>
              )}
            </View>

            {/* Descripción */}
            <View style={styles.section} onLayout={rememberOffset('descripcion')}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionStep}><Text style={styles.sectionStepText}>2</Text></View>
                <Text style={styles.sectionTitle}>Describe el problema</Text>
              </View>
              <Text style={styles.sectionHint}>
                Opcional si marcaste un problema. Si no está en la lista, descríbelo aquí.
              </Text>
              <TextInput
                style={[styles.input, styles.textArea, showErrors && validation.errors.descripcion && styles.inputError]}
                placeholder="Ej. Una rama grande está a punto de caer sobre la vereda."
                placeholderTextColor={reportUi.inputHint}
                multiline
                maxLength={REPORT_LIMITS.descripcion}
                value={descripcion}
                onChangeText={setDescripcion}
                onFocus={() => scrollToSection('descripcion')}
              />
              <Text style={styles.counter}>
                {descripcion.length}/{REPORT_LIMITS.descripcion}
              </Text>
            </View>

            {/* Fotos */}
            <View style={styles.section} onLayout={rememberOffset('fotos')}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionStep}><Text style={styles.sectionStepText}>3</Text></View>
                <Text style={styles.sectionTitle}>Fotos del problema</Text>
                <View style={[styles.photoCounter, photos.length >= REPORT_LIMITS.minPhotos && styles.photoCounterReady]}>
                  <Text
                    style={[
                      styles.photoCounterText,
                      photos.length >= REPORT_LIMITS.minPhotos && styles.photoCounterTextReady,
                    ]}
                  >
                    {photos.length}/{REPORT_LIMITS.maxPhotos}
                  </Text>
                </View>
              </View>
              <Text style={styles.sectionHint}>
                Entre {REPORT_LIMITS.minPhotos} y {REPORT_LIMITS.maxPhotos} fotos donde se vea el problema.
              </Text>
              <View style={styles.photoRow}>
              <View style={styles.photoGrid}>
                {photos.map((uri, index) => (
                  <View key={uri} style={styles.photoThumbWrapper}>
                    <TouchableOpacity activeOpacity={0.85} onPress={() => setViewerIndex(index)}>
                      <Image source={{ uri }} style={styles.photoThumb} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.photoRemove}
                      onPress={() => removePhoto(uri)}
                      hitSlop={8}
                      accessibilityLabel={`Quitar foto ${index + 1}`}
                    >
                      <MaterialIcons name="close" size={scale(13)} color={reportUi.accent} />
                    </TouchableOpacity>
                  </View>
                ))}
                {Array.from({ length: Math.max(0, REPORT_LIMITS.minPhotos - photos.length) }).map((_, index) => (
                  <View key={`slot-${index}`} style={styles.photoSlot}>
                    <MaterialIcons name="add-a-photo" size={scale(20)} color={reportUi.textSubtle} />
                  </View>
                ))}
              </View>
              </View>
              <View style={styles.photoButtons}>
                <TouchableOpacity
                  style={[styles.photoButton, (remainingPhotos <= 0 || picking) && styles.disabled]}
                  onPress={handleCamera}
                  disabled={remainingPhotos <= 0 || picking || submitting}
                  activeOpacity={0.75}
                >
                  <MaterialIcons name="photo-camera" size={scale(18)} color={reportUi.accent} />
                  <Text style={styles.photoButtonText}>Tomar foto</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.photoButton, (remainingPhotos <= 0 || picking) && styles.disabled]}
                  onPress={handleGallery}
                  disabled={remainingPhotos <= 0 || picking || submitting}
                  activeOpacity={0.75}
                >
                  <MaterialIcons name="photo-library" size={scale(18)} color={reportUi.accent} />
                  <Text style={styles.photoButtonText}>Galería</Text>
                </TouchableOpacity>
              </View>
              {picking && (
                <View style={[styles.notice, styles.noticeOk]}>
                  <ActivityIndicator size="small" color={reportUi.accent} />
                  <Text style={[styles.noticeText, { color: reportUi.accent }]}>Preparando fotos…</Text>
                </View>
              )}
              {showErrors && !!validation.errors.fotos && <Text style={styles.fieldError}>{validation.errors.fotos}</Text>}
            </View>

            {/* Datos de contacto */}
            <View style={styles.section} onLayout={rememberOffset('contacto')}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionStep}><Text style={styles.sectionStepText}>4</Text></View>
                <Text style={styles.sectionTitle}>Tus datos</Text>
              </View>
              <Text style={styles.sectionHint}>Opcional. Solo si quieres que el equipo te contacte.</Text>
              <View style={styles.fieldRow}>
                <View style={styles.field}>
                  <Text style={styles.inputLabel}>Nombre</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="María Pérez"
                    placeholderTextColor={reportUi.inputHint}
                    value={nombre}
                    onChangeText={(text) => setNombre(sanitizeNameInput(text))}
                    onFocus={() => scrollToSection('contacto')}
                    autoCapitalize="words"
                    autoComplete="name"
                    maxLength={REPORT_LIMITS.nombre}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.inputLabel}>Teléfono o correo</Text>
                  <TextInput
                    style={[styles.input, !!contactError && styles.inputError]}
                    placeholder="0991234567"
                    placeholderTextColor={reportUi.inputHint}
                    value={contacto}
                    onChangeText={setContacto}
                    onFocus={() => scrollToSection('contacto')}
                    onBlur={() => setContactTouched(true)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={REPORT_LIMITS.contacto}
                  />
                </View>
              </View>
              {!!contactError && <Text style={styles.fieldError}>{contactError}</Text>}
              <View style={styles.privacyNote}>
                <MaterialIcons name="lock-outline" size={scale(14)} color={reportUi.textSubtle} />
                <Text style={styles.privacyText}>
                  Solo el personal municipal que atiende el reporte verá tu nombre y contacto.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + scale(12) }]}>
          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.disabled]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            {submitting ? (
              <ActivityIndicator color={colors.primary.dark} />
            ) : (
              <MaterialIcons name="send" size={scale(18)} color={colors.primary.dark} />
            )}
            <Text style={styles.submitText}>{submitLabel}</Text>
          </TouchableOpacity>
          {!submitting && <Text style={styles.submitHint}>Necesitas conexión a internet para enviarlo.</Text>}
        </View>
      </KeyboardAvoidingView>

      {viewerIndex !== null && (
        <PhotoViewerModal
          visible
          uris={photos}
          index={viewerIndex}
          onClose={() => setViewerIndex(null)}
          onIndexChange={setViewerIndex}
        />
      )}
    </View>
  );
};

export default CitizenReportScreen;
