import { StyleSheet } from 'react-native';

export const treeDetailBottomSheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  container: {
    backgroundColor: '#1E3B4F',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 10,
    maxHeight: '70%',
    minHeight: 350,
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
    tintColor: '#fff',
  },
  header: {
    alignItems: 'center',
    marginBottom: 15,
  },
  commonName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#E0E0E0',
  },
  scientificName: {
    fontSize: 16,
    color: '#B0B0B0',
    fontStyle: 'italic',
    marginTop: 5,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  statBox: {
    backgroundColor: '#304D63',
    padding: 4,
    borderRadius: 10,
    alignItems: 'center',
    width: '32%', // Ajustar el ancho para que quepan bien los 3 y sean más compactos
    marginHorizontal: 2, // Espacio entre ellos si es necesario
  },
  statLabel: {
    fontSize: 12,
    color: '#A0A0A0',
    marginBottom: 3,
    textAlign: 'center',
  },
  statValueGreen: {
    fontSize: 14, // Reducir tamaño de fuente
    fontWeight: 'bold',
    color: '#A0E67E',
    textAlign: 'center',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2C495F',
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
    flexShrink: 1,
    textAlign: 'right',
  },
  healthContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
   justifyContent: 'center',
  },
  healthTag: {
    backgroundColor: '#5cb85c',
    borderRadius: 15,
    paddingVertical: 5,
    paddingHorizontal: 10,
    margin: 5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative', // Para posicionar el badge numérico
  },
  healthTagYellow: {
    backgroundColor: '#f0ad4e',
    borderRadius: 15,
    paddingVertical: 5,
    paddingHorizontal: 10,
    margin: 5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative', // Para posicionar el badge numérico
  },
  healthTagText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  healthBadge: {
    position: 'absolute',
    top: -5, // Ajusta la posición vertical
    right: -5, // Ajusta la posición horizontal
    backgroundColor: '#25a52e',
    borderRadius: 10, 
    width: 16, // Ancho fijo
    height: 16, // Alto fijo
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1, // Asegura que esté por encima del tag
  },
  healthBadgeText: {
    color: '#fff',
    fontSize: 10, 
    fontWeight: 'bold',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#2C495F',
    paddingTop: 10,
  },
  codeText: {
    fontSize: 14,
    color: '#B0B0B0',
    fontWeight: '600',
  },
  viewMoreButton: {
    backgroundColor: '#007BFF',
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
    tintColor: '#E0E0E0',
  },
  loadingText: {
    color: '#E0E0E0',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 16,
  },
});