import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing, useWindowDimensions } from 'react-native';
import { styles, COLORS } from './LoaderStyles';

// --- Componente Dot (Punto individual animado) ---
// Este componente representa un único punto que se anima.
const Dot = ({ delay, dotSize, dotGap }) => {
  const scaleAnim = useRef(new Animated.Value(0)).current; // Valor inicial de la escala es 0

  useEffect(() => {
    // Define la secuencia de animación para un punto
    const animation = Animated.loop(
      Animated.sequence([
        // Espera un retraso antes de empezar
        Animated.delay(delay),
        // Anima la escala a 1
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }),
        // Anima la escala de vuelta a 0
        Animated.timing(scaleAnim, {
          toValue: 0,
          duration: 400,
          easing: Easing.in(Easing.ease),
          useNativeDriver: false,
        }),
        // Agrega un pequeño retraso para que la animación completa dure 1200ms
        Animated.delay(400)
      ])
    );

    animation.start(); // Inicia la animación en bucle

    // Limpia la animación cuando el componente se desmonta
    return () => animation.stop();
  }, [scaleAnim, delay]);

  // Interpola el valor de la escala para crear un efecto de "salto"
  const scale = scaleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 1.2], // Escala desde el 50% al 120%
  });

  return (
    <Animated.View
      style={[
        styles.dot,
        {
          width: dotSize,
          height: dotSize,
          borderRadius: dotSize / 2,
          marginHorizontal: dotGap,
          backgroundColor: COLORS.green,
          transform: [{ scale }],
        },
      ]}
    />
  );
};

const Loader = ({ text = '' } = {}) => {
  const { width, height } = useWindowDimensions();
  const shortSide = Math.min(width, height);

  const dotSize = Math.max(30, Math.min(72, Math.round(shortSide * 0.095)));
  const dotGap = Math.max(10, Math.min(22, Math.round(dotSize * 0.3)));

  return (
    <View style={styles.container}>
      <View style={styles.loaderContainer}>
        <Dot delay={0} dotSize={dotSize} dotGap={dotGap} />
        <Dot delay={200} dotSize={dotSize} dotGap={dotGap} />
        <Dot delay={400} dotSize={dotSize} dotGap={dotGap} />
      </View>
      {text ? (
        <Text style={{ marginTop: 16, color: COLORS.green, fontSize: 16, textAlign: 'center' }}>
          {text}
        </Text>
      ) : null}
    </View>
  );
};

export default Loader;