import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { MaterialIcons } from '@expo/vector-icons';
import { StorageService } from '@utils/storage';
import { enqueueFeedback, sendFeedback } from '@utils/feedbackQueue';
import { colors } from '@styles/theme';

interface TestModeFeedbackModalProps {
  visible: boolean;
  onSubmit: () => void;
  sessionExpired?: boolean;
}

const { width, height } = Dimensions.get('window');
const wp = (p: number) => (width * p) / 100;
const hp = (p: number) => (height * p) / 100;

const STARS = [1, 2, 3, 4, 5];

export default function TestModeFeedbackModal({
  visible,
  onSubmit,
  sessionExpired,
}: TestModeFeedbackModalProps) {
  const [rating, setRating] = useState(0);
  const [comentario, setComentario] = useState('');
  const [loading, setLoading] = useState(false);
  const [showRatingHint, setShowRatingHint] = useState(false);
  const [testSessionId, setTestSessionId] = useState<number | null>(null);

  const modalTitle = sessionExpired ? 'La sesión de pruebas ha finalizado' : '¿Cómo fue tu experiencia?';
  const modalSubtitle = sessionExpired
    ? 'El período de pruebas ha concluido. Tu opinión es muy valiosa para nosotros. Ayúdanos a mejorar.'
    : 'Tu opinión nos ayuda a mejorar futuras sesiones de pruebas. Toma solo unos segundos.';
  const submitLabel = sessionExpired ? 'Enviar y salir' : 'Enviar y cerrar sesión';

  useEffect(() => {
    if (!visible) return;
    setRating(0);
    setComentario('');
    setShowRatingHint(false);
    StorageService.getTestSessionId().then(setTestSessionId);
  }, [visible]);

  const handleSubmit = async () => {
    if (rating === 0) {
      setShowRatingHint(true);
      return;
    }
    setLoading(true);

    try {
      const token = await StorageService.getToken();
      const payload = {
        eventId: testSessionId,
        rating,
        comentario: comentario.trim() || null,
      };

      const netState = await NetInfo.fetch();
      const hasInternet = Boolean(netState.isConnected) && netState.isInternetReachable !== false;

      const shouldEnqueue = !token || !hasInternet;

      if (shouldEnqueue) {
        if (token) {
          await enqueueFeedback({
            eventId: payload.eventId,
            rating: payload.rating,
            comentario: payload.comentario,
            token,
            savedAt: new Date().toISOString(),
          });
        }
      } else {
        const sendResult = await sendFeedback({
          eventId: payload.eventId,
          rating: payload.rating,
          comentario: payload.comentario,
          token: token!,
        });

        // Solo encolamos cuando conviene reintentar: fallo de red o 5xx
        if (sendResult === 'retry') {
          await enqueueFeedback({
            eventId: payload.eventId,
            rating: payload.rating,
            comentario: payload.comentario,
            token: token!,
            savedAt: new Date().toISOString(),
          });
        }
      }
    } catch {
      // Si todo falla, proceder igual con el logout
    } finally {
      setLoading(false);
      onSubmit();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={undefined}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <MaterialIcons name={sessionExpired ? 'science' : 'rate-review'} size={28} color={colors?.primary?.dark || '#1E3B4F'} />
            <Text style={styles.title}>{modalTitle}</Text>
          </View>

          <Text style={styles.subtitle}>{modalSubtitle}</Text>

          {/* Estrellas */}
          <View style={styles.starsRow}>
            {STARS.map((star) => (
              <TouchableOpacity
                key={star}
                onPress={() => {
                  setRating(star);
                  setShowRatingHint(false);
                }}
                activeOpacity={0.7}
                disabled={loading}
              >
                <MaterialIcons
                  name={star <= rating ? 'star' : 'star-border'}
                  size={wp(10)}
                  color={star <= rating ? '#FFC107' : '#BDBDBD'}
                />
              </TouchableOpacity>
            ))}
          </View>

          {showRatingHint && (
            <View style={styles.hintRow}>
              <MaterialIcons name="error-outline" size={14} color="#D32F2F" />
              <Text style={styles.hintText}>Por favor selecciona una calificación para continuar.</Text>
            </View>
          )}

          {/* Comentario opcional */}
          <View style={styles.textAreaContainer}>
            <TextInput
              style={styles.textArea}
              placeholder="Comentario opcional..."
              placeholderTextColor="#999"
              value={comentario}
              onChangeText={setComentario}
              multiline
              numberOfLines={3}
              maxLength={500}
              editable={!loading}
            />
          </View>

          {/* Botón enviar */}
          <TouchableOpacity
            style={[styles.primaryButton, loading && { opacity: 0.5 }]}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={colors?.primary?.green || '#B8F28A'} size="small" />
            ) : (
              <Text style={styles.primaryButtonText}>{submitLabel}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(6),
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: wp(6),
    width: '100%',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp(1.5),
    gap: 8,
  },
  title: {
    fontSize: wp(4.5),
    fontWeight: '700',
    color: colors?.primary?.dark || '#1E3B4F',
    flex: 1,
  },
  subtitle: {
    fontSize: wp(3.5),
    color: '#555',
    lineHeight: wp(5.2),
    marginBottom: hp(2),
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    marginBottom: hp(0.5),
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: hp(1),
    justifyContent: 'center',
  },
  hintText: {
    color: '#D32F2F',
    fontSize: wp(3.2),
    flex: 1,
  },
  textAreaContainer: {
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: 12,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1),
    backgroundColor: 'rgba(245,245,245,0.9)',
    marginBottom: hp(2),
    minHeight: hp(10),
  },
  textArea: {
    color: '#222',
    fontSize: wp(3.8),
    textAlignVertical: 'top',
  },
  primaryButton: {
    backgroundColor: colors?.primary?.dark || '#1E3B4F',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: hp(6),
  },
  primaryButtonText: {
    color: colors?.primary?.green || '#B8F28A',
    fontSize: wp(4),
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
