import { useState, useEffect, useCallback, useRef } from 'react';
import { registerSW } from 'virtual:pwa-register';

const CLIENT_VERSION_KEY = 'dailyspend_active_server_version';
const SNOOZED_VERSION_KEY = 'dailyspend_snoozed_update_version';
const UPDATE_CHANNEL_NAME = 'dailyspend_app_updates';

export type AppUpdateStep =
  | 'idle'
  | 'checking'
  | 'backing_up_local'
  | 'clearing_cache'
  | 'installing_sw'
  | 'reloading'
  | 'error';

export type UpdateStatusCode =
  | 'idle'
  | 'checking'
  | 'update_available'
  | 'up_to_date'
  | 'offline'
  | 'error';

export interface AppUpdateState {
  updateAvailable: boolean;
  isPromptOpen: boolean;
  bannerDismissed: boolean;
  isChecking: boolean;
  isUpdating: boolean;
  updateStep: AppUpdateStep;
  updateProgress: number;
  updateError: string | null;
  statusCode: UpdateStatusCode;
  statusMessage: string | null;
  lastCheckedAt: string | null;
  appBuildLabel: string;
  remoteBuildLabel: string | null;
  localRecordsCount: number;
  openUpdateModal: () => void;
  closeUpdateModal: (snoozeForSession?: boolean) => void;
  checkForUpdates: (manual?: boolean, openModalIfFound?: boolean) => Promise<boolean>;
  applyUpdate: () => Promise<void>;
  dismissUpdateBanner: () => void;
}

interface AppVersionResponse {
  appName?: string;
  version?: string;
  buildId?: string | null;
  buildTime?: string;
  mode?: 'production' | 'development';
}

function formatBuildLabel(raw?: string | null): string {
  if (!raw) return 'v2.6';
  const cleaned = raw.replace(/^(prod-|dev-)/, '');
  return cleaned.length >= 16 ? cleaned.slice(0, 16) : cleaned;
}

