import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 16,
    left: 16,
    zIndex: 20,
  },
  button: {
    backgroundColor: '#1E3B4F',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 70,
    alignItems: 'center',
  },
  buttonText: {
    color: '#A0E67E',
    fontWeight: 'bold',
    fontSize: 13,
  },
  fabContainer: {
    position: 'absolute',
    bottom: 20, 
    right: 20,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E3B4F',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  modalContent: {
    position: 'absolute',
    bottom: 56, // justo encima del botón, pero más separado
    right: 0,
    backgroundColor: '#1E3B4F',
    borderRadius: 10,
    paddingVertical: 2,
    minWidth: 80,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    alignItems: 'center',
    opacity: 0.98,
    // Animación inicial (fade/slide)
    transform: [{ translateY: 10 }],
  },
  option: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
    marginVertical: 1,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedOption: {
    backgroundColor: '#A0E67E',
  },
  optionText: {
    color: '#A0E67E',
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  selectedOptionText: {
    color: '#1E3B4F',
    fontWeight: 'bold',
  },
});
