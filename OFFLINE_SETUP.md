# ArbolEc Offline-First Implementation

This document provides complete setup instructions for the offline-first transformation of the ArbolEc mobile application.

## Overview

The app has been transformed to use an **OFFLINE-FIRST** architecture with:

- SQLite database as source of truth
- Repository pattern for data access
- Delta synchronization with conflict resolution
- Secure token storage with expo-secure-store
- Background sync with expo-background-fetch
- Offline map tiles with Mapbox
- Catalog seeding for offline startup

## Installation

### 1. Install Dependencies

The following dependencies have been added:

```bash
npm install expo-sqlite expo-secure-store expo-background-fetch expo-task-manager
```

### 2. Update app.json

Add background fetch capability:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "ITSAppUsesNonExemptEncryption": false,
        "UIBackgroundModes": ["background-fetch"]
      }
    },
    "android": {
      "useNextNotificationsApi": true
    }
  }
}
```

### 3. Build Configuration

For development:
```bash
expo run:android
expo run:ios
```

For production builds:
```bash
eas build --platform android
eas build --platform ios
```

## Implementation Guide

### 1. App Initialization

Replace your existing `App.tsx`:

```typescript
// Rename current App.tsx to App.original.tsx
// Use the provided App.offline.tsx as your new App.tsx

import { offlineInit } from './src/offline';

// Initialize offline system
await offlineInit.initializeForProduction();
```

### 2. Component Refactoring

#### MapComponent

Replace direct API calls with repository access:

```typescript
// OLD
import { fetchTrees } from '@utils/mapService';

// NEW
import { useTrees, MapComponentOffline } from '@src/offline';

function MapScreen() {
  const { trees, isLoading } = useTrees();
  return <MapComponentOffline loadTrees={true} />;
}
```

#### Select Services

Replace API-based selects with offline catalogs:

```typescript
// OLD
import { fetchFamilies } from '@modules/.../selectService';

// NEW
import { fetchFamilies, useCatalogs } from '@src/offline';

function RegisterTreeForm() {
  const { families, species, parishes } = useCatalogs();
  // All catalogs available offline
}
```

#### QR Service

Replace AsyncStorage with repository:

```typescript
// OLD
import { findTreeByCode } from '@modules/qr/data/qrService';

// NEW
import { findTreeByCode } from '@src/offline';

// Same API, but uses SQLite repository
const tree = await findTreeByCode('AR001');
```

#### Authentication

Use secure storage instead of AsyncStorage:

```typescript
// OLD
import { login } from '@modules/auth/data/authService';

// NEW
import { AuthService } from '@src/offline';

const result = await AuthService.login({ email, password });
```

### 3. Database Schema

The following tables are automatically created:

```sql
-- Trees table
CREATE TABLE trees (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  treeVerified INTEGER DEFAULT 0,
  updatedAt INTEGER NOT NULL,
  deleted INTEGER DEFAULT 0
);

-- Tree details table
CREATE TABLE tree_details (
  id TEXT PRIMARY KEY,
  species TEXT,
  height REAL,
  notes TEXT,
  updatedAt INTEGER NOT NULL,
  deleted INTEGER DEFAULT 0
);

-- Catalogs table (JSON storage)
CREATE TABLE catalogs (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updatedAt INTEGER NOT NULL
);

-- Mutation queue for offline operations
CREATE TABLE mutation_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL,
  op TEXT NOT NULL,
  payload TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  attempts INTEGER DEFAULT 0
);

-- Key-value store for metadata
CREATE TABLE kv (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- Migration tracking
CREATE TABLE migrations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  appliedAt INTEGER NOT NULL
);
```

### 4. React Hooks Usage

#### Sync Status

```typescript
import { useSyncStatus, useOfflineStatus } from '@src/offline';

function StatusComponent() {
  const { status, triggerSync } = useSyncStatus();
  const { isOnline, pendingOperations } = useOfflineStatus();
  
  return (
    <View>
      <Text>Status: {isOnline ? 'Online' : 'Offline'}</Text>
      <Text>Pending: {pendingOperations} operations</Text>
      <Button title="Sync Now" onPress={triggerSync} />
    </View>
  );
}
```

#### Data Queries

```typescript
import { useTrees, useTreeDetail, useCatalogs } from '@src/offline';

function DataComponents() {
  // Reactive tree data
  const { trees, createTree, updateTree } = useTrees();
  
  // Single tree detail
  const { detail, updateDetail } = useTreeDetail(treeId);
  
  // All catalogs
  const { families, species, getSpeciesByFamily } = useCatalogs();
  
  return (
    <View>
      {trees.map(tree => (
        <Text key={tree.id}>{tree.code}</Text>
      ))}
    </View>
  );
}
```

### 5. Direct Repository Access

For advanced usage:

```typescript
import { TreesRepo, CatalogsRepo, QueueRepo } from '@src/offline';

