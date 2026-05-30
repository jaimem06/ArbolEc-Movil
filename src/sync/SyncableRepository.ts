import SecureStorage from '@modules/auth/data/secureStorage'
import { LocalVersionStore, ResourceVersion } from './LocalVersionStore'
import { SyncEventBus } from './SyncEventBus'
import { API_CONFIG } from '@config/apiConfig'

export interface SyncManifest {
  resources: Record<string, ResourceVersion>
  generatedAt: string
}

export interface SyncResult {
  resource: string
  synced: number
  skipped: boolean
  error?: string
}

export type SyncRepositoryProgressPhase =
  | 'fetching'
  | 'fetched'
  | 'persisting'
  | 'persisted'
  | 'error'

export interface SyncRepositoryProgress {
  resource: string
  phase: SyncRepositoryProgressPhase
  count?: number
  totalCount?: number
  ms?: number
  error?: string
}

export interface SyncRepositoryOptions {
  onProgress?: (progress: SyncRepositoryProgress) => void
  expectedCount?: number
  isFullSync?: boolean
}

/**
 * Clase base para todos los repositorios sincronizables.
 *
 * Contrato para implementar en subclases:
 *  - resourceName: nombre del recurso ('species' | 'families' | ...)
 *  - remoteEndpoint: URL base del endpoint de catálogo
 *  - fetchRemote(since?): llama al backend y devuelve los registros
 *  - upsertAll(records): inserta o actualiza en SQLite local
 */
export abstract class SyncableRepository<TRemote, TLocal> {
  abstract readonly resourceName: string
  abstract readonly remoteEndpoint: string

  protected abstract fetchRemote(
    since?: string,
    options?: SyncRepositoryOptions,
  ): Promise<TRemote[]>
  protected abstract upsertAll(
    records: TRemote[],
    options?: SyncRepositoryOptions,
  ): Promise<void>

  async getVersionKey(): Promise<string> {
    return this.resourceName
  }

  protected async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await SecureStorage.getToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  /**
   * Sincroniza este recurso si la versión remota difiere de la local.
   * Llamado por SyncCoordinator — no llamar directamente desde la UI.
   */
  async sync(
    remoteVersion: ResourceVersion,
    localVersion?: ResourceVersion | null,
    options: SyncRepositoryOptions = {},
  ): Promise<SyncResult> {
    const resolvedLocalVersion =
      localVersion === undefined
        ? await LocalVersionStore.get(await this.getVersionKey())
        : localVersion
    const isStale = !resolvedLocalVersion || resolvedLocalVersion.version !== remoteVersion.version

    if (!isStale) {
      return { resource: this.resourceName, synced: 0, skipped: true }
    }

    try {
      const since = resolvedLocalVersion?.updatedAt
      const fetchStartedAt = Date.now()
      const isFullSync = !since
      const syncOptions: SyncRepositoryOptions = {
        ...options,
        expectedCount: isFullSync ? options.expectedCount : undefined,
        isFullSync,
      }
      options.onProgress?.({
        resource: this.resourceName,
        phase: 'fetching',
        totalCount: syncOptions.expectedCount,
      })
      const records = await this.fetchRemote(since, syncOptions)

      options.onProgress?.({
        resource: this.resourceName,
        phase: 'fetched',
        count: records.length,
        totalCount: records.length,
        ms: Date.now() - fetchStartedAt,
      })

      const persistStartedAt = Date.now()
      options.onProgress?.({
        resource: this.resourceName,
        phase: 'persisting',
        totalCount: records.length,
      })

      await this.upsertAll(records, syncOptions)

      options.onProgress?.({
        resource: this.resourceName,
        phase: 'persisted',
        count: records.length,
        totalCount: records.length,
        ms: Date.now() - persistStartedAt,
      })

      SyncEventBus.emit('sync:item-done', {
        resource: this.resourceName,
        count: records.length,
      })

      return { resource: this.resourceName, synced: records.length, skipped: false }
    } catch (err: any) {
      SyncEventBus.emit('sync:error', {
        resource: this.resourceName,
        error: err.message ?? 'Unknown error',
      })
      options.onProgress?.({
        resource: this.resourceName,
        phase: 'error',
        error: err.message ?? 'Unknown error',
      })
      return { resource: this.resourceName, synced: 0, skipped: false, error: err.message }
    }
  }
}

export async function fetchSyncManifest(): Promise<SyncManifest | null> {
  try {
    const token = await SecureStorage.getToken()
    const headers: Record<string, string> = token
      ? { Authorization: `Bearer ${token}` }
      : {}

    const res = await fetch(API_CONFIG.SYNC.MANIFEST, { headers })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}
