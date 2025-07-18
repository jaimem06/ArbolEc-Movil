import { StyleSheet } from 'react-native';

export const treeDetailBottomSheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)', // Fondo semitransparente
  },
  container: {
    backgroundColor: '#1E3B4F', // Fondo oscuro como en la imagen
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
    maxHeight: '70%',
    minHeight: 350, // Altura mínima para que se vea el contenido
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -5 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 15,
  },
  closeButton: {
    alignSelf: 'flex-end',
    padding: 5,
  },
  closeIcon: {
    width: 24,
    height: 24,
    tintColor: '#fff', // Color del icono de cerrar
  },
  header: {
    alignItems: 'center',
    marginBottom: 15,
  },
  commonName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#E0E0E0', // Texto claro
  },
  scientificName: {
    fontSize: 16,
    color: '#B0B0B0', // Texto más claro para el nombre científico
    fontStyle: 'italic',
    marginTop: 5,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  statBox: {
    backgroundColor: '#304D63', // Fondo de las cajas de estadísticas
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 15,
    alignItems: 'center',
    width: '30%', // Para distribuir equitativamente
  },
  statLabel: {
    fontSize: 12,
    color: '#A0A0A0', // Texto más claro para las etiquetas
    marginBottom: 5,
  },
  statValueGreen: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#A0E67E', // Color verde brillante para los valores
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2C495F', // Línea divisoria
    paddingBottom: 5,
  },
  infoLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#E0E0E0',
  },
  infoValue: {
    fontSize: 14,
    color: '#B0B0B0',
    flexShrink: 1, // Permite que el texto se ajuste si es largo
    textAlign: 'right',
  },
  healthContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 15,
    marginBottom: 20,
    justifyContent: 'center',
  },
  healthTag: {
    flexDirection: 'row',
    backgroundColor: '#5cb85c', // Verde para tags de salud
    borderRadius: 15,
    paddingVertical: 5,
    paddingHorizontal: 10,
    margin: 5,
    alignItems: 'center',
  },
  healthTagYellow: {
    flexDirection: 'row',
    backgroundColor: '#f0ad4e', // Amarillo para tags de riesgo
    borderRadius: 15,
    paddingVertical: 5,
    paddingHorizontal: 10,
    margin: 5,
    alignItems: 'center',
  },
  healthTagText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
    marginRight: 5,
  },
  healthTagCount: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#2C495F',
    paddingTop: 15,
  },
  codeText: {
    fontSize: 14,
    color: '#B0B0B0',
    fontWeight: '600',
  },
  viewMoreButton: {
    backgroundColor: '#007BFF', // Azul para el botón "Ver más"
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 15,
  },
  viewMoreButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  qrCodeIcon: {
    width: 30,
    height: 30,
    tintColor: '#E0E0E0', // Color del icono QR
  },
  loadingText: {
    color: '#E0E0E0',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 16,
  }
});