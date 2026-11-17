import { Platform } from 'react-native'
import * as Device from 'expo-device'
import Constants from 'expo-constants'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { LocalVersionStore } from '@sync/LocalVersionStore'
import { SyncCoordinator } from '@sync/SyncCoordinator'
import { navigationRef } from '@navigation/navigationRef'
import { useCitizenReportBadgeStore } from '@store/index'
import type { NavigatorScreenParams } from '@react-navigation/native'
import type { DrawerParamList } from '@navigation/DrawerNavigator'

type NotificationsModule = typeof import('expo-notifications')
type NotificationResponse = import('expo-notifications').NotificationResponse

let notificationsModule: NotificationsModule | null = null
let isNotificationHandlerConfigured = false

/** Tipos de push del backend de reportes ciudadanos (`reportNotificationService.js`). */
const CITIZEN_REPORT_TYPES = ['citizen_report_new', 'citizen_report_assigned']

const isCitizenReportType = (type: unknown): boolean =>
  typeof type === 'string' && CITIZEN_REPORT_TYPES.includes(type)

/** El push es personal: sin sesión (o en modo pruebas) no se muestra en primer plano. */
/** Sesión de personal: token presente y fuera del modo evento/prueba. */
export async function hasStaffSession(): Promise<boolean> {
  const [token, publicMode] = await Promise.all([StorageService.getToken(), StorageService.getPublicMode()])
  return Boolean(token) && !publicMode
}

function getNotificationsModule(): NotificationsModule | null {
  if (notificationsModule) return notificationsModule

  try {
    notificationsModule = require('expo-notifications') as NotificationsModule
    if (!isNotificationHandlerConfigured) {
      notificationsModule.setNotificationHandler({
        handleNotification: async notification => {
          const type = (notification.request.content.data as { type?: string } | undefined)?.type
          const show = !isCitizenReportType(type) || (await hasStaffSession())
          return {
            shouldPlaySound: show,
            shouldSetBadge: false,
            shouldShowBanner: show,
            shouldShowList: show,
          }
        },
      })
      isNotificationHandlerConfigured = true
    }
    return notificationsModule
  } catch {
    if (__DEV__) {
      // Keeps app running when native notifications module is missing in the installed build.
      console.warn(
        '[notifications] expo-notifications native module is not available in this build.',
      )
    }
    return null
  }
}

/**
 * Canales de Android. Deben existir ANTES de pedir el permiso: en Android 13+ el diálogo de
 * permiso no aparece si la app todavía no creó ningún canal.
 */
async function ensureNotificationChannels(Notifications: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return
  // Omitir sound conserva el sonido del sistema. En los canales de este SDK,
  // 'default' se interpreta como nombre de un archivo nativo personalizado.
  await Notifications.setNotificationChannelAsync('catalog-updates', {
    name: 'ArbolEC · Actualizaciones',
    description: 'Cambios en especies, sitios y datos del inventario.',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 150],
    lightColor: '#A0E67E',
    showBadge: true,
  })
  // Reportes ciudadanos: importancia alta (las asignaciones pueden ser urgentes).
  await Notifications.setNotificationChannelAsync('citizen-reports', {
    name: 'ArbolEC · Reportes ciudadanos',
    description: 'Nuevos reportes y asignaciones que requieren atención.',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 180, 100, 180],
    lightColor: '#A0E67E',
    showBadge: true,
  })
}

async function sendTokenToBackend(token: string, authToken: string): Promise<void> {
  const response = await fetch(API_CONFIG.SYNC.PUSH_TOKEN, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ token }),
  })
  if (!response.ok) {
    throw new Error(`El backend rechazó el token push (HTTP ${response.status})`)
  }
}

/** Sesión (JWT) para la que ya se registró el token en esta ejecución de la app. */
let registeredForAuthToken: string | null = null

/**
 * Registra el token push del teléfono para el usuario con sesión. Se llama tras el login y en el
 * auto-login del Splash; no bloquea el arranque y nunca lanza.
 */
export async function registerForPushNotifications(): Promise<void> {
  const Notifications = getNotificationsModule()
  if (!Notifications) return
  // Los emuladores no pueden registrar token push: sin este guard el intento falla con
  // error ruidoso en cada arranque de desarrollo.
  if (!Device.isDevice) return

  try {
    const authToken = await StorageService.getToken()
    if (!authToken || (await StorageService.getPublicMode())) return
    if (registeredForAuthToken === authToken) return

    await ensureNotificationChannels(Notifications)

    const permissions = await Notifications.getPermissionsAsync()
    let granted = permissions.granted
    if (!granted && permissions.canAskAgain) {
      granted = (await Notifications.requestPermissionsAsync()).granted
    }
    if (!granted) return

    const projectId = Constants.expoConfig?.extra?.eas?.projectId
    if (!projectId) {
      console.warn('[notifications] Falta extra.eas.projectId en app.json: no se registra el token push.')
      return
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId })
    await sendTokenToBackend(tokenData.data, authToken)
    registeredForAuthToken = authToken
  } catch (error: any) {
    // Causa típica en builds nativos: falta la clave FCM V1 en expo.dev (Credentials › Android).
    console.warn(`[notifications] No se pudo registrar el token push: ${error?.message ?? error}`)
  }
}

