import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { colors } from '@styles/theme';
import { scale } from '@styles/utils';
import type { RootStackParamList } from '@navigation/AppNavigator';
import { ErrorAlert, SuccessAlert, showAlert } from '@components/Alerts';
import {
  MAX_REPORT_PHOTOS,
  MIN_REPORT_PHOTOS,
  ProblemCatalogCategory,
  fetchProblemCatalog,
  getFriendlyReportError,
  submitCitizenReport,
} from '../../data/citizenReportService';

type CitizenReportRoute = RouteProp<RootStackParamList, 'CitizenReport'>;

const FAR_FROM_TREE_METERS = 200;
const MIN_DESCRIPTION_LENGTH = 10;
const MAX_DESCRIPTION_WORDS = 100;
const MAX_DESCRIPTION_CHARS = 1000;
const MAX_NAME_LENGTH = 60;
const MAX_CONTACT_LENGTH = 60;

// Solo letras (con tildes/ñ), espacios y separadores propios de nombres.
const INVALID_NAME_CHARS = /[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s'-]/g;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
// Ecuador: celular/fijo local (0 + 8-9 dígitos) o formato internacional +593.
const PHONE_REGEX = /^(\+593\d{8,9}|0\d{8,9})$/;

const countWords = (text: string): number => {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
};

/** Recorta el texto al máximo de palabras permitido, preservando lo ya escrito. */
const limitToWords = (text: string, maxWords: number): string => {
  const words = text.split(/(\s+)/);
  let wordCount = 0;
  let result = '';
  for (const chunk of words) {
    if (chunk.trim().length > 0) {
      if (wordCount >= maxWords) break;
      wordCount += 1;
    }
    result += chunk;
  }
  return result;
};

const distanceInMeters = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const EARTH_RADIUS_M = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a)));
};

