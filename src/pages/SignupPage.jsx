import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function SignupPage() {
  const navigate = useNavigate();
  const { signUp } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmationEmail, setConfirmationEmail] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setError('Full name is required.');
      return;
    }
    if (!cleanEmail) {
      setError('Email address is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const result = await signUp({
        email: cleanEmail,
        password,
        fullName: cleanName,
      });

      if (result.needsEmailConfirmation) {
        setConfirmationEmail(cleanEmail);
      } else {
        navigate('/onboarding/workspace', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Could not create your account.');
    } finally {
      setLoading(false);
    }
  };

  if (confirmationEmail) {
    return (
      <div className="min-h-screen bg-[#002848] flex items-center justify-center px-4 py-10">
        <div className="bg-white rounded-[24px] shadow-2xl max-w-[440px] w-full p-8 text-center">
          <div className="w-12 h-12 rounded-[14px] bg-[#DCFCE7] border border-[#BBF7D0] flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={24} className="text-[#16A34A]" />
          </div>
          <h1 className="text-[20px] font-bold text-[#002848] mb-2">
            Confirm Your Email
          </h1>
          <p className="text-[14px] text-[#64748B] leading-relaxed mb-6">
            We sent a verification link to{' '}
            <span className="font-semibold text-[#002848]">{confirmationEmail}</span>.
            Verify your email and then sign in to create your business workspace.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center w-full h-[46px] rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold transition-colors"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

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

      <div className="relative w-full max-w-[460px] space-y-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#CBD5E1] hover:text-white transition-colors"
        >
          <ArrowLeft size={15} />
          Back to Talley Shelf
        </Link>
        <div className="bg-white rounded-[24px] shadow-2xl overflow-hidden border border-[#E5E7EB]/20">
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
                Create your Talley Shelf account
              </h1>
              <p className="text-[13px] text-[#CBD5E1] mt-1">
                Set up your profile and launch your first business workspace
              </p>
            </div>
          </div>

          <div className="p-7 sm:p-8">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
                  htmlFor="signup-name"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    required
                    disabled={loading}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="w-full h-[46px] pl-10 pr-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-email"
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
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={loading}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full h-[46px] pl-10 pr-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-password"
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
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    disabled={loading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full h-[46px] pl-10 pr-11 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:opacity-60"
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

              <div>
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="signup-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    disabled={loading}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full h-[46px] pl-10 pr-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#009898] disabled:opacity-60"
                  />
                </div>
              </div>

              <button
                id="signup-submit-btn"
                type="submit"
                disabled={loading}
                className="w-full h-[48px] mt-2 rounded-[12px] bg-[#009898] hover:bg-[#008080] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Creating account…
                  </>
                ) : (
                  'Create Account'
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-[#E5E7EB] text-center">
              <p className="text-[13px] text-[#64748B]">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-[#002848] hover:text-[#009898]"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