function countLocalLedgerKeys(): number {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith('dailyspend_')).length;
  } catch {
    return 0;
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useAppUpdater(): AppUpdateState {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateStep, setUpdateStep] = useState<AppUpdateStep>('idle');
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [statusCode, setStatusCode] = useState<UpdateStatusCode>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [remoteBuildLabel, setRemoteBuildLabel] = useState<string | null>(null);
  const [localRecordsCount, setLocalRecordsCount] = useState<number>(() => countLocalLedgerKeys());

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const initialServerVersionRef = useRef<string | null>(null);
  const latestRemoteVersionRef = useRef<string | null>(null);
  const isCheckingRef = useRef(false);
  const isUpdatingRef = useRef(false);

  const currentBundleBuildId =
    typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.length > 0 ? __APP_BUILD_ID__ : 'v2.6';
  const appBuildLabel = formatBuildLabel(currentBundleBuildId);

  const broadcastUpdateSignal = useCallback((type: 'UPDATE_DETECTED' | 'UPDATE_APPLIED', version?: string) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(UPDATE_CHANNEL_NAME);
        ch.postMessage({ type, version });
        ch.close();
      }
    } catch {
      // ignore BroadcastChannel errors on restricted browsers
    }
  }, []);

  const maybeOpenPromptForVersion = useCallback((remoteVer: string | null, forceOpen = false) => {
    if (forceOpen) {
      setIsPromptOpen(true);
      setBannerDismissed(false);
      return;
    }
    try {
      const snoozed = sessionStorage.getItem(SNOOZED_VERSION_KEY);
      if (remoteVer && snoozed === remoteVer) {
        return;
      }
    } catch {
      // ignore sessionStorage error
    }
    setBannerDismissed(false);
    setIsPromptOpen(true);
  }, []);

  const fetchVersionManifest = useCallback(async (): Promise<AppVersionResponse | null> => {
    const endpoints = [`/api/app-version?t=${Date.now()}`, `/app-version.json?t=${Date.now()}`];
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) continue;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json') && !contentType.includes('text/plain')) {
          // Avoid parsing SPA HTML fallback as JSON
          continue;
        }
        const data = (await res.json()) as AppVersionResponse;
        if (data?.buildId || data?.version) {
          return data;
        }
      } catch {
        // Try next endpoint
      }
    }
    return null;
  }, []);

  const checkServerVersion = useCallback(async (): Promise<{
    hasUpdate: boolean;
    remoteVersion: string | null;
  }> => {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { hasUpdate: false, remoteVersion: latestRemoteVersionRef.current };
      }

      const data = await fetchVersionManifest();
      const remoteVer = data?.buildId || data?.version || null;
      if (!data || !remoteVer) {
        return { hasUpdate: false, remoteVersion: null };
      }

      latestRemoteVersionRef.current = remoteVer;
      setRemoteBuildLabel(formatBuildLabel(remoteVer));

      // 1. In production PWA mode, compare the live server buildId directly against this client bundle's __APP_BUILD_ID__
      if (
        import.meta.env.PROD &&
        data.buildId &&
        typeof __APP_BUILD_ID__ === 'string' &&
        data.buildId !== __APP_BUILD_ID__
      ) {
        return { hasUpdate: true, remoteVersion: remoteVer };
      }

      // 2. Compare against stored server version from the last completed update/install
      if (!initialServerVersionRef.current) {
        initialServerVersionRef.current = remoteVer;
        try {
          const previousVersion = localStorage.getItem(CLIENT_VERSION_KEY);
          if (!previousVersion) {
            localStorage.setItem(CLIENT_VERSION_KEY, remoteVer);
            return { hasUpdate: false, remoteVersion: remoteVer };
          }
          if (previousVersion !== remoteVer) {
            // Do NOT overwrite CLIENT_VERSION_KEY yet; wait until user finishes updating!
            return { hasUpdate: true, remoteVersion: remoteVer };
          }
        } catch {
          // ignore storage error
        }
        return { hasUpdate: false, remoteVersion: remoteVer };
      }

      // 3. Detect new deployment/restart while the app is open on this device
      if (remoteVer !== initialServerVersionRef.current) {
        return { hasUpdate: true, remoteVersion: remoteVer };
      }

      return { hasUpdate: false, remoteVersion: remoteVer };
    } catch {
      return { hasUpdate: false, remoteVersion: latestRemoteVersionRef.current };
    }
  }, [fetchVersionManifest]);

  const checkForUpdates = useCallback(
    async (manual = false, openModalIfFound = false): Promise<boolean> => {
      if (isCheckingRef.current || isUpdatingRef.current) return updateAvailable;
      isCheckingRef.current = true;
      setIsChecking(true);
      setLocalRecordsCount(countLocalLedgerKeys());

      if (manual) {
        setStatusCode('checking');
        setStatusMessage(null);
      }

      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setStatusCode('offline');
          if (manual) {
            setStatusMessage('Offline — connect to internet to check for updates.');
          }
          return false;
        }

        let foundUpdate = false;

        // 1. Trigger Service Worker update check if registered
        if (registrationRef.current) {
          try {
            await registrationRef.current.update();
            if (registrationRef.current.waiting || registrationRef.current.installing) {
              foundUpdate = true;
            }
          } catch {
            // ignore SW update error in dev or restricted frames
          }
        }

        // 2. Check server version endpoint for cross-device release detection
        const serverCheck = await checkServerVersion();
        if (serverCheck.hasUpdate) {
          foundUpdate = true;
        }

        const nowLabel = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        setLastCheckedAt(nowLabel);

        if (foundUpdate) {
          setUpdateAvailable(true);
          setStatusCode('update_available');
          setStatusMessage('A new app update is available.');
          broadcastUpdateSignal('UPDATE_DETECTED', serverCheck.remoteVersion || undefined);
          maybeOpenPromptForVersion(serverCheck.remoteVersion, openModalIfFound || manual);
          return true;
        } else {
          setStatusCode('up_to_date');
          if (manual) {
            setStatusMessage('This device is running the latest version.');
          }
          return false;
        }
      } catch {
        setStatusCode('error');
        if (manual) {
          setStatusMessage('Could not verify updates. Please try again.');
        }
        return false;
      } finally {
        isCheckingRef.current = false;
        setIsChecking(false);
      }
    },
    [broadcastUpdateSignal, checkServerVersion, maybeOpenPromptForVersion, updateAvailable]
  );

  const openUpdateModal = useCallback(() => {
    setLocalRecordsCount(countLocalLedgerKeys());
    setUpdateError(null);
    setIsPromptOpen(true);
  }, []);

  const closeUpdateModal = useCallback((snoozeForSession = true) => {
    if (isUpdatingRef.current) return;
    if (snoozeForSession && latestRemoteVersionRef.current) {
      try {
        sessionStorage.setItem(SNOOZED_VERSION_KEY, latestRemoteVersionRef.current);
      } catch {
        // ignore storage error
      }
    }
    setIsPromptOpen(false);
  }, []);

  const dismissUpdateBanner = useCallback(() => {
    setBannerDismissed(true);
    closeUpdateModal(true);
  }, [closeUpdateModal]);

  const applyUpdate = useCallback(async () => {
    if (isUpdatingRef.current) return;
    isUpdatingRef.current = true;
    setIsUpdating(true);
    setIsPromptOpen(true);
    setUpdateError(null);

    try {
      // Step 1: Verify server & SW version
      setUpdateStep('checking');
      setUpdateProgress(20);
      let latestServerVer = latestRemoteVersionRef.current;
      try {
        const data = await fetchVersionManifest();
        latestServerVer = data?.buildId || data?.version || latestServerVer;
        if (latestServerVer) {
          latestRemoteVersionRef.current = latestServerVer;
          setRemoteBuildLabel(formatBuildLabel(latestServerVer));
        }
      } catch {
        // proceed with update anyway
      }
      await pause(280);

      // Step 2: Verify & protect user's local financial ledger in localStorage
      setUpdateStep('backing_up_local');
      setUpdateProgress(45);
      const count = countLocalLedgerKeys();
      setLocalRecordsCount(count);
      try {
        localStorage.setItem('dailyspend_last_app_update_at', new Date().toISOString());
      } catch {
        // ignore storage quota errors
      }
      await pause(300);

      // Step 3: Clear stale Service Worker caches (never touches localStorage!)
      setUpdateStep('clearing_cache');
      setUpdateProgress(70);
      try {
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        }
      } catch {
        // continue to SW activation
      }
      await pause(300);

      // Step 4: Activate new Service Worker & commit active version key
      setUpdateStep('installing_sw');
      setUpdateProgress(90);

      try {
        if (latestServerVer) {
          localStorage.setItem(CLIENT_VERSION_KEY, latestServerVer);
          initialServerVersionRef.current = latestServerVer;
        }
        sessionStorage.removeItem(SNOOZED_VERSION_KEY);
      } catch {
        // ignore storage errors
      }

      if (registrationRef.current?.waiting) {
        try {
          registrationRef.current.waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // ignore postMessage failure
        }
      }

      if (updateSWRef.current) {
        await Promise.race([
          updateSWRef.current(true).catch(() => undefined),
          pause(1800),
        ]);
      } else {
        await pause(300);
      }

      broadcastUpdateSignal('UPDATE_APPLIED', latestServerVer || undefined);

      // Step 5: Complete & reload into new build
      setUpdateStep('reloading');
      setUpdateProgress(100);
      await pause(350);

      window.location.reload();
    } catch (err: any) {
      setUpdateStep('error');
      setUpdateError(err?.message || 'Update encountered a temporary error. Please retry.');
      isUpdatingRef.current = false;
      setIsUpdating(false);
    }
  }, [broadcastUpdateSignal, fetchVersionManifest]);

  useEffect(() => {
    // Initial check right on launch
    checkForUpdates(false, false);

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateAvailable(true);
          setStatusCode('update_available');
          setStatusMessage('A new app update was downloaded and is ready to activate.');
          maybeOpenPromptForVersion(latestRemoteVersionRef.current || 'sw-waiting', false);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            registrationRef.current = registration;
            if (registration.waiting) {
              setUpdateAvailable(true);
              setStatusCode('update_available');
              maybeOpenPromptForVersion(latestRemoteVersionRef.current || 'sw-waiting', false);
            }
          }
        },
        onRegisterError() {
          // Dev mode or restricted iframe without SW support still uses /api/app-version
        },
      });
      updateSWRef.current = updateSW;
    } catch {
      // Ignore if SW registration is unavailable in environment
    }

    // Listen for SW controllerchange on any open PWA window
    let controllerChanged = false;
    const handleControllerChange = () => {
      if (controllerChanged || isUpdatingRef.current) return;
      controllerChanged = true;
      setUpdateAvailable(true);
      setStatusCode('update_available');
      maybeOpenPromptForVersion(latestRemoteVersionRef.current || 'sw-controller', false);
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    // Cross-tab BroadcastChannel sync on same device
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(UPDATE_CHANNEL_NAME);
        bc.onmessage = (event) => {
          const payload = event.data as { type?: string; version?: string };
          if (payload?.type === 'UPDATE_DETECTED') {
            setUpdateAvailable(true);
            setStatusCode('update_available');
            if (payload.version) {
              latestRemoteVersionRef.current = payload.version;
              setRemoteBuildLabel(formatBuildLabel(payload.version));
            }
          } else if (payload?.type === 'UPDATE_APPLIED' && !isUpdatingRef.current) {
            window.location.reload();
          }
        };
      }
    } catch {
      // ignore BroadcastChannel error
    }

    // Check automatically when returning to app on mobile, regaining focus, or reconnecting
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates(false, false);
      }
    };
    const handleOnline = () => {
      checkForUpdates(false, false);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);

    // Periodic check every 30 seconds while active on mobile/desktop
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdates(false, false);
      }
    }, 30 * 1000);

    return () => {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
      if (bc) {
        bc.close();
      }
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates, maybeOpenPromptForVersion]);

  return {
    updateAvailable,
    isPromptOpen,
    bannerDismissed,
    isChecking,
    isUpdating,
    updateStep,
    updateProgress,
    updateError,
    statusCode,
    statusMessage,
    lastCheckedAt,
    appBuildLabel,
    remoteBuildLabel,
    localRecordsCount,
    openUpdateModal,
    closeUpdateModal,
    checkForUpdates,
    applyUpdate,
    dismissUpdateBanner,
  };
}
