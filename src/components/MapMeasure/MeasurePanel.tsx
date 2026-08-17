import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { measurePointColor, hexToRgba } from '@config/measureStyle';
import { formatDistance } from '@utils/distanceUtils';
import { computeMeasureGroups, type MeasureGroup } from '@utils/measureGeometry';
import type { MeasurePoint, MeasureSegment } from '@store/slices/measureSlice';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

interface MeasurePanelProps {
  referenceFixed: boolean;
  points: MeasurePoint[];
  segments: MeasureSegment[];
  linkFrom: number | null;
  /** Toggle de unión: 1.º id selecciona el origen; 2.º une; repetir el mismo cancela. */
  onLink: (id: number) => void;
  onUnlinkPoint: (id: number) => void;
  onRemovePoint: (id: number) => void;
  onFixReference: () => void;
  onRemoveGroup: (pointIds: number[]) => void;
  /** Bloquea/desbloquea un grupo (candado): evita mover/eliminar sus puntos. */
  onToggleGroupLock: (pointIds: number[]) => void;
  /** Arma el arrastre inmediato del punto seleccionado (botón "Mover"). */
  onArmDrag: (id: number) => void;
  topInset?: number;
}

/** Chip de un punto: todo el chip es el botón de selección (activa unir). */
function PointChip({
  point,
  isSource,
  onLink,
}: {
  point: MeasurePoint;
  isSource: boolean;
  onLink: (id: number) => void;
}) {
  const color = measurePointColor(point.colorIndex);
  return (
    <TouchableOpacity
      onPress={() => onLink(point.id)}
      activeOpacity={0.75}
      style={[
        styles.panelChip,
        {
          borderColor: color,
          backgroundColor: isSource ? hexToRgba(color, 0.28) : 'rgba(255,255,255,0.08)',
        },
      ]}
    >
      <View style={[styles.panelChipDot, { backgroundColor: color }]} />
      <Text style={styles.panelChipText}>{point.label}</Text>
      {point.locked && (
        <MaterialCommunityIcons name="lock" size={11} color="rgba(255,255,255,0.75)" />
      )}
    </TouchableOpacity>
  );
}

/**
 * Panel flotante de la medición en dos fases:
 * - Fase mira: "Centra la mira y pulsa Fijar" + botón Fijar.
 * - Fase marcadores: los puntos SUELTOS (sin uniones) se agrupan en una tarjeta "Puntos" (con
 *   candado y × propios, separados); cada componente con uniones es una "Medición N" (sin iconos:
 *   sus acciones —desvincular, eliminar, bloquear, mover— salen al seleccionar un punto).
 */
