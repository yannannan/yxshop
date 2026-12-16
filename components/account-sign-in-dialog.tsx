'use client';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useI18n } from './language-provider';
import { notifyAccountChanged } from '../lib/account-client';

export function AccountSignInDialog({ onClose, onSuccess, context = 'workspace' }: { onClose: () => void; onSuccess: () => void; context?:'workspace' | 'account' | 'site' }) {
  const { locale, t } = useI18n(), id = useId();
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const dialog = useRef<HTMLDialogElement>(null), phoneInput = useRef<HTMLInputElement>(null), request = useRef<AbortController | null>(null);
  const [phone, setPhone] = useState(''), [email, setEmail] = useState(''), [code, setCode] = useState('');
  const [registered, setRegistered] = useState<boolean | null>(null), [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  useEffect(() => {
    const element = dialog.current;
    element?.showModal(); phoneInput.current?.focus();
    return () => { request.current?.abort(); element?.close(); };
  }, []);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function authenticate(kind: 'send-code' | 'verify') {
    if (request.current || kind === 'send-code' && cooldown) return;
    if (!/^1\d{10}$/.test(phone)) { setError(tx('请输入正确的手机号', 'Enter a valid mobile number.')); return; }
    if (kind === 'verify' && !/^\d{6}$/.test(code)) { setError(tx('请输入6位验证码', 'Enter the six-digit code.')); return; }
    if (kind === 'verify' && registered === null) return;
    if (kind === 'verify' && registered === false && (email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) { setError(tx('首次注册请填写正确的邮箱', 'Enter a valid email address to register.')); return; }
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/auth/${kind}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify(kind === 'send-code' ? { phone } : { phone, code, ...(registered === false ? { email:email.trim() } : {}) }), signal: controller.signal,
      });
      const data = await response.json() as { message?: string; registered?: boolean; demoCode?: string; ok?: boolean; registrationRequired?:boolean };
      if (controller.signal.aborted) return;
      if (data.registrationRequired === true) setRegistered(false);
      if (!response.ok || data.ok !== true) throw new Error(data.message || tx('登录请求失败，请重试', 'Sign-in failed. Please try again.'));
      if (controller.signal.aborted) return;
      if (kind === 'send-code') {
        if (typeof data.registered !== 'boolean') throw new Error(tx('手机号状态读取失败，请重新获取验证码', 'Unable to check this phone. Request a new code.'));
        setRegistered(data.registered === true); setCode(data.demoCode || ''); setCooldown(60);
        if (data.registered) setEmail('');
        setNotice(data.message ? t(data.message) : tx('验证码已发送', 'Verification code sent.'));
      } else {
        notifyAccountChanged(); onSuccess();
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(t(failure instanceof Error ? failure.message : tx('网络异常，请重试', 'Connection failed. Please try again.')));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function submit(event: FormEvent) { event.preventDefault(); void authenticate('verify'); }
  return <dialog ref={dialog} className="auth-modal refined-modal al-sign-in-dialog account-sign-in-dialog" aria-labelledby={`${id}-title`} onCancel={onClose} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
  }}>
    <button type="button" className="modal-close" aria-label={tx('关闭登录', 'Close sign-in')} onClick={onClose}>×</button>
    <h2 id={`${id}-title`}>{tx('手机号登录 / 注册', 'Sign in / Register')}</h2>
    <p className="modal-sub">{context === 'workspace' ? tx('登录后进入AI智能获客工作台', 'Sign in to enter your AI prospecting workspace.') : tx('获取验证码后自动识别登录或注册', 'Request a code to sign in or register.')}</p>
    <form onSubmit={submit}>
      <label htmlFor={`${id}-phone`}>{tx('登录手机号', 'Mobile number')}<div className="phone-field"><span>+86</span><input ref={phoneInput} id={`${id}-phone`} name="phone" value={phone} required inputMode="numeric" autoComplete="tel-national" maxLength={11} disabled={busy} onChange={event => {
        request.current?.abort(); request.current = null; setBusy(false); setCooldown(0);
        setPhone(event.target.value.replace(/\D/g, '')); setRegistered(null); setCode(''); setEmail(''); setError(''); setNotice('');
      }} placeholder={tx('请输入手机号', 'Enter your mobile number')} /></div></label>
      <label htmlFor={`${id}-code`}>{tx('短信验证码', 'Verification code')}<div className="code-field"><input id={`${id}-code`} name="code" value={code} required inputMode="numeric" autoComplete="one-time-code" maxLength={6} disabled={busy} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} placeholder={tx('6位验证码', 'Six-digit code')} /><button type="button" disabled={busy || cooldown > 0 || !/^1\d{10}$/.test(phone)} onClick={() => void authenticate('send-code')}>{cooldown ? tx(`${cooldown}s 后重试`, `Retry in ${cooldown}s`) : tx('获取验证码', 'Send code')}</button></div></label>
      {registered === false && <label htmlFor={`${id}-email`}>{tx('邮箱（仅首次注册填写）', 'Email (first registration only)')}<input id={`${id}-email`} name="email" type="email" autoComplete="email" value={email} maxLength={254} required disabled={busy} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" /><small>{tx('首次注册请填写邮箱，之后登录无需重复填写。', 'Required once when registering. Future sign-ins only need the code.')}</small></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="new-user-tip" role="status">{notice}</p>}
      <button type="submit" className="primary-wide" disabled={busy || registered === null}>{busy ? tx('正在验证…', 'Please wait…') : context === 'site' ? registered === false ? tx('注册并继续', 'Register and continue') : tx('验证并登录', 'Verify and sign in') : context === 'account' ? registered === false ? tx('注册并进入个人中心', 'Register and open my account') : tx('登录个人中心', 'Sign in to my account') : tx('登录并进入工作台', 'Sign in and enter workspace')}<span aria-hidden="true">→</span></button>
    </form>
  </dialog>;
}
