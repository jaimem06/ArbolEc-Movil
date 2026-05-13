# Plan: Selección de Tenant en Configuraciones + JWT Flow

## Context

El backend (`/app2/*`) ahora exige que el `tenantId` venga **embebido en el JWT** (no en el body
del request). El flujo es:

1. Login → `POST /app2/auth/login` → JWT con `{ id, rol }` (sin tenantId)
2. Usuario selecciona tenant en Configuraciones → `POST /app2/auth/activate-tenant` → nuevo JWT con `{ id, rol, tenantId }`
3. Todos los requests usan ese JWT: `registerComplete`, sync, etc.

La app móvil actualmente tiene `DEFAULT_TENANT_ID = 'loja'` y `DEFAULT_TENANT_ID_NUMERIC = 1`
hardcodeados en `registerService.ts`. Eso debe eliminarse.

**Offline mode**: El tenantId también se guarda en `AsyncStorage['selectedTenantId']` y en
`tb_arbol_local` para borradores locales. Al sincronizar, se verifica que el JWT tenga
un tenantId válido antes de enviar.

---

## Endpoints del backend relevantes (base: `/app2`)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/auth/login` | No | Login, retorna JWT sin tenantId |
| GET | `/auth/is-verify` | JWT | Verifica token |
| POST | `/auth/activate-tenant` | JWT | Retorna nuevo JWT con tenantId embebido |
| GET | `/user-tenants/me` | JWT | **Nuevo** — tenants accesibles del usuario actual |
| GET | `/tenants/enabled` | No (público) | Todos los tenants habilitados (fallback offline) |
| GET | `/app-user/me` | JWT | Perfil del usuario actual |

> **Problema identificado**: `GET /user-tenants/:userId` requiere rol `administrador`.
> Un investigador no puede llamarlo. Se necesita agregar `GET /user-tenants/me` al backend.

---

## Flujo completo resultante

```
Login
  └─ JWT: { id, rol }  (sin tenantId)

Configuraciones → cargar lista de tenants
  └─ (online)  GET /app2/user-tenants/me  → tenants asignados al usuario
  └─ (offline) tb_tenant local (ya sincronizado en descarga de metadata)

Configuraciones → seleccionar tenant
  └─ POST /app2/auth/activate-tenant { tenantId }
  └─ Nuevo JWT: { id, rol, tenantId }  guardado en SecureStorage + AsyncStorage
  └─ tenantId guardado también en AsyncStorage['selectedTenantId']

Registro de árbol (online)
  └─ registerComplete  →  JWT lleva tenantId  (sin tenantId en el body)

Registro de árbol (offline)
  └─ LocalTreeService lee tenantId de AsyncStorage → guarda en tb_arbol_local

Sync al recuperar conexión
  └─ SyncManager: decodeJWT → verificar tenantId presente y token no expirado
  └─ Si falta → emite evento 'tenantRequired' → UI alerta → ir a Configuraciones
  └─ Si ok → syncPendingTrees() normal
```

---

## Cambios

### BACKEND — nuevo endpoint (obligatorio)

#### `src/apiServices/userTenant/routes.js`

Agregar ruta sin `isAdmin` que usa el JWT del usuario actual:

```js
// Ruta para que el usuario vea sus propios tenants (no requiere admin)
routes.get('/me', noCache, authorization, controller.getMyTenants)
```

#### `src/apiServices/userTenant/controller.js`

Agregar función `getMyTenants`:

```js
const getMyTenants = async (req, res) => {
  try {
    const { id } = req.payload  // userId del JWT

    const assignments = await UserTenantModel.findAll({
      where: { id_usuario: id, habilitado: true },
      include: [
        {
          model: TenantModel,
          as: 'tenant',
          attributes: ['id_t', 'slug', 'nombre'],
          where: { habilitado: true },
          include: [
            {
              model: CantonModel,
              as: 'cantones',
              attributes: ['id_ca', 'slug', 'nombre'],
              through: { attributes: [] },
            },
          ],
        },
      ],
      order: [['es_principal', 'DESC'], ['fecha_registro', 'ASC']],
    })

    const result = assignments.map(a => ({
      tenantId: a.tenant.id_t,
      tenantSlug: a.tenant.slug,
      tenantName: a.tenant.nombre,
      cantonName: a.tenant.cantones?.[0]?.nombre || null,
      isPrimary: a.es_principal,
    }))

    res.status(200).json({ tenants: result })
  } catch (err) {
    consola.error('Error al obtener tenants del usuario:', err.message)
    res.status(500).json({ error: 'Server Error', message: err.message })
  }
}
```

> **Nota**: Agregar `getMyTenants` al objeto `methods` al final del controller.
> La ruta debe ir **antes** de `routes.get('/:userId', ...)` para que `/me` no sea
> interpretado como un userId.

---

### FRONTEND MÓVIL

