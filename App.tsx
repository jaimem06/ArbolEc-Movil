import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, Alert } from 'react-native';
import { offlineInit } from './src/offline';

// Import your existing App component
import { default as ExistingApp } from './App.original';

/**
 * Enhanced App wrapper with offline-first initialization
 */
export default function App() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    initializeOfflineSystem();
  }, []);

  const initializeOfflineSystem = async () => {
    try {
      console.log('[App] Initializing offline-first system...');
      
      // Initialize the offline system
      await offlineInit.initializeForProduction();
      
      setIsInitialized(true);
      setInitError(null);
      console.log('[App] Offline system initialized successfully');
    } catch (error) {
      console.error('[App] Failed to initialize offline system:', error);
      setInitError(error instanceof Error ? error.message : 'Unknown initialization error');
      
      // Show alert for critical initialization failure
      Alert.alert(
        'Error de Inicialización',
        'No se pudo inicializar el sistema offline. La aplicación puede no funcionar correctamente.',
        [
          {
            text: 'Reintentar',
            onPress: () => {
              setIsLoading(true);
              setInitError(null);
              setTimeout(initializeOfflineSystem, 1000);
            }
          },
          {
            text: 'Continuar',
            onPress: () => {
              setIsInitialized(true);
              setInitError(null);
            }
          }
        ]
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Show loading screen during initialization
  if (isLoading) {
    return (
      <View style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f5f5f5'
      }}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={{
          marginTop: 16,
          fontSize: 16,
          color: '#333',
          textAlign: 'center'
        }}>
          Inicializando ArbolEc...
        </Text>
        <Text style={{
          marginTop: 8,
          fontSize: 14,
          color: '#666',
          textAlign: 'center'
        }}>
          Configurando modo offline
        </Text>
      </View>
    );
  }

  // Show error screen if initialization failed
  if (initError && !isInitialized) {
    return (
      <View style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f5f5f5',
        padding: 20
      }}>
        <Text style={{
          fontSize: 18,
          color: '#d32f2f',
          textAlign: 'center',
          fontWeight: 'bold',
          marginBottom: 16
        }}>
          Error de Inicialización
        </Text>
        <Text style={{
          fontSize: 14,
          color: '#666',
          textAlign: 'center',
          lineHeight: 20
        }}>
          {initError}
        </Text>
      </View>
    );
  }

  // Render the main app once initialized
  return <ExistingApp />;
}

/*
INSTRUCCIONES DE INTEGRACIÓN:
=============================

1. Renombra tu App.tsx actual a App.original.tsx
2. Reemplaza tu App.tsx actual con este archivo
3. Actualiza las importaciones en los componentes para usar servicios offline:

  // ANTES:
  import { fetchTrees } from '@utils/mapService';
  import { fetchFamilies } from '@modules/.../selectService';
  
  // AHORA:
  import { useTrees, fetchFamilies } from '@src/offline';

4. Reemplaza el uso de AsyncStorage con repositorios:
  
  // ANTES:
  const data = await AsyncStorage.getItem('DatosArbolesMap');
  
  // AHORA:
  const trees = await TreesRepo.findAll();

5. Usa componentes offline-first:
  
  // ANTES:
  import MapComponent from '@components/MapComponent';
  
  // AHORA:
  import { MapComponentOffline as MapComponent } from '@src/offline';

6. Inicializa en tu componente raíz o index.js:
  
  import { offlineInit } from '@src/offline';
  
  // En el inicio de tu aplicación
  await offlineInit.initialize();

EJEMPLO DE USO EN COMPONENTES:
==============================

import React from 'react';
import { useTrees, useSyncStatus, useOfflineData } from '@src/offline';

function TreeListScreen() {
  const { trees, isLoading, createTree } = useTrees();
  const { isOnline, pendingOperations } = useOfflineStatus();

  return (
   <View>
    {!isOnline && (
      <Text>Modo offline - {pendingOperations} cambios pendientes</Text>
    )}
    {trees.map(tree => (
      <Text key={tree.id}>{tree.code}</Text>
    ))}
   </View>
  );
}

PRUEBAS EN MODO AVIÓN:
======================

1. Habilita el modo avión
2. Abre la aplicación - debería iniciar normalmente con datos semilla
3. Navega por árboles y catálogos - debería funcionar desde SQLite
4. Realiza cambios (crear/editar árboles) - debería encolar mutaciones
5. Reactiva la red - debería sincronizar automáticamente
6. Verifica que los cambios se sincronicen con el servidor

LISTA DE VERIFICACIÓN QA:
=========================

- [ ] La aplicación inicia en modo avión
- [ ] Los árboles se muestran desde la base de datos local
- [ ] Los catálogos funcionan offline (familias, especies, etc.)
- [ ] Se pueden crear/editar árboles offline
- [ ] Los cambios se sincronizan cuando regresa la red
- [ ] El mapa muestra tiles offline
- [ ] El escaneo QR funciona con datos locales
- [ ] Los tokens de autenticación se almacenan de forma segura
- [ ] La sincronización en segundo plano funciona
- [ ] La resolución de conflictos funciona

*/