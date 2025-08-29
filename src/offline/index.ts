// Main offline-first exports

// Core services
export { offlineInit, OfflineInitService } from '../services/offline/OfflineInitService';
export { syncService, SyncService } from '../services/sync/SyncService';
export { serverApi, ServerApiClient, ApiError } from '../services/api/serverApi';
export { SeedService } from '../services/seed/SeedService';
export { mapboxOfflineService, MapboxOfflineService } from '../services/mapbox/OfflineService';
export { default as SecureStorageService } from '../services/auth/secureStorage';

// Database
export { initDatabase, getDatabase, getKV, setKV, runTransaction, batchUpsert } from '../db/db';
export * from '../db/types';

// Repositories
export { TreesRepo, TreeDetailsRepo, CatalogsRepo, QueueRepo } from '../repositories';
export * from '../repositories';

// Hooks
export * from '../hooks/useSyncStatus';
export * from '../hooks/useOfflineData';

// Offline-first services (avoid re-export conflicts)
export { AuthService, login, logout, isAuthenticated, getCurrentUser, getToken } from '../modules/auth/data/authServiceOffline';
export { 
  extractTreeCodeFromUrl, 
  findTreeByCode, 
  processQRCode, 
  getTreeById, 
  searchTreesByCode, 
  getAllTrees,
  updateTreeVerification,
  isTreeDataAvailable 
} from '../modules/qr/data/qrServiceOffline';
export { 
  fetchFamilies, 
  fetchSpecies, 
  fetchParishes, 
  fetchCommonNames, 
  fetchSites,
  getSpeciesByFamily,
  getCommonNamesBySpecie,
  getSitesByParish,
  getSitesByType,
  getSitesByParishAndType,
  uniqueSiteTypes,
  fetchAllCatalogs,
  areCatalogsAvailable
} from '../modules/drawer/presentation/screens/RegisterTree/data/selectServiceOffline';

// Components
export { default as MapComponentOffline } from '../components/MapComponent/MapComponentOffline';