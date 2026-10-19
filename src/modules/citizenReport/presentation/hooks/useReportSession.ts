import { useCallback, useEffect, useState } from 'react';
import { getTenantIdFromRawToken, getUserIdFromRawToken, isAdmin } from '@modules/auth/data/authService';
import { navigationRef } from '@navigation/navigationRef';
import { useCitizenReportBadgeStore } from '@store/index';
import { StorageService } from '@utils/storage';

export interface ReportSession {
  ready: boolean;
  isAdmin: boolean;
  userId: string | null;
  /** Tenant activo del JWT: el de las pestañas de administración. */
  tenantId: number | null;
}

const EMPTY_SESSION: ReportSession = { ready: false, isAdmin: false, userId: null, tenantId: null };

/** Rol, usuario y tenant activo del JWT guardado (sin red). */
export const useReportSession = (): ReportSession => {
  const [session, setSession] = useState<ReportSession>(EMPTY_SESSION);

  useEffect(() => {
    let active = true;
    StorageService.getToken()
      .then((token) => {
        if (!active) return;
        setSession(
          token
            ? { ready: true, isAdmin: isAdmin(token), userId: getUserIdFromRawToken(token), tenantId: getTenantIdFromRawToken(token) }
            : { ...EMPTY_SESSION, ready: true },
        );
      })
      .catch(() => {
        if (active) setSession({ ...EMPTY_SESSION, ready: true });
      });
    return () => {
      active = false;
    };
  }, []);

  return session;
};

/** Mismo cierre que el aviso de sesión expirada del Drawer: limpia la sesión y vuelve al login. */
export const useSessionExpiredExit = () =>
  useCallback(async () => {
    await StorageService.clearAll();
    useCitizenReportBadgeStore.getState().reset();
    if (navigationRef.isReady()) {
      navigationRef.reset({ index: 0, routes: [{ name: 'MainTabs', params: { screen: 'Login' } }] });
    }
  }, []);
