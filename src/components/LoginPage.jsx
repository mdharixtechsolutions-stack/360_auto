import React, { useEffect, useState } from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  Building2,
  Car,
  Bike,
  Truck,
  Zap,
  ShieldCheck,
  CalendarClock,
  Percent,
  Globe,
  Headphones,
  Phone,
  Mail,
  Clock,
  X,
  KeyRound,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';
import { apiRequest } from '../services/api.js';

const SHOWROOM_BG = '/src/assets/images/showroom_login_bg_1797757152041.jpg';

const LOGIN_COPY = {
  en: {
    brandSubtitle: 'Technology Partner',
    tagline: 'Drive Your Dreams... With Easy Finance!',
    categories: {
      car: 'Car Loan',
      twoWheeler: 'Two Wheeler Loan',
      commercial: 'Commercial Vehicle Loan',
    },
    features: {
      approval: 'Quick Approval',
      secure: 'Secure & Reliable',
      emi: 'Flexible EMI Options',
      rates: 'Attractive Interest Rates',
    },
    loginHeading: 'Login to Your Account',
    loginSub: 'Access your branch workspace securely',
    usernameLabel: 'Username',
    usernamePlaceholder: 'Enter username or email',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    branchLabel: 'Select Branch',
    branchPlaceholder: 'Choose an active branch',
    branchRequired: 'Please select a branch to continue.',
    branchLoading: 'Loading active branches...',
    branchNone: 'No active branches configured',
    signInBtn: 'Secure Sign In',
    signingInBtn: 'Signing In…',
    adminCredentials: 'Admin login: admin123 / 123456',
    firstRunLink: 'First-Run Admin Setup',
    backToLogin: 'Back to Sign In',
    setupHeading: 'Claim Admin Password',
    setupBtn: 'Set Password & Enter',
    copyright: '© 2025 Harix Tech Solutions. All Rights Reserved.',
    trustedPartner: 'Your Trusted Auto Finance Partner',
    contactLabel: 'Contact: +91 93420 09689',
    supportBtn: 'Support',
    supportTitle: 'Harix Tech Solutions Support',
    supportSub: 'Technical assistance for 360Auto Finance branches & field staff',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
  },
  ta: {
    brandSubtitle: 'தொழில்நுட்ப கூட்டாளர்',
    tagline: 'உங்கள் கனவுகளை ஓட்டுங்கள்... எளிய நிதியுதவியுடன்!',
    categories: {
      car: 'கார் கடன்',
      twoWheeler: 'இருசக்கர வாகன கடன்',
      commercial: 'வணிக வாகன கடன்',
    },
    features: {
      approval: 'விரைவான ஒப்புதல்',
      secure: 'பாதுகாப்பானது & நம்பகமானது',
      emi: 'நெகிழ்வான EMI விருப்பங்கள்',
      rates: 'கவர்ச்சிகரமான வட்டி விகிதம்',
    },
    loginHeading: 'உங்கள் கணக்கில் உள்நுழையவும்',
    loginSub: 'உங்கள் கிளை பணியிடத்தை பாதுகாப்பாக அணுகவும்',
    usernameLabel: 'பயனர்பெயர்',
    usernamePlaceholder: 'பயனர்பெயர் அல்லது மின்னஞ்சல்',
    passwordLabel: 'கடவுச்சொல்',
    passwordPlaceholder: 'கடவுச்சொல்லை உள்ளிடவும்',
    branchLabel: 'கிளையைத் தேர்ந்தெடுக்கவும்',
    branchPlaceholder: 'செயலில் உள்ள கிளையைத் தேர்ந்தெடுக்கவும்',
    branchRequired: 'தொடர ஒரு கிளையைத் தேர்ந்தெடுக்கவும்.',
    branchLoading: 'கிளைகள் ஏற்றப்படுகின்றன...',
    branchNone: 'செயலில் உள்ள கிளைகள் இல்லை',
    signInBtn: 'பாதுகாப்பாக உள்நுழையவும்',
    signingInBtn: 'உள்நுழைகிறது…',
    orText: 'அல்லது',
    adminCredentials: 'நிர்வாகி உள்நுழைவு: admin123 / 123456',
    firstRunLink: 'முதல் நிர்வாகி அமைப்பு',
    backToLogin: 'உள்நுழைவுக்குத் திரும்பவும்',
    setupHeading: 'நிர்வாகி கடவுச்சொல் அமைக்கவும்',
    setupBtn: 'கடவுச்சொல் அமைத்து நுழையவும்',
    copyright: '© 2025 Harix Tech Solutions. அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.',
    trustedPartner: 'உங்கள் நம்பகமான வாகன நிதி கூட்டாளர்',
    contactLabel: 'தொடர்பு: +91 93420 09689',
    supportBtn: 'ஆதரவு',
    supportTitle: 'Harix Tech Solutions ஆதரவு',
    supportSub: '360Auto Finance கிளைகள் மற்றும் கள ஊழியர்களுக்கான தொழில்நுட்ப உதவி',
    showPassword: 'கடவுச்சொல்லைக் காட்டு',
    hidePassword: 'கடவுச்சொல்லை மறை',
  },
};

