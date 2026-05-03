type SyncEventType =
  | 'sync:start'
  | 'sync:progress'
  | 'sync:item-done'
  | 'sync:complete'
  | 'sync:error'

interface SyncStartPayload { total: number }
interface SyncProgressPayload { resource: string; done: number; total: number }
interface SyncItemDonePayload { resource: string; count: number }
interface SyncCompletePayload { synced: string[] }
interface SyncErrorPayload { resource: string; error: string }

type SyncEventPayload =
  | SyncStartPayload
  | SyncProgressPayload
  | SyncItemDonePayload
  | SyncCompletePayload
  | SyncErrorPayload

type Listener = (payload: SyncEventPayload) => void

const listeners = new Map<SyncEventType, Set<Listener>>()

export const SyncEventBus = {
  emit(event: SyncEventType, payload: SyncEventPayload): void {
    listeners.get(event)?.forEach(fn => fn(payload))
  },

  subscribe(event: SyncEventType, listener: Listener): () => void {
    if (!listeners.has(event)) listeners.set(event, new Set())
    listeners.get(event)!.add(listener)
    return () => listeners.get(event)?.delete(listener)
  },
}
