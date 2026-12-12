export interface SecuritySettings {
  isLockEnabled: boolean;
  biometricsEnabled: boolean;
  webAuthnCredentialId?: string;
  webAuthnDeviceLabel?: string;
  webAuthnRegisteredAt?: string;
  pinHash?: string;
  pinSalt?: string;
  pinLength: 4 | 6;
  autoLockMinutes: number; // 0 = immediate on switch/hide, 1, 5, 15, -1 = never
}

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  isLockEnabled: false,
  biometricsEnabled: false,
  pinLength: 4,
  autoLockMinutes: 5,
};

export interface DeviceCapabilityInfo {
  webCryptoSupported: boolean;
  webAuthnSupported: boolean;
  platformAuthenticatorAvailable: boolean;
  isIframeContext: boolean;
  deviceLabel: string;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function detectFriendlyDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'This Device';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone (Face ID / Touch ID / Passcode)';
  if (/iPad/i.test(ua)) return 'iPad (Face ID / Touch ID / Passcode)';
  if (/Android/i.test(ua)) return 'Android Device (Fingerprint / Screen Lock)';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac (Touch ID / Password)';
  if (/Windows/i.test(ua)) return 'Windows PC (Windows Hello / PIN)';
  if (/Linux/i.test(ua)) return 'Linux Device (Biometric / Screen Lock)';
  return 'This Device';
}

export async function getDeviceLockCapabilities(): Promise<DeviceCapabilityInfo> {
  const webCryptoSupported =
    typeof window !== 'undefined' &&
    Boolean(window.crypto && window.crypto.subtle && window.crypto.getRandomValues);

  const webAuthnSupported =
    typeof window !== 'undefined' &&
    Boolean(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);

  let isIframeContext = false;
  try {
    isIframeContext = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    isIframeContext = true;
  }

  let platformAuthenticatorAvailable = false;
  if (
    webAuthnSupported &&
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
  ) {
    try {
      platformAuthenticatorAvailable =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      platformAuthenticatorAvailable = false;
    }
  }

  return {
    webCryptoSupported,
    webAuthnSupported,
    platformAuthenticatorAvailable,
    isIframeContext,
    deviceLabel: detectFriendlyDeviceLabel(),
  };
}

