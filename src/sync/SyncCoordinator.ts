import { LocalVersionStore, VersionMap } from './LocalVersionStore'
import { SyncEventBus } from './SyncEventBus'
import {
  fetchSyncManifest,
  SyncableRepository,
  SyncRepositoryProgress,
  SyncResult,
} from './SyncableRepository'
import { SpeciesRepository } from './repositories/SpeciesRepository'
import { FamilyRepository } from './repositories/FamilyRepository'
import { PseudonymRepository } from './repositories/PseudonymRepository'
import { SiteRepository } from './repositories/SiteRepository'
import { SiteTenantRepository } from './repositories/SiteTenantRepository'
import { SiteSectionRepository } from './repositories/SiteSectionRepository'
import { CategoryRepository } from './repositories/CategoryRepository'
import { CategoryTypeRepository } from './repositories/CategoryTypeRepository'
import { ZoneTypeRepository } from './repositories/ZoneTypeRepository'
import { SiteTypeRepository } from './repositories/SiteTypeRepository'
import { TenantTreeRepository } from './repositories/TenantTreeRepository'
import NetInfo from '@react-native-community/netinfo'
import { createSerialQueue } from './serialQueue'
import {
  getTenantContextRevision,
  isTenantChangeActive,
  TenantContextBusyError,
  tryAcquireTenantDataAccess,
} from '@services/tenantContextLock'

const repositories = [
  new FamilyRepository(),
  new SpeciesRepository(),
  new PseudonymRepository(),
  new SiteRepository(),
  new ZoneTypeRepository(),
  new SiteTypeRepository(),
  new SiteTenantRepository(),
  new SiteSectionRepository(),
  new CategoryRepository(),
  new CategoryTypeRepository(),
  new TenantTreeRepository(),
]

const RESOURCE_DEPENDENCIES: Record<string, string[]> = {
  species:        ['families'],
  pseudonyms:     ['species'],
  zone_types:     [],
  site_types:     [],
  site_tenants:   ['sites', 'zone_types', 'site_types'],
  site_sections:  ['site_tenants'],
  category_types: ['categories'],
  // category_types: los inconvenientes del árbol referencian tb_tipo_categoria (FK activa en SQLite).
  trees:          ['species', 'sites', 'site_tenants', 'site_sections', 'category_types'],
}

interface SyncTarget {
  repo: SyncableRepository<any, any>
  versionKey: string
  remote: VersionMap[string]
  local: VersionMap[string] | null
}

export type SyncCoordinatorProgressPhase =
  | 'offline'
  | 'manifest'
  | 'manifest-error'
  | 'planning'
  | 'skipped'
  | 'resource-start'
  | 'resource-progress'
  | 'resource-complete'
  | 'resource-error'
  | 'complete'

export interface SyncCoordinatorProgress {
  phase: SyncCoordinatorProgressPhase
  resource?: string
  repositoryPhase?: SyncRepositoryProgress['phase']
  index?: number
  total?: number
  count?: number
  totalCount?: number
  ms?: number
  error?: string
}

interface SyncCoordinatorOptions {
  onProgress?: (progress: SyncCoordinatorProgress) => void
  throwOnUnavailable?: boolean
}

/**
 * Punto de entrada único para el sistema de sync de catálogos.
 *
 * Uso desde la UI:
 *   await SyncCoordinator.sync()
 *
 * Emite eventos en SyncEventBus para que la UI pueda mostrar progreso.
 *
 * Las llamadas se ejecutan de una en una (cola en serie). Cada sync lee el mapa de versiones al
 * empezar y lo guarda al final: dos en paralelo (p. ej. la preparación del tenant mientras el
 * usuario refresca "Por Corregir") escribían las mismas tablas a la vez y la última pisaba las
 * versiones de la otra.
 */
// Descargas encoladas o en curso. Permite que una pantalla que se abre a mitad de un pull (p. ej.
// Configuración tras el login) sepa que debe releer sus conteos en vivo aunque 'sync:start' ya pasó.
let activeSyncs = 0

