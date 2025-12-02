import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import InicioScreen from '@modules/drawer/presentation/screens/InicioScreen';
import EjemploScreen from '@modules/drawer/presentation/screens/EjemploScreen';
import RegisterTreeScreen from "@modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen"
import EditTreeScreen from '@modules/drawer/presentation/screens/EditTreeScreen';
import TreeListScreen from '@modules/tree-list/presentation/screens/TreeListScreen';
import CustomDrawer from '@modules/drawer/presentation/components/Drawer';
import Map3DScreen from '@modules/drawer/presentation/screens/Map3DScreen';

export type DrawerParamList = {
  Inicio: undefined;
  Ejemplo: undefined;
  RegisterTree: undefined;
  EditTree: undefined;
  TreeList: undefined;
  Map3D: undefined;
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
      <Stack.Screen
        name="EditTree"
        children={(props) => (
          <DrawerScreenWrapper
            {...props}
            ScreenComponent={EditTreeScreen}
          />
        )}
      />
      <Stack.Screen
        name="TreeList"
        children={(props) => (
          <DrawerScreenWrapper
            {...props}
            ScreenComponent={TreeListScreen}
          />
        )}
      />
      <Stack.Screen
        name="Map3D"
        children={(props) => (
          <DrawerScreenWrapper
            {...props}
            ScreenComponent={Map3DScreen}
          />
        )}
      />
    </Stack.Navigator>
  );
}