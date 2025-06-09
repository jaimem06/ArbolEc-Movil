import React from 'react';
import { View, TextInput, Button } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';

export default function LoginScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [user, setUser] = React.useState('');
  const [pass, setPass] = React.useState('');
  const onSubmit = () => {
    // TODO: validar via API
    nav.navigate('Map');
  };
  return (
    <View style={{ padding: 16 }}>
      <TextInput placeholder="Usuario" value={user} onChangeText={setUser} />
      <TextInput placeholder="Clave" secureTextEntry value={pass} onChangeText={setPass} />
      <Button title="Ingresar" onPress={onSubmit} />
    </View>
  );
}