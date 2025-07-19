import { StyleSheet, Platform } from 'react-native';

export const LoginScreenStyles = StyleSheet.create({
  background: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    backgroundColor: 'transparent',
  },
  logo: {
    width: 100,
    height: 100,
    position: 'absolute',
    top: 58,
    alignSelf: 'center',
    zIndex: 2,
  },
  
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    marginBottom: 12,
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255,255,255,0.92)',
    ...Platform.select({
      android: { elevation: 2 },
      ios: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }
    }),
  },
  inputIcon: {
    marginRight: 6,
  },
  inputText: {
    flex: 1,
    color: '#222',
    fontSize: 14,
  },
  placeholderText: {
    color: '#888',
  },
  buttonContainer: {
    marginTop: 12,
    width: '100%',
  },
  button: {
    backgroundColor: '#1E3B4F',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#A0E67E',
    fontSize: 15,
    fontWeight: 'bold',
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    width: '100%',
    marginTop: 10,
  },
  linkButtonLeft: {
    marginTop: 0,
    marginRight: 12,
  },
  linkButtonRight: {
    marginTop: 0,
  },
  linkText: {
    color: '#1E3B4F',
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  linkTextLight: {
    color: '#fff',
    fontSize: 13,
    textDecorationLine: 'underline',
    fontWeight: '500',
    textShadowColor: 'rgba(30,59,79,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});