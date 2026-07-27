import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, Animated as RNAnimated } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle, G } from 'react-native-svg';

import { colors } from '@styles/theme';
import styles from './StatsDonutSectionStyles';

interface StatsData {
  verifiedTrees: number;
  unverifiedTrees: number;
  aliveTrees: number;
  deadTrees: number;
  totalTrees: number;
  totalSpecies: number;
}

interface GenericSegment {
  label: string;
  value: number;
  color: string;
}

interface StatsDonutSectionProps {
  data?: StatsData | null;
  genericData?: GenericSegment[];
  isTablet: boolean;
  title?: string;
  icon?: string;
  iconType?: 'material' | 'community';
  layout?: 'row' | 'column';
  centerLabel?: string;
  showTotalBadge?: boolean;
  cols?: number;
}

const RADIUS = 75;
const STROKE_WIDTH = 12;
const OUTER_STROKE_WIDTH = 20;
const CARD_FADE_DURATION = 220;

/**
 * Valor numérico de una métrica.
 *
 * Antes era un contador animado que llamaba setState en CADA frame durante 1s.
 * Con ~22 contadores en la pantalla eso disparaba más de mil renders de React
 * por segundo y era la causa principal de que el dashboard se sintiera trabado.
 * Ahora se pinta el valor final de una vez: el detalle visual no compensaba
 * bloquear el hilo de JS mientras el usuario intenta desplazarse.
 */
const StatValue = React.memo(({ value, style, suffix = '' }: {
  value: number;
  style: any;
  suffix?: string;
}) => <Text style={style}>{`${Math.round(value)}${suffix}`}</Text>);

interface DonutSegmentProps {
  radius: number;
  strokeWidth: number;
  color: string;
  startAngle: number;
  angle: number;
  center: number;
}

/**
 * Segmento del donut, dibujado en su estado final.
 *
 * Antes animaba `strokeDashoffset` durante 1s con delays escalonados y
 * `useNativeDriver: false`: cada frame cruzaba el puente JS→nativo por cada
 * segmento (9 en esta pantalla). Con el trazo estático el SVG se pinta una vez.
 */
const DonutSegment = React.memo(({
  radius,
  strokeWidth,
  color,
  startAngle,
  angle,
  center,
}: DonutSegmentProps) => {
  const circumference = 2 * Math.PI * radius;

  // Separación visual entre segmentos, expresada en longitud de arco.
  const gapArcLength = 14;
  const segmentLength = (angle / 360) * circumference;
  const dataLength = Math.max(0, segmentLength - gapArcLength);

  return (
    <Circle
      cx={center}
      cy={center}
      r={radius}
      stroke={color}
      strokeWidth={strokeWidth}
      fill="transparent"
      strokeDasharray={`${circumference}, ${circumference}`}
      strokeDashoffset={circumference - dataLength}
      strokeLinecap="round"
      rotation={startAngle - 90}
      origin={`${center}, ${center}`}
    />
  );
});

const DonutChart = React.memo(({ segments, calculationTotal, displayTotal, radius, strokeWidth, outerStrokeWidth, centerLabel, isTablet }: {
  segments: GenericSegment[];
  calculationTotal: number; // Total used for calculating segment angles (sum of segments)
  displayTotal: number;   // Total to display in the center
  radius: number;
  strokeWidth: number;
  outerStrokeWidth: number;
  centerLabel?: string;
  isTablet: boolean;
}) => {
  const size = radius * 2 + outerStrokeWidth;
  const center = size / 2;

  const segmentsWithAngles = useMemo(() => {
    let currentAngle = 0;
    return segments.map((seg) => {
      const percentage = calculationTotal > 0 ? seg.value / calculationTotal : 0;
      const angle = percentage * 360;
      const start = currentAngle;
      currentAngle += angle;
      return { ...seg, angle, startAngle: start };
    });
  }, [segments, calculationTotal]);

  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background Circle */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="rgba(255, 255, 255, 0.1)"
          strokeWidth={outerStrokeWidth}
          fill="transparent"
        />

        {/* Segments */}
        {segmentsWithAngles.map((seg, index) => (
          <DonutSegment
            key={index}
            radius={radius}
            center={center}
            strokeWidth={strokeWidth}
            color={seg.color}
            startAngle={seg.startAngle}
            angle={seg.angle}
          />
        ))}
      </Svg>

      {/* Center Text Overlay */}
      <View style={{ position: 'absolute', justifyContent: 'center', alignItems: 'center' }}>
        <StatValue
          value={displayTotal}
          style={{
            fontSize: isTablet ? 30 : 20,
            fontWeight: 'bold',
            color: colors.text.white,
            fontFamily: 'Roboto-Bold' // Ensure font logic handles this or falls back
          }}
        />
        <Text style={{
          fontSize: isTablet ? 16 : 12,
          color: colors.text.secondary,
          marginTop: 2,
        }}>
          {centerLabel}
        </Text>
      </View>
    </View>
  );
});

