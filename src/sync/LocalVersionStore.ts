import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = '@arbolec:sync_versions'
const TREE_CONTRACT_KEY = '@arbolec:sync_contract:trees'
// v9: agrega correccionAplicadaAt/correccionAplicadaPor al payload de /tree/tenant-locations.
// v10: el móvil ahora persiste googleCode/googleCodeSuffix/codeMode del espejo tb_arbol (el backend ya
// los devolvía). El bump fuerza un full re-pull único para backfillear esos códigos en árboles ya
// sincronizados (sin backfill, editar un synced viejo abría sin Plus Code). No requiere deploy backend.
// v11: agrega `comentario` al payload de /tree/tenant-locations. REQUIERE DEPLOY BACKEND PREVIO.
// v12: agrega `eventId` (discriminante de modo prueba: null = árbol real). El backend ya lo devuelve
// (tree/controller.js, mapeo de getTenantLocations), así que este bump no espera deploy propio — pero
// arrastra el re-pull de v11, que SÍ lo espera: si el `comentario` del backend no está desplegado, este
// full re-pull graba comentario=null y no se repite. Desplegar backend ANTES de liberar la app con v12.
// v13: fotos del árbol en el espejo. Desplegar primero el backend que devuelve photoUris.
// Fuerza una descarga completa para recuperar también fotos de registros antiguos.
// v14: inconvenientes del árbol en el espejo (`inconveniences`: tipo de categoría + texto extra), para
// filtrar por problemas físicos y riesgos potenciales y contar sanidad sin conexión. REQUIERE DEPLOY
// BACKEND PREVIO: un backend anterior no envía el campo y el re-pull dejaría tb_inconveniente vacía.
// v15: el backend excluye los árboles de modo prueba vencidos (expiresAt pasado), como la web. Re-pull
// completo para retirarlos del espejo. REQUIERE DEPLOY BACKEND PREVIO.
// v16: alcance por cantón (`?scope=canton`): el espejo incluye los tenants que comparten cantón con el
// activo, como la búsqueda de la web. Re-pull completo (el coordinador fuerza también site_tenants y
// site_sections). REQUIERE DEPLOY BACKEND PREVIO.
const TREE_CONTRACT_VERSION = 'tenant_locations_v16'
// Contrato para el que ya se pidió la descarga completa por un backend sin `inconveniences`. Sin esta
// marca persistente, cada arranque contra un backend anterior a v14 programaba OTRA descarga completa
// del tenant (miles de árboles): la app se arrastraba en cada sesión mientras producción no se actualizara.
const TREE_CONTRACT_LEGACY_KEY = '@arbolec:sync_contract:trees_legacy'
const FK_CHAIN_CONTRACT_KEY = '@arbolec:sync_contract:fk_chain'
// v2: re-pull única de toda la cadena FK para recuperar árboles omitidos por especie ausente.
// El sync incremental de árboles no re-baja un árbol viejo aunque la especie ya esté completa;
// invalidar species+trees fuerza un full una sola vez y los árboles huérfanos aterrizan.
const FK_CHAIN_CONTRACT_VERSION = 'v2'
const FK_CHAIN_RESOURCES = ['families', 'species', 'sites', 'site_tenants', 'site_sections', 'trees']
const SCOPED_RESOURCE_SEPARATOR = ':'

export interface ResourceVersion {
  version: string
  updatedAt: string
  count: number
}

export type VersionMap = Record<string, ResourceVersion>

const deleteResourceVersions = (versions: VersionMap, resourceName: string): void => {
  delete versions[resourceName]

  const scopedPrefix = `${resourceName}${SCOPED_RESOURCE_SEPARATOR}`
  for (const key of Object.keys(versions)) {
    if (key.startsWith(scopedPrefix)) {
      delete versions[key]
    }
  }
}

