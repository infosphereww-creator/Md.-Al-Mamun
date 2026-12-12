import React, { useEffect } from 'react';
import {
  Smartphone,
  Download,
  Share,
  PlusSquare,
  CheckCircle2,
  X,
  Zap,
  WifiOff,
  ShieldCheck,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppUpdateState } from '../hooks/useAppUpdater';
import { useTranslation } from '../i18n';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  appUpdate?: AppUpdateState;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose, appUpdate }) => {
  const { t, isBn } = useTranslation();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    const success = await install();
    if (success) {
      onClose();
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-lg max-h-[86dvh] flex flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header decoration glow */}
        <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-b from-emerald-500/15 via-teal-500/5 to-transparent pointer-events-none" />

        {/* Pinned Modal Header with Close (X) */}
        <div className="relative p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between gap-3 shrink-0 bg-slate-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white shadow-lg shadow-emerald-500/25">
              <Smartphone className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h3 className="text-sm sm:text-lg font-extrabold text-white tracking-tight truncate">
                  {t('downloadMobileApp')}
                </h3>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-emerald-400 border border-emerald-500/30 shrink-0">
                  Mobile App
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">
                {t('installIosAndroidDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
            aria-label={t('close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Independently Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {/* Status badge if already installed */}
          {isInstalled && (
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              <span>
                <strong>Personal Accounts is installed!</strong> You are already enjoying the native standalone app experience.
              </span>
            </div>
          )}

          {/* Feature Highlights */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
              <Zap className="h-5 w-5 text-amber-400 mx-auto mb-1.5" />
              <div className="text-[11px] sm:text-xs font-bold text-white">Instant Launch</div>
              <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Full-screen app view</div>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
              <WifiOff className="h-5 w-5 text-emerald-400 mx-auto mb-1.5" />
              <div className="text-[11px] sm:text-xs font-bold text-white">Works Offline</div>
              <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Cached local ledger</div>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
              <RefreshCw className="h-5 w-5 text-sky-400 mx-auto mb-1.5" />
              <div className="text-[11px] sm:text-xs font-bold text-white">Auto Updates</div>
              <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Syncs new releases</div>
            </div>
          </div>

          {appUpdate && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
              <div>
                <div className="font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>
                    {appUpdate.updateAvailable
                      ? t('newVersionReady')
                      : `${isBn ? 'আপ-টু-ডেট' : 'Up to Date'} • Build ${appUpdate.appBuildLabel}`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {t('autoSyncAcrossDevices')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  appUpdate.openUpdateModal();
                  if (!appUpdate.updateAvailable) {
                    appUpdate.checkForUpdates(true, true);
                  }
                }}
                disabled={appUpdate.isChecking || appUpdate.isUpdating}
                className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap cursor-pointer ${
                  appUpdate.updateAvailable
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {appUpdate.isUpdating
                  ? t('updating')
                  : appUpdate.updateAvailable
                  ? t('updateNow')
                  : appUpdate.isChecking
                  ? t('checkingUpdate')
                  : t('viewUpdateProcess')}
              </button>
            </div>
          )}

          {/* Android / Chromium One-Tap Install Action */}
          {isInstallable && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/50 via-slate-900 to-slate-900 border border-emerald-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  Ready to install on this device!
                </span>
                <span className="text-[11px] text-slate-400">PWA Verified</span>
              </div>
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
              >
                <Download className="h-4 w-4 stroke-[2.5]" />
                <span>Install Personal Accounts App</span>
              </button>
            </div>
          )}

          {/* iOS Safari Guided Steps */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <span>{isIOS ? 'Instructions for iPhone & iPad' : 'How to install on Mobile (iOS / Android)'}</span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/50 border border-slate-800/80">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 text-slate-300 font-mono text-xs font-bold shrink-0">
                  1
                </div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  Open this link in <strong className="text-white">Safari</strong> (iPhone/iPad) or <strong className="text-white">Chrome</strong> (Android).
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/50 border border-slate-800/80">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400 font-mono text-xs font-bold shrink-0">
                  <Share className="h-4 w-4" />
                </div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  Tap the <strong className="text-white">Share</strong> button at the bottom of Safari or tap <strong className="text-white">⋮ (three dots)</strong> in Chrome.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/50 border border-slate-800/80">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 font-mono text-xs font-bold shrink-0">
                  <PlusSquare className="h-4 w-4" />
                </div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  Scroll down and choose <strong className="text-white">&quot;Add to Home Screen&quot;</strong>, then tap <strong className="text-emerald-400">Add</strong>.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pinned Modal Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-950 border-t border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="truncate">Runs offline • Full PWA Standalone Mode</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
