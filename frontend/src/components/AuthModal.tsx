import { useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole, Mail } from 'lucide-react';
import { signIn, signUp, supabase, verifySignupCode } from '../auth';
import Modal from './Modal';
import HelpPreferences from './HelpPreferences';

type AuthMode = 'login' | 'signup' | 'verify' | 'reset';
export default function AuthModal({ onClose, onSuccess, initialMode = 'login', onRegistered }: {
  onClose: () => void; onSuccess: () => Promise<void>; initialMode?: 'login' | 'signup'; onRegistered?: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [preferences, setPreferences] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [resendAfter, setResendAfter] = useState(0);
  const titles = { login: 'Welcome back.', signup: 'Become a Seva volunteer.', verify: 'Verify your email.', reset: 'Reset your password.' };

  function changeMode(next: AuthMode) {
    setMode(next); setError(''); setMessage(''); setCode('');
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const address = email.trim().toLowerCase();
    try {
      if (mode === 'login') {
        await signIn(address, password); await onSuccess(); onClose();
      } else if (mode === 'signup') {
        if (!preferences.length) throw new Error('Choose at least one way you would like to help.');
        await signUp(address, password, name.trim(), preferences);
        setEmail(address); setPassword(''); setMode('verify'); setResendAfter(Date.now() + 60000);
      } else if (mode === 'verify') {
        await verifySignupCode(address, code.trim());
        await onSuccess(); onRegistered?.(); onClose();
      } else {
        if (!supabase) throw new Error('Supabase is not configured.');
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: location.origin + '/verify-email?recovery=1' });
        if (error) throw error;
        setMessage('If an account exists, a reset link is on its way.');
      }
    } catch (error) { setError(error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function resend() {
    setError(''); setMessage('');
    if (Date.now() < resendAfter) { setError('Wait a minute before requesting another code.'); return; }
    setBusy(true);
    try {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.auth.resend({ type: 'signup', email });
      if (error) throw error;
      setResendAfter(Date.now() + 60000); setMessage('A new code is on its way. Use the most recent email.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not resend the code.'); }
    finally { setBusy(false); }
  }
  return <Modal title={titles[mode]} onClose={onClose}>
    <p className="modal-intro">{mode === 'signup' ? 'Choose how you would like to support your community. We will email you a verification code before you join.' : mode === 'verify' ? 'Enter the one-time code sent to ' + email + '. Check your spam folder too.' : mode === 'login' ? 'Sign in to your Seva workspace.' : 'We will send a secure reset link to your email.'}</p>
    <form className="form-stack" onSubmit={submit}>
      {mode === 'signup' && <label className="field">Full name<input autoComplete="name" value={name} maxLength={100} onChange={event => setName(event.target.value)} required /></label>}
      {mode !== 'verify' && <label className="field"><span><Mail size={14} />Email address</span><input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>}
      {(mode === 'login' || mode === 'signup') && <label className="field"><span><LockKeyhole size={14} />Password</span><input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 10 : 1} required value={password} onChange={event => setPassword(event.target.value)} />{mode === 'signup' && <span className="hint">Use at least 10 characters.</span>}</label>}
      {mode === 'signup' && <HelpPreferences value={preferences} onChange={setPreferences} />}
      {mode === 'verify' && <label className="field">Email verification code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}" minLength={6} maxLength={10} required value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ''))} autoFocus /></label>}
      {error && <p className="error-message" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <button className="button primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Send verification code' : mode === 'verify' ? 'Verify & continue' : mode === 'login' ? 'Sign in to workspace' : 'Send reset link'}<ArrowRight size={16} /></button>
      <div className="auth-actions">
        {mode === 'verify' ? <><button type="button" className="text-button" disabled={busy} onClick={() => void resend()}>Resend code</button><button type="button" className="text-button" disabled={busy} onClick={() => changeMode('login')}>Back to sign in</button></> : <><button type="button" className="text-button" disabled={busy} onClick={() => changeMode(mode === 'signup' ? 'login' : 'signup')}>{mode === 'signup' ? 'Already registered? Sign in' : 'Register as a volunteer'}</button><button type="button" className="text-button muted" disabled={busy} onClick={() => changeMode(mode === 'reset' ? 'login' : 'reset')}>{mode === 'reset' ? 'Back to sign in' : 'Forgot password?'}</button></>}
      </div>
      {mode === 'login' && <button type="button" className="text-button" disabled={busy} onClick={() => { if (!email.trim()) { setError('Enter your email address first.'); return; } setEmail(email.trim().toLowerCase()); changeMode('verify'); }}>Have a signup code? Verify email</button>}
    </form>
  </Modal>;
}