export const LocalVersionStore = {
  async getAll(): Promise<VersionMap> {
    try {
      const [[, raw], [, treeContract], [, fkChainContract]] = await AsyncStorage.multiGet([
        STORAGE_KEY, TREE_CONTRACT_KEY, FK_CHAIN_CONTRACT_KEY,
      ])
      const versions = raw ? (JSON.parse(raw) as VersionMap) : {}
      const contractUpdates: [string, string][] = []

      if (treeContract !== TREE_CONTRACT_VERSION) {
        deleteResourceVersions(versions, 'trees')
        contractUpdates.push([TREE_CONTRACT_KEY, TREE_CONTRACT_VERSION])
      }

      if (fkChainContract !== FK_CHAIN_CONTRACT_VERSION) {
        for (const resource of FK_CHAIN_RESOURCES) {
          deleteResourceVersions(versions, resource)
        }
        contractUpdates.push([FK_CHAIN_CONTRACT_KEY, FK_CHAIN_CONTRACT_VERSION])
      }

      if (contractUpdates.length > 0) {
        // Confirmar primero la invalidación: multiSet no garantiza atomicidad en toda plataforma.
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(versions))
        await AsyncStorage.multiSet(contractUpdates)
      }

      return versions
    } catch {
      return {}
    }
  },

  /** Lee las versiones sin aplicar contratos. A diferencia de getAll, lanza si no puede leerlas. */
  async peekAll(): Promise<VersionMap> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as VersionMap) : {}
  },

  async removeKeys(versionKeys: string[]): Promise<void> {
    if (versionKeys.length === 0) return
    const versions = await LocalVersionStore.peekAll()
    for (const versionKey of versionKeys) {
      delete versions[versionKey]
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(versions))
  },

  async get(resourceName: string): Promise<ResourceVersion | null> {
    const all = await LocalVersionStore.getAll()
    return all[resourceName] ?? null
  },

  async setAll(versions: VersionMap): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(versions))
  },

  async invalidate(resourceName: string): Promise<void> {
    const all = await LocalVersionStore.getAll()
    deleteResourceVersions(all, resourceName)
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  },

  async invalidateResources(resources: string[]): Promise<void> {
    const all = await LocalVersionStore.getAll()
    for (const resource of resources) {
      deleteResourceVersions(all, resource)
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  },

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEY)
  },

  /**
   * Programa una descarga completa de árboles en la próxima sincronización: deja el contrato de árboles
   * en un estado "pendiente" distinto de la versión actual, así `getAll` invalida 'trees' (y sus claves
   * por tenant) y vuelve a fijar el contrato. Se usa cuando el backend respondió sin los campos del
   * contrato vigente (p. ej. sin `inconveniences`): el pull incremental nunca traería esos datos para
   * los árboles ya guardados. No pisa las versiones de otros catálogos.
   *
   * Una sola vez por versión del contrato: si el backend sigue sin el campo, repetirla en cada arranque
   * solo vuelve a bajar todo el tenant sin ganar nada. Devuelve false cuando ya se había programado.
   */
  async requestTreeContractRepull(): Promise<boolean> {
    if ((await AsyncStorage.getItem(TREE_CONTRACT_LEGACY_KEY)) === TREE_CONTRACT_VERSION) return false
    await AsyncStorage.setItem(TREE_CONTRACT_LEGACY_KEY, TREE_CONTRACT_VERSION)
    await AsyncStorage.setItem(TREE_CONTRACT_KEY, `${TREE_CONTRACT_VERSION}:pendiente`)
    return true
  },

  /**
   * El backend ya envía los campos del contrato: si antes se había sincronizado contra uno antiguo,
   * programa UNA descarga completa para rellenar lo que el pull incremental no trae de los árboles ya
   * guardados, y retira la marca. Devuelve true si la programó.
   */
  async completeTreeContractRepull(): Promise<boolean> {
    if ((await AsyncStorage.getItem(TREE_CONTRACT_LEGACY_KEY)) === null) return false
    await AsyncStorage.removeItem(TREE_CONTRACT_LEGACY_KEY)
    await AsyncStorage.setItem(TREE_CONTRACT_KEY, `${TREE_CONTRACT_VERSION}:pendiente`)
    return true
  },
}
