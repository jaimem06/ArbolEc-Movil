import React, { useEffect, useMemo } from 'react';
import { View, Text } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFont, Canvas, Path, Skia, Text as SkText, SkFont } from '@shopify/react-native-skia';
import Animated, {
  useSharedValue,
  withTiming,
  withDelay,
  Easing,
  FadeInRight,
  ZoomIn,
  useDerivedValue,
  SharedValue
} from 'react-native-reanimated';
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

interface DonutPathProps {
  strokeWidth: number;
  outerStrokeWidth: number;
  gap: number;
  radius: number;
  color: string;
  decimals: SharedValue<number[]>;
  index: number;
}

interface DonutChartProps {
  n: number;
  gap: number;
  radius: number;
  strokeWidth: number;
  outerStrokeWidth: number;
  decimals: SharedValue<number[]>;
  colors: string[];
  totalValue: SharedValue<number>;
  font: SkFont;
  smallFont: SkFont;
  centerLabel?: string;
}

const RADIUS = 75;
const STROKE_WIDTH = 12;
const OUTER_STROKE_WIDTH = 20;
const GAP = 0.04;

const CHART_COLORS = [
  colors.pointsMap.verified,
  colors.pointsMap.unverified,
  colors.status.success,
  colors.status.error,
];

// Assuming AnimatedCounter is defined elsewhere or will be added.
// For the purpose of this diff, I'm adding a placeholder to make the code syntactically valid.
// In a real scenario, this would be imported or defined properly.
import { runOnJS } from 'react-native-reanimated';
import { useState } from 'react';

const AnimatedCounter: React.FC<{ value: number; style: any; suffix?: string }> = ({ value, style, suffix = '' }) => {
  const animatedValue = useSharedValue(0);
  const [displayValue, setDisplayValue] = useState(`0${suffix}`);

  useEffect(() => {
    animatedValue.value = withTiming(value, { duration: 1000, easing: Easing.out(Easing.exp) });
  }, [value]);

  useDerivedValue(() => {
    const val = Math.round(animatedValue.value);
    runOnJS(setDisplayValue)(`${val}${suffix}`);
  });

  return <Text style={style}>{displayValue}</Text>;
};


const DonutPath: React.FC<DonutPathProps> = ({
  radius,
  gap,
  strokeWidth,
  outerStrokeWidth,
  color,
  decimals,
  index,
}) => {
  const innerRadius = radius - outerStrokeWidth / 2;
  const path = useMemo(() => {
    const p = Skia.Path.Make();
    p.addCircle(radius, radius, innerRadius);
    return p;
  }, [radius, innerRadius]);

  const start = useDerivedValue(() => {
    if (index === 0) return gap;
    const decimal = decimals.value.slice(0, index);
    const sum = decimal.reduce((acc, curr) => acc + curr, 0);
    return withTiming(sum + gap, { duration: 1500, easing: Easing.out(Easing.exp) });
  }, []);

  const end = useDerivedValue(() => {
    if (index === decimals.value.length - 1) {
      return withTiming(1, { duration: 1500, easing: Easing.out(Easing.exp) });
    }
    const decimal = decimals.value.slice(0, index + 1);
    const sum = decimal.reduce((acc, curr) => acc + curr, 0);
    return withTiming(sum, { duration: 1500, easing: Easing.out(Easing.exp) });
  }, []);

  return (
    <Path
      path={path}
      color={color}
      style="stroke"
      strokeJoin="round"
      strokeWidth={strokeWidth}
      strokeCap="round"
      start={start}
      end={end}
    />
  );
};

const DonutChart: React.FC<DonutChartProps> = ({
  n,
  gap,
  decimals,
  colors: segmentColors,
  totalValue,
  strokeWidth,
  outerStrokeWidth,
  radius,
  font,
  smallFont,
  centerLabel = 'Total',
}) => {
  const array = useMemo(() => Array.from({ length: n }), [n]);
  const innerRadius = radius - outerStrokeWidth / 2;
  const size = radius * 2;

  const bgPath = useMemo(() => {
    const p = Skia.Path.Make();
    p.addCircle(radius, radius, innerRadius);
    return p;
  }, [radius, innerRadius]);

  const targetText = useDerivedValue(() => `${Math.round(totalValue.value)}`, []);

  const fontSize = font.measureText('0000');
  const smallFontSize = smallFont.measureText(centerLabel);

  const textX = useDerivedValue(() => {
    const _fontSize = font.measureText(targetText.value);
    return radius - _fontSize.width / 2;
  }, []);

  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        <Path
          path={bgPath}
          color={'rgba(255, 255, 255, 0.1)'}
          style="stroke"
          strokeJoin="round"
          strokeWidth={outerStrokeWidth}
          strokeCap="round"
          start={0}
          end={1}
        />
        {array.map((_, index) => (
          <DonutPath
            key={index}
            radius={radius}
            strokeWidth={strokeWidth}
            outerStrokeWidth={outerStrokeWidth}
            color={segmentColors[index]}
            decimals={decimals}
            index={index}
            gap={gap}
          />
        ))}
        <SkText
          x={radius - smallFontSize.width / 2}
          y={radius + smallFontSize.height / 2 + 10}
          text={centerLabel}
          font={smallFont}
          color={colors.text.secondary}
        />
        <SkText
          x={textX}
          y={radius + fontSize.height / 2 - 10}
          text={targetText}
          font={font}
          color={colors.text.white}
        />
      </Canvas>
    </View>
  );
};

