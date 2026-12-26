'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Globe2,
  Lock,
  Mic,
  Phone,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import { apiFetch, saveSession } from '@/lib/api';

const OWNER_DEMOS = [
  { label: 'Riaz Sewing Center', phone: '03001112222' },
  { label: 'Punjab Hardware', phone: '03019998888' },
];

const CUSTOMER_DEMOS = [
  { label: 'Ahmed', phone: '03001234567' },
  { label: 'Bilal', phone: '03007654321' },
  { label: 'Sana', phone: '03021113333' },
];

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<'owner' | 'customer'>('owner');
  const [phone, setPhone] = useState('03001112222');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '');
    if (!/^03\d{9}$/.test(digits)) {
      setError('Enter a valid 11-digit Pakistani mobile number (e.g. 03001234567)');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/api/v1/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: digits, role }),
      });
      if (res.data?.devOtp) {
        setDevOtp(res.data.devOtp);
        setOtp(res.data.devOtp);
      }
      setStep('otp');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/v1/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code: otp, role }),
      });
      saveSession(res.data.accessToken, res.data.user, res.data.business);
      if (res.data.user.role === 'customer') {
        router.push('/customer');
      } else if (!res.data.business?.onboardingComplete) {
        router.push('/onboarding');
      } else {
        router.push('/owner');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const activeDemos = role === 'owner' ? OWNER_DEMOS : CUSTOMER_DEMOS;

  return (
    <main className="grid min-h-screen bg-[#f2f5f3] lg:grid-cols-12">
      {/* Desktop Left Showcase Panel — Deep WhatsApp Forest + Bright Emerald */}
      <section className="hero-emerald-panel relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:col-span-6 lg:flex xl:col-span-7">
        <div className="pointer-events-none absolute -right-28 -top-28 h-96 w-96 rounded-full bg-[#25d366]/18 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#00a884]/20 blur-3xl" />

        {/* Brand */}
        <div className="relative flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#25d366] text-[#073b2d] shadow-lg shadow-[#25d366]/30">
            <Mic className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xl font-extrabold tracking-tight">Awaaz Business</p>
            <p className="text-xs font-medium text-emerald-200/80">Voice-First Multi-Tenant Ledger · آواز بزنس</p>
          </div>
        </div>

        {/* Hero Copy + Live Preview Bubble */}
        <div className="relative max-w-xl space-y-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#25d366]/35 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#a7f3d0] backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-[#25d366]" />
            <span>Urdu · Punjabi · Pashto · Balochi · Sindhi · Saraiki</span>
          </div>

          <h2 className="text-4xl font-extrabold leading-[1.15] tracking-tight xl:text-5xl">
            Speak your business.{' '}
            <span className="bg-gradient-to-r from-[#6ef7bc] to-[#25d366] bg-clip-text text-transparent">
              Never type a word.
            </span>
          </h2>

          <p className="text-sm leading-relaxed text-emerald-100/80">
            Designed like WhatsApp Business for Pakistani shopkeepers and wholesalers. Speak commands in your own
            language — our 4-stage AI pipeline transcribes, translates, validates, and asks you to confirm before
            updating invoices, payments, expenses, stock, and customer alerts in real time.
          </p>

          {/* Mini Live WhatsApp-Style Flow Card */}
          <div className="rounded-3xl border border-white/12 bg-white/5 p-5 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-200">
              <span>Live Pipeline Preview</span>
              <span className="rounded-full bg-[#25d366]/20 px-2.5 py-0.5 text-[#a7f3d0]">Schema Validated</span>
            </div>
            <div className="mt-3 rounded-2xl bg-[#005c4b]/80 px-4 py-3 text-right text-lg font-bold text-white shadow-sm" dir="rtl">
              “احمد کو بارہ ہزار روپے کا سلائی مشین کا بل بھیجو”
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#073b2d]/80 px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#25d366]" />
                <span className="font-bold text-white">CREATE_INVOICE · Ahmed</span>
              </div>
              <span className="font-mono font-extrabold text-[#6ef7bc]">Rs. 12,000</span>
            </div>
          </div>

          {/* 3 Feature Pills */}
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <Globe2 className="mb-1.5 h-4 w-4 text-[#6ef7bc]" />
              <p className="text-xs font-bold">6 Languages</p>
              <p className="text-[11px] text-emerald-200/70">Open-source AI</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <BellRing className="mb-1.5 h-4 w-4 text-[#25d366]" />
              <p className="text-xs font-bold">Real-Time Alerts</p>
              <p className="text-[11px] text-emerald-200/70">Socket.IO live</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <Lock className="mb-1.5 h-4 w-4 text-emerald-300" />
              <p className="text-xs font-bold">Tenant Isolated</p>
              <p className="text-[11px] text-emerald-200/70">JWT + OTP Auth</p>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-emerald-200/65">
          COMSATS University Islamabad · CSC337 Advanced Web Technologies
        </p>
      </section>

      {/* Right Sign-In Column */}
      <section className="bg-wa-canvas flex flex-col items-center justify-center px-5 py-10 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-md rounded-3xl border border-[#dde5e0] bg-white p-8 shadow-xl shadow-emerald-950/5">
          <div className="mb-6 flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#25d366] text-[#073b2d] shadow-lg shadow-[#25d366]/30 lg:hidden">
              <Mic className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#073b2d]">Welcome back</h1>
            <p className="mt-1 text-sm text-[#54656f]">Sign in with your 11-digit Pakistani mobile number</p>
          </div>

          {/* Segmented Role Toggle */}
          <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#edf3ef] p-1.5">
            <button
              type="button"
              onClick={() => {
                setRole('owner');
                if (CUSTOMER_DEMOS.some((c) => c.phone === phone)) setPhone(OWNER_DEMOS[0].phone);
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                role === 'owner'
                  ? 'bg-white text-[#008069] shadow-sm ring-1 ring-[#ccebdd]'
                  : 'text-[#54656f] hover:text-[#073b2d]'
              }`}
            >
              <Store className="h-4 w-4" />
              <span>Business Owner</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('customer');
                if (OWNER_DEMOS.some((o) => o.phone === phone)) setPhone(CUSTOMER_DEMOS[0].phone);
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                role === 'customer'
                  ? 'bg-white text-[#008069] shadow-sm ring-1 ring-[#ccebdd]'
                  : 'text-[#54656f] hover:text-[#073b2d]'
              }`}
            >
              <User className="h-4 w-4" />
              <span>Customer</span>
            </button>
          </div>

          {step === 'phone' ? (
            <form onSubmit={requestCode} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#54656f]" htmlFor="phone">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3.5 h-5 w-5 text-[#00a884]" />
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    placeholder="03001234567"
                    required
                    className="w-full rounded-2xl border border-[#d6e9df] bg-[#f7faf8] py-3 pl-11 pr-4 text-lg font-bold tracking-wide text-[#073b2d] transition focus:border-[#00a884] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#00a884]/12"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-wa-green flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-extrabold text-white shadow-lg shadow-emerald-600/25 transition disabled:opacity-60"
              >
                <span>{loading ? 'Sending...' : 'Send OTP'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="rounded-2xl border border-[#dde5e0] bg-[#f7faf8] p-3.5">
                <p className="mb-2 text-center text-[11px] font-bold uppercase tracking-wider text-[#8696a0]">
                  {role === 'owner' ? 'Demo Owners' : 'Quick Customer Sign-In'}
                </p>
                <div className="flex flex-col gap-1.5">
                  {activeDemos.map((d) => (
                    <button
                      key={d.phone}
                      type="button"
                      onClick={() => setPhone(d.phone)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition ${
                        phone === d.phone
                          ? 'bg-[#e7f8ef] text-[#008069] ring-1 ring-[#25d366]'
                          : 'bg-white text-[#073b2d] ring-1 ring-[#dde5e0] hover:bg-[#edf5f0]'
                      }`}
                    >
                      <span>{d.label}</span>
                      <span className="font-mono text-[11px] text-[#54656f]">{d.phone}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-center text-[11px] text-[#54656f]">
                  {role === 'customer'
                    ? 'Any 11-digit customer phone number works too.'
                    : 'A new phone number creates a new business on first login.'}
                </p>
              </div>
            </form>
          ) : (
            <form onSubmit={verifyCode} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#54656f]" htmlFor="otp">
                  Enter 6-Digit Code
                </label>
                <p className="mb-2.5 text-xs text-[#54656f]">
                  Sent to <strong className="font-mono text-[#073b2d]">{phone}</strong>
                </p>
                {devOtp && (
                  <div className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-sm text-amber-950 ring-1 ring-amber-200">
                    DEV OTP: <strong className="font-mono tracking-widest">{devOtp}</strong>
                  </div>
                )}
                <div className="relative">
                  <ShieldCheck className="absolute left-3.5 top-3.5 h-5 w-5 text-[#00a884]" />
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    required
                    className="w-full rounded-2xl border border-[#d6e9df] bg-[#f7faf8] py-3 pl-11 pr-4 text-center font-mono text-2xl font-extrabold tracking-[0.4em] text-[#073b2d] focus:border-[#00a884] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#00a884]/12"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-wa-green flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-extrabold text-white shadow-lg shadow-emerald-600/25 transition disabled:opacity-60"
              >
                <span>{loading ? 'Verifying...' : 'Verify & Login'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setDevOtp('');
                  setError('');
                }}
                className="w-full py-1 text-xs font-semibold text-[#54656f] underline hover:text-[#008069]"
              >
                Change Phone Number
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
