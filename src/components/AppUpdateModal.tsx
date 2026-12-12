import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  ShieldCheck,
  DownloadCloud,
  Sparkles,
  Cloud,
  X,
  AlertTriangle,
  Smartphone,
  HardDrive,
  Trash2,
  Rocket,
  WifiOff,
  ArrowRight,
} from 'lucide-react';
import { AppUpdateState, AppUpdateStep } from '../hooks/useAppUpdater';
import { useTranslation } from '../i18n';
import {
  getDriveAccessToken,
  LATEST_SYNC_FILENAME,
  listDriveBackups,
} from '../utils/googleDriveBackup';

interface AppUpdateModalProps {
  appUpdate: AppUpdateState;
  isDriveConnected: boolean;
  onOpenDriveSync: () => void;
}

const STEP_ORDER: AppUpdateStep[] = [
  'checking',
  'backing_up_local',
  'clearing_cache',
  'installing_sw',
  'reloading',
];

function getStepIndex(step: AppUpdateStep): number {
  return STEP_ORDER.indexOf(step);
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  appUpdate,
  isDriveConnected,
  onOpenDriveSync,
}) => {
  const { t, isBn } = useTranslation();
  const [newerCloudBackupTime, setNewerCloudBackupTime] = useState<string | null>(null);
  const [checkingCloudBackup, setCheckingCloudBackup] = useState(false);

  const isOpen = appUpdate.isPromptOpen;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !appUpdate.isUpdating) {
        appUpdate.closeUpdateModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, appUpdate]);

  useEffect(() => {
    if (!isOpen || !isDriveConnected) {
      setNewerCloudBackupTime(null);
      return;
    }
    const token = getDriveAccessToken();
    if (!token) return;

    let cancelled = false;
    setCheckingCloudBackup(true);
    listDriveBackups(token)
      .then(({ files }) => {
        if (cancelled) return;
        const latestSyncFile = files.find((f) => f.name === LATEST_SYNC_FILENAME) || files[0];
        if (!latestSyncFile?.modifiedTime) {
          setNewerCloudBackupTime(null);
          return;
        }
        const remoteMs = new Date(latestSyncFile.modifiedTime).getTime();
        let localMs = 0;
        try {
          const localIso = localStorage.getItem('dailyspend_last_drive_sync');
          if (localIso) localMs = new Date(localIso).getTime();
        } catch {
          localMs = 0;
        }
        // Prompt if Drive backup is more than 10 seconds newer than this mobile's last sync
        if (Number.isFinite(remoteMs) && remoteMs - localMs > 10000) {
          setNewerCloudBackupTime(latestSyncFile.modifiedTime);
        } else {
          setNewerCloudBackupTime(null);
        }
      })
      .catch(() => {
        if (!cancelled) setNewerCloudBackupTime(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingCloudBackup(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isDriveConnected]);

  if (!isOpen) return null;

  const currentStepIdx = getStepIndex(appUpdate.updateStep);
  const isOffline = appUpdate.statusCode === 'offline';

  const processSteps: {
    key: AppUpdateStep;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: 'checking',
      title: t('updateStep1Title'),
      desc: t('updateStep1Desc'),
      icon: <RefreshCw className="h-4 w-4" />,
    },
    {
      key: 'backing_up_local',
      title: t('updateStep2Title'),
      desc: `${t('updateStep2Desc')} (${appUpdate.localRecordsCount})`,
      icon: <HardDrive className="h-4 w-4" />,
    },
    {
      key: 'clearing_cache',
      title: t('updateStep3Title'),
      desc: t('updateStep3Desc'),
      icon: <Trash2 className="h-4 w-4" />,
    },
    {
      key: 'installing_sw',
      title: t('updateStep4Title'),
      desc: t('updateStep4Desc'),
      icon: <Rocket className="h-4 w-4" />,
    },
  ];

  const getStepStatus = (stepKey: AppUpdateStep, index: number) => {
    if (!appUpdate.isUpdating && appUpdate.updateStep !== 'reloading') {
      return 'waiting' as const;
    }
    if (appUpdate.updateStep === 'reloading') {
      return 'done' as const;
    }
    if (currentStepIdx > index) {
      return 'done' as const;
    }
    if (currentStepIdx === index) {
      return 'active' as const;
    }
    return 'waiting' as const;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !appUpdate.isUpdating) {
          appUpdate.closeUpdateModal(true);
        }
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top ambient glow */}
        <div
          className={`absolute top-0 left-0 right-0 h-28 pointer-events-none bg-gradient-to-b ${
            appUpdate.updateAvailable
              ? 'from-emerald-500/20 via-teal-500/5 to-transparent'
              : 'from-sky-500/15 via-slate-500/5 to-transparent'
          }`}
        />

        {/* Header */}
        <div className="relative p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between gap-3 shrink-0 bg-slate-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg ${
                appUpdate.updateAvailable
                  ? 'bg-gradient-to-tr from-emerald-600 to-teal-400 shadow-emerald-500/25'
                  : 'bg-gradient-to-tr from-sky-600 to-indigo-500 shadow-sky-500/20'
              }`}
            >
              <DownloadCloud
                className={`h-5 w-5 sm:h-6 sm:w-6 stroke-[2.2] ${
                  appUpdate.isUpdating ? 'animate-bounce' : ''
                }`}
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                {t('updateModalTitle')}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">
                {t('updateModalSubtitle')}
              </p>
            </div>
          </div>

          {!appUpdate.isUpdating && (
            <button
              type="button"
              onClick={() => appUpdate.closeUpdateModal(true)}
              className="rounded-xl p-2 text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
              aria-label={t('close')}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {/* Status Hero Banner */}
          {appUpdate.updateAvailable ? (
            <div className="p-4 rounded-xl bg-emerald-950/45 border border-emerald-500/40 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Sparkles className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-extrabold text-white">
                    {t('updatePromptHeadline')}
                  </h4>
                  <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
                    {t('updatePromptDesc')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    {t('currentDeviceBuild')}
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-200 mt-0.5 truncate">
                    {appUpdate.appBuildLabel}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-950/70 border border-emerald-500/30">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">
                    {t('newAvailableBuild')}
                  </div>
                  <div className="text-xs font-mono font-bold text-emerald-300 mt-0.5 truncate">
                    {appUpdate.remoteBuildLabel || t('updateAvailable')}
                  </div>
                </div>
              </div>
            </div>
          ) : isOffline ? (
            <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 flex items-start gap-3">
              <WifiOff className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 leading-relaxed">
                <strong className="block text-amber-300 mb-0.5">
                  {isBn ? 'ইন্টারনেট সংযোগ নেই' : 'Device is Offline'}
                </strong>
                {t('updateOfflineDesc')}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {t('alreadyLatestTitle')}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">
                    Build {appUpdate.appBuildLabel}
                    {appUpdate.lastCheckedAt ? ` • ${appUpdate.lastCheckedAt}` : ''}
                  </div>
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase tracking-wider shrink-0">
                {isBn ? 'সর্বশেষ' : 'Latest'}
              </span>
            </div>
          )}

          {/* Error Banner if update failed */}
          {appUpdate.updateError && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{appUpdate.updateError}</span>
            </div>
          )}

          {/* Progress Bar while Updating */}
          {(appUpdate.isUpdating || appUpdate.updateStep === 'reloading') && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-300">
                  {appUpdate.updateStep === 'reloading'
                    ? t('updateCompleteReloading')
                    : t('updatingAppProgress')}
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  {appUpdate.updateProgress}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                  style={{ width: `${appUpdate.updateProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Complete 4-Step Update Process */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>{t('fullUpdateProcessTitle')}</span>
              <span className="text-[10px] font-normal text-slate-500">
                {isBn ? '৪টি ধাপ' : '4 Steps'}
              </span>
            </div>

            <div className="space-y-2">
              {processSteps.map((step, idx) => {
                const status = getStepStatus(step.key, idx);
                return (
                  <div
                    key={step.key}
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${
                      status === 'active'
                        ? 'bg-emerald-950/40 border-emerald-500/50'
                        : status === 'done'
                        ? 'bg-emerald-950/20 border-emerald-800/50'
                        : 'bg-slate-950/50 border-slate-800/80'
                    }`}
                  >
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                        status === 'done'
                          ? 'bg-emerald-500 text-slate-950'
                          : status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300 animate-pulse'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {status === 'done' ? <CheckCircle2 className="h-4 w-4" /> : step.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white flex items-center justify-between gap-2">
                        <span className="truncate">
                          {idx + 1}. {step.title}
                        </span>
                        {status === 'done' && (
                          <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                            {isBn ? 'সম্পন্ন' : 'Done'}
                          </span>
                        )}
                        {status === 'active' && (
                          <span className="text-[10px] font-bold text-amber-300 shrink-0">
                            {isBn ? 'চলছে...' : 'Running...'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Data Safety Guarantee */}
          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-start gap-2.5 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{t('dataSafetyDuringUpdate')}</span>
          </div>

          {/* Cross-Device Account Data Sync Notice (Google Drive) */}
          <div className="p-3.5 rounded-xl bg-sky-950/30 border border-sky-500/30 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
                  <Smartphone className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>{t('crossDeviceSyncTitle')}</span>
                    {newerCloudBackupTime && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-extrabold">
                        {isBn ? 'নতুন ডেটা!' : 'New Data!'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    {checkingCloudBackup
                      ? isBn
                        ? 'অন্য মোবাইলের গুগল ড্রাইভ ব্যাকআপ চেক হচ্ছে...'
                        : 'Checking Google Drive for updates from other devices...'
                      : newerCloudBackupTime
                      ? t('newerDriveBackupFound')
                      : t('crossDeviceSyncDesc')}
                  </p>
                </div>
              </div>
            </div>

            {!appUpdate.isUpdating && (
              <button
                type="button"
                onClick={() => {
                  appUpdate.closeUpdateModal(false);
                  onOpenDriveSync();
                }}
                className="w-full py-2 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Cloud className="h-3.5 w-3.5 text-sky-400" />
                <span>
                  {newerCloudBackupTime ? t('syncDriveDataNow') : t('openGoogleDriveSync')}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-3.5 sm:p-4 bg-slate-950 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {appUpdate.isUpdating ? (
            <div className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-bold text-emerald-300">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>{t('doNotCloseWhileUpdating')}</span>
            </div>
          ) : appUpdate.updateAvailable ? (
            <>
              <button
                type="button"
                onClick={() => appUpdate.closeUpdateModal(true)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                {t('updateLater')}
              </button>
              <button
                type="button"
                onClick={appUpdate.applyUpdate}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
              >
                <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                <span>{t('startFullUpdateNow')}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => appUpdate.closeUpdateModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => appUpdate.checkForUpdates(true, true)}
                disabled={appUpdate.isChecking}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${appUpdate.isChecking ? 'animate-spin' : ''}`} />
                <span>{appUpdate.isChecking ? t('checkingUpdate') : t('checkAgainForUpdates')}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
