import * as Device from 'expo-device'
import { Platform } from 'react-native'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { LocalVersionStore } from '@sync/LocalVersionStore'
import { SyncCoordinator } from '@sync/SyncCoordinator'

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
      // Keeps app running when native notifications module is missing in the installed build.
      console.warn(
        '[notifications] expo-notifications native module is not available in this build.',
      )
    }
    return null
  }
}

async function sendTokenToBackend(token: string): Promise<void> {
  const authToken = await StorageService.getToken()
  if (!authToken) return

  await fetch(API_CONFIG.SYNC.PUSH_TOKEN, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ token }),
  })
}

export async function registerForPushNotifications(): Promise<void> {
  const Notifications = getNotificationsModule()
  if (!Notifications) return
  if (!Device.isDevice) return

  const { status: existingStatus } = await Notifications.getPermissionsAsync()
  let finalStatus = existingStatus

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync()
    finalStatus = status
  }

  if (finalStatus !== 'granted') return

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('catalog-updates', {
      name: 'Actualizaciones de catálogo',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
    })
  }

  const tokenData = await Notifications.getExpoPushTokenAsync()
  await sendTokenToBackend(tokenData.data).catch(() => {})
}

export function setupNotificationHandlers(): () => void {
  const Notifications = getNotificationsModule()
  if (!Notifications) return () => {}

  const subscription = Notifications.addNotificationReceivedListener(notification => {
    const data = notification.request.content.data as { type?: string; resource?: string }
    if (data?.type === 'catalog_update' && data.resource) {
      LocalVersionStore.invalidate(data.resource).catch(() => {})
      SyncCoordinator.sync().catch(() => {})
    }
  })

  return () => subscription.remove()
}
