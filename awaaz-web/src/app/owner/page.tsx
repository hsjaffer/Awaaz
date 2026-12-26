'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  Globe,
  Headphones,
  LayoutDashboard,
  LogOut,
  Mic,
  Package,
  Play,
  Receipt,
  Sparkles,
  Square,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch, clearSession, getStoredBusiness, getStoredToken, getStoredUser, saveSession } from '@/lib/api';
import { LANG_LIST, getLangPack, type LangCode, type SampleCommand } from '@/lib/languages';
import { describeMicError, getAudioExtension, getBestAudioMimeType } from '@/lib/mic';
import { useAwaazSocket } from '@/lib/socket';

const MAX_DURATION_SEC = 30;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

interface DayPoint {
  date: string;
  label: string;
  sales: number;
  collected: number;
}

interface Summary {
  todaySales: number;
  todayInvoices: number;
  todayCollected: number;
  todayPayments: number;
  todayExpenses: number;
  totalCollected?: number;
  totalExpenses?: number;
  cashBalance?: number;
  pendingDues: number;
  unpaidInvoices: number;
  customerCount: number;
  invoiceCount: number;
  bestCustomer?: { id: string; name: string; totalSpent: number } | null;
  last7Days?: DayPoint[];
}

interface CacheMeta {
  source?: string;
  durationMs?: number;
  cache?: { hits: number; misses: number; errors: number; redisReady: boolean };
}

interface ActionItem {
  type: string;
  customerName?: string;
  name?: string;
  recipient?: string;
  category?: string;
  message?: string;
  phone?: string;
  amount?: number;
  item?: string;
  quantity?: number;
  unitPrice?: number;
  summary?: { icon: string };
}

interface AmbiguityOption {
  actionIndex: number;
  type: 'ambiguous' | 'not_found';
  customerName: string;
  candidates: { id: string; name: string; phone: string }[];
}

interface CommandRecord {
  id: string;
  status: string;
  transcript: string;
  englishText?: string;
  confidence?: number;
  models?: { stt?: string; translator?: string; intent?: string; validator?: string };
  schemaValidated?: boolean;
  clarificationMessage?: string;
  actions: ActionItem[];
  ambiguityOptions?: AmbiguityOption[];
  resultSummary?: { type?: string; ok?: boolean; message: string }[];
  expiresAt?: string;
  createdAt: string;
}

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  items: { item: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  status: 'unpaid' | 'partly_paid' | 'paid';
  issuedAt: string;
}

interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  notes?: string;
}

interface ProductRecord {
  id: string;
  name: string;
  unit: string;
  price: number;
  stock: number;
}

interface PaymentRecord {
  id: string;
  invoiceNumber: string;
  customerName: string;
  amount: number;
  method: string;
  paidAt: string;
}

interface ExpenseRecord {
  id: string;
  recipient: string;
  category: string;
  amount: number;
  paidAt: string;
}

const ACTION_EMOJI: Record<string, string> = {
  CREATE_INVOICE: '🧾',
  RECORD_PAYMENT: '💰',
  RECORD_EXPENSE: '💸',
  APPLY_DISCOUNT: '🏷️',
  UPDATE_STOCK: '📦',
  CREATE_CUSTOMER: '👤',
  SEND_REMINDER: '🔔',
  SEND_NOTIFICATION: '📩',
  QUERY_TODAY_SALES: '📊',
  QUERY_PENDING_DUES: '⏳',
  QUERY_BEST_CUSTOMER: '🏆',
};

const STATUS_STYLE: Record<string, string> = {
  done: 'bg-[#e7f8ef] text-[#008069] ring-1 ring-[#ccebdd]',
  ready_to_confirm: 'bg-[#d9fdd3] text-[#005c4b] ring-1 ring-[#86efac]',
  needs_clarification: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  cancelled: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  expired: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
  unsupported: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
  failed: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  understanding: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
};

const INV_STATUS_STYLE: Record<string, string> = {
  paid: 'bg-[#e7f8ef] text-[#008069] ring-1 ring-[#ccebdd]',
  partly_paid: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
};

const NOTE_WAVE = [35, 65, 90, 48, 82, 55, 100, 72, 42, 86, 60, 44, 78, 52, 92, 62, 38, 70, 50, 32];

function fmtDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtTime(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function PipelineTrace({ cmd }: { cmd: CommandRecord }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2" dir="ltr">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 rounded-lg bg-[#e7f8ef] px-2.5 py-1 text-[11px] font-bold text-[#005c4b] transition hover:bg-[#d9fdd3]"
      >
        <span>4-Stage AI Trace</span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="mt-2 space-y-1.5 rounded-xl border border-[#1a4d3a] bg-[#073b2d] p-3 text-left text-[11px] text-emerald-50">
          <div>
            <span className="font-bold text-[#25d366]">1. STT ({cmd.models?.stt || 'whisper'}):</span>{' '}
            <span>{cmd.transcript || '(empty)'}</span>
          </div>
          <div>
            <span className="font-bold text-emerald-300">2. English ({cmd.models?.translator || 'llm'}):</span>{' '}
            <span>{cmd.englishText || '(none)'}</span>
          </div>
          <div>
            <span className="font-bold text-amber-300">3. Action JSON ({cmd.models?.intent || 'llm'}):</span>
            <pre className="mt-1 max-h-32 overflow-auto rounded-lg bg-[#04140e] p-2 text-[10px] text-amber-200">
              {JSON.stringify(
                cmd.actions.map(({ summary: _s, ...rest }) => rest),
                null,
                2
              )}
            </pre>
          </div>
          <div>
            <span className="font-bold text-teal-300">4. Schema ({cmd.models?.validator || 'zod-v3'}):</span>{' '}
            <span>{cmd.schemaValidated ? 'VALIDATED' : cmd.status}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Grouped Bar Chart (distinct from line charts!)
function SalesBarsChart({
  data,
  salesLabel,
  collectedLabel,
}: {
  data: DayPoint[];
  salesLabel: string;
  collectedLabel: string;
}) {
  const safe = data.length
    ? data
    : [
        { date: '1', label: 'Thu', sales: 0, collected: 0 },
        { date: '2', label: 'Fri', sales: 0, collected: 0 },
        { date: '3', label: 'Sat', sales: 0, collected: 0 },
        { date: '4', label: 'Sun', sales: 0, collected: 0 },
        { date: '5', label: 'Mon', sales: 0, collected: 0 },
        { date: '6', label: 'Tue', sales: 0, collected: 0 },
        { date: '7', label: 'Wed', sales: 0, collected: 0 },
      ];

  const maxVal = Math.max(1000, ...safe.map((d) => Math.max(d.sales, d.collected)));
  const totalSales = safe.reduce((s, d) => s + d.sales, 0);
  const totalColl = safe.reduce((s, d) => s + d.collected, 0);

  return (
    <div dir="ltr" className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <span className="flex items-center gap-1.5 text-[#073b2d]">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#005c4b]" />
          <span>{salesLabel}: Rs {totalSales.toLocaleString()}</span>
        </span>
        <span className="flex items-center gap-1.5 text-[#00a884]">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#25d366]" />
          <span>{collectedLabel}: Rs {totalColl.toLocaleString()}</span>
        </span>
      </div>

      <div className="rounded-2xl bg-[#f2fbf6] p-4 ring-1 ring-[#dde5e0]">
        <div className="flex h-36 items-end justify-between gap-2">
          {safe.map((d) => {
            const sPct = d.sales > 0 ? Math.max(8, Math.round((d.sales / maxVal) * 100)) : 4;
            const cPct = d.collected > 0 ? Math.max(8, Math.round((d.collected / maxVal) * 100)) : 4;
            return (
              <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-28 w-full items-end justify-center gap-1">
                  <div
                    className={`w-2.5 rounded-t-md transition-all sm:w-3 ${
                      d.sales > 0 ? 'bg-[#005c4b]' : 'bg-[#dde5e0]'
                    }`}
                    style={{ height: `${sPct}%` }}
                    title={`${d.label} Sales: Rs. ${d.sales.toLocaleString()}`}
                  />
                  <div
                    className={`w-2.5 rounded-t-md transition-all sm:w-3 ${
                      d.collected > 0 ? 'bg-[#25d366]' : 'bg-[#eef3f0]'
                    }`}
                    style={{ height: `${cPct}%` }}
                    title={`${d.label} Collected: Rs. ${d.collected.toLocaleString()}`}
                  />
                </div>
                <span className="text-[10px] font-bold text-[#8696a0]">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// WhatsApp-style Voice Note Bubble Card (Play aloud + 1-click Run!)
function VoiceNoteCard({
  note,
  playing,
  disabled,
  onPlay,
  onRun,
}: {
  note: SampleCommand;
  playing: boolean;
  disabled: boolean;
  onPlay: () => void;
  onRun: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#d6e9df] bg-[#f2fbf6] p-3 transition hover:border-[#25d366] hover:shadow-sm">
      <div className="flex items-center gap-2.5" dir="ltr">
        {/* Play / Stop Button */}
        <button
          type="button"
          onClick={onPlay}
          title={playing ? 'Stop voice note' : 'Listen to voice note'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition active:scale-95 ${
            playing ? 'bg-rose-500' : 'bg-[#00a884] hover:bg-[#008069]'
          }`}
        >
          {playing ? <Square className="h-3.5 w-3.5 fill-white" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-white" />}
        </button>

        {/* Waveform Bars */}
        <div className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden">
          <div className="flex h-6 items-center gap-[2.5px]">
            {NOTE_WAVE.map((h, i) => (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-colors ${
                  playing ? 'voice-wave-bar bg-[#008069]' : 'bg-[#86a89b]'
                }`}
                style={{
                  height: `${Math.max(4, Math.round((h / 100) * 20))}px`,
                  animationDelay: playing ? `${(i % 6) * 0.08}s` : '0s',
                }}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[10px] font-semibold text-[#54656f]">
            <span>
              {note.emoji} {note.duration || '0:03'}
            </span>
            <span className="truncate pl-2 italic text-[#008069]">“{note.pronunciation}”</span>
          </div>
        </div>

        {/* One-Click Test Audio Button (sends REAL MP3 audio through Whisper STT!) */}
        <button
          type="button"
          disabled={disabled}
          onClick={onRun}
          className="btn-wa-green shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition active:scale-95 disabled:opacity-45"
        >
          Test Audio
        </button>
      </div>

      <p className="mt-2 text-right text-xs font-bold text-[#073b2d]" dir="rtl">
        {note.label}
      </p>
      <p className="mt-0.5 text-[10px] font-medium text-[#54656f]" dir="ltr">
        {note.englishMeaning}
      </p>
    </div>
  );
}

export default function OwnerDashboard() {
  const router = useRouter();
  const { socket, connected } = useAwaazSocket();
  const [user, setUser] = useState<{ language?: string } | null>(null);
  const [biz, setBiz] = useState<{ name?: string; language?: string } | null>(null);
  const [activeLang, setActiveLang] = useState<LangCode>('ur');
  const [activeTab, setActiveTab] = useState<'voice' | 'invoices' | 'customers' | 'stock' | 'reports' | 'activity'>('voice');
  const [showLab, setShowLab] = useState(false);
  const [labLang, setLabLang] = useState<LangCode>('ur');
  const [playingNoteKey, setPlayingNoteKey] = useState<string | null>(null);
  const [customText, setCustomText] = useState('');

  const [summary, setSummary] = useState<Summary | null>(null);
  const [cacheMeta, setCacheMeta] = useState<CacheMeta | null>(null);
  const [history, setHistory] = useState<CommandRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const [pendingCmd, setPendingCmd] = useState<CommandRecord | null>(null);
  const [lastResultItems, setLastResultItems] = useState<
    { type?: string; ok?: boolean; message: string; data?: InvoiceRecord & { payment?: PaymentRecord } }[]
  >([]);
  const [liveStep, setLiveStep] = useState<'idle' | 'listening' | 'understanding' | 'ready_to_confirm' | 'done'>('idle');
  const [phase, setPhase] = useState<'idle' | 'recording' | 'processing'>('idle');
  const [recSeconds, setRecSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [expirySec, setExpirySec] = useState(0);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);
  const [moneyToast, setMoneyToast] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [customerAddError, setCustomerAddError] = useState('');

  // Quick interactive UI states (Search, Filters, and Action Modals)
  const [invFilter, setInvFilter] = useState<'all' | 'unpaid' | 'partly_paid' | 'paid'>('all');
  const [invSearch, setInvSearch] = useState('');
  const [custSearch, setCustSearch] = useState('');
  const [quickModal, setQuickModal] = useState<'customer' | 'invoice' | 'payment' | 'stock' | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [mName, setMName] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mAmount, setMAmount] = useState('');
  const [mItem, setMItem] = useState('');
  const [mQty, setMQty] = useState('1');
  const [mUnit, setMUnit] = useState('packet');
  const [mMethod, setMMethod] = useState<'cash' | 'bank' | 'jazzcash' | 'easypaisa'>('cash');
  const [mInvoiceId, setMInvoiceId] = useState('');
  const [modalErr, setModalErr] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  const pack = getLangPack(activeLang);
  const labPack = getLangPack(labLang);

  const refreshData = useCallback(async () => {
    try {
      const [sumRes, histRes, invRes, custRes, prodRes, payRes, expRes] = await Promise.all([
        apiFetch('/api/v1/business/summary'),
        apiFetch('/api/v1/voice/commands?limit=25'),
        apiFetch('/api/v1/business/invoices?limit=30'),
        apiFetch('/api/v1/business/customers'),
        apiFetch('/api/v1/business/products'),
        apiFetch('/api/v1/business/payments'),
        apiFetch('/api/v1/business/expenses'),
      ]);
      setSummary(sumRes.data);
      setCacheMeta(sumRes.meta || null);
      const list: CommandRecord[] = histRes.data || [];
      setHistory(list);
      setInvoices(invRes.data || []);
      setCustomers(custRes.data || []);
      setProducts(prodRes.data || []);
      setPayments(payRes.data || []);
      setExpenses(expRes.data || []);

      const open = list.find(
        (c) => c.status === 'ready_to_confirm' && (!c.expiresAt || new Date(c.expiresAt).getTime() > Date.now())
      );
      setPendingCmd((prev) => {
        if (prev && list.some((c) => c.id === prev.id && c.status === 'ready_to_confirm')) return prev;
        return open || null;
      });
    } catch (err) {
      const msg = (err as Error).message || '';
      if (/token|auth|unauthorized|401/i.test(msg)) {
        clearSession();
        router.push('/');
      }
    }
  }, [router]);

  useEffect(() => {
    const u = getStoredUser();
    const token = getStoredToken();
    if (!u || !token || u.role !== 'owner') {
      router.push('/');
      return;
    }
    const b = getStoredBusiness();
    setUser(u);
    setBiz(b);
    const code = LANG_LIST.some((l) => l.code === (b?.language || u?.language))
      ? ((b?.language || u?.language) as LangCode)
      : 'ur';
    setActiveLang(code);
    setLabLang(code);
    void refreshData();
  }, [router, refreshData]);

  useEffect(() => {
    if (!socket) return;
    socket.on('command:status', (payload: { status: string; command?: CommandRecord }) => {
      if (
        payload.status === 'listening' ||
        payload.status === 'understanding' ||
        payload.status === 'ready_to_confirm' ||
        payload.status === 'done'
      ) {
        setLiveStep(payload.status);
      }
      if (payload.command && payload.command.status === 'ready_to_confirm') {
        setPendingCmd(payload.command);
      }
      void refreshData();
    });
    socket.on('dashboard:updated', () => void refreshData());
    return () => {
      socket.off('command:status');
      socket.off('dashboard:updated');
    };
  }, [socket, refreshData]);

  useEffect(() => {
    if (phase !== 'recording') {
      setRecSeconds(0);
      setMicLevel(0);
      return;
    }
    const iv = setInterval(() => setRecSeconds((s) => Math.min(MAX_DURATION_SEC, s + 1)), 1000);
    return () => clearInterval(iv);
  }, [phase]);

  useEffect(() => {
    if (!pendingCmd?.expiresAt) {
      setExpirySec(0);
      return;
    }
    const update = () => {
      const left = Math.max(0, Math.floor((new Date(pendingCmd.expiresAt!).getTime() - Date.now()) / 1000));
      setExpirySec(left);
      if (left === 0) {
        setPendingCmd(null);
        setLiveStep('idle');
        setBanner({ type: 'warn', text: pack.expiredMessage });
        void refreshData();
      }
    };
    update();
    const iv = setInterval(update, 1000);
    return () => clearInterval(iv);
  }, [pendingCmd, pack.expiredMessage, refreshData]);

  useEffect(() => {
    return () => {
      if (autoStopRef.current) clearTimeout(autoStopRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      ttsCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      ttsCacheRef.current.clear();
    };
  }, []);

  async function playVoiceNote(note: SampleCommand, langCode: LangCode, key: string) {
    // Stop any currently playing audio
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (playingNoteKey === key) {
      setPlayingNoteKey(null);
      return;
    }

    setPlayingNoteKey(key);
    const cacheKey = `${langCode}:${note.transcript}`;

    try {
      // 1. Real regional-language MP3 via backend free TTS proxy (works even on Windows without ur-PK system voice!)
      let objectUrl = ttsCacheRef.current.get(cacheKey);
      if (!objectUrl) {
        const token = getStoredToken();
        const res = await fetch(
          `/api/v1/voice/tts?lang=${encodeURIComponent(langCode)}&text=${encodeURIComponent(note.transcript)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const blob = await res.blob();
        if (blob.size < 200) throw new Error('Empty TTS audio');
        objectUrl = URL.createObjectURL(blob);
        ttsCacheRef.current.set(cacheKey, objectUrl);
      }

      const audio = new Audio(objectUrl);
      ttsAudioRef.current = audio;
      audio.onended = () => {
        setPlayingNoteKey((cur) => (cur === key ? null : cur));
        if (ttsAudioRef.current === audio) ttsAudioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingNoteKey((cur) => (cur === key ? null : cur));
        if (ttsAudioRef.current === audio) ttsAudioRef.current = null;
      };
      await audio.play();
      return;
    } catch {
      // 2. Graceful offline fallback to browser Web SpeechSynthesis
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utter = new SpeechSynthesisUtterance(note.transcript);
          const voices = window.speechSynthesis.getVoices();
          const preferred =
            voices.find((v) => v.lang.toLowerCase().startsWith(langCode === 'ps' ? 'ps' : 'ur')) ||
            voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
            voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
          if (preferred) utter.voice = preferred;
          utter.lang = preferred?.lang || (langCode === 'ps' ? 'ps-AF' : 'ur-PK');
          utter.rate = 0.9;
          utter.onend = () => setPlayingNoteKey((cur) => (cur === key ? null : cur));
          utter.onerror = () => setPlayingNoteKey((cur) => (cur === key ? null : cur));
          window.speechSynthesis.speak(utter);
          setTimeout(() => {
            setPlayingNoteKey((cur) => (cur === key ? null : cur));
          }, 7000);
          return;
        } catch {
          // ignore
        }
      }
      setPlayingNoteKey(null);
      setBanner({ type: 'warn', text: 'Audio playback unavailable right now — use the Run button to test directly.' });
    }
  }

  async function changeLanguage(code: LangCode) {
    setActiveLang(code);
    setLabLang(code);
    const token = getStoredToken();
    const updatedBiz = biz ? { ...biz, language: code } : { language: code };
    const updatedUser = user ? { ...user, language: code } : { language: code };
    setBiz(updatedBiz);
    setUser(updatedUser);
    if (token) saveSession(token, updatedUser, updatedBiz);
    try {
      const res = await apiFetch('/api/v1/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ language: code }),
      });
      if (res.data?.accessToken) {
        saveSession(res.data.accessToken, res.data.user, res.data.business);
      }
    } catch {
      // local preference applied
    }
  }

  async function runVoiceNoteAudio(note: SampleCommand, langOverride?: LangCode) {
    if (phase !== 'idle') return;
    const langCode = langOverride || activeLang;
    setPhase('processing');
    setLiveStep('understanding');
    setBanner(null);
    setLastResultItems([]);
    setActiveTab('voice');
    try {
      // Fetch the real MP3 audio and send it directly to Whisper STT (bypasses laptop speaker-to-mic echo cancellation!)
      const token = getStoredToken();
      const ttsRes = await fetch(
        `/api/v1/voice/tts?lang=${encodeURIComponent(langCode)}&text=${encodeURIComponent(note.transcript)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (ttsRes.ok) {
        const blob = await ttsRes.blob();
        if (blob.size > 400) {
          const fd = new FormData();
          fd.append('audio', blob, `sample-${langCode}.mp3`);
          fd.append('language', langCode);
          fd.append('durationSec', '3');
          fd.append('source', 'audio');
          const res = await apiFetch('/api/v1/voice/commands', { method: 'POST', body: fd });
          const cmd: CommandRecord = res.data;
          if (cmd.status === 'ready_to_confirm') {
            setPendingCmd(cmd);
            setLiveStep('ready_to_confirm');
            setShowLab(false);
          } else if (cmd.clarificationMessage) {
            setLiveStep('idle');
            setBanner({ type: 'warn', text: cmd.clarificationMessage });
          }
          await refreshData();
          return;
        }
      }
      // Fallback to direct transcript injection if TTS is offline
      const res = await apiFetch('/api/v1/voice/commands', {
        method: 'POST',
        body: JSON.stringify({ mockTranscript: note.transcript, language: langCode, source: 'mock_audio' }),
      });
      const cmd: CommandRecord = res.data;
      if (cmd.status === 'ready_to_confirm') {
        setPendingCmd(cmd);
        setLiveStep('ready_to_confirm');
        setShowLab(false);
      } else if (cmd.clarificationMessage) {
        setLiveStep('idle');
        setBanner({ type: 'warn', text: cmd.clarificationMessage });
      }
      await refreshData();
    } catch (err) {
      setLiveStep('idle');
      setBanner({ type: 'err', text: (err as Error).message });
    } finally {
      setPhase('idle');
    }
  }

  async function submitMockTranscript(transcript: string, langOverride?: LangCode) {
    if (phase !== 'idle' || !transcript.trim()) return;
    setPhase('processing');
    setLiveStep('understanding');
    setBanner(null);
    setLastResultItems([]);
    setActiveTab('voice');
    try {
      const res = await apiFetch('/api/v1/voice/commands', {
        method: 'POST',
        body: JSON.stringify({
          mockTranscript: transcript.trim(),
          language: langOverride || activeLang,
          source: 'mock_audio',
        }),
      });
      const cmd: CommandRecord = res.data;
      if (res.mode === 'kafka') {
        setBanner({ type: 'warn', text: pack.kafkaQueued });
      } else if (cmd.status === 'ready_to_confirm') {
        setPendingCmd(cmd);
        setLiveStep('ready_to_confirm');
        setShowLab(false);
      } else if (cmd.clarificationMessage) {
        setLiveStep('idle');
        setBanner({ type: 'warn', text: cmd.clarificationMessage });
      }
      await refreshData();
    } catch (err) {
      setLiveStep('idle');
      setBanner({ type: 'err', text: (err as Error).message });
    } finally {
      setPhase('idle');
    }
  }

  async function uploadAudioCommand(blob: Blob, durationSec: number) {
    if (blob.size < 400) {
      setBanner({ type: 'err', text: pack.noAudio });
      setPhase('idle');
      setLiveStep('idle');
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      setBanner({ type: 'err', text: pack.fileTooLarge });
      setPhase('idle');
      setLiveStep('idle');
      return;
    }

    setPhase('processing');
    setLiveStep('understanding');
    setBanner(null);
    setLastResultItems([]);

    try {
      const fd = new FormData();
      const ext = getAudioExtension(blob.type);
      fd.append('audio', blob, `command.${ext}`);
      fd.append('language', activeLang);
      fd.append('durationSec', String(Math.min(MAX_DURATION_SEC, Math.max(1, durationSec))));
      fd.append('source', 'audio');

      const res = await apiFetch('/api/v1/voice/commands', { method: 'POST', body: fd });
      const cmd: CommandRecord = res.data;

      if (res.mode === 'kafka') {
        setBanner({ type: 'warn', text: pack.kafkaQueued });
      } else if (cmd.status === 'ready_to_confirm') {
        setPendingCmd(cmd);
        setLiveStep('ready_to_confirm');
      } else if (cmd.clarificationMessage) {
        setLiveStep('idle');
        setBanner({ type: 'warn', text: cmd.clarificationMessage });
      }
      await refreshData();
    } catch (err) {
      setLiveStep('idle');
      setBanner({ type: 'err', text: (err as Error).message || pack.noAudio });
    } finally {
      setPhase('idle');
    }
  }

  function cleanupAudioMeter() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }

  function stopRecording() {
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    cleanupAudioMeter();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  }

  async function toggleMic() {
    if (phase === 'processing') return;
    if (phase === 'recording') {
      stopRecording();
      return;
    }

    setBanner(null);
    setLastResultItems([]);

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setBanner({ type: 'err', text: pack.micInsecure });
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setBanner({ type: 'err', text: pack.micNotFound });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        audioCtxRef.current = ctx;
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setMicLevel(Math.min(100, Math.round((avg / 80) * 100)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // optional
      }

      const mimeType = getBestAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const startedAt = Date.now();
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        cleanupAudioMeter();
        const duration = Math.round((Date.now() - startedAt) / 1000);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        void uploadAudioCommand(blob, duration);
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setPhase('recording');
      setLiveStep('listening');

      autoStopRef.current = setTimeout(() => stopRecording(), MAX_DURATION_SEC * 1000);
    } catch (err) {
      setPhase('idle');
      setLiveStep('idle');
      setBanner({ type: 'err', text: describeMicError(err, pack) });
    }
  }

  async function handleConfirm() {
    if (!pendingCmd) return;
    setBanner(null);
    try {
      const res = await apiFetch(`/api/v1/voice/commands/${pendingCmd.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPendingCmd(null);
      setLiveStep('done');
      const items = (res.results || []) as {
        type?: string;
        ok?: boolean;
        message: string;
        data?: InvoiceRecord & { payment?: PaymentRecord };
      }[];
      setLastResultItems(items);
      setBanner({ type: 'ok', text: pack.doneMessage });

      // Highlight money added when a payment is received!
      const paidItem = items.find((i) => i.type === 'RECORD_PAYMENT' && i.data?.payment?.amount);
      if (paidItem?.data?.payment) {
        setMoneyToast(`💰 +Rs. ${Number(paidItem.data.payment.amount).toLocaleString()} added to your balance!`);
        setTimeout(() => setMoneyToast(''), 5500);
      }

      await refreshData();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
      await refreshData();
    }
  }

  async function handleCancel() {
    if (!pendingCmd) return;
    try {
      await apiFetch(`/api/v1/voice/commands/${pendingCmd.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPendingCmd(null);
      setLiveStep('idle');
      setBanner({ type: 'warn', text: pack.cancelledMessage });
      await refreshData();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleSelectCustomer(actionIndex: number, customerId: string) {
    if (!pendingCmd) return;
    setCustomerAddError('');
    const res = await apiFetch(`/api/v1/voice/commands/${pendingCmd.id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ actionIndex, customerId }),
    });
    setPendingCmd(res.data);
  }

  async function handleAddCustomer(actionIndex: number, name: string) {
    if (!pendingCmd || !newCustPhone.trim()) return;
    setCustomerAddError('');
    if (!/^03\d{9}$/.test(newCustPhone.trim())) {
      setCustomerAddError('Enter a valid 11-digit Pakistani phone number starting with 03 (e.g. 03001234567).');
      return;
    }
    try {
      const res = await apiFetch(`/api/v1/voice/commands/${pendingCmd.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ actionIndex, newCustomer: { name, phone: newCustPhone.trim() } }),
      });
      setPendingCmd(res.data);
      setNewCustPhone('');
      setCustomerAddError('');
      setBanner({ type: 'ok', text: `${name} added! Now tap Confirm to complete this action.` });
      void refreshData();
    } catch (err) {
      const msg = (err as Error).message;
      setCustomerAddError(msg);
      setBanner({ type: 'err', text: msg });
    }
  }

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      credentials: 'include',
    }).catch(() => {});
    clearSession();
    router.push('/');
  }

  function openModal(type: 'customer' | 'invoice' | 'payment' | 'stock', prefill?: { name?: string; amount?: string; invoiceId?: string }) {
    setModalErr('');
    setMName(prefill?.name || '');
    setMPhone('');
    setMAmount(prefill?.amount || '');
    setMItem('');
    setMQty('1');
    setMUnit('packet');
    setMMethod('cash');
    setMInvoiceId(prefill?.invoiceId || '');
    setQuickModal(type);
  }

  async function submitQuickModal(e: React.FormEvent) {
    e.preventDefault();
    setModalErr('');
    setModalBusy(true);
    try {
      if (quickModal === 'customer') {
        if (!/^03\d{9}$/.test(mPhone.trim())) {
          setModalErr('Phone number must start with 03 and be exactly 11 digits (e.g. 03001234567).');
          setModalBusy(false);
          return;
        }
        await apiFetch('/api/v1/business/customers', {
          method: 'POST',
          body: JSON.stringify({ name: mName.trim(), phone: mPhone.trim() }),
        });
        setBanner({ type: 'ok', text: `Customer ${mName.trim()} added successfully.` });
      } else if (quickModal === 'invoice') {
        await apiFetch('/api/v1/business/invoices', {
          method: 'POST',
          body: JSON.stringify({
            customerName: mName.trim(),
            amount: Number(mAmount),
            item: mItem.trim() || 'General item',
            quantity: Number(mQty) || 1,
          }),
        });
        setBanner({ type: 'ok', text: `Invoice created for ${mName.trim()} (Rs. ${Number(mAmount).toLocaleString()}).` });
      } else if (quickModal === 'payment') {
        await apiFetch('/api/v1/business/payments', {
          method: 'POST',
          body: JSON.stringify({
            customerName: mName.trim(),
            amount: Number(mAmount),
            method: mMethod,
            ...(mInvoiceId ? { invoiceId: mInvoiceId } : {}),
          }),
        });
        setMoneyToast(`💰 +Rs. ${Number(mAmount).toLocaleString()} recorded from ${mName.trim()}!`);
        setTimeout(() => setMoneyToast(''), 5000);
        setBanner({ type: 'ok', text: `Payment of Rs. ${Number(mAmount).toLocaleString()} recorded.` });
      } else if (quickModal === 'stock') {
        await apiFetch('/api/v1/business/products', {
          method: 'POST',
          body: JSON.stringify({
            item: mItem.trim(),
            quantity: Number(mQty) || 1,
            unitPrice: Number(mAmount),
            unit: mUnit.trim() || 'unit',
          }),
        });
        setBanner({ type: 'ok', text: `Stock updated: ${mItem.trim()} (+${mQty} ${mUnit}).` });
      }
      setQuickModal(null);
      await refreshData();
    } catch (err) {
      setModalErr((err as Error).message || 'Action failed');
    } finally {
      setModalBusy(false);
    }
  }

  async function sendQuickReminder(customerName: string) {
    try {
      await apiFetch('/api/v1/business/reminders', {
        method: 'POST',
        body: JSON.stringify({ customerName }),
      });
      setBanner({ type: 'ok', text: `Payment reminder sent to ${customerName}.` });
      await refreshData();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
    }
  }

  function renderActionNumbers(act: ActionItem) {
    const label = pack.actions[act.type] || act.type;
    const who = act.customerName || act.name || act.recipient || '';
    const num = act.amount ?? act.unitPrice ?? '';
    return {
      icon: ACTION_EMOJI[act.type] || act.summary?.icon || '✨',
      title: label,
      amount: num !== '' ? `Rs. ${Number(num).toLocaleString()}` : '',
      sub: [who, act.item, act.message, act.quantity && act.type === 'UPDATE_STOCK' ? `×${act.quantity}` : '', act.phone]
        .filter(Boolean)
        .join(' • '),
    };
  }

  const mm = String(Math.floor(expirySec / 60)).padStart(2, '0');
  const ss = String(expirySec % 60).padStart(2, '0');
  const stepOrder = ['listening', 'understanding', 'ready_to_confirm', 'done'] as const;
  const activeStepIdx = liveStep === 'idle' ? -1 : stepOrder.indexOf(liveStep);
  const walletBalance = summary?.cashBalance ?? (summary?.todayCollected ?? 0) - (summary?.todayExpenses ?? 0);

  const navItems = [
    { id: 'voice', icon: LayoutDashboard, label: pack.tabs.voice },
    { id: 'invoices', icon: Receipt, label: pack.tabs.invoices },
    { id: 'customers', icon: Users, label: pack.tabs.customers },
    { id: 'stock', icon: Package, label: pack.tabs.stock },
    { id: 'reports', icon: BarChart3, label: pack.tabs.reports },
    { id: 'activity', icon: Activity, label: pack.tabs.activity },
  ] as const;

  return (
    <div className="bg-wa-canvas min-h-screen pb-20 lg:pb-10" dir={pack.dir}>
      {/* Live Money-Received Floating Toast */}
      {moneyToast && (
        <div className="fixed left-1/2 top-5 z-50 -translate-x-1/2 rounded-full bg-[#005c4b] px-5 py-2.5 text-sm font-extrabold text-[#d9fdd3] shadow-2xl ring-2 ring-[#25d366]" dir="ltr">
          {moneyToast}
        </div>
      )}

      {/* TOP CURVED WHATSAPP BUSINESS HERO BAND (Completely distinct from sidebar layout!) */}
      <header className="wa-hero-band text-white shadow-lg">
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6 lg:pb-20">
          {/* Row 1: Brand + Centered Horizontal Pill Nav + Utilities */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Brand */}
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#25d366] text-[#073b2d] shadow-md">
                <Mic className="h-5 w-5" />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#073b2d] ${
                    connected ? 'bg-[#a7f3d0]' : 'bg-amber-400'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold tracking-tight">{biz?.name || pack.nativeName}</h1>
                <p className="text-[11px] font-semibold text-emerald-100/80">
                  آواز بزنس · {pack.nativeName}
                </p>
              </div>
            </div>

            {/* Desktop Horizontal Floating Pill Navigation */}
            <nav className="hidden items-center gap-1 rounded-full border border-white/15 bg-black/15 p-1 backdrop-blur lg:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? 'bg-[#25d366] text-[#073b2d] shadow-sm'
                        : 'text-emerald-50/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLab((v) => !v)}
                aria-label="Demo & Test Mode"
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                  showLab
                    ? 'bg-[#25d366] text-[#073b2d] shadow-md'
                    : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                <span className="hidden sm:inline" dir="ltr">
                  Voice Notes
                </span>
              </button>

              <label className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white">
                <Globe className="h-3.5 w-3.5 text-[#a7f3d0]" />
                <select
                  aria-label="Language"
                  value={activeLang}
                  onChange={(e) => void changeLanguage(e.target.value as LangCode)}
                  className="cursor-pointer bg-transparent text-xs font-bold text-white outline-none"
                >
                  {LANG_LIST.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#073b2d] text-white">
                      {l.nativeName}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label={pack.logout}
                className="rounded-full border border-white/20 bg-white/10 p-2 text-emerald-50 transition hover:border-rose-300/60 hover:bg-rose-500/30"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Row 2: Compact Greeting + Cache Status Pill */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-100/90">
            <p className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-[#25d366]" />
              <span>السلام علیکم!</span>
              <span className="opacity-75">· {pack.speakNow}</span>
            </p>
            {cacheMeta && (
              <span className="rounded-full border border-white/15 bg-black/15 px-3 py-1 text-[11px] text-[#a7f3d0]" dir="ltr">
                {cacheMeta.source === 'cache' ? '⚡ Redis HIT' : '● Live DB'} · {cacheMeta.durationMs ?? 0}ms
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto -mt-12 max-w-7xl space-y-5 px-4 sm:px-6 lg:-mt-14">
        {/* OVERLAPPING 4-CARD KPI DECK (Wallet Balance in Bright WhatsApp Green!) */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {/* Card 1: Total Wallet Balance (GOES UP whenever someone sends money!) */}
          <div className="kpi-wallet-green rounded-3xl p-5 text-white shadow-xl shadow-emerald-950/15 transition hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-50/90">{pack.walletBalance}</span>
              <span className="rounded-xl bg-white/20 p-2">
                <Wallet className="h-4 w-4 text-white" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl" dir="ltr">
              Rs {walletBalance.toLocaleString()}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-emerald-50/85" dir="ltr">
              In: Rs {(summary?.totalCollected ?? 0).toLocaleString()} · Out: Rs {(summary?.totalExpenses ?? 0).toLocaleString()}
            </p>
          </div>

          {/* Card 2: Today's Sales */}
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-md shadow-emerald-950/5 transition hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#54656f]">{pack.todaySales}</span>
              <span className="rounded-xl bg-[#e7f8ef] p-2 text-[#008069]">
                <TrendingUp className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-[#073b2d] sm:text-3xl" dir="ltr">
              Rs {(summary?.todaySales ?? 0).toLocaleString()}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#54656f]">
              {summary?.todayInvoices ?? 0} {pack.tabs.invoices}
            </p>
          </div>

          {/* Card 3: Today's Collected */}
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-md shadow-emerald-950/5 transition hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#54656f]">{pack.todayCollected}</span>
              <span className="rounded-xl bg-[#d9fdd3] p-2 text-[#00a884]">
                <ArrowDownLeft className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-[#008069] sm:text-3xl" dir="ltr">
              Rs {(summary?.todayCollected ?? 0).toLocaleString()}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#00a884]">
              +{summary?.todayPayments ?? 0} {pack.paidLabel}
            </p>
          </div>

          {/* Card 4: Pending Dues */}
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-md shadow-emerald-950/5 transition hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#54656f]">{pack.pendingDues}</span>
              <span className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-[#073b2d] sm:text-3xl" dir="ltr">
              Rs {(summary?.pendingDues ?? 0).toLocaleString()}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-amber-700">
              {summary?.unpaidInvoices ?? 0} {pack.invoiceStatuses.unpaid} · {summary?.customerCount ?? 0} {pack.tabs.customers}
            </p>
          </div>
        </section>

        {/* Full 6-Language Lab & Viva Trace Drawer (toggled by top Voice Notes button) */}
        {showLab && (
          <section
            className="space-y-4 rounded-3xl border border-[#ccebdd] bg-white p-5 shadow-xl shadow-emerald-950/5"
            dir="ltr"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#073b2d]">
                  <Sparkles className="h-4 w-4 text-[#00a884]" />
                  <span>6-Language Voice Notes Library & Pipeline Tester (Task 1 #4)</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#54656f]">
                  Pick any language below, click ▶ to listen, or click <strong>Run</strong> to send the voice note directly through the AI pipeline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLab(false)}
                className="rounded-lg bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LANG_LIST.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLabLang(l.code)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    labLang === l.code
                      ? 'bg-[#005c4b] text-white shadow-sm'
                      : 'bg-[#eef3f0] text-[#54656f] hover:bg-[#dde5e0]'
                  }`}
                >
                  {l.englishName} · {l.nativeName}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {labPack.sampleCommands.map((sc, i) => {
                const key = `lab-${labLang}-${i}`;
                return (
                  <VoiceNoteCard
                    key={key}
                    note={sc}
                    playing={playingNoteKey === key}
                    disabled={phase !== 'idle'}
                    onPlay={() => playVoiceNote(sc, labLang, key)}
                    onRun={() => void runVoiceNoteAudio(sc, labLang)}
                  />
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitMockTranscript(customText, labLang);
                setCustomText('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder={`Type any ${labPack.englishName} / Roman Urdu / English command (e.g. "Ahmed sent me 2000")...`}
                className="flex-1 rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-xs font-medium text-[#073b2d] focus:border-[#00a884] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00a884]/15"
              />
              <button
                type="submit"
                disabled={phase !== 'idle' || !customText.trim()}
                className="rounded-xl bg-[#005c4b] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0a3d2b] disabled:opacity-40"
              >
                Test Pipeline
              </button>
            </form>

            {history.length > 0 && (
              <div className="border-t border-[#dde5e0] pt-3">
                <p className="mb-2 text-xs font-extrabold text-[#073b2d]">4-Stage AI Pipeline Logs (Viva Inspector)</p>
                <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto md:grid-cols-2">
                  {history.slice(0, 6).map((c) => (
                    <div key={c.id} className="rounded-xl border border-[#dde5e0] bg-[#f7faf8] p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold text-[#073b2d]">{c.transcript || '(empty)'}</span>
                        <span className="shrink-0 rounded-full bg-[#e7f8ef] px-2 py-0.5 text-[10px] font-bold text-[#008069]">
                          {c.status}
                        </span>
                      </div>
                      <PipelineTrace cmd={c} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* MAIN DASHBOARD TAB: CLEAN VOICE STUDIO + VOICE NOTES + ANALYTICS (NO CHAT THREAD) */}
        {activeTab === 'voice' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* MAIN PANE (7 cols): Clean Voice Recording Studio */}
              <div className="space-y-4 lg:col-span-7">
                <section className="relative overflow-hidden rounded-3xl border border-[#d6e9df] bg-white p-6 shadow-lg shadow-emerald-950/5 sm:p-8">
                  <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#25d366]/10 blur-3xl" />
                  <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#00a884]/10 blur-3xl" />

                  {/* Top Row: Speaker Language Dropdown + Live Status Badge */}
                  <div className="relative flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 rounded-2xl border border-[#ccebdd] bg-[#f2fbf6] px-3.5 py-2 text-xs font-bold text-[#0a3d2b] shadow-sm">
                      <Globe className="h-4 w-4 shrink-0 text-[#00a884]" />
                      <span>Speaker Language:</span>
                      <select
                        aria-label="Speaker Language"
                        value={activeLang}
                        onChange={(e) => void changeLanguage(e.target.value as LangCode)}
                        className="cursor-pointer rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#005c4b] outline-none ring-1 ring-[#ccebdd] focus:ring-2 focus:ring-[#00a884]"
                      >
                        {LANG_LIST.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.nativeName} — {l.englishName}
                          </option>
                        ))}
                      </select>
                    </label>

                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ccebdd] bg-[#f2fbf6] px-3 py-1.5 text-xs font-bold text-[#0a3d2b]">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          phase === 'recording'
                            ? 'animate-ping bg-rose-500'
                            : phase === 'processing'
                              ? 'animate-pulse bg-amber-500'
                              : 'bg-[#25d366]'
                        }`}
                      />
                      <span>
                        {phase === 'recording'
                          ? pack.steps.listening
                          : phase === 'processing'
                            ? pack.steps.understanding
                            : liveStep === 'ready_to_confirm'
                              ? pack.steps.confirm
                              : connected
                                ? 'Ready'
                                : 'Connecting'}
                      </span>
                    </span>
                  </div>

                  {/* Center Big Mic Button + Waveform */}
                  <div className="relative mt-8 flex flex-col items-center text-center">
                    <button
                      type="button"
                      onClick={() => void toggleMic()}
                      disabled={phase === 'processing'}
                      aria-label={phase === 'recording' ? pack.tapToStop : pack.speakNow}
                      className={`group flex h-32 w-32 items-center justify-center rounded-full text-white transition duration-200 active:scale-95 disabled:opacity-60 sm:h-36 sm:w-36 ${
                        phase === 'recording'
                          ? 'mic-orb-recording bg-gradient-to-br from-[#ef4444] to-[#dc2626]'
                          : phase === 'processing'
                            ? 'bg-gradient-to-br from-amber-400 to-orange-500 shadow-xl shadow-amber-500/30 ring-[12px] ring-amber-100'
                            : 'mic-orb-idle bg-gradient-to-br from-[#008069] via-[#00a884] to-[#25d366] hover:scale-105'
                      }`}
                    >
                      {phase === 'recording' ? (
                        <Square className="h-11 w-11 rounded-sm fill-white" />
                      ) : (
                        <Mic className="h-14 w-14 transition group-hover:scale-110" />
                      )}
                    </button>

                    {/* Crisp Emerald Waveform Equalizer Bars */}
                    <div className="mt-7 flex h-9 items-center justify-center gap-1.5" dir="ltr">
                      {[12, 18, 28, 20, 32, 22, 16, 26, 18, 12].map((baseH, i) => (
                        <span
                          key={i}
                          className={`w-1.5 rounded-full transition-all duration-150 ${
                            phase === 'recording'
                              ? 'voice-wave-bar bg-gradient-to-t from-[#008069] to-[#25d366]'
                              : 'voice-wave-idle bg-[#00a884]/65'
                          }`}
                          style={{
                            height: `${
                              phase === 'recording'
                                ? Math.max(8, Math.min(36, (micLevel || 48) * (0.4 + (i % 3) * 0.25)))
                                : baseH * 0.72
                            }px`,
                            animationDelay: `${(i % 5) * 0.1}s`,
                          }}
                        />
                      ))}
                    </div>

                    <p className="mt-4 text-lg font-extrabold text-[#073b2d]">
                      {phase === 'recording'
                        ? pack.tapToStop
                        : phase === 'processing'
                          ? pack.understanding
                          : pack.speakNow}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#8696a0]" dir="ltr">
                      {phase === 'recording'
                        ? `● 0:${String(recSeconds).padStart(2, '0')} / 0:30 · Speak clearly near mic`
                        : `${pack.englishName} · ${pack.maxDurationHint}`}
                    </p>

                    {/* Upload Audio File button (for pre-recorded testing) */}
                    <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#ccebdd] bg-[#f2fbf6] px-3.5 py-1.5 text-[11px] font-bold text-[#005c4b] transition hover:bg-[#d9fdd3]" dir="ltr">
                      <span>📎 Upload Audio Test</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        disabled={phase !== 'idle'}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadAudioCommand(file, 5);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>

                    {/* 4-Step Pipeline Progress Strip */}
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                      {stepOrder.map((st, idx) => {
                        const label =
                          st === 'listening'
                            ? pack.steps.listening
                            : st === 'understanding'
                              ? pack.steps.understanding
                              : st === 'ready_to_confirm'
                                ? pack.steps.confirm
                                : pack.steps.done;
                        const active = idx <= activeStepIdx;
                        return (
                          <span
                            key={st}
                            className={`rounded-full px-3.5 py-1 text-[11px] font-bold transition ${
                              active
                                ? 'bg-[#005c4b] text-white shadow-sm'
                                : 'bg-[#eef3f0] text-[#8696a0]'
                            }`}
                          >
                            {idx + 1}. {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Status Banner */}
                {banner && (
                  <div
                    role={banner.type === 'err' ? 'alert' : 'status'}
                    className={`rounded-2xl p-4 text-center text-sm font-bold shadow-sm ${
                      banner.type === 'ok'
                        ? 'bg-[#e7f8ef] text-[#005c4b] ring-1 ring-[#ccebdd]'
                        : banner.type === 'warn'
                          ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'
                          : 'bg-rose-50 text-rose-900 ring-1 ring-rose-200'
                    }`}
                  >
                    {banner.type === 'ok' ? '✅ ' : banner.type === 'warn' ? '⚠️ ' : '❌ '}
                    {banner.text}
                  </div>
                )}

                {/* Execution Receipt Card */}
                {lastResultItems.length > 0 && (
                  <section className="space-y-2.5 rounded-3xl border border-[#ccebdd] bg-gradient-to-br from-[#e7f8ef] to-white p-5 shadow-md">
                    <p className="text-xs font-extrabold text-[#008069]">✅ {pack.resultTitle}</p>
                    {lastResultItems.map((item, i) => (
                      <p
                        key={i}
                        className="rounded-xl bg-white px-3.5 py-2.5 text-sm font-bold text-[#073b2d] shadow-sm ring-1 ring-[#dde5e0]"
                        dir="ltr"
                      >
                        {item.message}
                      </p>
                    ))}
                  </section>
                )}

                {/* Mandatory Confirmation Card */}
                {pendingCmd && (
                  <section className="overflow-hidden rounded-3xl border-2 border-[#00a884] bg-white shadow-2xl shadow-emerald-950/15">
                    <div className="flex items-center justify-between bg-[#005c4b] px-5 py-3.5 text-sm font-bold text-white">
                      <span>{pack.confirmTitle}</span>
                      <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold" dir="ltr">
                        ⌛ {mm}:{ss}
                      </span>
                    </div>

                    <div className="space-y-3.5 p-5">
                      <div className="rounded-2xl bg-[#f2fbf6] p-3.5 text-base font-semibold text-[#073b2d] ring-1 ring-[#ccebdd]">
                        “{pendingCmd.transcript}”
                      </div>

                      {pendingCmd.actions.map((act, idx) => {
                        const info = renderActionNumbers(act);
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between rounded-2xl bg-[#f2fbf6] p-4 ring-1 ring-[#ccebdd]"
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-4xl">{info.icon}</span>
                              <div>
                                <p className="text-lg font-extrabold text-[#073b2d]">{info.title}</p>
                                {info.sub && <p className="text-sm font-semibold text-[#54656f]">{info.sub}</p>}
                              </div>
                            </div>
                            {info.amount && (
                              <p className="text-xl font-extrabold text-[#008069]" dir="ltr">
                                {info.amount}
                              </p>
                            )}
                          </div>
                        );
                      })}

                      {pendingCmd.ambiguityOptions && pendingCmd.ambiguityOptions.length > 0 && (
                        <div className="space-y-3 rounded-2xl bg-amber-50 p-4 ring-2 ring-amber-400">
                          <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-950">
                            <Users className="h-4 w-4 shrink-0" />
                            <span>{pendingCmd.clarificationMessage || pack.chooseCustomer}</span>
                          </p>
                          {pendingCmd.ambiguityOptions.map((opt) => {
                            const isNew = opt.type === 'not_found';
                            const pickList = opt.candidates.length > 0 ? opt.candidates : customers.slice(0, 6);
                            return (
                              <div key={opt.actionIndex} className="space-y-2.5">
                                {isNew && (
                                  <p className="rounded-xl bg-white/80 px-3 py-2 text-xs font-bold text-amber-900 ring-1 ring-amber-200" dir="ltr">
                                    Customer <strong>{opt.customerName}</strong> does not exist yet. Do you want to add <strong>{opt.customerName}</strong>? Enter an 11-digit phone number starting with <strong>03</strong> (e.g. <code>03001234567</code>):
                                  </p>
                                )}
                                <div className="space-y-1.5 pt-1" dir="ltr">
                                  <div className="flex gap-2">
                                    <input
                                      type="tel"
                                      inputMode="numeric"
                                      autoFocus={isNew}
                                      maxLength={11}
                                      value={newCustPhone}
                                      onChange={(e) => {
                                        setNewCustPhone(e.target.value.replace(/\D/g, '').slice(0, 11));
                                        setCustomerAddError('');
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && /^03\d{9}$/.test(newCustPhone)) {
                                          e.preventDefault();
                                          void handleAddCustomer(opt.actionIndex, opt.customerName);
                                        }
                                      }}
                                      placeholder={`${opt.customerName}'s phone (03001234567)`}
                                      className="flex-1 rounded-xl border-2 border-amber-400 bg-white px-3 py-2.5 text-sm font-semibold focus:border-[#00a884] focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleAddCustomer(opt.actionIndex, opt.customerName)}
                                      disabled={!/^03\d{9}$/.test(newCustPhone)}
                                      className="flex items-center gap-1 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-amber-700 disabled:opacity-40"
                                    >
                                      <UserPlus className="h-4 w-4" />
                                      <span>Add {opt.customerName}</span>
                                    </button>
                                  </div>
                                  {newCustPhone.length > 0 && !/^03\d{9}$/.test(newCustPhone) && (
                                    <p className="text-[11px] font-semibold text-rose-700">
                                      Enter 11 digits starting with 03 (e.g. 03001234567)
                                    </p>
                                  )}
                                  {customerAddError && (
                                    <p role="alert" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
                                      ❌ {customerAddError}
                                    </p>
                                  )}
                                </div>
                                {pickList.length > 0 && (
                                  <div className="space-y-1.5 pt-1">
                                    {isNew && (
                                      <p className="text-[11px] font-bold text-amber-800/80" dir="ltr">
                                        Or select an existing customer:
                                      </p>
                                    )}
                                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                      {pickList.map((c) => (
                                        <button
                                          key={c.id}
                                          type="button"
                                          onClick={() => void handleSelectCustomer(opt.actionIndex, c.id)}
                                          className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 text-start text-sm font-bold shadow-sm ring-1 ring-amber-300 hover:bg-amber-100/60"
                                        >
                                          <span>👤 {c.name}</span>
                                          <span className="text-[11px] text-slate-500" dir="ltr">
                                            {c.phone}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleConfirm()}
                          disabled={Boolean(pendingCmd.ambiguityOptions?.length)}
                          className="btn-wa-green flex items-center justify-center gap-2 rounded-2xl py-4 text-lg font-extrabold text-white shadow-lg shadow-emerald-600/25 transition disabled:opacity-40"
                        >
                          <Check className="h-6 w-6" />
                          <span>{pack.confirm}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancel()}
                          className="flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-4 text-lg font-extrabold text-rose-700 transition hover:bg-rose-100"
                        >
                          <X className="h-6 w-6" />
                          <span>{pack.cancel}</span>
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              {/* SIDE PANE (5 cols): 6-LANGUAGE READY VOICE NOTES (with Dropdown!) + 7-DAY BAR CHART */}
              <div className="space-y-5 lg:col-span-5">
                {/* Ready 6-Language Voice Notes Hub */}
                <section className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-md shadow-emerald-950/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#073b2d]">
                      <Headphones className="h-4 w-4 text-[#00a884]" />
                      <span>6-Language Voice Notes</span>
                    </h2>
                    <select
                      aria-label="Voice Note Language"
                      value={labLang}
                      onChange={(e) => setLabLang(e.target.value as LangCode)}
                      className="cursor-pointer rounded-xl border border-[#ccebdd] bg-[#f2fbf6] px-3 py-1.5 text-xs font-extrabold text-[#005c4b] outline-none focus:ring-2 focus:ring-[#00a884]"
                    >
                      {LANG_LIST.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeName} — {l.englishName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Scrollable Voice Note Bubbles */}
                  <div className="mt-3 max-h-[295px] space-y-2.5 overflow-y-auto pr-0.5">
                    {labPack.sampleCommands.map((sc, i) => {
                      const key = `dash-${labLang}-${i}`;
                      return (
                        <VoiceNoteCard
                          key={key}
                          note={sc}
                          playing={playingNoteKey === key}
                          disabled={phase !== 'idle'}
                          onPlay={() => playVoiceNote(sc, labLang, key)}
                          onRun={() => void runVoiceNoteAudio(sc, labLang)}
                        />
                      );
                    })}
                  </div>
                </section>

                {/* 7-Day Grouped Bar Chart */}
                <section className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-md shadow-emerald-950/5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#073b2d]">
                      <BarChart3 className="h-4 w-4 text-[#00a884]" />
                      <span>{pack.sevenDaysTitle}</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="rounded-lg bg-[#e7f8ef] px-2.5 py-1 text-xs font-bold text-[#008069] hover:bg-[#d9fdd3]"
                    >
                      {pack.tabs.reports}
                    </button>
                  </div>
                  <SalesBarsChart
                    data={summary?.last7Days || []}
                    salesLabel={pack.salesLegend}
                    collectedLabel={pack.collectedLegend}
                  />
                </section>
              </div>
            </div>

            {/* Quick Actions Strip (Practical manual shortcuts alongside voice) */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" dir="ltr">
              <button
                type="button"
                onClick={() => openModal('invoice')}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#ccebdd] bg-white px-4 py-3.5 text-xs font-extrabold text-[#073b2d] shadow-sm transition hover:border-[#00a884] hover:bg-[#f2fbf6]"
              >
                <Receipt className="h-4 w-4 text-[#00a884]" />
                <span>+ New Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => openModal('payment')}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#ccebdd] bg-white px-4 py-3.5 text-xs font-extrabold text-[#073b2d] shadow-sm transition hover:border-[#00a884] hover:bg-[#f2fbf6]"
              >
                <Wallet className="h-4 w-4 text-[#008069]" />
                <span>+ Record Payment</span>
              </button>
              <button
                type="button"
                onClick={() => openModal('customer')}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#ccebdd] bg-white px-4 py-3.5 text-xs font-extrabold text-[#073b2d] shadow-sm transition hover:border-[#00a884] hover:bg-[#f2fbf6]"
              >
                <UserPlus className="h-4 w-4 text-amber-600" />
                <span>+ Add Customer</span>
              </button>
              <button
                type="button"
                onClick={() => openModal('stock')}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#ccebdd] bg-white px-4 py-3.5 text-xs font-extrabold text-[#073b2d] shadow-sm transition hover:border-[#00a884] hover:bg-[#f2fbf6]"
              >
                <Package className="h-4 w-4 text-emerald-600" />
                <span>+ Add Stock</span>
              </button>
            </section>

            {/* Bottom Compact Strip: Today's Expenses */}
            <div className="flex items-center justify-between rounded-3xl border border-[#dde5e0] bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                  <ArrowUpRight className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#54656f]">{pack.todayExpenses}</p>
                  <p className="text-lg font-extrabold text-[#073b2d]" dir="ltr">
                    Rs {(summary?.todayExpenses ?? 0).toLocaleString()}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#8696a0]" dir="ltr">
                {expenses.length} payouts
              </span>
            </div>
          </div>
        )}

        {activeTab === 'invoices' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dde5e0] bg-white p-3.5 shadow-sm" dir="ltr">
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'unpaid', 'partly_paid', 'paid'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setInvFilter(st)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      invFilter === st ? 'bg-[#005c4b] text-white' : 'bg-[#eef3f0] text-[#54656f] hover:bg-[#dde5e0]'
                    }`}
                  >
                    {st === 'all' ? 'All' : st === 'partly_paid' ? 'Partly Paid' : st.charAt(0).toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>
              <div className="flex flex-1 items-center gap-2 sm:flex-none">
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Search invoice or customer..."
                  className="w-full rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3 py-1.5 text-xs font-semibold outline-none focus:border-[#00a884] sm:w-52"
                />
                <button
                  type="button"
                  onClick={() => openModal('invoice')}
                  className="shrink-0 rounded-xl bg-[#008069] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#005c4b]"
                >
                  + Bill
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {invoices
              .filter((inv) => invFilter === 'all' || inv.status === invFilter)
              .filter(
                (inv) =>
                  !invSearch.trim() ||
                  inv.customerName.toLowerCase().includes(invSearch.toLowerCase()) ||
                  inv.invoiceNumber.toLowerCase().includes(invSearch.toLowerCase())
              )
              .length === 0 && (
              <div className="col-span-full rounded-3xl border border-[#dde5e0] bg-white p-10 text-center text-sm font-bold text-[#8696a0] shadow-sm">
                {pack.emptyInvoices}
              </div>
            )}
            {invoices
              .filter((inv) => invFilter === 'all' || inv.status === invFilter)
              .filter(
                (inv) =>
                  !invSearch.trim() ||
                  inv.customerName.toLowerCase().includes(invSearch.toLowerCase()) ||
                  inv.invoiceNumber.toLowerCase().includes(invSearch.toLowerCase())
              )
              .map((inv) => {
              const due = Math.max(0, inv.total - inv.paidAmount);
              const pct = inv.total > 0 ? Math.min(100, Math.round((inv.paidAmount / inv.total) * 100)) : 0;
              return (
                <div
                  key={inv.id}
                  className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-sm transition hover:border-[#25d366] hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-extrabold text-[#073b2d]" dir="ltr">
                      🧾 {inv.invoiceNumber}
                    </p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${INV_STATUS_STYLE[inv.status] || 'bg-slate-100 text-slate-700'}`}>
                      {pack.invoiceStatuses[inv.status] || inv.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[#008069]">👤 {inv.customerName}</p>
                  {inv.items?.length > 0 && (
                    <div className="mt-2.5 space-y-1 rounded-xl bg-[#f2fbf6] p-2.5 text-xs text-[#073b2d]" dir="ltr">
                      {inv.items.map((it, i) => (
                        <div key={i} className="flex justify-between">
                          <span>
                            {it.item} × {it.quantity}
                          </span>
                          <span className="font-bold">Rs. {it.lineTotal.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#dde5e0]" dir="ltr">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#008069] to-[#25d366]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs font-bold" dir="ltr">
                    <span className="text-[#8696a0]">{fmtDate(inv.issuedAt)}</span>
                    <span className="text-[#073b2d]">Rs. {inv.total.toLocaleString()}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[#008069]">
                      {pack.paidLabel}: <span dir="ltr">Rs. {inv.paidAmount.toLocaleString()}</span>
                    </span>
                    <span className="text-amber-700">
                      {pack.balanceLabel}: <span dir="ltr">Rs. {due.toLocaleString()}</span>
                    </span>
                  </div>
                  {due > 0 && (
                    <button
                      type="button"
                      onClick={() => openModal('payment', { name: inv.customerName, amount: String(due), invoiceId: inv.id })}
                      className="mt-3 w-full rounded-xl bg-[#e7f8ef] py-2 text-xs font-extrabold text-[#005c4b] transition hover:bg-[#d9fdd3]"
                      dir="ltr"
                    >
                      💰 Record Payment (Rs. {due.toLocaleString()})
                    </button>
                  )}
                </div>
              );
            })}
            </div>
          </section>
        )}

        {activeTab === 'customers' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dde5e0] bg-white p-3.5 shadow-sm" dir="ltr">
              <input
                type="text"
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                placeholder="Search customer name or phone..."
                className="flex-1 rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3 py-1.5 text-xs font-semibold outline-none focus:border-[#00a884] sm:max-w-xs"
              />
              <button
                type="button"
                onClick={() => openModal('customer')}
                className="rounded-xl bg-[#008069] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#005c4b]"
              >
                + Add Customer
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {customers.filter(
              (c) =>
                !custSearch.trim() ||
                c.name.toLowerCase().includes(custSearch.toLowerCase()) ||
                c.phone.includes(custSearch.trim())
            ).length === 0 && (
              <div className="col-span-full rounded-3xl border border-[#dde5e0] bg-white p-10 text-center text-sm font-bold text-[#8696a0] shadow-sm">
                {pack.emptyCustomers}
              </div>
            )}
            {customers
              .filter(
                (c) =>
                  !custSearch.trim() ||
                  c.name.toLowerCase().includes(custSearch.toLowerCase()) ||
                  c.phone.includes(custSearch.trim())
              )
              .map((c) => {
              const due = invoices
                .filter((inv) => inv.customerPhone === c.phone && inv.status !== 'paid')
                .reduce((s, inv) => s + Math.max(0, inv.total - inv.paidAmount), 0);
              return (
                <div
                  key={c.id}
                  className="space-y-3 rounded-3xl border border-[#dde5e0] bg-white p-4 shadow-sm transition hover:border-[#25d366]"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7f8ef] text-lg font-extrabold text-[#008069]">
                        {c.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-base font-extrabold text-[#073b2d]">{c.name}</p>
                        <p className="text-xs font-semibold text-[#54656f]" dir="ltr">
                          {c.phone}
                        </p>
                      </div>
                    </div>
                    <p className={`text-sm font-extrabold ${due > 0 ? 'text-amber-700' : 'text-[#008069]'}`} dir="ltr">
                      Rs. {due.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2" dir="ltr">
                    <button
                      type="button"
                      onClick={() => openModal('invoice', { name: c.name })}
                      className="flex-1 rounded-xl bg-[#f2fbf6] py-1.5 text-[11px] font-bold text-[#005c4b] ring-1 ring-[#ccebdd] hover:bg-[#d9fdd3]"
                    >
                      🧾 Send Bill
                    </button>
                    {due > 0 && (
                      <button
                        type="button"
                        onClick={() => void sendQuickReminder(c.name)}
                        className="flex-1 rounded-xl bg-amber-50 py-1.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                      >
                        🔔 Remind
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          </section>
        )}

        {activeTab === 'stock' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-[#dde5e0] bg-white p-3.5 shadow-sm" dir="ltr">
              <p className="text-xs font-bold text-[#54656f]">{products.length} products in inventory</p>
              <button
                type="button"
                onClick={() => openModal('stock')}
                className="rounded-xl bg-[#008069] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#005c4b]"
              >
                + Add / Update Stock
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {products.length === 0 && (
              <div className="col-span-full rounded-3xl border border-[#dde5e0] bg-white p-10 text-center text-sm font-bold text-[#8696a0] shadow-sm">
                {pack.emptyStock}
              </div>
            )}
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-3xl border border-[#dde5e0] bg-white p-4 shadow-sm transition hover:border-[#25d366]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7f8ef] text-xl">
                    📦
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-base font-extrabold capitalize text-[#073b2d]">{p.name}</p>
                      {p.stock <= 10 && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">
                          Low
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#54656f]" dir="ltr">
                      {p.stock} {p.unit}
                    </p>
                  </div>
                </div>
                <p className="text-base font-extrabold text-[#008069]" dir="ltr">
                  Rs. {p.price.toLocaleString()}
                </p>
              </div>
            ))}
            </div>
          </section>
        )}

        {activeTab === 'reports' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#073b2d]">
                <BarChart3 className="h-4 w-4 text-[#00a884]" />
                <span>{pack.sevenDaysTitle}</span>
              </h2>
              <SalesBarsChart
                data={summary?.last7Days || []}
                salesLabel={pack.salesLegend}
                collectedLabel={pack.collectedLegend}
              />
            </section>
            <section className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-extrabold text-[#073b2d]">💰 Payments Received & 💸 Expenses</h2>
              <div className="space-y-2" dir="ltr">
                {payments.slice(0, 8).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-[#e7f8ef] px-3.5 py-2.5 text-xs font-bold text-[#073b2d]"
                  >
                    <span>
                      💰 {p.customerName} ({p.invoiceNumber})
                    </span>
                    <span className="text-[#008069]">+Rs. {p.amount.toLocaleString()}</span>
                  </div>
                ))}
                {expenses.slice(0, 8).map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-[#073b2d]"
                  >
                    <span>
                      💸 {e.recipient} ({e.category})
                    </span>
                    <span className="text-rose-700">-Rs. {e.amount.toLocaleString()}</span>
                  </div>
                ))}
                {payments.length === 0 && expenses.length === 0 && (
                  <p className="py-8 text-center text-sm text-[#8696a0]">No payments or expenses yet.</p>
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'activity' && (
          <section className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-[#073b2d]">
              <Activity className="h-5 w-5 text-[#00a884]" />
              <span>{pack.history}</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {history.map((c) => (
                <div key={c.id} className="rounded-2xl border border-[#dde5e0] bg-[#f7faf8] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#073b2d]">{c.transcript || '🎤'}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[c.status] || 'bg-slate-200 text-slate-700'}`}>
                      {pack.statuses[c.status] || c.status}
                    </span>
                  </div>
                  {c.resultSummary && c.resultSummary.length > 0 && (
                    <div className="mt-2 space-y-1" dir="ltr">
                      {c.resultSummary.map((rs, idx) => (
                        <p key={idx} className="rounded-lg bg-[#e7f8ef] px-2.5 py-1 text-xs font-semibold text-[#005c4b]">
                          {rs.message}
                        </p>
                      ))}
                    </div>
                  )}
                  {c.clarificationMessage && c.status !== 'done' && (
                    <p className="mt-1.5 text-xs font-semibold text-amber-800">{c.clarificationMessage}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Quick Action Modal (Add Customer / New Invoice / Record Payment / Add Stock) */}
      {quickModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm" dir="ltr">
          <form
            onSubmit={(e) => void submitQuickModal(e)}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-[#ccebdd] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#073b2d]">
                {quickModal === 'customer' && '👤 Add New Customer'}
                {quickModal === 'invoice' && '🧾 Create New Invoice'}
                {quickModal === 'payment' && '💰 Record Payment'}
                {quickModal === 'stock' && '📦 Add / Update Stock'}
              </h3>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="rounded-lg bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(quickModal === 'customer' || quickModal === 'invoice' || quickModal === 'payment') && (
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Customer name (e.g. Hashir)"
                className="w-full rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
              />
            )}

            {quickModal === 'customer' && (
              <div className="space-y-1">
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={11}
                  value={mPhone}
                  onChange={(e) => {
                    setMPhone(e.target.value.replace(/\D/g, '').slice(0, 11));
                    setModalErr('');
                  }}
                  placeholder="Phone (11 digits starting with 03, e.g. 03001234567)"
                  className="w-full rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
                />
                {mPhone.length > 0 && !/^03\d{9}$/.test(mPhone) && (
                  <p className="text-[11px] font-semibold text-rose-700">
                    Must start with 03 and be exactly 11 digits ({mPhone.length}/11)
                  </p>
                )}
              </div>
            )}

            {(quickModal === 'invoice' || quickModal === 'stock') && (
              <input
                type="text"
                required={quickModal === 'stock'}
                value={mItem}
                onChange={(e) => setMItem(e.target.value)}
                placeholder={quickModal === 'stock' ? 'Item name (e.g. Tea)' : 'Item (optional, e.g. Sewing machine)'}
                className="w-full rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
              />
            )}

            {(quickModal === 'invoice' || quickModal === 'payment' || quickModal === 'stock') && (
              <input
                type="number"
                required
                min="1"
                value={mAmount}
                onChange={(e) => setMAmount(e.target.value)}
                placeholder={quickModal === 'stock' ? 'Unit Price (Rs.)' : 'Amount (Rs.)'}
                className="w-full rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
              />
            )}

            {quickModal === 'stock' && (
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  required
                  min="1"
                  value={mQty}
                  onChange={(e) => setMQty(e.target.value)}
                  placeholder="Quantity"
                  className="rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
                />
                <input
                  type="text"
                  value={mUnit}
                  onChange={(e) => setMUnit(e.target.value)}
                  placeholder="Unit (packet/bag)"
                  className="rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
                />
              </div>
            )}

            {quickModal === 'payment' && (
              <select
                value={mMethod}
                onChange={(e) => setMMethod(e.target.value as 'cash' | 'bank' | 'jazzcash' | 'easypaisa')}
                className="w-full rounded-xl border border-[#d6e9df] bg-[#f7faf8] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#00a884]"
              >
                <option value="cash">Cash</option>
                <option value="jazzcash">JazzCash</option>
                <option value="easypaisa">EasyPaisa</option>
                <option value="bank">Bank Transfer</option>
              </select>
            )}

            {modalErr && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                ❌ {modalErr}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="submit"
                disabled={modalBusy}
                className="btn-wa-green rounded-xl py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
              >
                {modalBusy ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Bottom Nav Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-20 grid grid-cols-6 border-t border-[#dde5e0] bg-white/95 py-2 backdrop-blur-lg lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${
                active ? 'text-[#008069]' : 'text-[#8696a0]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
