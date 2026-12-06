import React, { useEffect, useState } from 'react';
import {
  Mail,
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck
} from 'lucide-react';
import {
  AuthUser,
  signInWithEmailOrUsername,
  signUpWithEmailAndUsername,
  verifySignUpOtp,
  resendSignUpOtp
} from '../services/auth';
const CURRENT_APP_VERSION = '1.6.0';

interface AuthGateProps {
  user: AuthUser | null;
  loading: boolean;
  onUserChange: (user: AuthUser | null) => void;
  children: React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  user,
  loading,
  onUserChange,
  children
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'verify-otp'>('login');

  // Login fields
  const [identifier, setIdentifier] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showLoginPassword, setShowLoginPassword] = useState<boolean>(false);

  // Register fields
  const [username, setUsername] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showRegPassword, setShowRegPassword] = useState<boolean>(false);

  // OTP verification fields
  const [pendingEmail, setPendingEmail] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [resending, setResending] = useState<boolean>(false);

  // Status
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  if (loading) {
    return (
      <div className="auth-gate-container">
        <div className="auth-gate-card">
          <div className="gate-brand-row">
            <h1 className="gate-brand">SINES</h1>
            <span className="gate-version">v{CURRENT_APP_VERSION}</span>
          </div>
          <div className="auth-loading-state">
            <Loader2 size={24} className="spin-icon" style={{ color: '#FFFFFF' }} />
            <span>Đang kiểm tra phiên đăng nhập...</span>
          </div>
        </div>
      </div>
    );
  }

  if (user) {
    return <>{children}</>;
  }

  const switchMode = (nextMode: 'login' | 'register' | 'verify-otp') => {
    setMode(nextMode);
    setError(null);
    setSuccessMsg(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const loggedUser = await signInWithEmailOrUsername(identifier, loginPassword);
      onUserChange(loggedUser);
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setError(msg || 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (regPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUpWithEmailAndUsername({
        username,
        email,
        password: regPassword,
      });

      if (result.user) {
        onUserChange(result.user);
      } else if (result.needsEmailConfirmation) {
        const normalizedEmail = email.trim().toLowerCase();
        setPendingEmail(normalizedEmail);
        setOtpCode('');
        setResendCooldown(60);
        setMode('verify-otp');
        setSuccessMsg('Mã OTP 6 chữ số đã được gửi tới email của bạn.');
      }
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setError(msg || 'Đăng ký thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const verifiedUser = await verifySignUpOtp(pendingEmail, otpCode);
      onUserChange(verifiedUser);
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setError(msg || 'Xác thực OTP thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (!pendingEmail || resendCooldown > 0 || resending) return;
    setError(null);
    setSuccessMsg(null);
    setResending(true);

    try {
      await resendSignUpOtp(pendingEmail);
      setResendCooldown(60);
      setSuccessMsg('Đã gửi lại mã OTP mới tới email của bạn.');
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setError(msg || 'Không thể gửi lại mã OTP.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="auth-gate-container">
      <div className="auth-gate-card">
        <div className="gate-brand-row">
          <h1 className="gate-brand">SINES</h1>
          <span className="gate-version">v{CURRENT_APP_VERSION}</span>
        </div>

        <div className="gate-header-block">
          <h2 className="gate-title">
            {mode === 'login'
              ? 'Đăng nhập'
              : mode === 'register'
                ? 'Tạo tài khoản'
                : 'Xác thực mã OTP'}
          </h2>
          <p className="gate-desc">
            {mode === 'login' ? (
              'Đăng nhập bằng Email hoặc Username để truy cập thư viện game và đồng bộ dữ liệu.'
            ) : mode === 'register' ? (
              'Đăng ký tài khoản SINES bằng Email và Username để bắt đầu sử dụng.'
            ) : (
              <>
                Nhập mã 6 chữ số đã gửi tới{' '}
                <strong style={{ color: '#FAFAFA' }}>{pendingEmail}</strong>.
              </>
            )}
          </p>
        </div>

        {mode !== 'verify-otp' && (
          <div className="auth-mode-tabs">
            <button
              type="button"
              className={`auth-mode-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
              disabled={submitting}
            >
              <LogIn size={14} />
              <span>Đăng nhập</span>
            </button>
            <button
              type="button"
              className={`auth-mode-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
              disabled={submitting}
            >
              <UserPlus size={14} />
              <span>Tạo tài khoản</span>
            </button>
          </div>
        )}

        {error && (
          <div className="gate-error-banner">
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="gate-success-banner">
            <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="auth-form">
            <div className="auth-field">
              <label className="auth-label">Email hoặc Username</label>
              <div className="auth-input-wrap">
                <User size={15} className="auth-input-icon" />
                <input
                  type="text"
                  className="auth-input"
                  placeholder="ten@email.com hoặc username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="auth-field">
              <label className="auth-label">Mật khẩu</label>
              <div className="auth-input-wrap">
                <Lock size={15} className="auth-input-icon" />
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  className="auth-input has-trailing"
                  placeholder="Nhập mật khẩu..."
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  autoComplete="current-password"
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowLoginPassword(!showLoginPassword)}
                  tabIndex={-1}
                >
                  {showLoginPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin-icon" />
                  <span>Đang đăng nhập...</span>
                </>
              ) : (
                <>
                  <LogIn size={16} />
                  <span>Đăng nhập</span>
                </>
              )}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="auth-form">
            <div className="auth-field">
              <label className="auth-label">Username</label>
              <div className="auth-input-wrap">
                <User size={15} className="auth-input-icon" />
                <input
                  type="text"
                  className="auth-input"
                  placeholder="3-32 ký tự (chữ, số, _, ., -)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="auth-field">
              <label className="auth-label">Email</label>
              <div className="auth-input-wrap">
                <Mail size={15} className="auth-input-icon" />
                <input
                  type="email"
                  className="auth-input"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  disabled={submitting}
                  required
                />
              </div>
            </div>

            <div className="auth-field">
              <label className="auth-label">Mật khẩu</label>
              <div className="auth-input-wrap">
                <Lock size={15} className="auth-input-icon" />
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  className="auth-input has-trailing"
                  placeholder="Tối thiểu 6 ký tự"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowRegPassword(!showRegPassword)}
                  tabIndex={-1}
                >
                  {showRegPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="auth-field">
              <label className="auth-label">Xác nhận mật khẩu</label>
              <div className="auth-input-wrap">
                <Lock size={15} className="auth-input-icon" />
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  className="auth-input"
                  placeholder="Nhập lại mật khẩu"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={submitting}
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn-auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin-icon" />
                  <span>Đang tạo tài khoản...</span>
                </>
              ) : (
                <>
                  <UserPlus size={16} />
                  <span>Tạo tài khoản</span>
                </>
              )}
            </button>
          </form>
        )}

        {mode === 'verify-otp' && (
          <form onSubmit={handleVerifyOtpSubmit} className="auth-form">
            <div className="auth-field">
              <label className="auth-label">Mã xác thực OTP (6 chữ số)</label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="auth-otp-input"
                placeholder="000000"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={submitting}
                autoFocus
                required
              />
            </div>

            <button
              type="submit"
              className="btn-auth-submit"
              disabled={submitting || otpCode.length !== 6}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin-icon" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>Xác nhận</span>
                </>
              )}
            </button>

            <div className="auth-otp-footer">
              <button
                type="button"
                className="auth-otp-link"
                onClick={() => switchMode('register')}
                disabled={submitting}
              >
                <ArrowLeft size={13} />
                <span>Quay lại</span>
              </button>

              <button
                type="button"
                className="auth-otp-link"
                onClick={handleResendOtp}
                disabled={submitting || resending || resendCooldown > 0}
              >
                {resending
                  ? 'Đang gửi lại...'
                  : resendCooldown > 0
                    ? `Gửi lại mã (${resendCooldown}s)`
                    : 'Gửi lại mã'}
              </button>
            </div>
          </form>
        )}

        {mode !== 'verify-otp' && (
          <p className="auth-switch-hint">
            {mode === 'login' ? (
              <>
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => switchMode('register')}
                  disabled={submitting}
                >
                  Đăng ký ngay
                </button>
              </>
            ) : (
              <>
                Đã có tài khoản?{' '}
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => switchMode('login')}
                  disabled={submitting}
                >
                  Đăng nhập
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
};
