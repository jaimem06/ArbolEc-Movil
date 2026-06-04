import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import InicioScreen from '@modules/drawer/presentation/screens/InicioScreen/InicioScreen';
import RegisterTreeScreen from "@modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen"
import EditTreeScreen from '@modules/drawer/presentation/screens/EditTree/EditTreeScreen';
import TreeListScreen from '@modules/drawer/presentation/screens/TreeList/TreeListScreen';
import MyRecordsScreen from '@modules/drawer/presentation/screens/MyRecordsScreen';
import CorrectionsScreen from '@modules/drawer/presentation/screens/Corrections/CorrectionsScreen';
import SettingsScreen from '@modules/drawer/presentation/screens/SettingsScreen';
import CustomDrawer from '@modules/drawer/presentation/components/Drawer';
import { TreeDataItem } from '@modules/drawer/presentation/screens/TreeList/data/treeListService';
import { RegisterTreeForm } from '@modules/drawer/presentation/screens/RegisterTree/types';

export type DrawerParamList = {
  Inicio: undefined;
  MyRecords: { initialTab?: 'synced' | 'pending' | 'draft' } | undefined;
  Corrections: undefined;
  RegisterTree: { localTreeId?: number; initialData?: RegisterTreeForm; formSessionKey?: string; preserveCode?: boolean; editSyncStatus?: string; fromCorrection?: boolean } | undefined;
  EditTree: { treeData: TreeDataItem; treeId?: string };
  TreeList: undefined;
  Map3D: undefined;
  Settings: { requiredTenantSetup?: boolean } | undefined;
};

const Stack = createNativeStackNavigator<DrawerParamList>();

import { View } from 'react-native';
import { useScreenDimensions } from '@modules/drawer/presentation/hooks/useScreenDimensions';

// ... imports

function DrawerScreenWrapper({ ScreenComponent, route, navigation }: any) {
  const [drawerVisible, setDrawerVisible] = React.useState(false);
  const { isTablet } = useScreenDimensions();

  return (
    <>
      <ScreenComponent
        navigation={navigation}
        route={route}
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
        name="MyRecords"
        children={(props) => (
          <DrawerScreenWrapper
            {...props}
            ScreenComponent={MyRecordsScreen}
          />
        )}
      />
      <Stack.Screen
        name="Corrections"
        children={(props) => (
          <DrawerScreenWrapper
            {...props}
            ScreenComponent={CorrectionsScreen}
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
        name="Settings"
        children={(props) => (
          <DrawerScreenWrapper
            {...props}
            ScreenComponent={SettingsScreen}
          />
        )}
      />
    </Stack.Navigator>
  );
}
