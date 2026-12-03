import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '@styles/theme';
import HeaderBar from '../RegisterTree/components/HeaderBar';
import { useCorrections } from '../../hooks/useCorrections';
import {
  getTreeById,
  transformServerToForm,
} from '../TreeList/data/TreeApiService';
import { adoptRemoteTreeForEdit } from '../RegisterTree/data/localTreeService';
import { getServerTreeRegistrationById } from '../RegisterTree/data/serverTreeService';
import { getTreePhotos, isPrincipalFlag } from '../RegisterTree/data/registerService';
import type { CorrectionTreeItem } from './data/correctionsService';
import { styles } from './CorrectionsScreen.styles';

interface CorrectionsScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

const formatObsDate = (iso?: string): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString();
};

export default function CorrectionsScreen({ navigation, onToggleDrawer }: CorrectionsScreenProps) {
  const { mine, team, loading, error, tenantMissing, refresh, syncing, syncAndRefresh } = useCorrections();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [collapsedMine, setCollapsedMine] = useState(false);
  const [collapsedTeam, setCollapsedTeam] = useState(false);
  const [preparing, setPreparing] = useState(false);

  // Refrescar al volver a la pantalla (p.ej. tras corregir un árbol).
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleCorregir = useCallback(
    async (item: CorrectionTreeItem) => {
      if (preparing) return;
      setPreparing(true);
      try {
        const result = await getTreeById(item.remoteTreeId);

        if (result.success && result.data) {
          const serverForm = transformServerToForm(result.data);

          // /feature solo trae el campo legacy `tree.foto`; las fotos reales viven en
          // /tree-photos. Sin esto el editor de corrección abre sin imágenes aunque el
          // árbol sí las tenga, y al guardar parecería que se perdieron.
          const serverTreeId = result.data.id || item.remoteTreeId;
          let photoUris = serverForm.photoUris || [];
          // Índice de la principal desde es_principal del server: sin esto, guardar la corrección
          // reconciliaba con principal=0 y RESETEABA la foto principal marcada en la web.
          let principalPhotoIndex = 0;
          try {
            const photos = await getTreePhotos(serverTreeId);
            if (photos.length > 0) {
              photoUris = photos.map((p) => p.url);
              const idx = photos.findIndex((p) => isPrincipalFlag(p.es_principal));
              principalPhotoIndex = idx >= 0 ? idx : 0;
            }
          } catch (photoErr) {
            console.warn('[CorrectionsScreen] No se pudieron cargar las fotos del árbol:', photoErr);
          }

          const codePayload = {
            codigoTemporal: item.codigoFinal ?? undefined,
            codigoFinal: item.codigoFinal ?? undefined,
            codigo: item.codigoFinal ?? undefined,
            googleCode: item.googleCode ?? undefined,
            googleCodeSuffix: item.googleCodeSuffix ?? undefined,
            codeMode: item.codeMode ?? undefined,
          };

          // Estado de revisión autoritativo (3 estados + observaciones de la web) desde el espejo
          // tb_arbol: transformServerToForm aplana el estado y no trae observaciones. Sin esto el
          // investigador no vería el panel read-only ni el checklist de aceptación al corregir.
          const registration = await getServerTreeRegistrationById(item.remoteTreeId);

          // El detalle del servidor no incluye googleCode/suffix; preservamos los códigos locales.
          // photoUris viene de /tree-photos (URLs reales del servidor).
          const initialData = {
            ...serverForm,
            photoUris,
            principalPhotoIndex,
            codigoFinal: item.codigoFinal ?? serverForm.codigoFinal,
            googleCode: item.googleCode ?? serverForm.googleCode,
            googleCodeSuffix: item.googleCodeSuffix ?? serverForm.googleCodeSuffix,
            codeMode: item.codeMode ?? serverForm.codeMode,
            ...(registration
              ? {
                  estadoRegistro: registration.estadoRegistro,
                  observacionesRevision: registration.observacionesRevision,
                }
              : {}),
          };

          const localTreeId = await adoptRemoteTreeForEdit(
            item.remoteTreeId,
            initialData,
            codePayload,
            // Adopción desde "Por Corregir": SÍ es corrección (preserva estado de revisión).
            { mode: 'correction' },
          );

          navigation.navigate('RegisterTree', {
            localTreeId,
            editSyncStatus: 'synced',
            fromCorrection: true,
            initialData,
            preserveCode: true,
          });
          return;
        }

        if (result.error === 'NO_CONNECTION') {
          Alert.alert(
            'Sin conexión',
            'Conéctate a internet para corregir este árbol por primera vez. Una vez descargado, podrás reabrirlo sin conexión.',
          );
          return;
        }

        Alert.alert(
          'No disponible',
          'No se pudo obtener el detalle del árbol. Intenta nuevamente.',
        );
      } catch (err) {
        console.warn('[CorrectionsScreen] handleCorregir error:', err);
        Alert.alert('Error', 'Ocurrió un problema al preparar la corrección.');
      } finally {
        setPreparing(false);
      }
    },
    [navigation, preparing],
  );

  const renderCard = (item: CorrectionTreeItem) => {
    const isExpanded = expandedId === item.id_a;
    const title = item.codigoFinal || item.codigo || 'Sin código';
    // Taxonomía en su línea y el SITIO en fila propia con icono: mezclados con "·" el sitio se
    // confundía con el nombre común (U-4).
    const taxonomyParts = [item.especie?.trim(), item.nombreComun?.trim()].filter(Boolean);
    const taxonomyLabel = taxonomyParts.join(' · ');
    const siteLabel = item.sitio?.trim();

    return (
      <View key={item.id_a} style={styles.card}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => toggleExpand(item.id_a)}
          style={styles.cardHeader}
        >
          <View style={styles.cardHeaderLeft}>
            <Text style={styles.cardCode}>{title}</Text>
            {taxonomyLabel.length > 0 && (
              <Text style={styles.cardSubtitle} numberOfLines={2}>{taxonomyLabel}</Text>
            )}
            {siteLabel && (
              <View style={styles.cardSiteRow}>
                <MaterialIcons name="place" size={14} color={colors.text.tertiary} />
                <Text style={styles.cardSiteText} numberOfLines={2}>Sitio: {siteLabel}</Text>
              </View>
            )}
            <View style={styles.obsCountRow}>
              <MaterialIcons name="comment" size={14} color={colors.text.tertiary} />
              <Text style={styles.obsCountText}>
                {item.observacionesCount} observaci{item.observacionesCount === 1 ? 'ón' : 'ones'}
              </Text>
            </View>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <View style={styles.reviewBadge}>
              <MaterialIcons name="rate-review" size={12} color={colors.text.white} />
              <Text style={styles.reviewBadgeText}>En revisión</Text>
            </View>
            <MaterialIcons
              name={isExpanded ? 'expand-less' : 'expand-more'}
              size={22}
              color={colors.text.secondary}
            />
          </View>
        </TouchableOpacity>

        {isExpanded && (
          <View style={styles.obsContainer}>
            {item.observaciones.length === 0 ? (
              <Text style={styles.obsEmpty}>Sin observaciones registradas.</Text>
            ) : (
              item.observaciones.map((obs, idx) => {
                const fecha = formatObsDate(obs.createdAt);
                return (
                  <View key={obs.id ?? idx} style={styles.obsItem}>
                    <Text style={styles.obsBullet}>•</Text>
                    <View style={styles.obsTextWrap}>
                      <Text style={styles.obsText}>{obs.texto}</Text>
                      {fecha && <Text style={styles.obsDate}>{fecha}</Text>}
                    </View>
                  </View>
                );
              })
            )}

            <TouchableOpacity
              style={styles.correctButton}
              onPress={() => handleCorregir(item)}
              disabled={preparing}
            >
              <MaterialIcons name="edit" size={18} color={colors.primary.dark} />
              <Text style={styles.correctButtonText}>Corregir árbol</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const renderSection = (
    title: string,
    items: CorrectionTreeItem[],
    collapsed: boolean,
    onToggle: () => void,
  ) => (
    <View>
      <TouchableOpacity style={styles.sectionHeader} onPress={onToggle} activeOpacity={0.8}>
        <View style={styles.sectionTitleWrap}>
          <MaterialIcons
            name={collapsed ? 'chevron-right' : 'expand-more'}
            size={22}
            color={colors.text.primary}
          />
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{items.length}</Text>
        </View>
      </TouchableOpacity>
      {!collapsed && items.map(renderCard)}
    </View>
  );

  const renderBody = () => {
    if (loading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={styles.stateText}>Cargando árboles por corregir…</Text>
        </View>
      );
    }

    if (tenantMissing) {
      return (
        <View style={styles.centered}>
          <MaterialIcons name="apartment" size={48} color={colors.text.tertiary} />
          <Text style={styles.stateTitle}>Tenant no configurado</Text>
          <Text style={styles.stateText}>
            Selecciona una organización activa para revisar las correcciones pendientes.
          </Text>
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.centered}>
          <MaterialIcons name="error-outline" size={48} color={colors.status.error} />
          <Text style={styles.stateText}>{error}</Text>
        </View>
      );
    }

    if (mine.length === 0 && team.length === 0) {
      return (
        <View style={styles.centered}>
          <MaterialIcons name="task-alt" size={48} color={colors.primary.green} />
          <Text style={styles.stateTitle}>Sin correcciones pendientes</Text>
          <Text style={styles.stateText}>
            No hay árboles en revisión para esta organización.
          </Text>
        </View>
      );
    }

    return (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={syncing} onRefresh={syncAndRefresh} tintColor={colors.primary.green} />
        }
      >
        {renderSection('Míos', mine, collapsedMine, () => setCollapsedMine((v) => !v))}
        {renderSection('Del equipo', team, collapsedTeam, () => setCollapsedTeam((v) => !v))}
      </ScrollView>
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        onMenu={onToggleDrawer}
        onBack={() => navigation.goBack()}
        title="Por Corregir"
        icon="fact-check"
      />
      {renderBody()}

      {preparing && (
        <View style={styles.preparingOverlay}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={styles.preparingText}>Preparando corrección…</Text>
        </View>
      )}
    </View>
  );
}
