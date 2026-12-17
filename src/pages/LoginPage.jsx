import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const redirectTo = location.state?.from?.pathname || '/app';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      await signIn({ email: cleanEmail, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#002848] flex items-center justify-center px-4 py-10 relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 24px 24px, #ffffff 2px, transparent 0)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative w-full max-w-[440px] space-y-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#CBD5E1] hover:text-white transition-colors"
        >
          <ArrowLeft size={15} />
          Back to Talley Shelf
        </Link>
        <div className="bg-white rounded-[24px] shadow-2xl overflow-hidden border border-[#E5E7EB]/20">
          {/* Header */}
          <div className="bg-[#002848] px-8 py-7 border-b border-[#0A385E] flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-[14px] bg-white border border-white/20 flex items-center justify-center shadow-md overflow-hidden">
              <img
                src="/logo.svg"
                alt="Talley Shelf logo"
                className="w-full h-full object-contain scale-125"
              />
            </div>
            <div>
              <h1 className="text-[22px] font-bold text-white leading-tight">
                Sign in to Talley Shelf
              </h1>
              <p className="text-[13px] text-[#CBD5E1] mt-1">
                Multi-business inventory &amp; invoicing workspace
              </p>
            </div>
          </div>

          {/* Form */}
          <div className="p-7 sm:p-8">
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#DC2626]"
                >
                  <AlertCircle size={17} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={loading}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-[48px] pl-10 pr-11 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#002848]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <button
                id="login-submit-btn"
                type="submit"
                disabled={loading}
                className="w-full h-[48px] rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Signing in…
                  </>
                ) : (
                  'Sign In'
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-[#E5E7EB] text-center">
              <p className="text-[13px] text-[#64748B]">
                New to Talley Shelf?{' '}
                <Link
                  to="/signup"
                  className="font-semibold text-[#009898] hover:text-[#008080]"
                >
                  Create an account
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
