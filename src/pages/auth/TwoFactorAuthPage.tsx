import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '../../app/layouts/AuthLayout';
import Button from '../../components/ui/Button';
import { twoFactor } from '../../lib/auth-client';
import { useAuth } from '../../context/AuthContext';

const methods = ['totp', 'otp', 'backup'] as const;
type Method = typeof methods[number];

const methodLabels: Record<Method, string> = {
  totp: 'Authenticator app',
  otp: 'Email code',
  backup: 'Backup code',
};

export const TwoFactorAuthPage = () => {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { refetchUser } = useAuth();
  const available = methods.filter((method) => state?.twoFactorMethods?.includes(method));
  const [method, setMethod] = useState<Method>(available[0] ?? 'totp');
  const [code, setCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const codeInput = useRef<HTMLInputElement>(null);
  const autoSent = useRef(false);

  useEffect(() => {
    codeInput.current?.focus();
  }, [method]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const sendEmailCode = async () => {
    setSending(true);
    setError('');
    try {
      const result = await twoFactor.sendOtp({});
      if (result.error) throw new Error(result.error.message || 'Couldn’t send a code.');
      setSent(true);
      setCooldown(60);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Couldn’t send a code. Try again.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!available.includes('otp') || method !== 'otp' || autoSent.current) return;
    autoSent.current = true;
    void sendEmailCode();
  }, [available, method]);

  if (!available.length) return <Navigate to="/login" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setVerifying(true);
    setError('');
    try {
      const payload = { code: code.trim(), trustDevice };
      const result = await (method === 'backup' ? twoFactor.verifyBackupCode(payload)
        : method === 'otp' ? twoFactor.verifyOtp(payload)
          : twoFactor.verifyTotp(payload));
      if (result.error) throw new Error(result.error.message || 'Check your code and try again.');
      await refetchUser?.();
      const destination = typeof state?.destination === 'string' &&
        /^\/post\/[A-Za-z0-9_-]+(?:[?#]|$)/.test(state.destination)
        ? state.destination : '/';
      navigate(destination, { replace: true });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Verification failed. Try again.');
      setVerifying(false);
    }
  };

  const prompt = method === 'backup' ? 'Enter one of your unused backup codes.'
    : method === 'totp' ? 'Enter the 6-digit code from your authenticator app.'
      : 'Enter the 6-digit code from your email.';

  return (
    <AuthLayout maxWidth="max-w-[440px]" py="py-8 sm:py-14">
      <div className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-[#242526] sm:p-8">
        <div className="space-y-2">
          <ShieldCheck size={28} className="text-[#e02f21]" />
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Two-factor authentication</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">{prompt}</p>
        </div>
        {available.length > 1 && (
          <div aria-label="Verification method" className="flex flex-wrap gap-2">
            {available.map((item) => (
              <Button key={item} type="button" size="sm"
                variant={method === item ? 'primary' : 'secondary'} aria-pressed={method === item}
                disabled={verifying}
                onClick={() => { setMethod(item); setCode(''); setError(''); }}>
                {methodLabels[item]}
              </Button>
            ))}
          </div>
        )}
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">
            {methodLabels[method]}
            <input ref={codeInput} value={code} type="text"
              inputMode={method === 'backup' ? 'text' : 'numeric'}
              autoComplete="one-time-code" autoCapitalize="none" spellCheck={false}
              maxLength={method === 'backup' ? 32 : 6}
              onChange={(event) => setCode(method === 'backup' ? event.target.value : event.target.value.replace(/\D/g, ''))}
              className="mt-1 block w-full rounded-xl border border-gray-300 bg-transparent p-3 font-mono dark:border-gray-600" />
          </label>
          {method === 'otp' && (
            <Button size="sm" variant="secondary" type="button" disabled={sending || cooldown > 0}
              onClick={() => void sendEmailCode()}>
              {sending ? 'Sending code…' : cooldown ? `Resend in ${cooldown}s` : sent ? 'Resend code' : 'Send code'}
            </Button>
          )}
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={trustDevice} onChange={(event) => setTrustDevice(event.target.checked)} />
            Trust this device for 30 days
          </label>
          <Button type="submit" variant="primary" className="w-full" loading={verifying}
            disabled={verifying || (method === 'backup' ? !code.trim() : code.length !== 6)}>
            Verify and continue
          </Button>
        </form>
        <Link to="/login" className="inline-flex items-center gap-2 text-sm font-medium">
          <ArrowLeft size={16} /> Back to login
        </Link>
      </div>
    </AuthLayout>
  );
};

export default TwoFactorAuthPage;