### 1. `src/config/apiConfig.ts`

```ts
AUTH: {
  LOGIN:            `${BASE_URL}/auth/login`,
  VERIFY:           `${BASE_URL}/auth/is-verify`,
  USER:             (id: string) => `${BASE_URL}/app-user/${id}`,
  ACTIVATE_TENANT:  `${BASE_URL}/auth/activate-tenant`,   // ← nuevo
  MY_TENANTS:       `${BASE_URL}/user-tenants/me`,         // ← nuevo
}
```

---

### 2. `src/utils/storage.ts`

Agregar clave y métodos para el tenantId seleccionado:

```ts
const STORAGE_KEYS = {
  TOKEN:              'userToken',
  USER_DATA:          'userData',
  OFFLINE_MAP_VERSION:'offlineMap_lastDownloaded',
  SELECTED_TENANT_ID: 'selectedTenantId',   // ← nuevo
}

// Métodos nuevos:
saveSelectedTenantId(id: number): Promise<void>
getSelectedTenantId(): Promise<number | null>
removeSelectedTenantId(): Promise<void>
```

Incluir `SELECTED_TENANT_ID` en `clearAll()`.

---

### 3. `src/modules/auth/data/authService.ts`

**Agregar tipo:**
```ts
export interface Tenant {
  tenantId: number
  tenantSlug: string
  tenantName: string
  cantonName: string | null
  isPrimary: boolean
}
```

**Agregar `activateTenant`:**
```ts
export const activateTenant = async (tenantId: number): Promise<{ token: string } | null> => {
  const token = await SecureStorage.getToken()
  if (!token) return null

  const res = await fetch(API_CONFIG.AUTH.ACTIVATE_TENANT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ tenantId }),
  })

  if (!res.ok) return null
  const data = await res.json()

  if (data.token) {
    await SecureStorage.saveToken(data.token)
    await StorageService.saveToken(data.token)
    await StorageService.saveSelectedTenantId(tenantId)
  }
  return data
}
```

**Agregar `fetchMyTenants`:**
```ts
export const fetchMyTenants = async (): Promise<Tenant[]> => {
  const token = await SecureStorage.getToken()
  if (!token) return []

  const res = await fetch(API_CONFIG.AUTH.MY_TENANTS, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) return []
  const data = await res.json()
  return data.tenants ?? []
}
```

**Agregar `getTenantIdFromToken`:**
```ts
export const getTenantIdFromToken = async (): Promise<number | null> => {
  const token = await SecureStorage.getToken()
  if (!token) return null
  const decoded = decodeJWT(token)
  return decoded?.user?.tenantId ?? null
}
```

---

### 4. `src/navigation/DrawerNavigator.tsx`

Agregar `Settings` al tipo y al Stack:

```ts
export type DrawerParamList = {
  // ...existentes...
  Settings: undefined   // ← nuevo
}
```

```tsx
<Stack.Screen name="Settings" options={{ headerShown: false }}>
  {(props) => (
    <DrawerScreenWrapper {...props}>
      <SettingsScreen />
    </DrawerScreenWrapper>
  )}
</Stack.Screen>
```

---

### 5. `src/modules/drawer/presentation/components/Drawer.tsx`

Cambiar ruta de "Configuración" (línea ~114):

```ts
// Antes
{ name: 'Configuración', icon: 'settings', route: 'Inicio', badge: null }

// Después
{ name: 'Configuración', icon: 'settings', route: 'Settings', badge: null }
```

---

### 6. Nueva pantalla: `src/modules/drawer/presentation/screens/SettingsScreen.tsx`

**Estado local:**
```ts
const [tenants, setTenants]           = useState<Tenant[]>([])
const [activeTenantId, setActiveTenantId] = useState<number | null>(null)
const [loading, setLoading]           = useState(false)
const [activating, setActivating]     = useState<number | null>(null)
```

**Al montar (`useEffect`):**
1. Leer `activeTenantId` desde `StorageService.getSelectedTenantId()`
2. Si hay conexión: llamar `fetchMyTenants()` y guardar en estado
3. Si no hay conexión: consultar `tb_tenant` local con Drizzle ORM

**Al seleccionar un tenant:**
```ts
const handleSelectTenant = async (tenant: Tenant) => {
  setActivating(tenant.tenantId)
  const result = await activateTenant(tenant.tenantId)
  if (result?.token) {
    setActiveTenantId(tenant.tenantId)
    // Toast: "Tenant activado: {tenant.tenantName}"
  } else {
    // Alert: "No tienes acceso a este tenant o ocurrió un error."
  }
  setActivating(null)
}
```

**UI:**
- Header con nombre del tenant activo (o "Sin tenant seleccionado")
- Lista de tenants: nombre, cantón, badge "Principal", check si es el activo
- Indicador de carga por ítem (spinner en el que se está activando)
- Sección inferior: nombre de usuario, rol, versión de app, botón logout
- Mensaje claro si está offline y no hay tenants en caché local

