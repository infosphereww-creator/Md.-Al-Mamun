import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BankAccount,
  CategoryBudget,
  CategoryMeta,
  CustomBalanceSheetItem,
  DebtAccount,
  OverallBudgetSettings,
  SavingsGoal,
  SpendingAlert,
  Transaction,
} from '../types';
import { detectFriendlyDeviceLabel } from './deviceLock';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];
export const DRIVE_BACKUP_FOLDER_NAME = 'Personal Accounts Backups';
export const LATEST_SYNC_FILENAME = 'Personal_Accounts_Latest_Sync.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export const initDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else {
      if (!isSigningIn) {
        cachedAccessToken = null;
      }
      onAuthFailure?.(user);
    }
  });
};

export const googleDriveSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in did not return a Drive access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => cachedAccessToken;
export const getCurrentDriveUser = (): User | null => auth.currentUser;

export const googleDriveLogout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export interface AppBackupData {
  transactions: Transaction[];
  bankAccounts: BankAccount[];
  savingsGoals: SavingsGoal[];
  debtAccounts: DebtAccount[];
  customBalanceItems: CustomBalanceSheetItem[];
  categories: CategoryMeta[];
  categoryBudgets: CategoryBudget[];
  overallBudget: OverallBudgetSettings;
  alerts: SpendingAlert[];
}

export interface PersonalAccountsBackupPayload {
  schemaVersion: 1;
  appName: 'Personal Accounts';
  exportedAt: string;
  deviceLabel: string;
  data: AppBackupData;
}

export interface MergeSummary {
  addedTransactions: number;
  addedAccounts: number;
  addedGoals: number;
  addedDebts: number;
  addedCustomItems: number;
  addedCategories: number;
  addedBudgets: number;
  addedAlerts: number;
  totalAdded: number;
}

export function buildBackupPayload(data: AppBackupData): PersonalAccountsBackupPayload {
  return {
    schemaVersion: 1,
    appName: 'Personal Accounts',
    exportedAt: new Date().toISOString(),
    deviceLabel: detectFriendlyDeviceLabel(),
    data,
  };
}

export function parseAndValidateBackupPayload(rawText: string): PersonalAccountsBackupPayload {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('The selected backup file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }

  // Support both wrapped PersonalAccountsBackupPayload and direct data object
  const dataObj = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

  const hasKnownArrays =
    Array.isArray(dataObj.transactions) ||
    Array.isArray(dataObj.bankAccounts) ||
    Array.isArray(dataObj.savingsGoals) ||
    Array.isArray(dataObj.debtAccounts);

  if (!hasKnownArrays) {
    throw new Error('Backup file does not contain recognizable Personal Accounts ledger data.');
  }

  return {
    schemaVersion: 1,
    appName: 'Personal Accounts',
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    deviceLabel: typeof parsed.deviceLabel === 'string' ? parsed.deviceLabel : 'Imported File',
    data: {
      transactions: Array.isArray(dataObj.transactions) ? dataObj.transactions : [],
      bankAccounts: Array.isArray(dataObj.bankAccounts) ? dataObj.bankAccounts : [],
      savingsGoals: Array.isArray(dataObj.savingsGoals) ? dataObj.savingsGoals : [],
      debtAccounts: Array.isArray(dataObj.debtAccounts) ? dataObj.debtAccounts : [],
      customBalanceItems: Array.isArray(dataObj.customBalanceItems)
        ? dataObj.customBalanceItems
        : [],
      categories: Array.isArray(dataObj.categories) ? dataObj.categories : [],
      categoryBudgets: Array.isArray(dataObj.categoryBudgets) ? dataObj.categoryBudgets : [],
      overallBudget:
        dataObj.overallBudget && typeof dataObj.overallBudget === 'object'
          ? dataObj.overallBudget
          : {
              monthlyLimit: 2500,
              alertThresholdPercent: 80,
              enableDailyAlerts: true,
              currency: 'BDT',
              currencySymbol: '৳',
              startDayOfMonth: 1,
            },
      alerts: Array.isArray(dataObj.alerts) ? dataObj.alerts : [],
    },
  };
}

function mergeById<T extends { id?: string }>(
  existing: T[],
  incoming: T[]
): { merged: T[]; addedCount: number } {
  const seen = new Set(existing.map((item) => item.id).filter(Boolean));
  const additions: T[] = [];
  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    if (item.id && seen.has(item.id)) continue;
    if (item.id) seen.add(item.id);
    additions.push(item);
  }
  return {
    merged: [...existing, ...additions],
    addedCount: additions.length,
  };
}

