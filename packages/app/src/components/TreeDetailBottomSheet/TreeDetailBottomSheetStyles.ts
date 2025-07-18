import { StyleSheet } from 'react-native';

export const treeDetailBottomSheetStyles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    minHeight: 200,
    maxHeight: '70%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  label: {
    fontWeight: 'bold',
    marginTop: 8,
  },
  value: {
    marginLeft: 4,
    color: '#333',
  },
  closeButton: {
    alignSelf: 'flex-end',
    marginBottom: 10,
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#eee',
  },
  closeButtonText: {
    color: '#333',
    fontWeight: 'bold',
  },
});
