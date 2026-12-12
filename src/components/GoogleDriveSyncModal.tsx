import React, { useState, useEffect, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  CloudUpload,
  CloudDownload,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  LogOut,
  FileJson,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import {
  AppBackupData,
  DriveAuthExpiredError,
  DriveBackupFile,
  DRIVE_BACKUP_FOLDER_NAME,
  LATEST_SYNC_FILENAME,
  PersonalAccountsBackupPayload,
  buildBackupPayload,
  deleteDriveBackup,
  downloadDriveBackup,
  ensureBackupFolder,
  getDriveAccessToken,
  googleDriveLogout,
  googleDriveSignIn,
  listDriveBackups,
  mergeBackupData,
  parseAndValidateBackupPayload,
  updateDriveBackupFile,
  uploadNewDriveBackup,
} from '../utils/googleDriveBackup';
import { useTranslation } from '../i18n';

interface GoogleDriveSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentData: AppBackupData;
  onApplyBackupData: (
    nextData: AppBackupData,
    mode: 'merge' | 'replace',
    sourceLabel: string
  ) => void;
  driveUser: User | null;
  needsAuth: boolean;
  onAuthUpdated: (user: User | null, needsAuth: boolean) => void;
}

type PendingAction =
  | {
      type: 'overwrite_sync';
      file: DriveBackupFile;
      payload: PersonalAccountsBackupPayload;
    }
  | {
      type: 'delete_file';
      file: DriveBackupFile;
    }
  | {
      type: 'restore_preview';
      sourceLabel: string;
      payload: PersonalAccountsBackupPayload;
    };

function formatFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return 'JSON';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso?: string): string {
  if (!iso) return 'Unknown date';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const GoogleDriveSyncModal: React.FC<GoogleDriveSyncModalProps> = ({
  isOpen,
  onClose,
  currentData,
  onApplyBackupData,
  driveUser,
  needsAuth,
  onAuthUpdated,
}) => {
  const { t } = useTranslation();
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [lastBackupTimestamp, setLastBackupTimestamp] = useState<string | null>(() => {
    try {
      return localStorage.getItem('dailyspend_last_drive_sync');
    } catch {
      return null;
    }
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDriveFiles = useCallback(async () => {
    const token = getDriveAccessToken();
    if (!token) {
      onAuthUpdated(driveUser, true);
      return;
    }

    setIsLoadingFiles(true);
    try {
      const result = await listDriveBackups(token);
      setFolderId(result.folderId);
      setDriveFiles(result.files);
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
        setStatusBanner({
          type: 'info',
          message: 'Google Drive session expired. Please sign in again to continue.',
        });
      } else {
        setStatusBanner({
          type: 'error',
          message: err?.message || 'Could not load backups from Google Drive.',
        });
      }
    } finally {
      setIsLoadingFiles(false);
    }
  }, [driveUser, onAuthUpdated]);

  useEffect(() => {
    if (isOpen && !needsAuth && getDriveAccessToken()) {
      loadDriveFiles();
    }
  }, [isOpen, needsAuth, loadDriveFiles]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setStatusBanner(null);
    try {
      const { user } = await googleDriveSignIn();
      onAuthUpdated(user, false);
      setStatusBanner({
        type: 'success',
        message: `Connected Google Drive (${user.email || user.displayName || 'Account'}).`,
      });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Google sign-in was cancelled or blocked.',
      });
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setIsProcessing(true);
    try {
      await googleDriveLogout();
      setDriveFiles([]);
      setFolderId(null);
      onAuthUpdated(null, true);
      setStatusBanner({
        type: 'info',
        message: 'Signed out of Google Drive. Your local data remains safely on this device.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const recordSuccessfulSyncTime = () => {
    const nowIso = new Date().toISOString();
    setLastBackupTimestamp(nowIso);
    try {
      localStorage.setItem('dailyspend_last_drive_sync', nowIso);
    } catch {
      // ignore storage error
    }
  };

  // Create a brand new timestamped snapshot in Google Drive (non-destructive)
  const handleSaveNewSnapshotToDrive = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      onAuthUpdated(driveUser, true);
      return;
    }

    setIsProcessing(true);
    setStatusBanner(null);
    try {
      const targetFolderId = folderId || (await ensureBackupFolder(token));
      setFolderId(targetFolderId);

      const now = new Date();
      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const fileName = `Personal_Accounts_Backup_${stamp}.json`;
      const payload = buildBackupPayload(currentData);

      await uploadNewDriveBackup(token, targetFolderId, payload, fileName);
      recordSuccessfulSyncTime();
      await loadDriveFiles();
      setStatusBanner({
        type: 'success',
        message: `Saved new snapshot "${fileName}" to Google Drive (${DRIVE_BACKUP_FOLDER_NAME}).`,
      });
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
      }
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Failed to save snapshot to Google Drive.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Update Latest Cloud Sync (asks confirmation if overwriting existing file)
  const handleRequestUpdateLatestSync = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      onAuthUpdated(driveUser, true);
      return;
    }

    const payload = buildBackupPayload(currentData);
    const existingSyncFile = driveFiles.find((f) => f.name === LATEST_SYNC_FILENAME);

    if (existingSyncFile) {
      setPendingAction({
        type: 'overwrite_sync',
        file: existingSyncFile,
        payload,
      });
      return;
    }

    setIsProcessing(true);
    setStatusBanner(null);
    try {
      const targetFolderId = folderId || (await ensureBackupFolder(token));
      setFolderId(targetFolderId);
      await uploadNewDriveBackup(token, targetFolderId, payload, LATEST_SYNC_FILENAME);
      recordSuccessfulSyncTime();
      await loadDriveFiles();
      setStatusBanner({
        type: 'success',
        message: `Created "${LATEST_SYNC_FILENAME}" in Google Drive.`,
      });
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
      }
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Failed to sync with Google Drive.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmOverwriteSync = async () => {
    if (!pendingAction || pendingAction.type !== 'overwrite_sync') return;
    const token = getDriveAccessToken();
    if (!token) {
      setPendingAction(null);
      onAuthUpdated(driveUser, true);
      return;
    }

    setIsProcessing(true);
    setStatusBanner(null);
    try {
      await updateDriveBackupFile(
        token,
        pendingAction.file.id,
        pendingAction.payload,
        pendingAction.file.name
      );
      recordSuccessfulSyncTime();
      setPendingAction(null);
      await loadDriveFiles();
      setStatusBanner({
        type: 'success',
        message: `Updated "${pendingAction.file.name}" in Google Drive with your latest ledger.`,
      });
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
      }
      setPendingAction(null);
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Failed to update existing Drive sync file.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Download backup from Drive to preview Restore options (Merge vs Replace)
  const handlePrepareDriveRestore = async (file: DriveBackupFile) => {
    const token = getDriveAccessToken();
    if (!token) {
      onAuthUpdated(driveUser, true);
      return;
    }

    setIsProcessing(true);
    setStatusBanner(null);
    try {
      const payload = await downloadDriveBackup(token, file.id);
      setPendingAction({
        type: 'restore_preview',
        sourceLabel: file.name,
        payload,
      });
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
      }
      setStatusBanner({
        type: 'error',
        message: err?.message || `Could not read "${file.name}" from Google Drive.`,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadDriveFileLocally = async (file: DriveBackupFile) => {
    const token = getDriveAccessToken();
    if (!token) {
      onAuthUpdated(driveUser, true);
      return;
    }

    setIsProcessing(true);
    setStatusBanner(null);
    try {
      const payload = await downloadDriveBackup(token, file.id);
      triggerLocalJsonDownload(payload, file.name);
      setStatusBanner({
        type: 'success',
        message: `Downloaded "${file.name}" to your device.`,
      });
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
      }
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Failed to download backup file.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmDeleteDriveFile = async () => {
    if (!pendingAction || pendingAction.type !== 'delete_file') return;
    const token = getDriveAccessToken();
    if (!token) {
      setPendingAction(null);
      onAuthUpdated(driveUser, true);
      return;
    }

    const fileToDelete = pendingAction.file;
    setIsProcessing(true);
    setStatusBanner(null);
    try {
      await deleteDriveBackup(token, fileToDelete.id);
      setPendingAction(null);
      await loadDriveFiles();
      setStatusBanner({
        type: 'info',
        message: `Deleted "${fileToDelete.name}" from Google Drive.`,
      });
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthUpdated(null, true);
      }
      setPendingAction(null);
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Failed to delete Drive backup file.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const triggerLocalJsonDownload = (
    payload: PersonalAccountsBackupPayload,
    fileName?: string
  ) => {
    const datePart = new Date().toISOString().split('T')[0];
    const targetName = fileName || `Personal_Accounts_Backup_${datePart}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = targetName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportLocalJson = () => {
    const payload = buildBackupPayload(currentData);
    triggerLocalJsonDownload(payload);
    setStatusBanner({
      type: 'success',
      message: 'Exported full local backup (.json) to your device downloads folder.',
    });
  };

  const handleLocalFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const payload = parseAndValidateBackupPayload(text);
      setPendingAction({
        type: 'restore_preview',
        sourceLabel: file.name,
        payload,
      });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Could not parse the selected backup file.',
      });
    }
  };

  const handleApplyPendingRestore = (mode: 'merge' | 'replace') => {
    if (!pendingAction || pendingAction.type !== 'restore_preview') return;

    if (mode === 'merge') {
      const { mergedData, summary } = mergeBackupData(currentData, pendingAction.payload.data);
      onApplyBackupData(mergedData, 'merge', pendingAction.sourceLabel);
      setPendingAction(null);
      setStatusBanner({
        type: 'success',
        message:
          summary.totalAdded > 0
            ? `Smart Merge complete from "${pendingAction.sourceLabel}": added ${summary.addedTransactions} transaction(s), ${summary.addedAccounts} account(s), ${summary.addedGoals} goal(s), ${summary.addedDebts} debt(s), and ${summary.addedCustomItems} custom asset/liability item(s) with zero data loss.`
            : `Smart Merge checked "${pendingAction.sourceLabel}": all records were already present on this device (0 duplicates added).`,
      });
    } else {
      onApplyBackupData(pendingAction.payload.data, 'replace', pendingAction.sourceLabel);
      setPendingAction(null);
      setStatusBanner({
        type: 'success',
        message: `Full restore completed from "${pendingAction.sourceLabel}".`,
      });
    }
  };

  const isConnected = !needsAuth && Boolean(getDriveAccessToken());

  const restoreMergePreview =
    pendingAction?.type === 'restore_preview'
      ? mergeBackupData(currentData, pendingAction.payload.data).summary
      : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !pendingAction) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-2xl max-h-[86dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-6 shadow-2xl space-y-5">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Cloud className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {t('googleDriveSync')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {t('driveConnectedDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors"
            aria-label="Close Google Drive sync"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Banner */}
        {statusBanner && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : statusBanner.type === 'error'
                ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                : 'bg-sky-950/50 border-sky-500/40 text-sky-200'
            }`}
          >
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{statusBanner.message}</span>
          </div>
        )}

        {/* Current Local Data Summary */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Current Device Ledger
            </span>
            {lastBackupTimestamp && (
              <span className="text-[11px] text-slate-400">
                Last Drive Sync: {formatDateTime(lastBackupTimestamp)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
            {[
              { label: 'Transactions', count: currentData.transactions.length },
              { label: 'Accounts', count: currentData.bankAccounts.length },
              { label: 'Savings Goals', count: currentData.savingsGoals.length },
              { label: 'Debts', count: currentData.debtAccounts.length },
              { label: 'Custom Assets', count: currentData.customBalanceItems.length },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-2"
              >
                <div className="text-sm font-extrabold text-white font-mono tabular-nums">
                  {item.count}
                </div>
                <div className="text-[10px] text-slate-400">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Google Drive Connection Card */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <FolderOpen className="h-4 w-4 text-sky-400" />
                Google Drive Cloud Backup
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isConnected
                  ? `Connected as ${driveUser?.email || driveUser?.displayName || 'Google User'} • Folder: ${DRIVE_BACKUP_FOLDER_NAME}`
                  : 'Sign in with Google to save snapshots and restore across devices in your own Drive.'}
              </p>
            </div>

            {isConnected && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadDriveFiles}
                  disabled={isLoadingFiles || isProcessing}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isProcessing}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/60 hover:text-rose-300 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>

          {!isConnected ? (
            <div className="flex flex-col items-center justify-center py-4 px-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-3 text-center">
              <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                Access is restricted strictly to files created by this app inside your{' '}
                <span className="font-semibold text-white">{DRIVE_BACKUP_FOLDER_NAME}</span> folder.
              </p>

              {/* Official Google Sign-In Button Styling */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="gsi-material-button inline-flex items-center justify-center gap-3 px-4 py-2.5 rounded-full bg-white hover:bg-slate-100 active:bg-slate-200 text-[#1f1f1f] text-sm font-medium shadow-md border border-[#747775]/40 transition-all cursor-pointer disabled:opacity-60"
              >
                <span className="w-5 h-5 shrink-0">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </span>
                <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Drive Backup Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveNewSnapshotToDrive}
                  disabled={isProcessing}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <CloudUpload className="h-4 w-4 shrink-0" />
                  <span>Save New Snapshot to Drive</span>
                </button>

                <button
                  type="button"
                  onClick={handleRequestUpdateLatestSync}
                  disabled={isProcessing}
                  className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4 shrink-0" />
                  <span>Update Latest Cloud Sync</span>
                </button>
              </div>

              {/* Drive Saved Backups List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Drive Backup History ({driveFiles.length})</span>
                  <span>Zero-Data-Loss Smart Merge Ready</span>
                </div>

                {isLoadingFiles ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    Loading backups from Google Drive...
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="py-5 px-3 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-800">
                    No backup files found in <span className="text-slate-200">{DRIVE_BACKUP_FOLDER_NAME}</span> yet. Click &ldquo;Save New Snapshot to Drive&rdquo; above to create your first cloud backup.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {driveFiles.map((file) => (
                      <div
                        key={file.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-slate-700"
                      >
                        <div className="min-w-0 flex items-center gap-2.5">
                          <FileJson className="h-4 w-4 text-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {file.name}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {formatDateTime(file.modifiedTime)} • {formatFileSize(file.size)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePrepareDriveRestore(file)}
                            disabled={isProcessing}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <CloudDownload className="h-3.5 w-3.5" />
                            <span>Import / Restore</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownloadDriveFileLocally(file)}
                            disabled={isProcessing}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            title="Download JSON to this device"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingAction({ type: 'delete_file', file })}
                            disabled={isProcessing}
                            className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 cursor-pointer"
                            title="Delete backup from Google Drive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Local File Export & Import Fallback */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Offline File Export &amp; Import (.json)
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Download an encrypted-device-independent JSON archive or import a previously exported file using Smart Merge.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportLocalJson}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-2 border border-slate-700 cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-400" />
              <span>Export Local Backup (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-2 border border-slate-700 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-sky-400" />
              <span>Import Backup File (.json)</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleLocalFileSelected}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Explicit Confirmation Overlay for Overwrite / Delete / Restore */}
      {pendingAction && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4">
            {pendingAction.type === 'overwrite_sync' && (
              <>
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Overwrite Existing Cloud Sync?
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      This will update{' '}
                      <span className="font-semibold text-white">{pendingAction.file.name}</span>{' '}
                      in Google Drive (last modified {formatDateTime(pendingAction.file.modifiedTime)}) with your current device ledger.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    disabled={isProcessing}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmOverwriteSync}
                    disabled={isProcessing}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {isProcessing ? 'Updating...' : 'Confirm Overwrite'}
                  </button>
                </div>
              </>
            )}

            {pendingAction.type === 'delete_file' && (
              <>
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Delete Backup from Google Drive?
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Are you sure you want to permanently delete{' '}
                      <span className="font-semibold text-white">{pendingAction.file.name}</span>{' '}
                      from your Google Drive? Local data on this device will not be affected.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    disabled={isProcessing}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDeleteDriveFile}
                    disabled={isProcessing}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {isProcessing ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </>
            )}

            {pendingAction.type === 'restore_preview' && restoreMergePreview && (
              <>
                <div className="flex items-start gap-3">
                  <Sparkles className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Import Backup: {pendingAction.sourceLabel}
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Exported {formatDateTime(pendingAction.payload.exportedAt)} from{' '}
                      {pendingAction.payload.deviceLabel}
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs space-y-1.5">
                  <div className="font-bold text-slate-200">
                    Backup Contents ({pendingAction.payload.data.transactions.length} transactions,{' '}
                    {pendingAction.payload.data.bankAccounts.length} accounts,{' '}
                    {pendingAction.payload.data.savingsGoals.length} goals,{' '}
                    {pendingAction.payload.data.debtAccounts.length} debts)
                  </div>
                  <div className="text-emerald-300 font-medium">
                    Smart Merge preview: will safely add {restoreMergePreview.totalAdded} new record(s) without overwriting or deleting any existing data on this device.
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleApplyPendingRestore('merge')}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Smart Merge (Recommended — Zero Data Loss)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPendingRestore('replace')}
                    className="w-full py-2 px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-semibold cursor-pointer"
                  >
                    Full Replace Restore (Overwrites Local Data with Backup)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
