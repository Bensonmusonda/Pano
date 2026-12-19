import { useEffect, useState } from 'react';

const OFFLINE_SIM_KEY = 'pano_offline_sim_v1';

function readSimulatedOffline(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(OFFLINE_SIM_KEY) === 'true';
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine && !readSimulatedOffline();
  });

  useEffect(() => {
    const sync = () => {
      setIsOnline(navigator.onLine && !readSimulatedOffline());
    };
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    window.addEventListener('pano-offline-change', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      window.removeEventListener('pano-offline-change', sync);
    };
  }, []);

  return isOnline;
}
