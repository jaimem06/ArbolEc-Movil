import { useState, useEffect } from 'react'
import { SyncEventBus } from './SyncEventBus'

export interface SyncStatus {
  isSyncing: boolean
  syncedResources: string[]
  lastSyncedAt: Date | null
  error: string | null
}

export function useSyncStatus(): SyncStatus {
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncedResources, setSyncedResources] = useState<string[]>([])
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const unsubStart = SyncEventBus.subscribe('sync:start', () => {
      setIsSyncing(true)
      setError(null)
    })

    const unsubComplete = SyncEventBus.subscribe('sync:complete', payload => {
      const p = payload as { synced: string[] }
      setIsSyncing(false)
      setSyncedResources(p.synced)
      setLastSyncedAt(new Date())
    })

    const unsubError = SyncEventBus.subscribe('sync:error', payload => {
      const p = payload as { resource: string; error: string }
      setIsSyncing(false)
      setError(`${p.resource}: ${p.error}`)
    })

    return () => {
      unsubStart()
      unsubComplete()
      unsubError()
    }
  }, [])

  return { isSyncing, syncedResources, lastSyncedAt, error }
}