/**
 * Company logo and name lockup (undistorted across all viewports).
 */
function CompanyLogoMark({ subtitle, companyName, logoUrl }) {
  return (
    <div className="inline-flex items-center gap-2 sm:gap-3 bg-white/80 backdrop-blur-md px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl shadow-[0_8px_24px_rgba(6,43,101,0.12)] border border-white/90 min-w-0">
      {logoUrl ? (
        <img src={logoUrl} alt="" className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-lg object-contain bg-white" />
      ) : (
        <svg
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="w-8 h-8 sm:w-9 sm:h-9 shrink-0"
        >
          <rect width="40" height="40" rx="10" fill="#062B65" />
          <path d="M10 10H15.5V17.2H24.5V10H30V30H24.5V22.5H15.5V30H10V10Z" fill="#FFFFFF" />
          <path d="M24.5 10H30L25.8 18.5L22.5 15.2L24.5 10Z" fill="#F28C00" />
          <path d="M10 25L15.5 19.5V30H10V25Z" fill="#0878E8" />
        </svg>
      )}
      <div className="leading-tight min-w-0">
        <div className="text-[13px] sm:text-[15px] font-extrabold tracking-tight text-[#062B65] whitespace-nowrap">
          {companyName || '360Auto Finance'}
        </div>
        <div className="text-[10px] sm:text-[11px] font-medium text-slate-600 truncate">{subtitle}</div>
      </div>
    </div>
  );
}

/**
 * Custom 360Auto Finance automobile speedometer + car silhouette emblem.
 */