const StatsDonutSection = React.memo(({
  data,
  genericData,
  isTablet,
  title = 'Estadísticas:',
  icon,
  iconType = 'material',
  layout = 'row',
  centerLabel = 'Árboles',
  showTotalBadge = true,
  cols = 1
}: StatsDonutSectionProps) => {
  const chartData = useMemo(() => {
    if (genericData) {
      const pieTotal = genericData.reduce((sum, seg) => sum + seg.value, 0);
      return {
        segments: genericData,
        pieTotal,
        displayTotal: pieTotal, // For generic data, display total is sum of segments
        totalTrees: pieTotal,   // Legacy prop for badge
        totalSpecies: 0,
        isGeneric: true
      };
    }

    if (!data) return null;

    const segments = [
      { label: 'Verificados', value: data.verifiedTrees || 0, color: colors.pointsMap.verified },
      { label: 'Sin Verificar', value: data.unverifiedTrees || 0, color: colors.pointsMap.unverified },
      { label: 'Vivos', value: data.aliveTrees || 0, color: colors.status.success },
      { label: 'Muertos', value: data.deadTrees || 0, color: colors.status.error },
    ];

    // For the chart, we use the sum of all segments so they fill 100% of the circle
    const pieTotal = segments.reduce((sum, seg) => sum + seg.value, 0);

    return {
      segments,
      pieTotal, // Sum of segments (e.g., 12002 if verified+unverified and alive+dead are both totals)
      displayTotal: data.totalTrees || 0, // Actual total to display in the center (e.g., 6001)
      totalTrees: data.totalTrees || 0,
      totalSpecies: data.totalSpecies || 0,
      isGeneric: false
    };
  }, [data, genericData]);

  // Única animación de la sección: un fade de la tarjeta en el hilo nativo
  // (no provoca renders de React ni tráfico por el puente en cada frame).
  const cardOpacity = useRef(new RNAnimated.Value(0)).current;
  useEffect(() => {
    RNAnimated.timing(cardOpacity, {
      toValue: 1,
      duration: CARD_FADE_DURATION,
      useNativeDriver: true,
    }).start();
  }, [cardOpacity]);

  if (!chartData) return null;

  const chartRadius = isTablet ? RADIUS * 1.3 : RADIUS;
  const isColumn = layout === 'column';

  return (
    <View style={styles.container}>
      <RNAnimated.View
        style={[styles.chartCard, isTablet && styles.chartCardTablet, { opacity: cardOpacity }]}
      >

        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {icon && iconType === 'community' ? (
              <MaterialCommunityIcons name={icon as any} size={isTablet ? 22 : 18} color="#fff" />
            ) : icon ? (
              <MaterialIcons name={icon as any} size={isTablet ? 22 : 18} color="#fff" />
            ) : null}
            <Text style={[styles.chartTitle, isTablet && styles.chartTitleTablet]}>
              {title}
            </Text>
          </View>
          {showTotalBadge && (
            <View style={styles.totalBadge}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.totalBadgeText}>Total: </Text>
                <StatValue
                  value={chartData.totalTrees}
                  style={styles.totalBadgeText}
                />
              </View>
            </View>
          )}
        </View>

        <View style={isColumn ? styles.contentCol : styles.contentRow}>
          <View style={styles.chartWrapper}>
            <DonutChart
              segments={chartData.segments}
              calculationTotal={chartData.pieTotal}
              displayTotal={chartData.displayTotal}
              radius={chartRadius}
              strokeWidth={isTablet ? STROKE_WIDTH * 1.1 : STROKE_WIDTH}
              outerStrokeWidth={isTablet ? OUTER_STROKE_WIDTH * 1.1 : OUTER_STROKE_WIDTH}
              centerLabel={centerLabel}
              isTablet={isTablet}
            />
          </View>

          <View style={isColumn ? styles.legendContainerCol : styles.legendContainer}>
            {!chartData.isGeneric && (
              <>
                <View style={styles.summaryStats}>
                  <View style={[styles.summaryItem, { flexDirection: 'row', alignItems: 'baseline', gap: 6 }]}>
                    <StatValue
                      value={chartData.totalSpecies}
                      style={[styles.summaryValue, isTablet && styles.summaryValueTablet]}
                    />
                    <Text style={[styles.summaryLabel, isTablet && styles.summaryLabelTablet, { marginBottom: 0 }]}>
                      Especies
                    </Text>
                  </View>
                </View>
                <View style={styles.separator} />
              </>
            )}

            <View style={cols > 1 ? styles.segmentsListGrid : styles.segmentsList}>
              {chartData.segments.map((item, index) => {
                const percentage = chartData.pieTotal > 0
                  ? (item.value / chartData.pieTotal) * 100
                  : 0;

                return (
                  <View key={index} style={cols > 1 ? styles.segmentItemGrid : styles.segmentItem}>
                    <View style={styles.segmentLeft}>
                      <View style={[
                        chartData.isGeneric ? styles.segmentDotLarge : styles.segmentDot,
                        { backgroundColor: item.color }
                      ]} />
                      <Text style={[
                        styles.segmentLabel,
                        chartData.isGeneric && styles.segmentLabelLarge,
                        isTablet && (chartData.isGeneric ? styles.segmentLabelLargeTablet : styles.segmentLabelTablet)
                      ]} numberOfLines={1}>
                        {item.label}
                      </Text>
                    </View>

                    <View style={styles.segmentRight}>
                      <View style={{ width: 35, alignItems: 'flex-end' }}>
                        <StatValue
                          value={item.value}
                          style={[styles.segmentValue, isTablet && styles.segmentValueTablet]}
                        />
                      </View>
                      <View style={{ width: 32, alignItems: 'flex-end' }}>
                        <StatValue
                          value={percentage}
                          suffix="%"
                          style={[styles.segmentPercent, isTablet && styles.segmentPercentTablet]}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </RNAnimated.View>
    </View>
    );
    });

    export default StatsDonutSection;