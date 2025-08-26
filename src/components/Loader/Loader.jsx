import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing } from 'react-native';
import { colors } from '@styles/theme';
import { styles, COLORS } from './LoaderStyles';

// --- Componente Dot (Punto individual animado) ---
// Este componente representa un único punto que se anima.
const Dot = ({ delay }) => {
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
          useNativeDriver: true,
        }),
        // Anima la escala de vuelta a 0
        Animated.timing(scaleAnim, {
          toValue: 0,
          duration: 400,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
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

  return <Animated.View style={[styles.dot, { transform: [{ scale }] }]} />;
};


// --- Componente Loader principal ---
// Este componente renderiza el contenedor y los tres puntos animados.
const Loader = () => {
  return (
    <View style={styles.container}>
      <View style={styles.loaderContainer}>
        <Dot delay={0} />
        <Dot delay={200} />
        <Dot delay={400} />
      </View>
    </View>
  );
};

export default Loader;