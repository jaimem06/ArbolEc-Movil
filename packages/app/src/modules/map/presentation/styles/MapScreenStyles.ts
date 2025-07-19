import { StyleSheet } from 'react-native';

export const MapScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1E3B4F',
  },
  map: {
    flex: 1,
  },
  statsContainer: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    backgroundColor: 'rgba(30,59,79,0.85)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statsText: {
    color: '#A0E67E',
    fontWeight: 'bold',
    fontSize: 14,
  },
  loaderOverlay: {
    position: 'absolute',
    left: 0, top: 0, right: 0, bottom: 0,
    zIndex: 20,
    backgroundColor: 'rgba(30,59,79,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#A0E67E',
    marginTop: 12,
    fontSize: 15,
    fontWeight: '500',
  },
  errorContainer: {
    position: 'absolute',
    top: 80,
    left: 0,
    right: 0,
    zIndex: 30,
    backgroundColor: '#ffdddd',
    padding: 12,
    borderRadius: 8,
    marginHorizontal: 16,
    alignItems: 'center',
  },
  errorText: {
    color: '#b00020',
    fontWeight: 'bold',
    fontSize: 14,
  },
});