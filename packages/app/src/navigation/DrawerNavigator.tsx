import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import InicioScreen from '@modules/drawer/presentation/screens/InicioScreen';
import EjemploScreen from '@modules/drawer/presentation/screens/EjemploScreen';
import RegisterTreeScreen from "@modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen"
import CustomDrawer from '@modules/drawer/presentation/components/CustomDrawer';

export type DrawerParamList = {
  Inicio: undefined;
  Ejemplo: undefined;
  RegisterTree: undefined;
};

const Stack = createNativeStackNavigator<DrawerParamList>();

function DrawerScreenWrapper({ ScreenComponent, route, navigation }: any) {
  const [drawerVisible, setDrawerVisible] = React.useState(false);

  return (
    <>
      <ScreenComponent 
        navigation={navigation}
        onToggleDrawer={() => setDrawerVisible(true)}
      />
      <CustomDrawer 
        navigation={navigation}
        isOpen={drawerVisible}
        onClose={() => setDrawerVisible(false)}
        currentRoute={route.name}
      />
    </>
  );
}

export default function DrawerNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen 
        name="Inicio" 
        children={(props) => (
          <DrawerScreenWrapper 
            {...props} 
            ScreenComponent={InicioScreen}
          />
        )}
      />
      <Stack.Screen 
        name="Ejemplo" 
        children={(props) => (
          <DrawerScreenWrapper 
            {...props} 
            ScreenComponent={EjemploScreen}
          />
        )}
      />
      <Stack.Screen 
        name="RegisterTree" 
        children={(props) => (
          <DrawerScreenWrapper 
            {...props} 
            ScreenComponent={RegisterTreeScreen}
          />
        )}
      />
    </Stack.Navigator>
  );
}