// CRUD operations
const trees = await TreesRepo.findAll();
const tree = await TreesRepo.findById('tree123');
await TreesRepo.create({ id: 'new1', code: 'AR001', lat: -0.1, lng: -78.5 });

// Catalog access
const families = await CatalogsRepo.getFamilies();
await CatalogsRepo.setFamilies(newFamilies);

// Queue management
const pending = await QueueRepo.getAllPending();
```

## Testing & Validation

### Airplane Mode Testing

1. **Initial Setup**
   ```bash
   # Start with network enabled
   expo run:android
   # Wait for app to initialize and seed catalogs
   ```

2. **Enable Airplane Mode**
   - Turn on airplane mode
   - Restart the app
   - Should start normally with seed data

3. **Test Offline Functionality**
   - Browse trees (should show from SQLite)
   - View tree details
   - Use catalog selects (families, species, etc.)
   - Create/edit trees (should queue mutations)
   - Scan QR codes (should work with local data)

4. **Test Sync on Network Return**
   - Re-enable network
   - App should automatically sync
   - Check that mutations were sent to server
   - Verify new server data is pulled

### QA Checklist

- [ ] App starts in airplane mode after first sync
- [ ] Trees show from local database
- [ ] Map displays offline tiles
- [ ] Catalogs work without network (families, species, parishes, sites)
- [ ] Can create/edit trees offline (optimistic UI)
- [ ] Changes queue in mutation_queue table
- [ ] Network reconnection triggers automatic sync
- [ ] Mutations sync to server and queue clears
- [ ] Delta sync pulls only new/changed data
- [ ] QR scanning works with local tree data
- [ ] Auth tokens stored securely (expo-secure-store)
- [ ] Background sync executes periodically
- [ ] Conflict resolution works (Last Write Wins)
- [ ] Mapbox offline packs download and work offline
- [ ] Seed data loads on first startup

### Development Scripts

```bash
# Check TypeScript
npm run tsc

# Run with dev client
npm run start

# Build for testing
eas build --profile development --platform android

# Test production build
eas build --profile production --platform android
```

### Hard Reset (for QA)

```typescript
import { offlineInit } from '@src/offline';

// Clear all offline data
await offlineInit.hardReset();
// App will need to re-initialize and re-sync
```

## API Requirements

The backend should support:

### Delta Sync Endpoints

```typescript
// Trees with delta support
GET /trees?since=1640995200000  // timestamp
Response: { trees: [...], timestamp: 1640995300000 }

// Catalogs with delta support  
GET /family?since=1640995200000
GET /specie?since=1640995200000
GET /parish?since=1640995200000
GET /pseudonym?since=1640995200000
```

### Mutation Endpoints

```typescript
// Create/update trees
POST /trees
PUT /trees/:id
DELETE /trees/:id

// Create/update tree details
POST /tree-details
PUT /tree-details/:id
```

### Data Format

Server should include `updatedAt` timestamps and soft delete support:

```json
{
  "id": "tree123",
  "code": "AR001", 
  "lat": -0.1,
  "lng": -78.5,
  "treeVerified": true,
  "updatedAt": 1640995200000,
  "deleted": false
}
```

## Architecture Summary

```
┌─────────────────────────────────────────────────┐
│                    UI Layer                     │
│  Components, Screens, Hooks                     │
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│               Repository Layer                  │
│  TreesRepo, CatalogsRepo, QueueRepo             │
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│              Database Layer                     │
│  SQLite with migrations, transactions           │
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│               Sync Layer                        │
│  Delta sync, conflict resolution, queue         │
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│               Network Layer                     │
│  API client, secure auth, background sync       │
└─────────────────────────────────────────────────┘
```

## Troubleshooting

### Common Issues

1. **Database initialization fails**
   - Check Expo SDK version (requires 53+)
   - Verify expo-sqlite installation

2. **Sync not working**
   - Check network connectivity
   - Verify API endpoints return correct format
   - Check auth token validity

3. **Background sync not executing**
   - Verify background fetch permissions
   - Check TaskManager registration
   - Test on physical device (background tasks limited in simulator)

4. **Mapbox offline tiles not working**
   - Verify Mapbox token and permissions
   - Check offline pack creation and storage
   - Ensure bounds are correct format

### Debug Information

Enable verbose logging:

```typescript
import { offlineInit } from '@src/offline';

// Get system status
const status = await offlineInit.getStatus();
console.log('Offline System Status:', status);
```

This completes the offline-first transformation. The app now functions 100% offline after initial synchronization, with all data operations going through SQLite repositories and automatic sync when connectivity returns.