import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  Fingerprint,
  Scan,
  Shield,
  ShieldCheck,
  Delete,
  KeyRound,
  Check,
  AlertCircle,
  Settings,
  X,
  Smartphone,
  Timer,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import {
  SecuritySettings,
  DEFAULT_SECURITY_SETTINGS,
  DeviceCapabilityInfo,
  getDeviceLockCapabilities,
  registerDevicePlatformLock,
  verifyDevicePlatformLock,
  createPinSalt,
  hashPinWithSalt,
  verifyPinAgainstHash,
} from '../utils/deviceLock';
import { useTranslation } from '../i18n';

export type { SecuritySettings };
export { DEFAULT_SECURITY_SETTINGS };

interface SecurityLockScreenProps {
  isLocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  securitySettings: SecuritySettings;
  onUpdateSecuritySettings: (settings: SecuritySettings) => void;
  isSettingsOpen: boolean;
  onOpenSettings: () => void;
  onCloseSettings: () => void;
  pendingLegacyPin?: string;
}

function playSecuritySound(type: 'click' | 'scan' | 'success' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(650, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } else if (type === 'scan') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(880, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } else if (type === 'success') {
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.1, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.28);
      });
    } else if (type === 'error') {
      const now = ctx.currentTime;
      [220, 196].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        gain.gain.setValueAtTime(0.08, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.18);
      });
    }
  } catch {
    // Audio context may be blocked without user gesture
  }
}