const CitizenReportScreen: React.FC = () => {
  const route = useRoute<CitizenReportRoute>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { treeId, treeCode, specieName, treeLat, treeLng } = route.params;

  const [catalog, setCatalog] = useState<ProblemCatalogCategory[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [selectedProblemIds, setSelectedProblemIds] = useState<Set<number>>(new Set());
  const [descripcion, setDescripcion] = useState('');
  const [nombre, setNombre] = useState('');
  const [contacto, setContacto] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [distanceToTree, setDistanceToTree] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  /**
   * Desplaza el formulario al enfocar los campos del final para que el teclado
   * no los tape. Se hace a mano (y no con KeyboardAwareScrollView) porque esa
   * librería corre sobre worklets de reanimated y disparaba errores de UI thread.
   */
  const scrollToBottomFields = useCallback(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(false);
    try {
      setCatalog(await fetchProblemCatalog());
    } catch {
      setCatalogError(true);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Distancia al árbol (best-effort): valida que el ciudadano esté frente al árbol correcto.
  useEffect(() => {
    if (typeof treeLat !== 'number' || typeof treeLng !== 'number') return;
    let cancelled = false;

    const measureDistance = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;
        setDistanceToTree(
          distanceInMeters(position.coords.latitude, position.coords.longitude, treeLat, treeLng),
        );
      } catch {
        // Sin GPS o módulo no disponible: la distancia es informativa, no bloquea.
      }
    };

    measureDistance();
    return () => {
      cancelled = true;
    };
  }, [treeLat, treeLng]);

  const toggleProblem = (problemId: number) => {
    setSelectedProblemIds(previous => {
      const next = new Set(previous);
      if (next.has(problemId)) next.delete(problemId);
      else next.add(problemId);
      return next;
    });
  };

  const addPhotos = (uris: string[]) => {
    setPhotoUris(previous => {
      const merged = [...previous, ...uris];
      return Array.from(new Set(merged)).slice(0, MAX_REPORT_PHOTOS);
    });
  };

  const handleTakePhoto = useCallback(async () => {
    if (!ImagePicker.launchCameraAsync) {
      showAlert({ variant: 'error', title: 'Cámara no disponible', message: 'Este build no incluye el módulo de cámara.' });
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showAlert({ variant: 'error', title: 'Permiso denegado', message: 'Se necesita permiso para acceder a la cámara.' });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.5 });
    if (!result.canceled && result.assets?.length) {
      addPhotos([result.assets[0].uri]);
    }
  }, []);

  const handlePickImage = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert({ variant: 'error', title: 'Permiso denegado', message: 'Se necesita permiso para acceder a la galería.' });
      return;
    }
    const availableSlots = Math.max(1, MAX_REPORT_PHOTOS - photoUris.length);
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.5,
      allowsMultipleSelection: true,
      selectionLimit: availableSlots,
    });
    if (!result.canceled && result.assets?.length) {
      addPhotos(result.assets.map(asset => asset.uri));
    }
  }, [photoUris.length]);

  const removePhoto = (uri: string) => {
    setPhotoUris(previous => previous.filter(existing => existing !== uri));
  };

  const descriptionWordCount = useMemo(() => countWords(descripcion), [descripcion]);

  const contactoError = useMemo((): string | null => {
    const value = contacto.trim();
    if (value.length === 0) return null;
    if (value.includes('@')) {
      return EMAIL_REGEX.test(value) ? null : 'Correo inválido. Ej: nombre@correo.com';
    }
    const digitsOnly = value.replace(/[\s()-]/g, '');
    return PHONE_REGEX.test(digitsOnly)
      ? null
      : 'Teléfono inválido. Ej: 0991234567 o +593991234567';
  }, [contacto]);

  const validationError = useMemo((): string | null => {
    const hasProblems = selectedProblemIds.size > 0;
    const hasDescription = descripcion.trim().length >= MIN_DESCRIPTION_LENGTH;
    if (!hasProblems && !hasDescription) {
      return `Selecciona al menos un problema o describe lo que observas (mínimo ${MIN_DESCRIPTION_LENGTH} caracteres).`;
    }
    if (descriptionWordCount > MAX_DESCRIPTION_WORDS) {
      return `La descripción no debe superar las ${MAX_DESCRIPTION_WORDS} palabras.`;
    }
    if (contactoError) return contactoError;
    if (photoUris.length < MIN_REPORT_PHOTOS) {
      return `Adjunta al menos ${MIN_REPORT_PHOTOS} fotos del problema (tienes ${photoUris.length}).`;
    }
    return null;
  }, [selectedProblemIds, descripcion, descriptionWordCount, contactoError, photoUris]);

  const handleSubmit = async () => {
    if (validationError) {
      showAlert({ variant: 'warning', title: 'Faltan datos', message: validationError });
      return;
    }
    setSubmitting(true);
    try {
      await submitCitizenReport({
        treeId,
        problemIds: Array.from(selectedProblemIds),
        descripcion: descripcion.trim() || undefined,
        nombreReportante: nombre.trim() || undefined,
        contactoReportante: contacto.trim() || undefined,
        photoUris,
      });
      setSuccessVisible(true);
    } catch (err) {
      setErrorMessage(getFriendlyReportError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuccessClose = () => {
    setSuccessVisible(false);
    navigation.goBack();
  };

  const isFarFromTree = distanceToTree !== null && distanceToTree > FAR_FROM_TREE_METERS;

  return (
    <View style={styles.container}>
      <View style={[styles.headerBar, { paddingTop: insets.top + 8, minHeight: insets.top + 56 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <MaterialIcons name="arrow-back" size={scale(22)} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Reportar Incidencia</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            // Espacio extra al final: deja sitio para que los campos de contacto
            // suban por encima del teclado al hacer scrollToEnd.
            { paddingBottom: insets.bottom + scale(320) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Árbol reportado */}
          <View style={styles.treeCard}>
            <MaterialCommunityIcons name="tree" size={scale(30)} color={colors.primary.green} />
            <View style={styles.treeCardInfo}>
              <Text style={styles.treeCardCode}>{treeCode || treeId}</Text>
              {!!specieName && <Text style={styles.treeCardSpecie}>{specieName}</Text>}
            </View>
          </View>

          {distanceToTree !== null && (
            <View style={[styles.distanceBadge, isFarFromTree && styles.distanceBadgeWarning]}>
              <MaterialIcons
                name={isFarFromTree ? 'warning-amber' : 'my-location'}
                size={scale(16)}
                color={isFarFromTree ? '#92400E' : '#166534'}
              />
              <Text style={[styles.distanceText, isFarFromTree && styles.distanceTextWarning]}>
                {isFarFromTree
                  ? `Estás a ~${distanceToTree} m del árbol. Verifica que sea el correcto.`
                  : `Estás a ~${distanceToTree} m del árbol.`}
              </Text>
            </View>
          )}

          {/* Problemas del catálogo */}
          <Text style={styles.sectionTitle}>¿Qué problema observas?</Text>
          {catalogLoading && <ActivityIndicator color={colors.primary.green} style={styles.catalogLoader} />}
          {catalogError && (
            <TouchableOpacity style={styles.retryBox} onPress={loadCatalog} activeOpacity={0.7}>
              <MaterialIcons name="refresh" size={scale(18)} color={colors.primary.green} />
              <Text style={styles.retryText}>No se pudo cargar el catálogo. Toca para reintentar.</Text>
            </TouchableOpacity>
          )}
          {catalog.map(category => (
            <View key={category.idCategoria} style={styles.categoryBlock}>
              <Text style={styles.categoryTitle}>{category.categoria}</Text>
              <View style={styles.chipContainer}>
                {category.tipos.map(tipo => {
                  const selected = selectedProblemIds.has(tipo.id);
                  return (
                    <TouchableOpacity
                      key={tipo.id}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() => toggleProblem(tipo.id)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {tipo.descripcion}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}

          {/* Descripción libre */}
          <Text style={styles.sectionTitle}>Describe el problema</Text>
          <Text style={styles.sectionHint}>
            Si no encuentras el problema en la lista, descríbelo con tus palabras.
          </Text>
          <TextInput
            style={styles.textArea}
            placeholder="Ej. El árbol tiene una rama a punto de caer sobre la vereda..."
            placeholderTextColor="#94A3B8"
            multiline
            maxLength={MAX_DESCRIPTION_CHARS}
            value={descripcion}
            onFocus={scrollToBottomFields}
            onChangeText={text => setDescripcion(limitToWords(text, MAX_DESCRIPTION_WORDS))}
          />
          <Text
            style={[
              styles.counterText,
              descriptionWordCount >= MAX_DESCRIPTION_WORDS && styles.counterTextLimit,
            ]}
          >
            {descriptionWordCount}/{MAX_DESCRIPTION_WORDS} palabras
          </Text>

          {/* Fotos */}
          <Text style={styles.sectionTitle}>
            Fotos del problema ({photoUris.length}/{MAX_REPORT_PHOTOS})
          </Text>
          <Text style={styles.sectionHint}>Obligatorio: mínimo {MIN_REPORT_PHOTOS} fotos.</Text>
          <View style={styles.photoRow}>
            {photoUris.map(uri => (
              <View key={uri} style={styles.photoThumbWrapper}>
                <Image source={{ uri }} style={styles.photoThumb} />
                <TouchableOpacity style={styles.photoRemove} onPress={() => removePhoto(uri)}>
                  <MaterialIcons name="close" size={scale(14)} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
          <View style={styles.photoButtons}>
            <TouchableOpacity
              style={[styles.photoButton, photoUris.length >= MAX_REPORT_PHOTOS && styles.photoButtonDisabled]}
              onPress={handleTakePhoto}
              disabled={photoUris.length >= MAX_REPORT_PHOTOS}
              activeOpacity={0.7}
            >
              <MaterialIcons name="photo-camera" size={scale(20)} color={colors.primary.green} />
              <Text style={styles.photoButtonText}>Tomar foto</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.photoButton, photoUris.length >= MAX_REPORT_PHOTOS && styles.photoButtonDisabled]}
              onPress={handlePickImage}
              disabled={photoUris.length >= MAX_REPORT_PHOTOS}
              activeOpacity={0.7}
            >
              <MaterialIcons name="photo-library" size={scale(20)} color={colors.primary.green} />
              <Text style={styles.photoButtonText}>Galería</Text>
            </TouchableOpacity>
          </View>

          {/* Datos del reportante (opcionales) */}
          <Text style={styles.sectionTitle}>Tus datos (opcional)</Text>
          <Text style={styles.sectionHint}>
            Solo si quieres que el equipo técnico pueda contactarte.
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Nombre"
            placeholderTextColor="#94A3B8"
            maxLength={MAX_NAME_LENGTH}
            autoCapitalize="words"
            value={nombre}
            onFocus={scrollToBottomFields}
            // Se descartan dígitos y símbolos al escribir: el nombre solo admite texto.
            onChangeText={text => setNombre(text.replace(INVALID_NAME_CHARS, ''))}
          />
          <TextInput
            style={[styles.input, !!contactoError && styles.inputError]}
            placeholder="Teléfono o correo de contacto"
            placeholderTextColor="#94A3B8"
            maxLength={MAX_CONTACT_LENGTH}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={contacto.includes('@') ? 'email-address' : 'default'}
            value={contacto}
            onFocus={scrollToBottomFields}
            onChangeText={setContacto}
          />
          {!!contactoError && (
            <View style={styles.fieldErrorRow}>
              <MaterialIcons name="error-outline" size={scale(14)} color="#DC2626" />
              <Text style={styles.fieldErrorText}>{contactoError}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.8}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialIcons name="send" size={scale(20)} color="#FFFFFF" />
                <Text style={styles.submitButtonText}>Enviar reporte</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <SuccessAlert
        visible={successVisible}
        title="Reporte enviado"
        message="Gracias por tu colaboración. El equipo técnico revisará el árbol reportado."
        onClose={handleSuccessClose}
      />
      <ErrorAlert
        visible={errorMessage !== null}
        title="No se pudo enviar"
        message={errorMessage || ''}
        onClose={() => setErrorMessage(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: scale(16),
    paddingBottom: scale(10),
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { marginRight: scale(12), padding: scale(4) },
  headerTitle: { fontSize: scale(18), fontWeight: '700', color: '#1E293B' },
  scrollContent: { padding: scale(16) },
  treeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: scale(12),
    padding: scale(14),
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  treeCardInfo: { marginLeft: scale(12), flex: 1 },
  treeCardCode: { fontSize: scale(15), fontWeight: '700', color: '#1E293B' },
  treeCardSpecie: { fontSize: scale(13), color: '#64748B', marginTop: scale(2) },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderRadius: scale(8),
    paddingHorizontal: scale(10),
    paddingVertical: scale(8),
    marginTop: scale(10),
    gap: scale(6),
  },
  distanceBadgeWarning: { backgroundColor: '#FFFBEB' },
  distanceText: { fontSize: scale(12), color: '#166534', flex: 1 },
  distanceTextWarning: { color: '#92400E' },
  sectionTitle: {
    fontSize: scale(15),
    fontWeight: '700',
    color: '#1E293B',
    marginTop: scale(20),
    marginBottom: scale(6),
  },
  sectionHint: { fontSize: scale(12), color: '#64748B', marginBottom: scale(8) },
  catalogLoader: { marginVertical: scale(12) },
  retryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    backgroundColor: '#FFFFFF',
    borderRadius: scale(8),
    padding: scale(12),
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  retryText: { fontSize: scale(12), color: '#475569', flex: 1 },
  categoryBlock: { marginBottom: scale(10) },
  categoryTitle: { fontSize: scale(13), fontWeight: '600', color: '#475569', marginBottom: scale(6) },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(8) },
  chip: {
    borderRadius: scale(16),
    paddingHorizontal: scale(12),
    paddingVertical: scale(6),
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipSelected: { backgroundColor: colors.primary.green, borderColor: colors.primary.green },
  chipText: { fontSize: scale(12), color: '#475569' },
  chipTextSelected: { color: '#FFFFFF', fontWeight: '600' },
  textArea: {
    backgroundColor: '#FFFFFF',
    borderRadius: scale(10),
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: scale(12),
    minHeight: scale(90),
    textAlignVertical: 'top',
    fontSize: scale(14),
    color: '#1E293B',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: scale(10),
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: scale(12),
    fontSize: scale(14),
    color: '#1E293B',
    marginBottom: scale(10),
  },
  inputError: {
    borderColor: '#DC2626',
  },
  fieldErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(5),
    marginTop: -scale(4),
    marginBottom: scale(10),
  },
  fieldErrorText: {
    fontSize: scale(11),
    color: '#DC2626',
    flex: 1,
  },
  counterText: {
    fontSize: scale(11),
    color: '#94A3B8',
    textAlign: 'right',
    marginTop: scale(4),
  },
  counterTextLimit: {
    color: '#D97706',
    fontWeight: '600',
  },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(10), marginBottom: scale(10) },
  photoThumbWrapper: { position: 'relative' },
  photoThumb: { width: scale(72), height: scale(72), borderRadius: scale(8) },
  photoRemove: {
    position: 'absolute',
    top: -scale(6),
    right: -scale(6),
    backgroundColor: '#DC2626',
    borderRadius: scale(10),
    width: scale(20),
    height: scale(20),
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoButtons: { flexDirection: 'row', gap: scale(10) },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
    backgroundColor: '#FFFFFF',
    borderRadius: scale(10),
    borderWidth: 1,
    borderColor: colors.primary.green,
    paddingHorizontal: scale(14),
    paddingVertical: scale(10),
  },
  photoButtonDisabled: { opacity: 0.4 },
  photoButtonText: { fontSize: scale(13), color: colors.primary.green, fontWeight: '600' },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(8),
    backgroundColor: colors.primary.green,
    borderRadius: scale(12),
    paddingVertical: scale(14),
    marginTop: scale(24),
  },
  submitButtonDisabled: { opacity: 0.6 },
  submitButtonText: { fontSize: scale(15), fontWeight: '700', color: '#FFFFFF' },
});

export default CitizenReportScreen;