export default function MeasurePanel({
  referenceFixed,
  points,
  segments,
  linkFrom,
  onLink,
  onUnlinkPoint,
  onRemovePoint,
  onFixReference,
  onRemoveGroup,
  onToggleGroupLock,
  onArmDrag,
  topInset = 0,
}: MeasurePanelProps) {
  const groups = useMemo(
    () => computeMeasureGroups(points, segments),
    [points, segments]
  );

  // Mediciones = grupos con al menos una unión. Puntos sueltos = grupos sin uniones (1 punto).
  const { measurements, loosePoints } = useMemo(() => {
    const meas: MeasureGroup[] = [];
    const looseIds: number[] = [];
    for (const g of groups) {
      if (g.segmentIds.length > 0) meas.push(g);
      else looseIds.push(...g.pointIds);
    }
    const byId = new Map(points.map((p) => [p.id, p]));
    const loose = looseIds
      .map((id) => byId.get(id))
      .filter((p): p is MeasurePoint => Boolean(p));
    return { measurements: meas, loosePoints: loose };
  }, [groups, points]);

  const wrapStyle = [styles.panelWrap, { top: topInset + 12 }];

  // ── Fase mira ──────────────────────────────────────────────────────────────
  if (!referenceFixed) {
    return (
      <View style={wrapStyle} pointerEvents="box-none">
        <View style={styles.panel}>
          <View style={[styles.panelHeader, styles.panelHeaderRow]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.panelTitle}>Marcar punto de referencia</Text>
              <Text style={styles.panelHint} numberOfLines={1}>
                Centra la mira y pulsa Fijar, o toca un árbol
              </Text>
            </View>
            <TouchableOpacity
              onPress={onFixReference}
              activeOpacity={0.8}
              style={styles.panelFixButton}
            >
              <MaterialCommunityIcons name="pin" size={15} color="#0c2342" />
              <Text style={styles.panelFixButtonText}>Fijar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // ── Fase marcadores ─────────────────────────────────────────────────────────
  const selectedPoint = linkFrom != null ? points.find((p) => p.id === linkFrom) : undefined;
  const selectedGroup =
    linkFrom != null ? groups.find((g) => g.pointIds.includes(linkFrom)) : undefined;
  const selectedHasLinks = Boolean(selectedGroup && selectedGroup.segmentIds.length > 0);
  const selectedLocked = Boolean(selectedPoint?.locked);
  const loosePointIds = loosePoints.map((p) => p.id);
  const loosePointsLocked = loosePoints.length > 0 && loosePoints.every((p) => p.locked);

  return (
    <View style={wrapStyle} pointerEvents="box-none">
      <View style={styles.panel}>
        <View
          style={[
            styles.panelHeader,
            (measurements.length > 0 || loosePoints.length > 0) && styles.panelHeaderDivider,
          ]}
        >
          <Text style={styles.panelTitle}>
            {selectedPoint
              ? `Punto ${selectedPoint.label} seleccionado${selectedLocked ? ' (bloqueado)' : ''}`
              : 'Unir puntos'}
          </Text>
          <Text style={styles.panelHint}>
            {selectedPoint
              ? selectedLocked
                ? selectedHasLinks
                  ? 'Medición bloqueada: usa Desbloquear'
                  : 'Punto bloqueado: desbloquea desde la tarjeta Puntos'
                : 'Toca otro punto para unir, o usa los botones'
              : 'Toca un punto para seleccionarlo y unir'}
          </Text>

          {selectedPoint && (
            <View style={styles.panelActions}>
              {selectedLocked ? (
                <>
                  {selectedHasLinks && selectedGroup && (
                    <TouchableOpacity
                      onPress={() => onToggleGroupLock(selectedGroup.pointIds)}
                      style={[styles.panelAction, styles.panelActionWarn]}
                    >
                      <Text style={styles.panelActionText}>Desbloquear</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => onLink(linkFrom!)}
                    style={[styles.panelAction, styles.panelActionCancel]}
                  >
                    <Text style={styles.panelActionText}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  {selectedHasLinks ? (
                    <TouchableOpacity
                      onPress={() => onUnlinkPoint(linkFrom!)}
                      style={[styles.panelAction, styles.panelActionDestructive]}
                    >
                      <Text style={styles.panelActionText}>Desvincular</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => onRemovePoint(linkFrom!)}
                      style={[styles.panelAction, styles.panelActionDestructive]}
                    >
                      <Text style={styles.panelActionText}>Quitar</Text>
                    </TouchableOpacity>
                  )}
                  {selectedHasLinks && selectedGroup && (
                    <TouchableOpacity
                      onPress={() => onRemoveGroup(selectedGroup.pointIds)}
                      style={[styles.panelAction, styles.panelActionDestructive]}
                    >
                      <Text style={styles.panelActionText}>Eliminar medición</Text>
                    </TouchableOpacity>
                  )}
                  {selectedHasLinks && selectedGroup && (
                    <TouchableOpacity
                      onPress={() => onToggleGroupLock(selectedGroup.pointIds)}
                      style={[styles.panelAction, styles.panelActionWarn]}
                    >
                      <Text style={styles.panelActionText}>Bloquear</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => onArmDrag(linkFrom!)}
                    style={[styles.panelAction, styles.panelActionPrimary]}
                  >
                    <Text style={styles.panelActionPrimaryText}>Mover</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => onLink(linkFrom!)}
                    style={[styles.panelAction, styles.panelActionCancel]}
                  >
                    <Text style={styles.panelActionText}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>

        {(measurements.length > 0 || loosePoints.length > 0) && (
          <ScrollView style={styles.panelGroups} keyboardShouldPersistTaps="handled">
            {measurements.map((group, index) => {
              const groupPoints = group.pointIds
                .map((id) => points.find((p) => p.id === id))
                .filter((p): p is MeasurePoint => Boolean(p));
              const legend = group.closed ? 'Perímetro' : 'Distancia';
              return (
                <View key={`m-${group.pointIds.join('-')}`} style={styles.panelGroup}>
                  <View style={styles.panelGroupRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.panelGroupTitle} numberOfLines={1}>
                        Medición {index + 1}
                      </Text>
                      <Text style={styles.panelGroupLegend}>{legend}</Text>
                    </View>
                    <Text style={styles.panelGroupValue}>
                      {formatDistance(group.totalMeters)}
                    </Text>
                  </View>
                  <View style={styles.panelChips}>
                    {groupPoints.map((point, i) => (
                      <React.Fragment key={point.id}>
                        {i > 0 && <View style={styles.panelConnector} />}
                        <PointChip
                          point={point}
                          isSource={linkFrom === point.id}
                          onLink={onLink}
                        />
                      </React.Fragment>
                    ))}
                  </View>
                </View>
              );
            })}

            {loosePoints.length > 0 && (
              <View style={styles.panelGroup}>
                {/* Candado (izq) y × (der) separados por el ancho de la fila: sin toque accidental. */}
                <View style={styles.panelGroupRow}>
                  <TouchableOpacity
                    onPress={() => onToggleGroupLock(loosePointIds)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={[styles.panelGroupLock, loosePointsLocked && styles.panelGroupLockActive]}
                    accessibilityLabel={loosePointsLocked ? 'Desbloquear puntos' : 'Bloquear puntos'}
                  >
                    <MaterialCommunityIcons
                      name={loosePointsLocked ? 'lock' : 'lock-open-variant'}
                      size={13}
                      color={loosePointsLocked ? '#0c2342' : colors.text.white}
                    />
                  </TouchableOpacity>
                  <View style={{ flex: 1, minWidth: 0, marginLeft: 8 }}>
                    <Text style={styles.panelGroupTitle} numberOfLines={1}>
                      Puntos
                    </Text>
                    <Text style={styles.panelGroupLegend}>{loosePoints.length} sin unir</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => onRemoveGroup(loosePointIds)}
                    disabled={loosePointsLocked}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={[styles.panelGroupClose, loosePointsLocked && styles.panelGroupCloseDisabled]}
                  >
                    <MaterialIcons name="close" size={13} color={colors.text.white} />
                  </TouchableOpacity>
                </View>
                <View style={styles.panelChips}>
                  {loosePoints.map((point) => (
                    <PointChip
                      key={point.id}
                      point={point}
                      isSource={linkFrom === point.id}
                      onLink={onLink}
                    />
                  ))}
                </View>
              </View>
            )}
          </ScrollView>
        )}
      </View>
    </View>
  );
}