export const SecurityLockScreen: React.FC<SecurityLockScreenProps> = ({
  isLocked,
  onUnlock,
  onLock,
  securitySettings,
  onUpdateSecuritySettings,
  isSettingsOpen,
  onCloseSettings,
  pendingLegacyPin,
}) => {
  const { t, isBn, toggleLang } = useTranslation();
  const hasPinConfigured = Boolean(
    (securitySettings.pinHash && securitySettings.pinSalt) || pendingLegacyPin
  );
  const hasDeviceBiometricConfigured = Boolean(
    securitySettings.biometricsEnabled && securitySettings.webAuthnCredentialId
  );
  const expectedPinLength = securitySettings.pinLength === 6 ? 6 : 4;

  // Lock screen state
  const [enteredPin, setEnteredPin] = useState('');
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState<number>(0);

  // Device biometric verification state
  const [isScanningBiometric, setIsScanningBiometric] = useState(false);
  const [biometricSuccess, setBiometricSuccess] = useState(false);

  // Device capabilities & settings modal state
  const [capabilities, setCapabilities] = useState<DeviceCapabilityInfo | null>(null);
  const [isEnrollingBiometric, setIsEnrollingBiometric] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // PIN management wizard state (inside unlocked settings modal)
  const [pinWizardMode, setPinWizardMode] = useState<'idle' | 'verify_current' | 'set_new'>('idle');
  const [desiredPinLength, setDesiredPinLength] = useState<4 | 6>(expectedPinLength);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isSavingPin, setIsSavingPin] = useState(false);

  useEffect(() => {
    setDesiredPinLength(expectedPinLength);
  }, [expectedPinLength]);

  useEffect(() => {
    if (isSettingsOpen || isLocked) {
      getDeviceLockCapabilities().then(setCapabilities).catch(() => {});
    }
  }, [isSettingsOpen, isLocked]);

  // Cooldown countdown tick
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownSecondsLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSecondsLeft(rem);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  // Native WebAuthn Platform Biometric / Screen Lock verification
  const triggerBiometricUnlock = useCallback(async () => {
    if (!hasDeviceBiometricConfigured || !securitySettings.webAuthnCredentialId || isScanningBiometric) {
      return;
    }

    setIsScanningBiometric(true);
    setHasError(false);
    setErrorMessage(null);
    playSecuritySound('scan');

    const result = await verifyDevicePlatformLock(securitySettings.webAuthnCredentialId);
    setIsScanningBiometric(false);

    if (result.verified) {
      setBiometricSuccess(true);
      setFailedAttempts(0);
      setCooldownUntil(0);
      playSecuritySound('success');
      window.setTimeout(() => {
        setBiometricSuccess(false);
        setEnteredPin('');
        onUnlock();
      }, 350);
    } else {
      playSecuritySound('error');
      setHasError(true);
      setErrorMessage(result.error || 'Device verification failed. Try again or enter your PIN.');
      window.setTimeout(() => setHasError(false), 700);
    }
  }, [
    hasDeviceBiometricConfigured,
    securitySettings.webAuthnCredentialId,
    isScanningBiometric,
    onUnlock,
  ]);

  // Handle PIN digit entry
  const handleInputDigit = useCallback(
    async (digit: string) => {
      if (!hasPinConfigured) return;
      if (cooldownUntil > Date.now()) return;
      if (enteredPin.length >= expectedPinLength) return;

      playSecuritySound('click');
      setHasError(false);
      setErrorMessage(null);

      const next = enteredPin + digit;
      setEnteredPin(next);

      if (next.length === expectedPinLength) {
        let isValid = false;
        if (securitySettings.pinHash && securitySettings.pinSalt) {
          isValid = await verifyPinAgainstHash(
            next,
            securitySettings.pinSalt,
            securitySettings.pinHash
          );
        } else if (pendingLegacyPin) {
          isValid = next === pendingLegacyPin;
        }

        if (isValid) {
          playSecuritySound('success');
          setFailedAttempts(0);
          setCooldownUntil(0);
          window.setTimeout(() => {
            setEnteredPin('');
            onUnlock();
          }, 180);
        } else {
          playSecuritySound('error');
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          setHasError(true);

          if (nextAttempts >= 5) {
            const lockUntil = Date.now() + 30000;
            setCooldownUntil(lockUntil);
            setErrorMessage('Too many incorrect PIN attempts. Wait 30 seconds or use device biometrics.');
          } else {
            setErrorMessage(
              `Incorrect PIN (${nextAttempts}/5). ${
                hasDeviceBiometricConfigured ? 'Try again or use device biometrics.' : 'Please try again.'
              }`
            );
          }

          window.setTimeout(() => {
            setEnteredPin('');
            setHasError(false);
          }, 750);
        }
      }
    },
    [
      hasPinConfigured,
      cooldownUntil,
      enteredPin,
      expectedPinLength,
      securitySettings.pinHash,
      securitySettings.pinSalt,
      pendingLegacyPin,
      failedAttempts,
      hasDeviceBiometricConfigured,
      onUnlock,
    ]
  );

  const handleDelete = useCallback(() => {
    if (enteredPin.length > 0) {
      playSecuritySound('click');
      setEnteredPin((prev) => prev.slice(0, -1));
      setHasError(false);
      setErrorMessage(null);
    }
  }, [enteredPin]);

  // Physical keyboard support while locked
  useEffect(() => {
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleInputDigit(e.key);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleDelete();
      } else if ((e.key === 'Enter' || e.key === ' ') && hasDeviceBiometricConfigured) {
        e.preventDefault();
        triggerBiometricUnlock();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, handleInputDigit, handleDelete, hasDeviceBiometricConfigured, triggerBiometricUnlock]);

  // Enroll or re-enroll native device biometric / screen lock
  const handleEnrollDeviceBiometric = async () => {
    setIsEnrollingBiometric(true);
    setSettingsFeedback(null);
    try {
      const enrolled = await registerDevicePlatformLock(capabilities?.deviceLabel);
      onUpdateSecuritySettings({
        ...securitySettings,
        isLockEnabled: true,
        biometricsEnabled: true,
        webAuthnCredentialId: enrolled.credentialId,
        webAuthnDeviceLabel: enrolled.deviceLabel,
        webAuthnRegisteredAt: enrolled.registeredAt,
      });
      setSettingsFeedback({
        type: 'success',
        text: `Device lock enrolled for ${enrolled.deviceLabel}. You can now unlock using this device's biometric sensor or screen lock.`,
      });
    } catch (err: any) {
      setSettingsFeedback({
        type: 'error',
        text: err?.message || 'Could not enroll device biometric / screen lock.',
      });
    } finally {
      setIsEnrollingBiometric(false);
    }
  };

  const handleRemoveDeviceBiometric = () => {
    const stillHasPin = hasPinConfigured;
    onUpdateSecuritySettings({
      ...securitySettings,
      biometricsEnabled: false,
      webAuthnCredentialId: undefined,
      webAuthnDeviceLabel: undefined,
      webAuthnRegisteredAt: undefined,
      isLockEnabled: stillHasPin ? securitySettings.isLockEnabled : false,
    });
    setSettingsFeedback({
      type: 'info',
      text: stillHasPin
        ? 'Device biometric credential removed. App Lock will use your App PIN.'
        : 'Device biometric credential removed and App Lock disabled (no PIN set).',
    });
  };

  const handleToggleAppLock = (enable: boolean) => {
    setSettingsFeedback(null);
    if (enable && !hasPinConfigured && !hasDeviceBiometricConfigured) {
      setSettingsFeedback({
        type: 'info',
        text: 'Enroll Device Biometric / Screen Lock or set a custom PIN below to activate App Lock.',
      });
      setPinWizardMode('set_new');
      return;
    }
    onUpdateSecuritySettings({
      ...securitySettings,
      isLockEnabled: enable,
    });
  };

  const handleVerifyCurrentPinForChange = async () => {
    setPinError(null);
    let isValid = false;
    if (securitySettings.pinHash && securitySettings.pinSalt) {
      isValid = await verifyPinAgainstHash(
        currentPinInput,
        securitySettings.pinSalt,
        securitySettings.pinHash
      );
    } else if (pendingLegacyPin) {
      isValid = currentPinInput === pendingLegacyPin;
    }

    if (!isValid) {
      setPinError('Current PIN is incorrect.');
      return;
    }
    setCurrentPinInput('');
    setPinWizardMode('set_new');
  };

  const handleSaveNewPin = async () => {
    setPinError(null);
    const regex = desiredPinLength === 6 ? /^\d{6}$/ : /^\d{4}$/;
    if (!regex.test(newPinInput)) {
      setPinError(`PIN must be exactly ${desiredPinLength} digits.`);
      return;
    }
    if (confirmPinInput !== newPinInput) {
      setPinError('Confirmation PIN does not match.');
      return;
    }

    setIsSavingPin(true);
    try {
      const salt = createPinSalt();
      const hash = await hashPinWithSalt(newPinInput, salt);
      onUpdateSecuritySettings({
        ...securitySettings,
        isLockEnabled: true,
        pinHash: hash,
        pinSalt: salt,
        pinLength: desiredPinLength,
      });
      setNewPinInput('');
      setConfirmPinInput('');
      setCurrentPinInput('');
      setPinWizardMode('idle');
      setSettingsFeedback({
        type: 'success',
        text: `${desiredPinLength}-digit App PIN saved and encrypted locally with salted SHA-256.`,
      });
    } catch {
      setPinError('Failed to hash PIN securely in this browser.');
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleRemovePin = () => {
    const stillHasBio = hasDeviceBiometricConfigured;
    onUpdateSecuritySettings({
      ...securitySettings,
      pinHash: undefined,
      pinSalt: undefined,
      isLockEnabled: stillHasBio ? securitySettings.isLockEnabled : false,
    });
    setPinWizardMode('idle');
    setSettingsFeedback({
      type: 'info',
      text: stillHasBio
        ? 'App PIN removed. App Lock now uses Device Biometric / Screen Lock.'
        : 'App PIN removed and App Lock disabled.',
    });
  };

  const keypad = [
    { num: '1', letters: '' },
    { num: '2', letters: 'ABC' },
    { num: '3', letters: 'DEF' },
    { num: '4', letters: 'GHI' },
    { num: '5', letters: 'JKL' },
    { num: '6', letters: 'MNO' },
    { num: '7', letters: 'PQRS' },
    { num: '8', letters: 'TUV' },
    { num: '9', letters: 'WXYZ' },
    { num: 'bio', letters: '' },
    { num: '0', letters: '+' },
    { num: 'del', letters: '' },
  ];

  // Lock Screen Overlay (only when locked)
  if (isLocked) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-slate-950/95 backdrop-blur-2xl select-none animate-in fade-in duration-300">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 translate-y-1/2 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl" />
        </div>

        {/* Top-right compact language switcher on lock screen */}
        <button
          type="button"
          onClick={toggleLang}
          className="absolute top-4 right-4 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
        >
          {isBn ? 'English (EN)' : 'বাংলা (বাং)'}
        </button>

        <div className="relative w-full max-w-sm flex flex-col items-center text-center space-y-5">
          {/* Header Badge */}
          <div className="flex flex-col items-center space-y-2">
            <div className="relative">
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 p-0.5 shadow-xl shadow-emerald-500/20 flex items-center justify-center">
                <div className="h-full w-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                  {biometricSuccess ? (
                    <ShieldCheck className="h-8 w-8 text-emerald-400 animate-in zoom-in" />
                  ) : isScanningBiometric ? (
                    <Scan className="h-8 w-8 text-cyan-400 animate-pulse" />
                  ) : (
                    <Lock className="h-7 w-7 text-emerald-400" />
                  )}
                </div>
              </div>

              {isScanningBiometric && (
                <span className="absolute -inset-2 rounded-2xl border-2 border-cyan-400/60 animate-ping pointer-events-none" />
              )}
            </div>

            <h2 className="text-xl font-extrabold text-white tracking-tight">
              {isBn ? 'অ্যাপ লক করা আছে' : 'Personal Accounts Locked'}
            </h2>
            <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
              {hasDeviceBiometricConfigured && hasPinConfigured
                ? isBn
                  ? `ডিভাইসের বায়োমেট্রিক/স্ক্রিন লক অথবা ${expectedPinLength}-সংখ্যার পিন দিয়ে আনলক করুন।`
                  : `Verify with ${securitySettings.webAuthnDeviceLabel || 'your device lock'} or enter your ${expectedPinLength}-digit App PIN.`
                : hasDeviceBiometricConfigured
                ? isBn
                  ? 'আনলক করতে এই ডিভাইসের বায়োমেট্রিক বা স্ক্রিন লক ব্যবহার করুন।'
                  : `Use ${securitySettings.webAuthnDeviceLabel || "this device's biometric or screen lock"} to unlock.`
                : isBn
                ? `আপনার হিসাব দেখতে ${expectedPinLength}-সংখ্যার পিন দিন।`
                : `Enter your ${expectedPinLength}-digit App PIN to unlock your ledger.`}
            </p>
          </div>

          {/* Primary Native Device Biometric / Screen Lock CTA */}
          {hasDeviceBiometricConfigured && (
            <button
              type="button"
              onClick={triggerBiometricUnlock}
              disabled={isScanningBiometric || biometricSuccess}
              className="w-full max-w-[290px] flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl bg-indigo-500/15 hover:bg-indigo-500/25 active:scale-[0.98] border border-indigo-500/40 text-indigo-200 text-xs font-bold transition-all cursor-pointer shadow-lg shadow-indigo-950/30 disabled:opacity-60"
            >
              <Fingerprint className="h-5 w-5 text-indigo-400 shrink-0" />
              <span className="truncate">
                {isScanningBiometric
                  ? isBn
                    ? 'ডিভাইস যাচাই করা হচ্ছে...'
                    : 'Waiting for Device Verification...'
                  : isBn
                  ? 'বায়োমেট্রিক / স্ক্রিন লক দিয়ে খুলুন'
                  : 'Unlock with Device Biometric / Screen Lock'}
              </span>
            </button>
          )}

          {/* PIN Entry UI (shown when PIN is configured) */}
          {hasPinConfigured && (
            <>
              <div className="flex flex-col items-center space-y-2.5">
                <div
                  className={`flex items-center gap-3.5 py-2.5 px-6 rounded-2xl bg-slate-900/80 border transition-all ${
                    hasError
                      ? 'border-rose-500/80 bg-rose-950/20'
                      : 'border-slate-800'
                  }`}
                >
                  {Array.from({ length: expectedPinLength }).map((_, index) => {
                    const isFilled = enteredPin.length > index;
                    return (
                      <div
                        key={index}
                        className={`h-3.5 w-3.5 rounded-full transition-all duration-200 ${
                          isFilled
                            ? 'bg-emerald-400 scale-110 shadow-md shadow-emerald-400/50'
                            : hasError
                            ? 'border-2 border-rose-500 bg-rose-500/20'
                            : 'border-2 border-slate-700 bg-slate-950'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* 12-Button Numeric Keypad */}
              <div className="w-full max-w-[280px] grid grid-cols-3 gap-2.5">
                {keypad.map((k) => {
                  if (k.num === 'bio') {
                    if (!hasDeviceBiometricConfigured) {
                      return <div key="bio-blank" />;
                    }
                    return (
                      <button
                        key="bio"
                        type="button"
                        onClick={triggerBiometricUnlock}
                        disabled={isScanningBiometric}
                        className="h-14 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 active:scale-95 border border-indigo-500/30 flex flex-col items-center justify-center text-indigo-300 transition-all cursor-pointer"
                        title="Unlock with Device Biometric / Screen Lock"
                      >
                        <Fingerprint className="h-5 w-5 text-indigo-400" />
                        <span className="text-[9px] font-bold text-indigo-300 uppercase mt-0.5">
                          Device
                        </span>
                      </button>
                    );
                  }

                  if (k.num === 'del') {
                    return (
                      <button
                        key="del"
                        type="button"
                        onClick={handleDelete}
                        disabled={enteredPin.length === 0 || cooldownSecondsLeft > 0}
                        className="h-14 rounded-2xl bg-slate-900/60 hover:bg-slate-800 active:scale-95 border border-slate-800/80 flex items-center justify-center text-slate-400 hover:text-white transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Delete digit"
                      >
                        <Delete className="h-5 w-5" />
                      </button>
                    );
                  }

                  return (
                    <button
                      key={k.num}
                      type="button"
                      onClick={() => handleInputDigit(k.num)}
                      disabled={cooldownSecondsLeft > 0}
                      className="h-14 rounded-2xl bg-slate-900/90 hover:bg-slate-800 active:scale-95 border border-slate-800 hover:border-slate-700 flex flex-col items-center justify-center text-white transition-all cursor-pointer disabled:opacity-40"
                    >
                      <span className="text-lg font-bold font-mono leading-none tabular-nums">
                        {k.num}
                      </span>
                      {k.letters && (
                        <span className="text-[9px] font-semibold text-slate-500 tracking-widest mt-0.5">
                          {k.letters}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Status & Error Alerts */}
          {cooldownSecondsLeft > 0 && (
            <div className="text-xs text-amber-300 font-semibold flex items-center gap-1.5 bg-amber-950/40 border border-amber-500/30 px-3 py-2 rounded-xl">
              <Timer className="h-3.5 w-3.5 shrink-0" />
              <span className="tabular-nums">PIN locked for {cooldownSecondsLeft}s</span>
            </div>
          )}

          {errorMessage && (
            <div className="text-xs text-rose-400 font-medium flex items-start gap-1.5 max-w-[290px] text-left bg-rose-950/30 border border-rose-500/30 px-3 py-2 rounded-xl">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {biometricSuccess && (
            <div className="text-xs text-emerald-400 font-bold flex items-center gap-1.5 animate-in zoom-in">
              <ShieldCheck className="h-4 w-4" />
              <span>Device identity verified</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Unlocked Security & Device Lock Settings Modal
  if (!isSettingsOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCloseSettings();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-lg max-h-[86dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-6 shadow-2xl space-y-5">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Shield className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{t('deviceBiometricPin')}</h3>
              <p className="text-[11px] text-slate-400">
                {t('lockSetupDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseSettings}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors"
            aria-label={t('close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Feedback Banner */}
        {settingsFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
              settingsFeedback.type === 'success'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : settingsFeedback.type === 'error'
                ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                : 'bg-sky-950/50 border-sky-500/40 text-sky-200'
            }`}
          >
            {settingsFeedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{settingsFeedback.text}</span>
          </div>
        )}

        {/* Detected Device Hardware Info */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Smartphone className="h-4 w-4 text-cyan-400" />
              {capabilities?.deviceLabel || 'Checking this device...'}
            </span>
            <span
              className={`text-[11px] font-semibold ${
                capabilities?.platformAuthenticatorAvailable
                  ? 'text-emerald-400'
                  : 'text-amber-300'
              }`}
            >
              {capabilities?.platformAuthenticatorAvailable
                ? 'Biometric / Screen Lock Ready'
                : 'App PIN Mode'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {capabilities?.isIframeContext
              ? 'Running inside an embedded frame: some browsers restrict hardware biometrics inside iframes, so setting a backup App PIN is recommended.'
              : capabilities?.platformAuthenticatorAvailable
              ? 'This device supports native Fingerprint, Face ID, Windows Hello, or OS Screen Lock authentication.'
              : 'No hardware platform authenticator detected in this browser. Use a custom App PIN below to protect your accounts.'}
          </p>
        </div>

        {/* Master App Lock Toggle */}
        <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
          <div>
            <span className="font-bold text-white block">Enable App Lock</span>
            <span className="text-slate-400 text-[11px]">
              Require device biometric, screen lock, or PIN when opening or after inactivity
            </span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={securitySettings.isLockEnabled}
              onChange={(e) => handleToggleAppLock(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
          </label>
        </div>

        {/* Native Device Biometric / Screen Lock Section */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-bold text-white flex items-center gap-1.5">
                <Fingerprint className="h-4 w-4 text-indigo-400" />
                Device Biometric / OS Screen Lock
              </span>
              <span className="text-slate-400 text-[11px] block mt-0.5">
                Uses this device&apos;s own Fingerprint, Face ID, Windows Hello, or Screen Lock PIN/Pattern.
              </span>
            </div>
            {hasDeviceBiometricConfigured && (
              <span className="text-[11px] font-semibold text-emerald-400 whitespace-nowrap shrink-0 flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> Enrolled
              </span>
            )}
          </div>

          {hasDeviceBiometricConfigured ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
              <div className="text-[11px] text-slate-300">
                Active on: <span className="font-semibold text-white">{securitySettings.webAuthnDeviceLabel || 'This Device'}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleEnrollDeviceBiometric}
                  disabled={isEnrollingBiometric}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isEnrollingBiometric ? 'Enrolling...' : 'Re-enroll Device'}
                </button>
                <button
                  type="button"
                  onClick={handleRemoveDeviceBiometric}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleEnrollDeviceBiometric}
              disabled={isEnrollingBiometric}
              className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Fingerprint className="h-4 w-4" />
              <span>
                {isEnrollingBiometric
                  ? 'Waiting for Device Prompt...'
                  : 'Enroll This Device Biometric / Screen Lock'}
              </span>
            </button>
          )}
        </div>

        {/* Custom App PIN Section */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-bold text-white flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-cyan-400" />
                Custom App PIN (Device Backup / Primary)
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5">
                {hasPinConfigured
                  ? `${expectedPinLength}-digit salted SHA-256 PIN is active on this device.`
                  : 'Optional 4 or 6 digit numeric PIN stored securely as a salted hash.'}
              </span>
            </div>

            {pinWizardMode === 'idle' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPinError(null);
                    setCurrentPinInput('');
                    setNewPinInput('');
                    setConfirmPinInput('');
                    setPinWizardMode(hasPinConfigured ? 'verify_current' : 'set_new');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-semibold whitespace-nowrap cursor-pointer"
                >
                  {hasPinConfigured ? 'Change PIN' : 'Set App PIN'}
                </button>
                {hasPinConfigured && (
                  <button
                    type="button"
                    onClick={handleRemovePin}
                    className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-rose-300 cursor-pointer"
                    title="Remove App PIN"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {pinWizardMode === 'verify_current' && (
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <label className="block text-[11px] text-slate-400">
                Enter your current {expectedPinLength}-digit PIN to change it
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={expectedPinLength}
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder={'•'.repeat(expectedPinLength)}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-center text-sm font-mono tracking-widest text-white focus:border-emerald-500 outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPinWizardMode('idle')}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleVerifyCurrentPinForChange}
                  disabled={currentPinInput.length !== expectedPinLength}
                  className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold"
                >
                  Verify Current PIN
                </button>
              </div>
            </div>
          )}

          {pinWizardMode === 'set_new' && (
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">PIN Length</span>
                <div className="flex items-center gap-1.5">
                  {([4, 6] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => {
                        setDesiredPinLength(len);
                        setNewPinInput('');
                        setConfirmPinInput('');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        desiredPinLength === len
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {len} Digits
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    New {desiredPinLength}-Digit PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={desiredPinLength}
                    value={newPinInput}
                    onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder={'•'.repeat(desiredPinLength)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-center text-sm font-mono tracking-widest text-emerald-400 focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Confirm PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={desiredPinLength}
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder={'•'.repeat(desiredPinLength)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-center text-sm font-mono tracking-widest text-emerald-400 focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPinWizardMode('idle')}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveNewPin}
                  disabled={
                    isSavingPin ||
                    newPinInput.length !== desiredPinLength ||
                    confirmPinInput.length !== desiredPinLength
                  }
                  className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold"
                >
                  {isSavingPin ? 'Securing PIN...' : 'Save Encrypted PIN'}
                </button>
              </div>
            </div>
          )}

          {pinError && (
            <div className="text-[11px] text-rose-400 font-medium flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{pinError}</span>
            </div>
          )}
        </div>

        {/* Auto-Lock Timeout */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs space-y-2">
          <span className="font-bold text-white block">Auto-Lock Inactivity Timeout</span>
          <div className="grid grid-cols-5 gap-1.5">
            {[
              { label: 'Hide', val: 0 },
              { label: '1 Min', val: 1 },
              { label: '5 Mins', val: 5 },
              { label: '15 Mins', val: 15 },
              { label: 'Manual', val: -1 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() =>
                  onUpdateSecuritySettings({
                    ...securitySettings,
                    autoLockMinutes: opt.val,
                  })
                }
                className={`py-1.5 px-2 rounded-lg font-semibold text-center transition-all cursor-pointer ${
                  securitySettings.autoLockMinutes === opt.val
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-800 text-xs">
          {securitySettings.isLockEnabled && (hasPinConfigured || hasDeviceBiometricConfigured) ? (
            <button
              type="button"
              onClick={() => {
                onCloseSettings();
                onLock();
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock App Now</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">
              Settings are specific to this device only.
            </span>
          )}

          <button
            type="button"
            onClick={onCloseSettings}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
