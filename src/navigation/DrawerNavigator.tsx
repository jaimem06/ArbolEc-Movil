import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import InicioScreen from '@modules/drawer/presentation/screens/InicioScreen/InicioScreen';
import RegisterTreeScreen from "@modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen"
import TreeListScreen from '@modules/drawer/presentation/screens/TreeList/TreeListScreen';
import MyRecordsScreen from '@modules/drawer/presentation/screens/MyRecordsScreen';
import CorrectionsScreen from '@modules/drawer/presentation/screens/Corrections/CorrectionsScreen';
import SettingsScreen from '@modules/drawer/presentation/screens/SettingsScreen';
import AssignedReportsScreen, { type ReportTabKey } from '@modules/citizenReport/presentation/screens/AssignedReportsScreen';
import AssignedReportDetailScreen from '@modules/citizenReport/presentation/screens/AssignedReportDetailScreen';
import CustomDrawer from '@modules/drawer/presentation/components/Drawer';
import TenantPreparationBanner from '@modules/drawer/presentation/components/TenantPreparationBanner';
import ChangePasswordModal from '@modules/auth/presentation/components/ChangePasswordModal';
import { TreeDataItem } from '@modules/drawer/presentation/screens/TreeList/data/treeListService';
import { RegisterTreeForm } from '@modules/drawer/presentation/screens/RegisterTree/types';

export type DrawerParamList = {
  Inicio: undefined;
  MyRecords: { initialTab?: 'synced' | 'pending' | 'draft' } | undefined;
  Corrections: undefined;
  RegisterTree: { localTreeId?: number; initialData?: RegisterTreeForm; formSessionKey?: string; preserveCode?: boolean; editSyncStatus?: string; fromCorrection?: boolean } | undefined;
  /** focusTreeId/focusCode: abrir la lista buscando ese árbol y con su tarjeta desplegada (ficha QR). */
  TreeList: { focusTreeId?: string; focusCode?: string | null; refreshAt?: number } | undefined;
  Map3D: undefined;
  Settings: { requiredTenantSetup?: boolean } | undefined;
  // Reportes ciudadanos: el push de asignación abre `AssignedReports` (nombre fijado por el backend).
  AssignedReports: { initialTab?: ReportTabKey } | undefined;
  AssignedReportDetail: { reportId: number };
};

const Stack = createNativeStackNavigator<DrawerParamList>();

import { View } from 'react-native';
import { useScreenDimensions } from '@modules/drawer/presentation/hooks/useScreenDimensions';

// ... imports

function withDrawer(ScreenComponent: React.ComponentType<any>) {
  return function WrappedScreen(props: any) {
    const [drawerVisible, setDrawerVisible] = React.useState(false);
    // Configuración muestra el progreso completo de la preparación; el resto, la franja global.
    const showPreparationBanner = props.route.name !== 'Settings';

    return (
      <>
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            <ScreenComponent
              {...props}
              onToggleDrawer={() => setDrawerVisible(true)}
            />
          </View>
          {showPreparationBanner && (
            <TenantPreparationBanner onOpenSettings={() => props.navigation.navigate('Settings')} />
          )}
        </View>
        <CustomDrawer
          navigation={props.navigation}
          isOpen={drawerVisible}
          onClose={() => setDrawerVisible(false)}
          currentRoute={props.route.name}
        />
      </>
    );
  };
}

export default function DrawerNavigator() {
  return (
    <>
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="Inicio" component={withDrawer(InicioScreen)} />
        <Stack.Screen name="MyRecords" component={withDrawer(MyRecordsScreen)} />
        <Stack.Screen name="Corrections" component={withDrawer(CorrectionsScreen)} />
        <Stack.Screen name="RegisterTree" component={withDrawer(RegisterTreeScreen)} />
        <Stack.Screen name="TreeList" component={withDrawer(TreeListScreen)} />
        <Stack.Screen name="Settings" component={withDrawer(SettingsScreen)} />
        <Stack.Screen name="AssignedReports" component={withDrawer(AssignedReportsScreen)} />
        <Stack.Screen name="AssignedReportDetail" component={withDrawer(AssignedReportDetailScreen)} />
      </Stack.Navigator>
      {/* Contraseña temporal (cuenta creada por un administrador): bloquea el área autenticada hasta cambiarla. */}
      <ChangePasswordModal />
    </>
  );
}
