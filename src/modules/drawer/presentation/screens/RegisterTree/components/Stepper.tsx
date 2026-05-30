import React from 'react';
import { View, Text, PanResponder, TouchableOpacity } from 'react-native';
import { colors, spacing, globalTextStyles } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface StepItem {
  label: string;
  icon?: React.ReactNode;
}

interface StepperProps {
  step: number;
  total: number;
  stepItems?: StepItem[];
  stepLabels?: string[];
  stepIcons?: React.ReactNode[];
  onSwipeNext?: () => void;
  onSwipePrev?: () => void;
  onStepPress?: (index: number) => void;
}

const Stepper = React.memo(({
  step,
  total,
  stepItems = [],
  stepLabels = [],
  stepIcons = [],
  onSwipeNext,
  onSwipePrev,
  onStepPress,
}: StepperProps) => {
  const { isTablet } = useScreenDimensions();

  const panResponder = React.useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: (_, gestureState) => {
        return gestureState.numberActiveTouches === 1;
      },
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return (
          gestureState.numberActiveTouches === 1 &&
          Math.abs(gestureState.dx) > 12 &&
          Math.abs(gestureState.dy) < 14
        );
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.numberActiveTouches > 1) return;

        if (gestureState.dx <= -30) {
          onSwipeNext?.();
          return;
        }

        if (gestureState.dx >= 30) {
          onSwipePrev?.();
        }
      },
    }),
    [onSwipeNext, onSwipePrev]
  );

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.base }} {...panResponder.panHandlers}>
      <View
        style={{
          borderRadius: 12,
          paddingVertical: 4,
          paddingHorizontal: 4,
          backgroundColor: colors.primary.green,
          borderWidth: 1,
          borderColor: 'rgba(0,0,0,0.12)',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {Array.from({ length: total }).map((_, index) => {
            const label = stepItems[index]?.label || stepLabels[index] || `Paso ${index + 1}`;
            const icon = stepItems[index]?.icon || stepIcons[index];
            const isCurrent = index === step;

            return (
              <TouchableOpacity
                key={`step-${index}`}
                onPress={() => onStepPress?.(index)}
                activeOpacity={0.85}
                style={{
                  flex: 1,
                  minWidth: 0,
                  borderRadius: 8,
                  paddingVertical: isTablet ? 6 : 5,
                  paddingHorizontal: 4,
                  backgroundColor: isCurrent ? colors.primary.white : colors.primary.green,
                }}
              >
                {isTablet ? (
                  <View style={{ alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    {icon && <View style={{ alignItems: 'center' }}>{icon}</View>}
                    <Text
                      numberOfLines={1}
                      style={{
                        ...globalTextStyles.caption,
                        fontSize: 12,
                        lineHeight: 14,
                        color: colors.primary.dark,
                        fontWeight: isCurrent ? '700' : '600',
                        textAlign: 'center',
                      }}
                    >
                      {label}
                    </Text>
                  </View>
                ) : icon ? (
                  <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                    {icon}
                  </View>
                ) : (
                  <Text
                    numberOfLines={1}
                    style={{
                      ...globalTextStyles.caption,
                      fontSize: 8,
                      lineHeight: 8,
                      color: colors.primary.dark,
                      fontWeight: isCurrent ? '700' : '600',
                      textAlign: 'center',
                    }}
                  >
                    {label}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
});

export default Stepper;