---

### 7. `src/modules/drawer/presentation/screens/RegisterTree/data/registerService.ts`

Eliminar (líneas 69-72):
```ts
// ELIMINAR todo esto:
const DEFAULT_TENANT_ID = 'loja'
const DEFAULT_TENANT_ID_NUMERIC = 1
const DEFAULT_ZONE_TYPE_ID = 1
const DEFAULT_SITE_TYPE_ID = 5
```

`getAuthHeaders()` ya no necesita `x-tenant-id` para el registro.
El JWT lo lleva embebido. Simplificar:

```ts
const getAuthHeaders = async () => {
  const token = await SecureStorage.getToken()
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }
}
```

> **Excepción**: para fotos (`/tree-photos/upload`), el backend usa el
> header `x-tenant-id`. Leer de `StorageService.getSelectedTenantId()` y
> convertir a string para ese endpoint específico.

---

### 8. `src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts`

Al guardar borrador local, leer `tenantId` de AsyncStorage:

```ts
import { StorageService } from '../../../../../utils/storage'

// En la función que inserta en tb_arbol_local:
const tenantId = await StorageService.getSelectedTenantId()

await db.insert(tb_arbol_local).values({
  ...treeData,
  tenantId: tenantId ?? null,  // campo ya existe en el schema (local_drafts.ts:42)
})
```

---

### 9. `src/services/SyncManager.ts`

```ts
import { getTenantIdFromToken } from '../modules/auth/data/authService'

// En syncPendingTrees(), antes del loop de sincronización:
const tenantId = await getTenantIdFromToken()
if (!tenantId) {
  this.emit({ type: 'syncError', error: 'tenantRequired' })
  this._isSyncing = false
  return 0
}
```

---

### 10. `src/services/SyncProvider.tsx`

Suscribirse al evento `tenantRequired` y mostrar alerta:

```ts
// En el useEffect de subscripción a SyncManager:
if (event.type === 'syncError' && event.error === 'tenantRequired') {
  Alert.alert(
    'Tenant requerido',
    'Debes seleccionar un tenant en Configuraciones antes de sincronizar.',
    [{ text: 'Ir a Configuraciones', onPress: () => navigation.navigate('Settings') }]
  )
}
```

---

## Archivos críticos

| Archivo | Tipo |
|---------|------|
| `webGISTree-backend/src/apiServices/userTenant/routes.js` | Agregar `GET /me` sin admin |
| `webGISTree-backend/src/apiServices/userTenant/controller.js` | Agregar `getMyTenants` |
| `src/config/apiConfig.ts` | Agregar `ACTIVATE_TENANT`, `MY_TENANTS` |
| `src/utils/storage.ts` | Agregar `selectedTenantId` |
| `src/modules/auth/data/authService.ts` | Agregar `activateTenant`, `fetchMyTenants`, `getTenantIdFromToken` |
| `src/navigation/DrawerNavigator.tsx` | Agregar ruta `Settings` |
| `src/modules/drawer/presentation/components/Drawer.tsx` | Apuntar a `Settings` |
| `src/modules/drawer/presentation/screens/SettingsScreen.tsx` | **Crear nuevo** |
| `src/modules/drawer/presentation/screens/RegisterTree/data/registerService.ts` | Eliminar hardcoded tenant |
| `src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts` | Leer tenantId de storage |
| `src/services/SyncManager.ts` | Verificar tenantId en JWT antes de sync |
| `src/services/SyncProvider.tsx` | Manejar evento `tenantRequired` |

---

## Orden de implementación recomendado

1. **Backend**: `GET /user-tenants/me` — sin esto la app no puede listar tenants del usuario
2. **Storage**: agregar `selectedTenantId`
3. **AuthService**: `activateTenant`, `fetchMyTenants`, `getTenantIdFromToken`
4. **ApiConfig**: agregar endpoints
5. **SettingsScreen** + navegación (DrawerNavigator + Drawer)
6. **RegisterService**: eliminar hardcoded tenant
7. **LocalTreeService**: usar tenantId de storage
8. **SyncManager** + **SyncProvider**: manejo de tenantRequired

---

## Verificación

1. Sin tenant activo → intentar sync → alerta "ir a Configuraciones"
2. Configuraciones → lista de tenants del usuario cargada correctamente
3. Seleccionar tenant → `activate-tenant` → JWT actualizado → `selectedTenantId` en storage
4. Registrar árbol online → `registerComplete` acepta (JWT lleva tenantId)
5. Registrar árbol offline → borrador guardado con `tenantId` correcto en `tb_arbol_local`
6. Recuperar conexión → sync → árbol sincronizado con el tenant correcto
7. Token expirado → sync detecta sin tenantId → alerta → usuario re-selecciona tenant
