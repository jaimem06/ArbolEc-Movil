import React, { forwardRef } from 'react';
import { ImageBackground, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { typography } from '@styles/theme';

/**
 * Etiqueta física del árbol sobre la plantilla institucional (`assets/plantilla_qr.png`, 825 × 1150).
 * Todo se posiciona en porcentajes del ancho/alto de la plantilla, medidos sobre la imagen:
 * nombres entre la cabecera y la copa, el QR dentro del recuadro blanco (x 148–585, y 450–846) y
 * el código bajo el tronco, encima de "Proyecto UNL". El mismo componente sirve para la vista en
 * pantalla y para la captura a PNG (ref), así lo que se comparte es lo que se ve.
 */
export interface TreeQrLabelProps {
  commonName: string;
  scientificName: string;
  code: string;
  /** Contenido del QR (URL pública del árbol). */
  qrValue: string;
  /** Ancho en puntos; el alto sale del aspecto de la plantilla. */
  width: number;
}

export const TEMPLATE_WIDTH = 825;
export const TEMPLATE_HEIGHT = 1150;
export const TEMPLATE_ASPECT = TEMPLATE_HEIGHT / TEMPLATE_WIDTH;

const TEMPLATE = require('../../assets/plantilla_qr.png');

// Recuadro blanco de la copa medido contra el verde del dibujo (la marca de agua lo atraviesa, así
// que un umbral de blanco puro lo recortaba por la derecha): x 190–633, y 440–848. El QR es el
// cuadrado inscrito en su altura, centrado; el fondo blanco cubre el recuadro completo.
const BOX = { left: 190, right: 633, top: 440, bottom: 848 };
const BOX_WIDTH = BOX.right - BOX.left;
const BOX_HEIGHT = BOX.bottom - BOX.top;

const TreeQrLabel = forwardRef<View, TreeQrLabelProps>(({ commonName, scientificName, code, qrValue, width }, ref) => {
  const px = (value: number) => (value / TEMPLATE_WIDTH) * width;
  const height = width * TEMPLATE_ASPECT;
  const boxWidth = px(BOX_WIDTH);
  const boxHeight = px(BOX_HEIGHT);
  // Zona de silencio mínima: el QR ocupa casi toda la altura del recuadro.
  const qrPadding = boxHeight * 0.03;
  const qrSize = Math.min(boxWidth, boxHeight) - qrPadding * 2;

  return (
    <View ref={ref} collapsable={false} style={{ width, height }}>
      <ImageBackground source={TEMPLATE} style={StyleSheet.absoluteFill} resizeMode="stretch" />

      {/* Nombre común y científico: franja libre entre la cabecera (y≈185) y la copa (y≈350). */}
      <View style={[styles.names, { top: px(196), height: px(150), paddingHorizontal: px(70) }]}>
        <Text
          style={[styles.commonName, { fontSize: px(58), lineHeight: px(66) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {commonName}
        </Text>
        {scientificName ? (
          <Text
            style={[styles.scientificName, { fontSize: px(38), lineHeight: px(46) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {scientificName}
          </Text>
        ) : null}
      </View>

      {/* QR dentro del recuadro blanco de la copa. */}
      <View style={[styles.qrBox, { left: px(BOX.left), top: px(BOX.top), width: boxWidth, height: boxHeight }]}>
        <QRCode value={qrValue} size={qrSize} backgroundColor="#FFFFFF" color="#000000" ecl="M" />
      </View>

      {/* Código bajo el tronco (y≈970), sobre la línea "Proyecto UNL" (y≈1030). */}
      <View style={[styles.codeRow, { top: px(972), height: px(56), paddingHorizontal: px(70) }]}>
        <Text
          style={[styles.code, { fontSize: px(40), lineHeight: px(48), letterSpacing: px(1.5) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {code}
        </Text>
      </View>
    </View>
  );
});

TreeQrLabel.displayName = 'TreeQrLabel';

export default TreeQrLabel;

const styles = StyleSheet.create({
  names: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commonName: {
    color: '#1C2B1E',
    fontWeight: '800',
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
  scientificName: {
    color: '#2F4A33',
    fontStyle: 'italic',
    fontFamily: typography.fontFamily.elegant,
    textAlign: 'center',
  },
  qrBox: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  code: {
    color: '#111111',
    fontWeight: '800',
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
});
