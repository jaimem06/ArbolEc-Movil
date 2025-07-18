import { StyleSheet } from 'react-native';

export const MapScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1C2E3A',
  },
  map: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1E3B4F',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: '#E0E0E0',
  },
  errorContainer: {
    padding: 10,
    marginHorizontal: 20,
    backgroundColor: 'rgba(220, 53, 69, 0.15)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(220, 53, 69, 0.3)',
    alignItems: 'center',
    marginBottom: 10,
  },
  errorText: {
    color: '#dc3545',
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '500',
  },
  statsContainer: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    backgroundColor: 'rgba(30, 59, 79, 0.55)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  statsText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#A0E67E',
  },
});