// DIAGNÓSTICO TEMPORAL (read-only) — UI del diagnóstico de "árboles omitidos al buscar".
// Self-contained y removible: para quitarlo, borra este archivo + el trigger oculto en
// MyRecordsScreen. Estilos inline a propósito (no ensuciar MyRecordsScreen.styles.ts).
//
// TODO(diag): borrar tras el diagnóstico de árboles omitidos.

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { colors, spacing } from '@styles/theme';
import {
  diagnoseAggregate,
  diagnoseCode,
  formatDiagnosticReport,
} from '../data/treeDiagnosticsService';

interface TreeDiagnosticModalProps {
  visible: boolean;
  onClose: () => void;
  initialCode?: string;
}

export default function TreeDiagnosticModal({
  visible,
  onClose,
  initialCode = '',
}: TreeDiagnosticModalProps) {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState('');
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (withCode: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const aggregate = await diagnoseAggregate();
      const codeReport =
        withCode && code.trim() ? await diagnoseCode(code.trim()) : null;
      setReport(formatDiagnosticReport(codeReport, aggregate));
    } catch (e: any) {
      setError(e?.message || 'Error ejecutando el diagnóstico.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  // Al abrir: corre el agregado automáticamente.
  useEffect(() => {
    if (visible) {
      setCode(initialCode);
      void run(Boolean(initialCode.trim()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleShare = useCallback(async () => {
    if (!report) return;
    try {
      const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
      const path = `${baseDir}diagnostico-arboles.txt`;
      await FileSystem.writeAsStringAsync(path, report);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, {
          mimeType: 'text/plain',
          dialogTitle: 'Compartir diagnóstico',
        });
      } else {
        setError('Compartir no está disponible en este dispositivo.');
      }
    } catch (e: any) {
      setError(e?.message || 'No se pudo compartir el reporte.');
    }
  }, [report]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={diagStyles.overlay}>
        <View style={diagStyles.card}>
          <View style={diagStyles.header}>
            <MaterialIcons name="bug-report" size={20} color={colors.primary.dark} />
            <Text style={diagStyles.title}>Diagnóstico de árboles</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <MaterialIcons name="close" size={22} color={colors.text.medium} />
            </TouchableOpacity>
          </View>

          <View style={diagStyles.inputRow}>
            <TextInput
              style={diagStyles.input}
              value={code}
              onChangeText={setCode}
              placeholder="Código a diagnosticar (opcional)"
              placeholderTextColor={colors.text.medium}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={[diagStyles.btn, loading && diagStyles.btnDisabled]}
              onPress={() => run(true)}
              disabled={loading}>
              {loading ? (
                <ActivityIndicator size="small" color={colors.primary.green} />
              ) : (
                <Text style={diagStyles.btnText}>Diagnosticar</Text>
              )}
            </TouchableOpacity>
          </View>

          {error && <Text style={diagStyles.error}>{error}</Text>}

          <ScrollView style={diagStyles.reportBox} contentContainerStyle={{ padding: spacing.sm }}>
            <Text style={diagStyles.reportText}>{report || 'Sin datos aún…'}</Text>
          </ScrollView>

          <View style={diagStyles.actions}>
            <TouchableOpacity
              style={[diagStyles.actionBtn, !report && diagStyles.btnDisabled]}
              onPress={handleShare}
              disabled={!report}>
              <MaterialIcons name="share" size={16} color={colors.primary.green} />
              <Text style={diagStyles.actionBtnText}>Compartir</Text>
            </TouchableOpacity>
            <TouchableOpacity style={diagStyles.actionBtn} onPress={onClose}>
              <Text style={diagStyles.actionBtnText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const diagStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.primary.white,
    borderRadius: 12,
    padding: spacing.md,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text.dark,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border?.light ?? '#ccc',
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    color: colors.text.dark,
  },
  btn: {
    borderWidth: 1,
    borderColor: colors.primary.green,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    minWidth: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: colors.primary.green, fontWeight: '700', fontSize: 13 },
  error: {
    color: colors.status.errorDark,
    fontSize: 12,
    marginBottom: spacing.sm,
  },
  reportBox: {
    borderWidth: 1,
    borderColor: colors.border?.light ?? '#ddd',
    borderRadius: 8,
    backgroundColor: '#0b0b0b',
  },
  reportText: {
    color: '#d6ffd6',
    fontSize: 11,
    fontFamily: 'monospace',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  actionBtnText: { color: colors.primary.green, fontWeight: '700', fontSize: 13 },
});
