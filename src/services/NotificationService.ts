import { Platform } from 'react-native'
import Constants from 'expo-constants'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { LocalVersionStore } from '@sync/LocalVersionStore'
import { SyncCoordinator } from '@sync/SyncCoordinator'
import { navigationRef } from '@navigation/navigationRef'

type NotificationsModule = typeof import('expo-notifications')

let notificationsModule: NotificationsModule | null = null
let isNotificationHandlerConfigured = false

function getNotificationsModule(): NotificationsModule | null {
  if (notificationsModule) return notificationsModule

  try {
    notificationsModule = require('expo-notifications') as NotificationsModule
    if (!isNotificationHandlerConfigured) {
      notificationsModule.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      })
      isNotificationHandlerConfigured = true
    }
    return notificationsModule
  } catch {
    if (__DEV__) {
      console.warn(
        '[notifications] expo-notifications native module is not available in this build.',
      )
    }
    return null
  }
}

const PUSH_LOG_TAG = '[push]'

async function sendTokenToBackend(token: string): Promise<void> {
  const authToken = await StorageService.getToken()
  if (!authToken) {
    console.warn(`${PUSH_LOG_TAG} Sin sesión activa: el token no se envía al backend.`)
    return
  }

  const response = await fetch(API_CONFIG.SYNC.PUSH_TOKEN, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ token }),
  })

  if (!response.ok) {
    const body = await response.text()
    throw new Error(`El backend rechazó el push token (HTTP ${response.status}): ${body}`)
  }
  console.log(`${PUSH_LOG_TAG} Token registrado en el backend correctamente.`)
}

/**
 * Registra el token de notificaciones push del dispositivo.
 *
 * Los fallos se registran en consola en lugar de silenciarse: antes cualquier
 * error (permiso denegado, credenciales FCM ausentes, backend caído) se perdía
 * y el usuario simplemente no recibía notificaciones sin explicación.
 */
export async function registerForPushNotifications(): Promise<void> {
  const Notifications = getNotificationsModule()
  if (!Notifications) return

  try {
    const permissions: any = await Notifications.getPermissionsAsync()
    let finalGranted = permissions.granted

    if (!permissions.granted) {
      const request: any = await Notifications.requestPermissionsAsync()
      finalGranted = request.granted
    }

    if (!finalGranted) {
      console.warn(`${PUSH_LOG_TAG} Permiso de notificaciones denegado por el usuario.`)
      return
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('catalog-updates', {
        name: 'Actualizaciones de catálogo',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250, 250, 250],
      })
      // Reportes ciudadanos: importancia alta para asignaciones (pueden ser urgentes).
      await Notifications.setNotificationChannelAsync('citizen-reports', {
        name: 'Reportes ciudadanos',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
      })
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId
    if (!projectId) {
      console.warn(`${PUSH_LOG_TAG} Falta el projectId de EAS en app.json (extra.eas.projectId).`)
      return
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId })
    console.log(`${PUSH_LOG_TAG} Token Expo obtenido: ${tokenData.data}`)
    await sendTokenToBackend(tokenData.data)
  } catch (error: any) {
    console.warn(
      `${PUSH_LOG_TAG} No se pudo registrar el dispositivo: ${error?.message ?? error}\n` +
      `${PUSH_LOG_TAG} Si el mensaje menciona FCM/credenciales, falta subir la clave de servicio ` +
      `FCM V1 en expo.dev → Credentials → Android. Sin ella el push no funciona en builds nativos.`
    )
  }
}

const CITIZEN_REPORT_NOTIFICATION_TYPES = ['citizen_report_assigned', 'citizen_report_new']

/**
 * Navega a la bandeja de reportes ciudadanos (requiere sesión). Reintenta
 * brevemente si el NavigationContainer aún no está listo (cold start por tap
 * en la notificación).
 */
function navigateToAssignedReports(attempt = 0): void {
  if (!navigationRef.isReady()) {
    if (attempt < 10) setTimeout(() => navigateToAssignedReports(attempt + 1), 500)
    return
  }
  StorageService.getToken()
    .then(token => {
      if (token) {
        navigationRef.navigate('AppDrawer', { screen: 'AssignedReports' })
      } else {
        navigationRef.navigate('MainTabs', { screen: 'Login' })
      }
    })
    .catch(() => {})
}

function handleNotificationTap(data: { type?: string } | undefined): void {
  if (data?.type && CITIZEN_REPORT_NOTIFICATION_TYPES.includes(data.type)) {
    navigateToAssignedReports()
  }
}

export function setupNotificationHandlers(): () => void {
  const Notifications = getNotificationsModule()
  if (!Notifications) return () => {}

  const receivedSubscription = Notifications.addNotificationReceivedListener(notification => {
    const data = notification.request.content.data as { type?: string; resource?: string }
    if (data?.type === 'catalog_update' && data.resource) {
      LocalVersionStore.invalidate(data.resource).catch(() => {})
      SyncCoordinator.sync().catch(() => {})
    }
  })

  // Tap sobre la notificación (app en foreground/background).
  const responseSubscription = Notifications.addNotificationResponseReceivedListener(response => {
    handleNotificationTap(response.notification.request.content.data as { type?: string })
  })

  // Cold start: la app se abrió desde una notificación.
  Notifications.getLastNotificationResponseAsync?.()
    .then(response => {
      if (response) {
        handleNotificationTap(response.notification.request.content.data as { type?: string })
      }
    })
    .catch(() => {})

  return () => {
    receivedSubscription.remove()
    responseSubscription.remove()
  }
}