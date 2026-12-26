'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, LogOut, Receipt, User, Wallet } from 'lucide-react';
import { apiFetch, clearSession, getStoredToken, getStoredUser } from '@/lib/api';
import { useAwaazSocket } from '@/lib/socket';

interface InvoiceLineItem {
  item: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  businessName: string;
  items?: InvoiceLineItem[];
  total: number;
  discount?: number;
  paidAmount: number;
  status: string;
  issuedAt: string;
}

interface Payment {
  id: string;
  invoiceNumber: string;
  businessName: string;
  amount: number;
  method: string;
  paidAt: string;
}

interface Reminder {
  id: string;
  businessName: string;
  amountDue: number;
  message: string;
  sentAt: string;
}

interface NotificationItem {
  id: string;
  businessName: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

function fmtDateTime(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString([], { day: '2-digit', month: 'short' })} · ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

const STATUS_BADGE: Record<string, string> = {
  paid: 'bg-[#e7f8ef] text-[#008069] ring-1 ring-[#ccebdd]',
  partly_paid: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
};

export default function CustomerPortal() {
  const router = useRouter();
  const { socket, connected } = useAwaazSocket();
  const [phone, setPhone] = useState('');
  const [totalDue, setTotalDue] = useState(0);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [liveToast, setLiveToast] = useState('');
  const [tab, setTab] = useState<'all' | 'invoices' | 'payments' | 'reminders' | 'alerts'>('all');

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch('/api/v1/customer/overview');
      setPhone(res.data.phone);
      setTotalDue(res.data.totalDue || 0);
      setInvoices(res.data.invoices || []);
      setPayments(res.data.payments || []);
      setReminders(res.data.reminders || []);
      setNotifications(res.data.notifications || []);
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
    if (!u || !token || u.role !== 'customer') {
      router.push('/');
      return;
    }
    void loadOverview();
  }, [router, loadOverview]);

  useEffect(() => {
    if (!socket) return;
    socket.on(
      'notification:new',
      (evt: { businessName?: string; invoiceNumber?: string; amount?: number; total?: number; message?: string }) => {
        setLiveToast(
          `${evt.businessName || 'Shop'}: ${
            evt.message ||
            (evt.invoiceNumber
              ? `${evt.invoiceNumber} — Rs. ${(evt.total ?? evt.amount ?? 0).toLocaleString()}`
              : `Rs. ${evt.amount || 0}`)
          }`
        );
        void loadOverview();
        setTimeout(() => setLiveToast(''), 6000);
      }
    );
    return () => {
      socket.off('notification:new');
    };
  }, [socket, loadOverview]);

  async function markRead(id: string) {
    try {
      await apiFetch(`/api/v1/customer/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch {
      // ignore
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

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="bg-wa-canvas min-h-screen">
      {/* WhatsApp Deep Forest Header Bar */}
      <header className="sticky top-0 z-20 bg-[#0b3326] text-white shadow-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#25d366] text-[#073b2d] shadow-md">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white">Customer Portal</h1>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200/80">
                <span className={`inline-block h-2 w-2 rounded-full ${connected ? 'bg-[#25d366]' : 'bg-amber-400'}`} />
                <span className="font-mono">{phone || 'Customer'}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-emerald-50 transition hover:border-rose-400/40 hover:bg-rose-500/25 hover:text-rose-100"
            aria-label="Logout"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 lg:px-6">
        {liveToast && (
          <div className="btn-wa-green flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-lg">
            <Bell className="h-4 w-4" />
            <span>{liveToast}</span>
          </div>
        )}

        {/* KPI Summary Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="kpi-forest-card rounded-3xl p-4 text-white shadow-md">
            <p className="text-xs font-semibold text-emerald-100/85">Total Pending Dues</p>
            <p className="mt-2 text-2xl font-extrabold">Rs. {totalDue.toLocaleString()}</p>
          </div>
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#54656f]">Invoices</p>
            <p className="mt-2 text-2xl font-extrabold text-[#073b2d]">{invoices.length}</p>
          </div>
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#54656f]">Payments</p>
            <p className="mt-2 text-2xl font-extrabold text-[#008069]">{payments.length}</p>
          </div>
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#54656f]">Unread Alerts</p>
            <p className="mt-2 text-2xl font-extrabold text-[#00a884]">{unreadCount}</p>
          </div>
        </section>

        {/* Pill Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#e7efea] p-1.5 ring-1 ring-[#d6e3dc]">
          {(['all', 'invoices', 'payments', 'reminders', 'alerts'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`relative flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition ${
                tab === t ? 'bg-[#0b3326] text-white shadow-sm' : 'text-[#54656f] hover:bg-white hover:text-[#073b2d]'
              }`}
            >
              <span>{t}</span>
              {t === 'alerts' && unreadCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#25d366] px-1 text-[10px] font-extrabold text-[#073b2d]">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Cards Grid */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(tab === 'all' || tab === 'invoices') &&
            invoices.map((inv) => {
              const due = Math.max(0, inv.total - inv.paidAmount);
              const pct = inv.total > 0 ? Math.min(100, Math.round((inv.paidAmount / inv.total) * 100)) : 0;
              return (
                <div
                  key={inv.id}
                  className="rounded-3xl border border-[#dde5e0] bg-white p-5 shadow-sm transition hover:border-[#ccebdd]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#008069]">
                      <Receipt className="h-4 w-4" /> {inv.businessName}
                    </p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[inv.status] || 'bg-slate-100 text-slate-700'}`}>
                      {inv.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-extrabold text-[#073b2d]">
                    {inv.invoiceNumber} — Rs. {inv.total.toLocaleString()}
                  </p>
                  {inv.items && inv.items.length > 0 && (
                    <div className="mt-2.5 space-y-1 rounded-xl bg-[#f2fbf6] px-3 py-2 text-xs text-[#54656f]">
                      {inv.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            {it.item} × {it.quantity}
                          </span>
                          <span className="font-bold text-[#073b2d]">Rs. {it.lineTotal.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#dde5e0]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#008069] to-[#25d366]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#54656f]">
                    <span>
                      Paid: Rs. {inv.paidAmount.toLocaleString()} · Due: Rs. {due.toLocaleString()}
                    </span>
                    <span className="flex items-center gap-1">
                      {fmtDateTime(inv.issuedAt)} <CheckCheck className="h-3.5 w-3.5 text-[#00a884]" />
                    </span>
                  </div>
                </div>
              );
            })}

          {(tab === 'all' || tab === 'payments') &&
            payments.map((p) => (
              <div key={p.id} className="rounded-3xl border border-[#ccebdd] bg-[#e7f8ef]/70 p-5 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#008069]">
                  <Wallet className="h-4 w-4" /> Payment Recorded ({p.method})
                </p>
                <p className="mt-2 text-lg font-extrabold text-[#073b2d]">
                  Rs. {p.amount.toLocaleString()} · {p.invoiceNumber}
                </p>
                <div className="mt-2 flex justify-between text-[11px] font-semibold text-[#005c4b]">
                  <span>{p.businessName}</span>
                  <span>{fmtDateTime(p.paidAt)}</span>
                </div>
              </div>
            ))}

          {(tab === 'all' || tab === 'reminders') &&
            reminders.map((r) => (
              <div key={r.id} className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Bell className="h-4 w-4" /> Reminder · {r.businessName}
                </p>
                <p className="mt-2 text-sm font-semibold text-[#073b2d]">{r.message}</p>
                <p className="mt-2 text-right text-[11px] text-[#54656f]">{fmtDateTime(r.sentAt)}</p>
              </div>
            ))}

          {(tab === 'alerts' || (tab === 'all' && notifications.some((n) => n.type === 'discount' || n.type === 'message' || !n.read))) &&
            notifications
              .filter((n) => (tab === 'alerts' ? true : n.type === 'discount' || n.type === 'message' || !n.read))
              .map((n) => (
                <div
                  key={n.id}
                  className={`rounded-3xl border bg-white p-5 shadow-sm ${
                    !n.read ? 'border-[#25d366] ring-1 ring-[#ccebdd]' : 'border-[#dde5e0] opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#008069]">{n.title}</p>
                      <p className="mt-1 text-sm text-[#073b2d]">{n.body}</p>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        className="shrink-0 rounded-full bg-[#e7f8ef] px-3 py-1 text-[10px] font-bold text-[#008069] ring-1 ring-[#ccebdd] hover:bg-[#d9fdd3]"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-right text-[11px] text-[#8696a0]">{fmtDateTime(n.createdAt)}</p>
                </div>
              ))}
        </section>

        {invoices.length === 0 && payments.length === 0 && reminders.length === 0 && notifications.length === 0 && (
          <div className="rounded-3xl border border-[#dde5e0] bg-white p-12 text-center text-sm font-semibold text-[#8696a0] shadow-sm">
            No invoices or notifications yet.
          </div>
        )}
      </main>
    </div>
  );
}
