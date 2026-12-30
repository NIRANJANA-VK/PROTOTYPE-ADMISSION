import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { ALL_PORTALS, PortalCredential, PortalId } from '../types/admission';
import { verifyPortalLogin } from '../utils/crypto';
import { getDemoSetupPresetEntries } from '../data/seedData';

interface PortalUnlockGateProps {
  portalId: PortalId;
  credential: PortalCredential;
  collegeName: string;
  usedDemoPreset: boolean;
  onUnlockSuccess: (portalId: PortalId) => void;
  onUnlockAllForDemo: () => void;
}

export const PortalUnlockGate: React.FC<PortalUnlockGateProps> = ({
  portalId,
  credential,
  collegeName,
  usedDemoPreset,
  onUnlockSuccess,
  onUnlockAllForDemo,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    setUsername('');
    setPassword('');
    setError('');
  }, [portalId]);

  const portalMeta = ALL_PORTALS.find((p) => p.id === portalId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsVerifying(true);
    try {
      const ok = await verifyPortalLogin(credential, username, password);
      if (!ok) {
        setError('Invalid username or password for this portal.');
        return;
      }
      onUnlockSuccess(portalId);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDemoFill = async () => {
    const preset = getDemoSetupPresetEntries()[portalId];
    setUsername(preset.username);
    setPassword(preset.password);
    setError('');
    const ok = await verifyPortalLogin(credential, preset.username, preset.password);
    if (ok) {
      onUnlockSuccess(portalId);
    } else {
      setError('Password has been rotated from the demo preset. Please enter your updated password.');
    }
  };

  return (
    <div className="mx-auto my-6 max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-4 flex items-center gap-3 border-b border-slate-200 pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-blue-50 text-[#1E3A8A]">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            {portalId} Admin Portal Login Required
          </h2>
          <p className="text-xs text-slate-500">
            {portalMeta?.roleDescription} · {collegeName}
          </p>
        </div>
      </div>

      <div className="mb-4 rounded-md border border-blue-200 bg-blue-50/50 px-3.5 py-2.5 text-xs text-slate-700">
        Credentials are verified against salted <strong className="font-mono text-[#1E3A8A]">PBKDF2-SHA256</strong>{' '}
        hashes. Username hint: <strong className="font-mono text-slate-900">{credential.usernameMask}</strong>.
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="portal-unlock-username"
            className="mb-1 block text-xs font-semibold text-slate-700"
          >
            {portalId} Admin Username *
          </label>
          <input
            id="portal-unlock-username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={`Enter ${portalId} username (${credential.usernameMask})`}
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
          />
        </div>

        <div>
          <label
            htmlFor="portal-unlock-password"
            className="mb-1 block text-xs font-semibold text-slate-700"
          >
            {portalId} Admin Password *
          </label>
          <input
            id="portal-unlock-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter portal password"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
          />
        </div>

        <button
          type="submit"
          disabled={isVerifying}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
        >
          <Unlock className="h-4 w-4" />
          {isVerifying ? 'Verifying Hash...' : `Login to ${portalId} Admin Portal`}
        </button>
      </form>

      {usedDemoPreset && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs text-slate-500">
            <KeyRound className="h-3.5 w-3.5 text-slate-400" />
            <span>Demo Preset Mode Active — Preview shortcuts:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDemoFill}
              className="flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Demo Login ({portalId})
            </button>
            <button
              type="button"
              onClick={onUnlockAllForDemo}
              className="flex items-center justify-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-medium text-[#1E3A8A] hover:bg-blue-100/70"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Unlock All 9 Portals
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