function Auto360Emblem({ size = 'md' }) {
  const isLg = size === 'lg';
  const dim = isLg ? 74 : 52;
  return (
    <svg
      width={dim}
      height={dim * 0.72}
      viewBox="0 0 88 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id={`speedoArc-${size}`} x1="6" y1="50" x2="82" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#062B65" />
          <stop offset="52%" stopColor="#0878E8" />
          <stop offset="100%" stopColor="#F28C00" />
        </linearGradient>
      </defs>
      {/* Outer speedometer arc */}
      <path
        d="M10 47C10 25.4609 25.2223 8 44 8C62.7777 8 78 25.4609 78 47"
        stroke={`url(#speedoArc-${size})`}
        strokeWidth="6"
        strokeLinecap="round"
      />
      {/* Subtle tick marks */}
      <path d="M22 25L26 29M44 15V21M66 25L62 29" stroke="#0878E8" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      {/* Speedometer needle */}
      <path d="M44 42L60 24" stroke="#F28C00" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="44" cy="42" r="3.5" fill="#062B65" />
      {/* Sleek car silhouette */}
      <path
        d="M16 49H72C72 44.5 67 42.5 61 42L54 34C51.5 31.5 47 30.5 41 30.5C34 30.5 29.5 32.5 26 36L20 42.5C17.2 43.2 16 45.8 16 49Z"
        fill="#062B65"
      />
      <path d="M29 39.5L33 34.5C35 33 38 32.5 42.5 32.5H49L53.5 39.5H29Z" fill="#EAF4FF" />
      <circle cx="29" cy="49.5" r="5" fill="#0878E8" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="59" cy="49.5" r="5" fill="#F28C00" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M10 56H78" stroke="#0878E8" strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export default function LoginPage({
  lang,
  onChangeLang,
  authStatus,
  onAuthenticated,
}) {
  const activeLang = lang === 'ta' ? 'ta' : 'en';
  const copy = LOGIN_COPY[activeLang];

  const [branches, setBranches] = useState([]);
  const [companyBranding, setCompanyBranding] = useState(null);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [username, setUsername] = useState('admin123');
  const [password, setPassword] = useState('123456');
  const [branchId, setBranchId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const companyName = companyBranding?.name || '360Auto Finance';

  useEffect(() => {
    let cancelled = false;
    setBranchesLoading(true);
    apiRequest('/api/auth/branches')
      .then((res) => {
        if (cancelled) return;
        const active = Array.isArray(res?.branches) ? res.branches : [];
        setBranches(active);
        if (active.length === 1) {
          setBranchId(String(active[0].id));
        }
      })
      .catch(() => {
        if (!cancelled) setBranches([]);
      })
      .finally(() => {
        if (!cancelled) setBranchesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/api/public/branding')
      .then((branding) => {
        if (!cancelled) setCompanyBranding(branding);
      })
      .catch((brandingError) => {
        console.error('Unable to load public company branding:', brandingError);
      });
    return () => { cancelled = true; };
  }, []);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim()) {
      setError('Please enter your username or email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (branches.length > 1 && !branchId) {
      setError(copy.branchRequired);
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          email: username.trim(),
          password,
          branchId: branchId || (branches[0]?.id ?? ''),
        }),
      });
      await onAuthenticated(res.token, res.user, res.branch, res.refreshToken);
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (branches.length > 1 && !branchId) {
      setError(copy.branchRequired);
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          passcode: password.trim(),
          branchId: branchId || (branches[0]?.id ?? ''),
        }),
      });
      await onAuthenticated(res.token, res.user, res.branch, res.refreshToken);
    } catch (err) {
      setError(err.message || 'Setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const categories = [
    { key: 'car', label: copy.categories.car, icon: Car, accent: 'text-[#0878E8] bg-[#EAF4FF]' },
    { key: 'twoWheeler', label: copy.categories.twoWheeler, icon: Bike, accent: 'text-[#F28C00] bg-amber-50' },
    { key: 'commercial', label: copy.categories.commercial, icon: Truck, accent: 'text-[#062B65] bg-slate-100' },
  ];

  const highlights = [
    { key: 'approval', label: copy.features.approval, icon: Zap },
    { key: 'secure', label: copy.features.secure, icon: ShieldCheck },
    { key: 'emi', label: copy.features.emi, icon: CalendarClock },
    { key: 'rates', label: copy.features.rates, icon: Percent },
  ];

  return (
    <div
      className="login-page w-full flex flex-col relative overflow-x-hidden bg-[#EAF4FF]"
      style={{
        backgroundImage: `url(${SHOWROOM_BG})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Measured daylight scrim ensuring crisp contrast without hiding the showroom */}
      <div
        className="pointer-events-none absolute inset-0 backdrop-saturate-125 backdrop-contrast-105"
        style={{
          background:
            'linear-gradient(180deg, rgba(234,244,255,0.10) 0%, rgba(255,255,255,0.02) 38%, rgba(234,244,255,0.14) 100%)',
        }}
      />

      {/* Top Header Strip: Company Brand (left) & English/Tamil Selector (right) */}
      <header className="relative z-20 w-full max-w-[1440px] mx-auto px-3.5 sm:px-8 lg:px-12 pt-3.5 pb-1 flex items-center justify-between gap-2 sm:gap-4">
        <CompanyLogoMark
          subtitle={copy.brandSubtitle}
          companyName={companyName}
          logoUrl={companyBranding?.logoUrl}
        />

        <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-white/82 backdrop-blur-md border border-white/90 rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 shadow-[0_8px_20px_rgba(6,43,101,0.12)] shrink-0">
          <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0878E8] shrink-0" />
          <select
            aria-label="Language"
            value={activeLang}
            onChange={(e) => onChangeLang?.(e.target.value)}
            className="bg-transparent text-xs sm:text-sm font-semibold text-[#062B65] focus:outline-none cursor-pointer pr-0.5 max-w-[92px] sm:max-w-none"
          >
            <option value="en">English</option>
            <option value="ta">தமிழ் (Tamil)</option>
          </select>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-8 lg:px-12 py-4 lg:py-5 flex flex-col lg:flex-row items-stretch justify-between gap-6 lg:gap-10">
        {/* Left-Side Branding & Showroom Showcase */}
        <section className="flex-1 flex flex-col justify-between gap-5 lg:py-4 min-w-0">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-3.5 sm:gap-4 bg-white/78 backdrop-blur-md px-4 sm:px-5 py-3 rounded-3xl shadow-[0_14px_32px_rgba(6,43,101,0.18)] border border-white/90">
              <Auto360Emblem size="lg" />
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-none text-[#062B65]">
                  {companyName}
                </h1>
                <p className="text-xs sm:text-sm font-semibold text-[#062B65]/80 mt-1.5">
                  {copy.tagline}
                </p>
              </div>
            </div>

            {/* Three Vehicle Finance Categories */}
            <div className="flex flex-wrap xl:flex-nowrap gap-2">
              {categories.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div
                    key={cat.key}
                    className="inline-flex items-center gap-2 bg-white/80 backdrop-blur-md px-3 py-2 rounded-xl shadow-[0_6px_18px_rgba(6,43,101,0.14)] border border-white/90"
                  >
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${cat.accent}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-bold text-[#062B65] whitespace-nowrap">
                      {cat.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom-Left Four Feature Highlights */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5 max-w-2xl">
            {highlights.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.key}
                  className="bg-white/78 backdrop-blur-md border border-white/90 rounded-2xl px-3 py-2.5 flex items-center gap-2.5 text-[#062B65] shadow-[0_8px_20px_rgba(6,43,101,0.12)]"
                >
                  <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] sm:text-[11.5px] font-semibold leading-snug">
                    {feat.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right-Side White Glassmorphism Login Card */}
        <section className="w-full max-w-[440px] mx-auto lg:mx-0 lg:self-center shrink-0">
          <div className="bg-white/80 backdrop-blur-xl border border-white/90 rounded-[26px] shadow-[0_24px_64px_rgba(6,43,101,0.26)] p-5 sm:p-6 space-y-3.5">
            {/* Card Header */}
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center justify-center gap-2.5">
                <Auto360Emblem size="md" />
                <div className="text-left leading-none">
                  <div className="text-lg font-extrabold text-[#062B65]">
                    {companyName}
                  </div>
                  <div className="text-[11px] font-bold tracking-wider uppercase text-[#F28C00] mt-0.5">
                    {copy.brandSubtitle}
                  </div>
                </div>
              </div>
              <h2 className="text-xl sm:text-[22px] font-extrabold tracking-tight text-[#062B65]">
                {mode === 'setup' ? copy.setupHeading : copy.loginHeading}
              </h2>
              <p className="text-xs text-slate-500">{copy.loginSub}</p>
            </div>

            {error && (
              <div className="flex items-start gap-2 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {mode === 'setup' && !authStatus?.adminConfigured ? (
              <form onSubmit={handleSetupSubmit} className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Configure the administrator password to secure this instance. Stored using scrypt hashing on the backend.
                </p>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[#062B65]">{copy.passwordLabel}</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0878E8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-10 pr-11 py-3 text-sm bg-white border border-slate-200 rounded-xl text-[#062B65] placeholder:text-slate-400 focus:outline-none focus:border-[#0878E8] focus:ring-2 focus:ring-[#0878E8]/20 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0878E8] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[#062B65]">{copy.branchLabel}</span>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[#0878E8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      required={branches.length > 1}
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      disabled={branchesLoading || branches.length === 0}
                      className="w-full appearance-none pl-10 pr-10 py-3 text-sm bg-white border border-slate-200 rounded-xl text-[#062B65] focus:outline-none focus:border-[#0878E8] focus:ring-2 focus:ring-[#0878E8]/20 transition-colors cursor-pointer disabled:bg-slate-50"
                    >
                      {branchesLoading ? (
                        <option value="">{copy.branchLoading}</option>
                      ) : branches.length === 0 ? (
                        <option value="">{copy.branchNone}</option>
                      ) : (
                        <>
                          {branches.length > 1 && <option value="">{copy.branchPlaceholder}</option>}
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-xl text-sm font-bold text-white shadow-[0_10px_24px_rgba(8,120,232,0.32)] transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  style={{ background: 'linear-gradient(90deg, #0878E8 0%, #0763C4 52%, #F28C00 100%)' }}
                >
                  <KeyRound className="w-4 h-4" />
                  {submitting ? copy.signingInBtn : copy.setupBtn}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="w-full text-xs font-semibold text-[#0878E8] hover:underline cursor-pointer"
                >
                  {copy.backToLogin}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                {/* 1. Username */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#062B65]">{copy.usernameLabel}</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#0878E8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      name="username"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={copy.usernamePlaceholder}
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-[#062B65] placeholder:text-slate-400 focus:outline-none focus:border-[#0878E8] focus:ring-2 focus:ring-[#0878E8]/20 transition-colors"
                    />
                  </div>
                </label>

                {/* 2. Password (with show/hide icon) */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#062B65]">{copy.passwordLabel}</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0878E8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={copy.passwordPlaceholder}
                      className="w-full pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-[#062B65] placeholder:text-slate-400 focus:outline-none focus:border-[#0878E8] focus:ring-2 focus:ring-[#0878E8]/20 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0878E8] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {/* 3. Select Branch (loaded dynamically from Branch Master API) */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#062B65]">{copy.branchLabel}</span>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[#0878E8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      name="branchId"
                      required={branches.length > 1}
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      disabled={branchesLoading || branches.length === 0}
                      className="w-full appearance-none pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-[#062B65] focus:outline-none focus:border-[#0878E8] focus:ring-2 focus:ring-[#0878E8]/20 transition-colors cursor-pointer disabled:bg-slate-50"
                    >
                      {branchesLoading ? (
                        <option value="">{copy.branchLoading}</option>
                      ) : branches.length === 0 ? (
                        <option value="">{copy.branchNone}</option>
                      ) : (
                        <>
                          {branches.length > 1 && <option value="">{copy.branchPlaceholder}</option>}
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>

                {/* Secure Sign In Button (Blue-to-Orange gradient) */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-white shadow-[0_12px_26px_rgba(8,120,232,0.34)] transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  style={{ background: 'linear-gradient(90deg, #0878E8 0%, #0763C4 52%, #F28C00 100%)' }}
                >
                  <ShieldCheck className="w-4 h-4" />
                  {submitting ? copy.signingInBtn : copy.signInBtn}
                </button>

                {!authStatus?.adminConfigured && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('setup');
                        setError('');
                      }}
                      className="text-xs font-semibold text-[#0878E8] hover:underline cursor-pointer"
                    >
                      {copy.firstRunLink}
                    </button>
                  </div>
                )}
              </form>
            )}

            {mode === 'login' && (
              <div className="text-center text-xs font-semibold text-slate-600">
                {copy.adminCredentials}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Full-width light footer with bright brand accents */}
      <footer className="relative z-20 w-full mt-auto overflow-hidden">
        {/* Curved Blue & Orange Top Wave Accent */}
        <svg
          viewBox="0 0 1440 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="w-full h-6 sm:h-8 block -mb-px"
        >
          <path d="M0 32C280 2 580 48 920 18C1140 -2 1320 12 1440 24V48H0V32Z" fill="#0878E8" />
          <path d="M0 38C240 16 560 44 880 22C1120 6 1300 26 1440 18V48H0V38Z" fill="#F28C00" opacity="0.92" />
          <path d="M0 40C320 26 680 46 1020 30C1220 21 1340 28 1440 32V48H0V40Z" fill="#EAF4FF" />
        </svg>

        <div className="bg-white/82 backdrop-blur-md text-[#062B65] border-t border-white/90">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-3 flex flex-col md:flex-row items-center justify-between gap-2 text-xs">
            <div className="text-center md:text-left">
              <div className="font-semibold text-[#062B65]">
                {activeLang === 'ta'
                  ? `© 2025 ${companyName}. அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.`
                  : `© 2025 ${companyName}. All Rights Reserved.`}
              </div>
              <div className="text-slate-500 text-[11.5px] mt-0.5">{copy.trustedPartner}</div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <a
                href="tel:+919342009689"
                className="inline-flex items-center gap-1.5 text-[#062B65] hover:text-[#0878E8] font-semibold transition-colors whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5 text-[#F28C00]" />
                {copy.contactLabel}
              </a>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#F28C00] hover:bg-[#D97A00] text-white font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Headphones className="w-3.5 h-3.5" />
                {copy.supportBtn}
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Support Modal */}
      {supportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#062B65]/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#EAF4FF] border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-[#062B65]">{copy.supportTitle}</h3>
                <p className="text-[11.5px] text-slate-600 mt-0.5">{copy.supportSub}</p>
              </div>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                aria-label="Close support dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <Phone className="w-4 h-4 text-[#0878E8] shrink-0" />
                <div>
                  <div className="font-bold text-[#062B65]">Phone / WhatsApp Support</div>
                  <a href="tel:+919342009689" className="text-[#0878E8] font-semibold hover:underline">
                    +91 93420 09689
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <Mail className="w-4 h-4 text-[#F28C00] shrink-0" />
                <div>
                  <div className="font-bold text-[#062B65]">Email Desk</div>
                  <a href="mailto:support@harixtech.in" className="text-[#0878E8] font-semibold hover:underline">
                    support@harixtech.in
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-bold text-[#062B65]">Business Hours</div>
                  <div className="text-slate-600">Monday – Saturday · 9:00 AM to 7:00 PM IST</div>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setSupportOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0878E8] hover:bg-blue-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