const StatsDonutSection: React.FC<StatsDonutSectionProps> = ({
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
}) => {
  const totalValue = useSharedValue(0);
  const decimals = useSharedValue<number[]>([]); // Initialize empty

  const font = useFont(require('@assets/fonts/Roboto-Bold.ttf'), isTablet ? 30 : 20);
  const smallFont = useFont(require('@assets/fonts/Roboto-Regular.ttf'), isTablet ? 16 : 14);

  const chartData = useMemo(() => {
    if (genericData) {
      const pieTotal = genericData.reduce((sum, seg) => sum + seg.value, 0);
      return {
        segments: genericData,
        pieTotal,
        totalTrees: pieTotal,
        totalSpecies: 0, // Not used in generic mode usually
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

    const pieTotal = segments.reduce((sum, seg) => sum + seg.value, 0);

    return {
      segments,
      pieTotal,
      totalTrees: data.totalTrees || 0,
      totalSpecies: data.totalSpecies || 0,
      isGeneric: false
    };
  }, [data, genericData]);

  useEffect(() => {
    if (chartData) {
      totalValue.value = withDelay(
        300,
        withTiming(chartData.totalTrees, {
          duration: 1500,
          easing: Easing.out(Easing.exp)
        })
      );

      if (chartData.pieTotal > 0) {
        decimals.value = chartData.segments.map(seg => seg.value / chartData.pieTotal);
      } else {
        decimals.value = chartData.segments.map(() => 0);
      }
    }
  }, [chartData]);

  if (!font || !smallFont) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Cargando...</Text>
      </View>
    );
  }

  if (!chartData) return null;

  const chartRadius = isTablet ? RADIUS * 1.3 : RADIUS;
  const chartSize = chartRadius * 2;
  const isColumn = layout === 'column';
  const displayColors = chartData.segments.map(s => s.color);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.chartCard, isTablet && styles.chartCardTablet]}>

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
                <AnimatedCounter
                  value={chartData.totalTrees}
                  style={styles.totalBadgeText}
                />
              </View>
            </View>
          )}
        </View>

        <View style={isColumn ? styles.contentCol : styles.contentRow}>
          <Animated.View
            entering={ZoomIn.duration(800).easing(Easing.out(Easing.back(1.5)))}
            style={[styles.chartWrapper, { width: chartSize, height: chartSize }]}
          >
            <DonutChart
              radius={chartRadius}
              gap={GAP}
              strokeWidth={isTablet ? STROKE_WIDTH * 1.1 : STROKE_WIDTH}
              outerStrokeWidth={isTablet ? OUTER_STROKE_WIDTH * 1.1 : OUTER_STROKE_WIDTH}
              font={font}
              smallFont={smallFont}
              totalValue={totalValue}
              n={chartData.segments.length}
              decimals={decimals}
              colors={displayColors}
              centerLabel={centerLabel}
            />
          </Animated.View>

          <Animated.View
            entering={FadeInRight.delay(300).duration(800).springify()}
            style={isColumn ? styles.legendContainerCol : styles.legendContainer}
          >
            {!chartData.isGeneric && (
              <>
                <View style={styles.summaryStats}>
                  <View style={[styles.summaryItem, { flexDirection: 'row', alignItems: 'baseline', gap: 6 }]}>
                    <AnimatedCounter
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
                        <AnimatedCounter
                          value={item.value}
                          style={[styles.segmentValue, isTablet && styles.segmentValueTablet]}
                        />
                      </View>
                      <View style={{ width: 32, alignItems: 'flex-end' }}>
                        <AnimatedCounter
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
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
};

export default StatsDonutSection;