export function createPinSalt(): string {
  const saltBytes = new Uint8Array(16);
  window.crypto.getRandomValues(saltBytes);
  return bytesToBase64Url(saltBytes);
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const payload = encoder.encode(`${salt}:${pin}:personal-accounts-lock-v2`);
  const digest = await window.crypto.subtle.digest('SHA-256', toArrayBuffer(payload));
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function verifyPinAgainstHash(
  pin: string,
  salt: string | undefined,
  expectedHash: string | undefined
): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  const computed = await hashPinWithSalt(pin, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export interface LegacyAwareNormalizedResult {
  settings: SecuritySettings;
  legacyPinToMigrate?: string;
}

/**
 * Normalizes persisted security settings from localStorage and detects any legacy
 * plaintext `pin` property so App.tsx can immediately migrate it to a salted SHA-256 hash.
 */
export function normalizeSecuritySettings(raw: unknown): LegacyAwareNormalizedResult {
  if (!raw || typeof raw !== 'object') {
    return { settings: { ...DEFAULT_SECURITY_SETTINGS } };
  }

  const obj = raw as Record<string, unknown>;
  const legacyPin = typeof obj.pin === 'string' && /^\d{4,6}$/.test(obj.pin) ? obj.pin : undefined;
  const pinHash = typeof obj.pinHash === 'string' && obj.pinHash.length > 0 ? obj.pinHash : undefined;
  const pinSalt = typeof obj.pinSalt === 'string' && obj.pinSalt.length > 0 ? obj.pinSalt : undefined;
  const webAuthnCredentialId =
    typeof obj.webAuthnCredentialId === 'string' && obj.webAuthnCredentialId.length > 0
      ? obj.webAuthnCredentialId
      : undefined;

  const pinLength: 4 | 6 =
    obj.pinLength === 6 || (legacyPin && legacyPin.length === 6) ? 6 : 4;

  const autoLockMinutes =
    typeof obj.autoLockMinutes === 'number' ? obj.autoLockMinutes : DEFAULT_SECURITY_SETTINGS.autoLockMinutes;

  // Only enable real biometrics when a real platform WebAuthn credential exists
  const biometricsEnabled = Boolean(obj.biometricsEnabled && webAuthnCredentialId);

  // Avoid locking out fresh or unconfigured browsers that only had the legacy '1234' placeholder
  const hasRealCredential = Boolean((pinHash && pinSalt) || webAuthnCredentialId);
  const wasCustomizedLegacy = Boolean(legacyPin && legacyPin !== '1234');
  const isLockEnabled = Boolean(obj.isLockEnabled) && (hasRealCredential || wasCustomizedLegacy);

  return {
    settings: {
      isLockEnabled,
      biometricsEnabled,
      webAuthnCredentialId,
      webAuthnDeviceLabel:
        typeof obj.webAuthnDeviceLabel === 'string' ? obj.webAuthnDeviceLabel : undefined,
      webAuthnRegisteredAt:
        typeof obj.webAuthnRegisteredAt === 'string' ? obj.webAuthnRegisteredAt : undefined,
      pinHash,
      pinSalt,
      pinLength,
      autoLockMinutes,
    },
    legacyPinToMigrate: wasCustomizedLegacy ? legacyPin : undefined,
  };
}

export async function registerDevicePlatformLock(customLabel?: string): Promise<{
  credentialId: string;
  deviceLabel: string;
  registeredAt: string;
}> {
  if (!window.PublicKeyCredential || !navigator.credentials?.create) {
    throw new Error('This browser or device does not support native device biometric or screen lock.');
  }

  const challenge = new Uint8Array(32);
  window.crypto.getRandomValues(challenge);

  const userId = new Uint8Array(16);
  window.crypto.getRandomValues(userId);

  const label = customLabel || detectFriendlyDeviceLabel();

  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        rp: {
          name: 'Personal Accounts',
        },
        user: {
          id: toArrayBuffer(userId),
          name: 'device-owner@personal-accounts.local',
          displayName: 'Device Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      throw new Error('Device verification was cancelled before completion.');
    }

    return {
      credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
      deviceLabel: label,
      registeredAt: new Date().toISOString(),
    };
  } catch (err: any) {
    const name = err?.name || '';
    const msg = String(err?.message || '');
    if (name === 'NotAllowedError') {
      if (msg.toLowerCase().includes('publickey-credentials') || msg.toLowerCase().includes('frame')) {
        throw new Error(
          'Embedded preview frames restrict hardware biometrics. Open the app in a full browser tab to enroll device biometrics/screen lock, or use an App PIN here.'
        );
      }
      throw new Error('Device biometric / screen lock prompt was cancelled or timed out.');
    }
    if (name === 'SecurityError') {
      throw new Error(
        'Device biometric lock requires a secure HTTPS or localhost origin outside restricted iframes. You can set a custom App PIN below.'
      );
    }
    if (name === 'NotSupportedError') {
      throw new Error(
        'No device biometric or OS screen lock was detected on this device. You can set an App PIN instead.'
      );
    }
    throw new Error(msg || 'Unable to register device lock on this device.');
  }
}

export async function verifyDevicePlatformLock(credentialId: string): Promise<{
  verified: boolean;
  error?: string;
  blockedByIframe?: boolean;
}> {
  if (!window.PublicKeyCredential || !navigator.credentials?.get) {
    return {
      verified: false,
      error: 'Native device lock is unavailable in this browser. Please unlock with your PIN.',
    };
  }

  const challenge = new Uint8Array(32);
  window.crypto.getRandomValues(challenge);

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        allowCredentials: [
          {
            id: toArrayBuffer(base64UrlToBytes(credentialId)),
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { verified: false, error: 'Device verification was cancelled.' };
    }

    return { verified: true };
  } catch (err: any) {
    const name = err?.name || '';
    const msg = String(err?.message || '');
    if (name === 'NotAllowedError') {
      const blockedByIframe =
        msg.toLowerCase().includes('publickey-credentials') || msg.toLowerCase().includes('frame');
      return {
        verified: false,
        blockedByIframe,
        error: blockedByIframe
          ? 'Device biometrics are restricted inside this embedded frame. Use your App PIN to unlock or open the app in a full tab.'
          : 'Biometric / screen lock verification was cancelled or did not match.',
      };
    }
    return {
      verified: false,
      error: msg || 'Device verification failed. Try again or use your App PIN.',
    };
  }
}
