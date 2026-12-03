import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import {
  FirstRunOutcome,
  isOnline,
  runFirstRunSetup,
  shouldRetryFirstRun,
} from '@sync/services/publicCatalogBootstrap';

export type PublicCatalogGatePhase = FirstRunOutcome | 'preparing';

export const usePublicCatalogGate = () => {
  const [phase, setPhase] = useState<PublicCatalogGatePhase>('preparing');
  const wasOnline = useRef<boolean | null>(null);

  const attemptSetup = useCallback(async () => {
    setPhase('preparing');
    setPhase(await runFirstRunSetup());
  }, []);

  useEffect(() => {
    void attemptSetup();
  }, [attemptSetup]);

  const isBlocked = phase === 'offline' || phase === 'failed';

  useEffect(() => {
    if (!isBlocked) return undefined;
    return NetInfo.addEventListener((state) => {
      const nowOnline = isOnline(state);
      const shouldRetry = shouldRetryFirstRun(wasOnline.current, nowOnline);
      wasOnline.current = nowOnline;
      if (shouldRetry) void attemptSetup();
    });
  }, [isBlocked, attemptSetup]);

  return { phase, retry: attemptSetup };
};