// ---- Toque en una notificación --------------------------------------------------------------------

export type NotificationIntent =
  | { screen: 'AssignedReportDetail'; params: { reportId: number } }
  | { screen: 'AssignedReports'; params?: undefined }
  /** "Ver detalle completo" de la ficha pública: abre el inventario con el árbol buscado y desplegado. */
  | { screen: 'TreeList'; params: { focusTreeId: string; focusCode: string | null } }

/** Intención recibida antes de tener sesión lista: arranque en frío (Splash) o sin sesión (Login). */
let pendingIntent: NotificationIntent | null = null

/** Guarda una navegación para después del login (la consume el Login o el Splash como las de push). */
export function setPendingNavigationIntent(intent: NotificationIntent): void {
  pendingIntent = intent
}
const handledResponseIds = new Set<string>()

const intentFromData = (data: Record<string, unknown> | undefined): NotificationIntent | null => {
  if (!data || !isCitizenReportType(data.type)) return null
  const reportId = Number(data.reportId)
  return Number.isInteger(reportId) && reportId > 0
    ? { screen: 'AssignedReportDetail', params: { reportId } }
    : { screen: 'AssignedReports' }
}

/** La consumen el Splash (auto-login) o el Login al entrar al Drawer; así no se navega dos veces. */
export function consumePendingNotificationIntent(): NotificationIntent | null {
  const intent = pendingIntent
  pendingIntent = null
  return intent
}

/** Parámetros del Drawer para abrir el reporte; `initial: false` deja Inicio debajo para poder volver. */
export function notificationIntentToDrawerParams(intent: NotificationIntent): NavigatorScreenParams<DrawerParamList> {
  if (intent.screen === 'AssignedReportDetail') return { screen: 'AssignedReportDetail', params: intent.params, initial: false }
  if (intent.screen === 'TreeList') return { screen: 'TreeList', params: intent.params, initial: false }
  return { screen: 'AssignedReports', initial: false }
}

async function openIntent(intent: NotificationIntent): Promise<void> {
  const rootState = navigationRef.isReady() ? navigationRef.getRootState() : undefined
  const currentRoot = rootState?.routes?.[rootState.index ?? 0]?.name
  // Aún arrancando: el Splash valida la sesión y luego abre el reporte.
  if (!currentRoot || currentRoot === 'Splash') {
    pendingIntent = intent
    return
  }
  if (!(await hasStaffSession())) {
    pendingIntent = intent
    navigationRef.navigate('MainTabs', { screen: 'Login' })
    return
  }
  navigationRef.navigate('AppDrawer', notificationIntentToDrawerParams(intent))
}

function handleNotificationResponse(response: NotificationResponse | null): void {
  if (!response) return
  const id = response.notification.request.identifier
  if (handledResponseIds.has(id)) return
  handledResponseIds.add(id)
  const intent = intentFromData(response.notification.request.content.data as Record<string, unknown>)
  if (!intent) return
  openIntent(intent).catch(() => {})
}

let removeHandlers: (() => void) | null = null

/** Se instala una sola vez al arrancar la app (App.tsx). */
export function setupNotificationHandlers(): () => void {
  if (removeHandlers) return removeHandlers
  const Notifications = getNotificationsModule()
  if (!Notifications) return () => {}

  const receivedSubscription = Notifications.addNotificationReceivedListener(notification => {
    const data = notification.request.content.data as { type?: string; resource?: string }
    if (data?.type === 'catalog_update' && data.resource) {
      LocalVersionStore.invalidate(data.resource).catch(() => {})
      SyncCoordinator.sync().catch(() => {})
    }
    if (isCitizenReportType(data?.type)) {
      useCitizenReportBadgeStore.getState().refresh({ force: true }).catch(() => {})
    }
  })

  const responseSubscription = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse)

  // Arranque en frío desde una notificación: se procesa una vez y se limpia para no repetirla.
  try {
    const lastResponse = Notifications.getLastNotificationResponse()
    if (lastResponse) {
      Notifications.clearLastNotificationResponse()
      handleNotificationResponse(lastResponse)
    }
  } catch {
    // Módulo nativo antiguo sin la API síncrona: el listener cubre el caso en caliente.
  }

  removeHandlers = () => {
    receivedSubscription.remove()
    responseSubscription.remove()
    removeHandlers = null
  }
  return removeHandlers
}
