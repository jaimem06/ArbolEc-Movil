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
INTEGRATION INSTRUCTIONS:
========================

1. Rename your current App.tsx to App.original.tsx
2. Replace your current App.tsx with this file
3. Update your imports in components to use offline services:

   // OLD:
   import { fetchTrees } from '@utils/mapService';
   import { fetchFamilies } from '@modules/.../selectService';
   
   // NEW:
   import { useTrees, fetchFamilies } from '@src/offline';

4. Replace AsyncStorage usage with repositories:
   
   // OLD:
   const data = await AsyncStorage.getItem('DatosArbolesMap');
   
   // NEW:
   const trees = await TreesRepo.findAll();

5. Use offline-first components:
   
   // OLD:
   import MapComponent from '@components/MapComponent';
   
   // NEW:
   import { MapComponentOffline as MapComponent } from '@src/offline';

6. Initialize in your root component or index.js:
   
   import { offlineInit } from '@src/offline';
   
   // In your app startup
   await offlineInit.initialize();

EXAMPLE USAGE IN COMPONENTS:
============================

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

AIRPLANE MODE TESTING:
======================

1. Enable airplane mode
2. Open the app - should start normally with seed data
3. Browse trees and catalogs - should work from SQLite
4. Make changes (create/edit trees) - should queue mutations
5. Re-enable network - should sync automatically
6. Verify changes are synced to server

QA CHECKLIST:
=============

- [ ] App starts in airplane mode
- [ ] Trees show from local database
- [ ] Catalogs work offline (families, species, etc.)
- [ ] Can create/edit trees offline
- [ ] Changes sync when network returns
- [ ] Map shows offline tiles
- [ ] QR scanning works with local data
- [ ] Auth tokens stored securely
- [ ] Background sync works
- [ ] Conflict resolution works

*/