export function mergeBackupData(
  localData: AppBackupData,
  incomingData: AppBackupData
): { mergedData: AppBackupData; summary: MergeSummary } {
  const txMerge = mergeById(localData.transactions, incomingData.transactions);
  const accMerge = mergeById(localData.bankAccounts, incomingData.bankAccounts);
  const goalMerge = mergeById(localData.savingsGoals, incomingData.savingsGoals);
  const debtMerge = mergeById(localData.debtAccounts, incomingData.debtAccounts);
  const customMerge = mergeById(localData.customBalanceItems, incomingData.customBalanceItems);
  const alertMerge = mergeById(localData.alerts, incomingData.alerts);

  // Merge categories by normalized name + union their subCategories
  const catMap = new Map<string, CategoryMeta>();
  for (const cat of localData.categories) {
    catMap.set(cat.name.trim().toLowerCase(), {
      ...cat,
      subCategories: [...(cat.subCategories || [])],
    });
  }
  let addedCategories = 0;
  for (const incCat of incomingData.categories) {
    if (!incCat?.name) continue;
    const key = incCat.name.trim().toLowerCase();
    const existing = catMap.get(key);
    if (!existing) {
      catMap.set(key, {
        ...incCat,
        subCategories: [...(incCat.subCategories || [])],
      });
      addedCategories++;
    } else {
      const subNames = new Set(existing.subCategories.map((s) => s.name.trim().toLowerCase()));
      for (const sub of incCat.subCategories || []) {
        if (sub?.name && !subNames.has(sub.name.trim().toLowerCase())) {
          subNames.add(sub.name.trim().toLowerCase());
          existing.subCategories.push(sub);
        }
      }
    }
  }

  // Merge category budgets by id or category name
  const budgetCats = new Set(
    localData.categoryBudgets.map((b) => b.category.trim().toLowerCase())
  );
  const budgetIds = new Set(localData.categoryBudgets.map((b) => b.id));
  const addedBudgetsList: CategoryBudget[] = [];
  for (const b of incomingData.categoryBudgets) {
    if (!b?.category) continue;
    if (budgetIds.has(b.id) || budgetCats.has(b.category.trim().toLowerCase())) continue;
    budgetIds.add(b.id);
    budgetCats.add(b.category.trim().toLowerCase());
    addedBudgetsList.push(b);
  }

  const mergedData: AppBackupData = {
    transactions: txMerge.merged,
    bankAccounts: accMerge.merged,
    savingsGoals: goalMerge.merged,
    debtAccounts: debtMerge.merged,
    customBalanceItems: customMerge.merged,
    categories: Array.from(catMap.values()),
    categoryBudgets: [...localData.categoryBudgets, ...addedBudgetsList],
    overallBudget: localData.overallBudget || incomingData.overallBudget,
    alerts: alertMerge.merged,
  };

  const summary: MergeSummary = {
    addedTransactions: txMerge.addedCount,
    addedAccounts: accMerge.addedCount,
    addedGoals: goalMerge.addedCount,
    addedDebts: debtMerge.addedCount,
    addedCustomItems: customMerge.addedCount,
    addedCategories,
    addedBudgets: addedBudgetsList.length,
    addedAlerts: alertMerge.addedCount,
    totalAdded:
      txMerge.addedCount +
      accMerge.addedCount +
      goalMerge.addedCount +
      debtMerge.addedCount +
      customMerge.addedCount +
      addedCategories +
      addedBudgetsList.length +
      alertMerge.addedCount,
  };

  return { mergedData, summary };
}

async function driveFetch(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  return res;
}

async function extractDriveError(res: Response, fallback: string): Promise<string> {
  try {
    const errJson = await res.json();
    return errJson?.error?.message || fallback;
  } catch {
    return fallback;
  }
}

export async function ensureBackupFolder(token: string): Promise<string> {
  const query = encodeURIComponent(
    `name = '${DRIVE_BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive`,
    token
  );
  if (!searchRes.ok) {
    throw new Error(await extractDriveError(searchRes, 'Failed to check Google Drive backup folder.'));
  }

  const searchData = await searchRes.json();
  if (Array.isArray(searchData.files) && searchData.files.length > 0) {
    return searchData.files[0].id as string;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw new Error(await extractDriveError(createRes, 'Failed to create backup folder in Google Drive.'));
  }

  const folder = await createRes.json();
  return folder.id as string;
}

export async function listDriveBackups(token: string): Promise<{
  folderId: string;
  files: DriveBackupFile[];
}> {
  const folderId = await ensureBackupFolder(token);
  const query = encodeURIComponent(
    `'${folderId}' in parents and trashed = false and mimeType = 'application/json'`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,size)&pageSize=30`,
    token
  );

  if (!res.ok) {
    throw new Error(await extractDriveError(res, 'Failed to list backups from Google Drive.'));
  }

  const json = await res.json();
  return {
    folderId,
    files: Array.isArray(json.files) ? json.files : [],
  };
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  jsonContent: string
): { body: string; contentType: string } {
  const boundary = `pa_drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

export async function uploadNewDriveBackup(
  token: string,
  folderId: string,
  payload: PersonalAccountsBackupPayload,
  fileName: string
): Promise<DriveBackupFile> {
  const { body, contentType } = buildMultipartBody(
    {
      name: fileName,
      mimeType: 'application/json',
      parents: [folderId],
    },
    JSON.stringify(payload, null, 2)
  );

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    }
  );

  if (!res.ok) {
    throw new Error(await extractDriveError(res, 'Failed to upload backup to Google Drive.'));
  }

  return (await res.json()) as DriveBackupFile;
}

export async function updateDriveBackupFile(
  token: string,
  fileId: string,
  payload: PersonalAccountsBackupPayload,
  fileName?: string
): Promise<DriveBackupFile> {
  const metadata: Record<string, unknown> = { mimeType: 'application/json' };
  if (fileName) metadata.name = fileName;

  const { body, contentType } = buildMultipartBody(
    metadata,
    JSON.stringify(payload, null, 2)
  );

  const res = await driveFetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      fileId
    )}?uploadType=multipart&fields=id,name,modifiedTime,size`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': contentType },
      body,
    }
  );

  if (!res.ok) {
    throw new Error(await extractDriveError(res, 'Failed to update backup file in Google Drive.'));
  }

  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(
  token: string,
  fileId: string
): Promise<PersonalAccountsBackupPayload> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    token
  );

  if (!res.ok) {
    throw new Error(await extractDriveError(res, 'Failed to download backup from Google Drive.'));
  }

  const rawText = await res.text();
  return parseAndValidateBackupPayload(rawText);
}

export async function deleteDriveBackup(token: string, fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    token,
    { method: 'DELETE' }
  );

  if (!res.ok && res.status !== 204) {
    throw new Error(await extractDriveError(res, 'Failed to delete backup from Google Drive.'));
  }
}