export const SyncCoordinator = {
  /** true mientras haya una descarga servidor → teléfono encolada o ejecutándose. */
  get isRunning(): boolean {
    return activeSyncs > 0
  },

  sync(scope?: string[], options: SyncCoordinatorOptions = {}): Promise<SyncResult[]> {
    const requestedRevision = getTenantContextRevision()
    const requestedWhileChanging = isTenantChangeActive()
    activeSyncs += 1
    const run = enqueueSync(async () => {
      if (requestedWhileChanging || requestedRevision !== getTenantContextRevision()) {
        throw new TenantContextBusyError('El tenant cambió mientras la sincronización esperaba. Vuelve a sincronizar los datos del tenant activo.')
      }
      const releaseContext = tryAcquireTenantDataAccess()
      if (!releaseContext) throw new TenantContextBusyError()
      try {
        return await runSync(scope, options)
      } finally {
        releaseContext()
      }
    })
    void run.then(() => { activeSyncs -= 1 }, () => { activeSyncs -= 1 })
    return run
  },
}

const enqueueSync = createSerialQueue()

async function runSync(scope?: string[], options: SyncCoordinatorOptions = {}): Promise<SyncResult[]> {
    const netState = await NetInfo.fetch()
    const hasInternet = Boolean(netState.isConnected) && netState.isInternetReachable !== false
    if (!hasInternet) {
      options.onProgress?.({ phase: 'offline' })
      if (options.throwOnUnavailable) {
        throw new Error('No hay conexión para sincronizar datos offline.')
      }
      return []
    }


    const manifestStartedAt = Date.now()
    options.onProgress?.({ phase: 'manifest' })
    const manifest = await fetchSyncManifest()
    if (!manifest) {
      options.onProgress?.({ phase: 'manifest-error' })
      if (options.throwOnUnavailable) {
        throw new Error('No se pudo consultar el manifest de sincronización.')
      }
      return []
    }
    options.onProgress?.({ phase: 'planning', ms: Date.now() - manifestStartedAt })

    // ── EXPANSIÓN DE SCOPE: incluir dependencias transitivas ──
    // Si alguien llama sync(['trees']), expandir automáticamente para incluir prereqs.
    // El orden de ejecución lo define el array repositories, no el scope expandido.
    if (scope) {
      const expanded = new Set(scope)
      let changed = true
      while (changed) {
        changed = false
        for (const resource of [...expanded]) {
          const deps = RESOURCE_DEPENDENCIES[resource] ?? []
          for (const dep of deps) {
            if (!expanded.has(dep)) {
              expanded.add(dep)
              changed = true
            }
          }
        }
      }
      scope = [...expanded]
    }

    // ── VALIDACIÓN TEMPRANA: prereqs de trees deben estar en el manifest ──
    const syncIncludesTrees = !scope || scope.includes('trees')
    if (syncIncludesTrees) {
      const TREES_REQUIRED_IN_MANIFEST = [
        'families',
        'species',
        'sites',
        'zone_types',
        'site_types',
        'site_tenants',
        'site_sections',
        'trees',
      ]
      const missingFromManifest = TREES_REQUIRED_IN_MANIFEST.filter(r => !manifest.resources[r])
      if (missingFromManifest.length > 0) {
        const errMsg = `Manifest incompleto: faltan recursos ${missingFromManifest.join(', ')}. Sync abortado.`
        options.onProgress?.({ phase: 'manifest-error', error: errMsg })
        if (options.throwOnUnavailable) throw new Error(errMsg)
        return []
      }
    }

    const localVersions = await LocalVersionStore.getAll()

    const targets: SyncTarget[] = []
    for (const repo of repositories) {
      if (scope && !scope.includes(repo.resourceName)) continue
      const remote = manifest.resources[repo.resourceName]
      if (!remote) continue
      const versionKey = await repo.getVersionKey()
      const local = localVersions[versionKey] ?? null
      if (!local || local.version !== remote.version) {
        targets.push({ repo, versionKey, remote, local })
      }
    }

    // ── GUARDIA FK PARA trees ──────────────────────────────────────────────
    // Si trees va a sincronizarse, forzar re-sync FULL de sus deps FK críticos
    // (species, site_tenants → site_sections). Se hace FULL (local: null) y no incremental
    // porque el incremental solo trae registros modificados después del último sync:
    // una especie/sección VIEJA que un árbol referencia (o que se perdió en un sync
    // parcial previo) nunca se re-descargaría → el árbol se OMITE por FK ausente en
    // TenantTreeRepository (ver tb_arbol_sync_skip) y no aparece en "Árboles".
    // site_tenants/site_sections son pocos (baratos). species es catálogo GLOBAL: el full
    // re-baja todo el catálogo cuando trees sincroniza; aceptable por ser payload escalar
    // (sin geometría) y solo cuando hay árboles que validar. Garantiza la completitud FK.
    if (targets.some(t => t.repo.resourceName === 'trees')) {
      const FK_PREREQS_FOR_TREES = ['species', 'site_tenants', 'site_sections']
      let changed = false
      for (const depName of FK_PREREQS_FOR_TREES) {
        const existing = targets.find(t => t.repo.resourceName === depName)
        if (existing) {
          // Ya es target (su versión cambió): forzarlo a FULL para no quedarnos en incremental.
          if (existing.local !== null) {
            existing.local = null
            changed = true
          }
          continue
        }
        const depRepo = repositories.find(r => r.resourceName === depName)
        const depRemote = manifest.resources[depName]
        if (depRepo && depRemote) {
          const depVersionKey = await depRepo.getVersionKey()
          targets.push({
            repo: depRepo,
            versionKey: depVersionKey,
            remote: depRemote,
            local: null, // full sync: trae todas las secciones/tenants del tenant
          })
          changed = true
        }
      }
      if (changed) {
        const repoOrder = new Map(repositories.map((r, i) => [r.resourceName, i]))
        targets.sort((a, b) =>
          (repoOrder.get(a.repo.resourceName) ?? 999) - (repoOrder.get(b.repo.resourceName) ?? 999),
        )
      }
    }
    // ──────────────────────────────────────────────────────────────────────

    if (targets.length === 0) {
      options.onProgress?.({ phase: 'skipped', total: 0 })
      return []
    }

    SyncEventBus.emit('sync:start', { total: targets.length })

    const syncedVersionKeys: string[] = []
    const syncedResources: string[] = []
    const syncResults: SyncResult[] = []

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i]
      const index = i + 1
      const resourceStartedAt = Date.now()
      const progressBase = {
        resource: target.repo.resourceName,
        index,
        total: targets.length,
      }

      try {
        // ── BLOQUEO DE PREREQS: no ejecutar si un dep falló ──
        const deps = RESOURCE_DEPENDENCIES[target.repo.resourceName] ?? []
        const failedDep = deps
          .map(dep => syncResults.find(r => r.resource === dep))
          .find(r => r?.error)

        if (failedDep) {
          syncResults.push({
            resource: target.repo.resourceName,
            synced: 0,
            skipped: false,
            error: `Prereq fallido: ${failedDep.resource} — ${failedDep.error}`,
          })
          options.onProgress?.({
            phase: 'resource-error',
            ...progressBase,
            error: `No se puede sincronizar ${target.repo.resourceName}: ${failedDep.resource} falló.`,
          })
          SyncEventBus.emit('sync:progress', { resource: target.repo.resourceName, done: index, total: targets.length })
          continue
        }

        options.onProgress?.({ phase: 'resource-start', ...progressBase })
        SyncEventBus.emit('sync:progress', {
          resource: target.repo.resourceName,
          done: i,
          total: targets.length,
        })

        const result = await target.repo.sync(target.remote, target.local, {
          expectedCount: target.remote.count,
          onProgress: progress => {
            options.onProgress?.({
              phase: 'resource-progress',
              ...progressBase,
              repositoryPhase: progress.phase,
              count: progress.count,
              totalCount: progress.totalCount,
              ms: progress.ms,
              error: progress.error,
            })
          },
        })
        syncResults.push(result)
        if (!result.error && !result.skipped) {
          syncedVersionKeys.push(target.versionKey)
          syncedResources.push(result.resource)
        }
        options.onProgress?.({
          phase: result.error ? 'resource-error' : 'resource-complete',
          ...progressBase,
          count: result.synced,
          ms: Date.now() - resourceStartedAt,
          error: result.error,
        })
        SyncEventBus.emit('sync:progress', {
          resource: target.repo.resourceName,
          done: index,
          total: targets.length,
        })
      } catch (err: any) {
        syncResults.push({
          resource: target.repo.resourceName,
          synced: 0,
          skipped: false,
          error: err?.message ?? 'Unknown error',
        })
        options.onProgress?.({
          phase: 'resource-error',
          ...progressBase,
          ms: Date.now() - resourceStartedAt,
          error: err?.message ?? 'Unknown error',
        })
      }
    }

    if (syncedVersionKeys.length > 0) {
      const updatedVersions: VersionMap = { ...localVersions }
      for (const versionKey of syncedVersionKeys) {
        const target = targets.find(item => item.versionKey === versionKey)
        if (target) {
          updatedVersions[versionKey] = target.remote
        }
      }
      await LocalVersionStore.setAll(updatedVersions)
    }

    SyncEventBus.emit('sync:complete', { synced: syncedResources })
    options.onProgress?.({ phase: 'complete', total: targets.length })

    return syncResults
}
