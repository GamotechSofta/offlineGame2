import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../config/api';
import { clearCurrentUser, getCurrentUser, subscribeUserSession } from '../session/userSession';

const pick = (obj, keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  return '';
};

/* ───────── tiny icon components ───────── */
const IconUser = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
  </svg>
);
const IconMail = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
  </svg>
);
const IconPhone = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
  </svg>
);
const IconShield = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
  </svg>
);
const IconWallet = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a2.25 2.25 0 00-2.25-2.25H15a3 3 0 110 6h3.75A2.25 2.25 0 0021 13.5V12zm0 0V9.75a2.25 2.25 0 00-2.25-2.25h-13.5A2.25 2.25 0 003 9.75v7.5A2.25 2.25 0 005.25 19.5h13.5A2.25 2.25 0 0021 17.25V12z" />
  </svg>
);
const IconCalendar = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
  </svg>
);
const IconBank = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21v-8.25M15.75 21v-8.25M8.25 21v-8.25M3 9l9-6 9 6m-1.5 12V10.332A48.36 48.36 0 0012 9.75c-2.551 0-5.056.2-7.5.582V21M3 21h18M12 6.75h.008v.008H12V6.75z" />
  </svg>
);
const IconId = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z" />
  </svg>
);
const IconSupport = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z" />
  </svg>
);
const IconLogout = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
  </svg>
);
const IconAddFund = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
);
const IconWithdraw = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
  </svg>
);
const IconHistory = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);
const IconPassbook = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
  </svg>
);
const IconChevron = () => (
  <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
  </svg>
);
const IconBack = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
  </svg>
);
const IconCopy = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
  </svg>
);

const Profile = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => getCurrentUser());
  const [toast, setToast] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [quickStats, setQuickStats] = useState({ totalBets: 0, monthBets: 0 });

  const initialForm = useMemo(() => {
    const u = user || {};
    return {
      username: pick(u, ['username', 'name', 'fullName']),
      phone: pick(u, ['phone', 'mobile', 'mobileNumber', 'phoneNumber', 'phone_number', 'mobilenumber']),
      email: pick(u, ['email']),
      role: pick(u, ['role']),
    };
  }, [user]);

  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    setForm(initialForm);
  }, [initialForm]);

  useEffect(() => {
    const onLogout = () => {
      setUser(null);
      navigate('/login');
    };
    const onLogin = () => {
      const u = getCurrentUser();
      if (u) setUser(u);
    };
    const unsubscribe = subscribeUserSession((nextUser) => setUser(nextUser));
    window.addEventListener('userLogout', onLogout);
    window.addEventListener('userLogin', onLogin);
    return () => {
      unsubscribe();
      window.removeEventListener('userLogout', onLogout);
      window.removeEventListener('userLogin', onLogin);
    };
  }, [navigate]);

  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  useEffect(() => {
    let alive = true;
    const loadQuickStats = async () => {
      try {
        const res = await fetchWithAuth(`${API_BASE_URL}/bets/my-history`, { headers: getAuthHeaders() });
        if (res.status === 401) return;
        const data = await res.json();
        if (!alive) return;
        const rows = Array.isArray(data?.data) ? data.data : [];
        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth();
        const monthBets = rows.filter((r) => {
          const dt = r?.createdAt ? new Date(r.createdAt) : null;
          return dt && !Number.isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m;
        }).length;
        setQuickStats({ totalBets: rows.length, monthBets });
      } catch {
        if (alive) setQuickStats({ totalBets: 0, monthBets: 0 });
      }
    };
    loadQuickStats();
    return () => {
      alive = false;
    };
  }, []);

  const avatarInitial = (form.username || 'U').charAt(0).toUpperCase();

  const walletValue = useMemo(() => {
    const v = pick(user, ['wallet', 'balance', 'points', 'walletAmount', 'wallet_amount', 'amount']);
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }, [user]);

  const showToast = (msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(''), 2000);
  };

  const handleCopy = (text, label) => {
    if (!text || text === 'Not set' || text === 'N/A') return;
    navigator.clipboard?.writeText(String(text)).then(() => {
      setCopiedField(label);
      setTimeout(() => setCopiedField(''), 1500);
    });
  };

  const handleLogout = () => {
    fetch(`${API_BASE_URL}/users/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    clearCurrentUser();
    navigate('/login', { replace: true });
  };

  if (!user) return null;

  const userId = user?.id || user?._id || 'N/A';
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  const IconStatement = () => (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  );

  const handleDownloadStatement = async () => {
    try {
      const user = getCurrentUser();
      if (!user?.id && !user?._id) {
        showToast('Please log in to download statement');
        return;
      }

      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      const startDateStr = startDate.toISOString().split('T')[0];
      const endDateStr = endDate.toISOString().split('T')[0];

      const url = `${API_BASE_URL}/bets/my-statement?startDate=${startDateStr}&endDate=${endDateStr}`;
      const res = await fetchWithAuth(url);
      if (res.status === 401) return;
      if (!res.ok) {
        showToast('Failed to download statement');
        return;
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      showToast('Downloading statement...');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      showToast('Failed to download statement');
    }
  };
  void handleDownloadStatement;

  /* ───────── Quick action buttons ───────── */
  const quickActions = [
    { icon: <IconAddFund />, label: 'Add Fund', path: '/funds?tab=add-fund', color: 'from-emerald-500 to-emerald-600' },
    { icon: <IconWithdraw />, label: 'Withdraw', path: '/funds?tab=withdraw-fund', color: 'from-blue-500 to-blue-600' },
    { icon: <IconPassbook />, label: 'Passbook', path: '/passbook', color: 'from-purple-500 to-purple-600' },
    { icon: <IconHistory />, label: 'History', path: '/bet-history', color: 'from-amber-500 to-amber-600' },
  ];

  /* ───────── Info field data ───────── */
  const infoFields = [
    { icon: <IconUser />, label: 'Username', value: form.username || 'Not set', color: 'text-amber-400', copyable: true },
    { icon: <IconMail />, label: 'Email', value: form.email || 'Not set', color: 'text-amber-400', copyable: true },
    { icon: <IconPhone />, label: 'Phone', value: form.phone || 'Not set', color: 'text-amber-400', copyable: true },
  ];

  /* ── Reusable blocks (rendered in both mobile & desktop layouts) ── */

  const heroCard = (
    <div className="rounded-xl bg-[#121722] border border-white/10 p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 text-lg font-black">
            {avatarInitial}
          </div>
          <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#121722]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-white font-bold text-base truncate">{form.username || 'User'}</h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase">Active</span>
          </div>
          <p className="text-slate-400 text-xs truncate mt-0.5">{form.email || form.phone || 'No contact info'}</p>
        </div>
      </div>
      <div className="rounded-xl bg-[#0b0e14] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between">
        <div>
          <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider">Wallet Balance</p>
          <p className="text-amber-400 text-xl font-extrabold tabular-nums">
            ₹{walletValue !== null ? walletValue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : '0'}
          </p>
        </div>
        <div className="w-9 h-9 rounded-lg bg-[#121722] border border-white/10 flex items-center justify-center text-amber-400">
          <IconWallet />
        </div>
      </div>
    </div>
  );

  const quickActionsBlock = (cols = 'grid-cols-4') => (
    <div className={`grid ${cols} gap-2.5`}>
      {quickActions.map((action) => (
        <button
          key={action.label}
          type="button"
          onClick={() => navigate(action.path)}
          className="flex flex-col items-center gap-2 py-3 px-1 rounded-2xl bg-[#121722] border border-white/10 hover:border-amber-400/50 active:scale-95 transition-all md:py-4 md:hover:bg-[#171d2b] shadow-sm"
        >
          <div className={`w-10 h-10 md:w-11 md:h-11 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center text-white shadow-lg`}>
            {action.icon}
          </div>
          <span className="text-slate-200 text-[11px] md:text-xs font-medium leading-tight text-center">{action.label}</span>
        </button>
      ))}
    </div>
  );

  const renderCopyBtn = (label) => (
    <button
      type="button"
      onClick={() => handleCopy(
        label === 'User ID' ? userId : infoFields.find(f => f.label === label)?.value,
        label
      )}
      className="p-1.5 rounded-lg hover:bg-white/[0.06] text-slate-400 hover:text-amber-300 transition-colors"
      title={`Copy ${label}`}
    >
      {copiedField === label ? (
        <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      ) : (
        <IconCopy />
      )}
    </button>
  );

  const accountInfoBlock = (
    <div className="rounded-3xl bg-[#121722] border border-white/10 overflow-hidden shadow-lg">
      <div className="px-5 pt-5 pb-3">
        <h3 className="text-white font-semibold text-sm uppercase tracking-wider">Account Information</h3>
      </div>
      <div className="px-4 pb-2">
        {/* User ID */}
        <div className="group flex items-center gap-3.5 px-3 py-3.5 rounded-2xl hover:bg-white/[0.04] transition-colors">
          <div className="w-10 h-10 rounded-xl bg-[#0b0e14] border border-white/10 flex items-center justify-center text-amber-400 shrink-0">
            <IconId />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-400 text-[10px] font-medium uppercase tracking-wider">User ID</p>
            <p className="text-white text-sm font-mono truncate mt-0.5">{userId}</p>
          </div>
          {renderCopyBtn('User ID')}
        </div>

        {/* Info fields */}
        {infoFields.map((field) => (
          <div key={field.label} className="group flex items-center gap-3.5 px-3 py-3.5 rounded-2xl hover:bg-white/[0.04] transition-colors">
            <div className={`w-10 h-10 rounded-xl bg-[#0b0e14] border border-white/10 flex items-center justify-center shrink-0 ${field.color}`}>
              {field.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-slate-400 text-[10px] font-medium uppercase tracking-wider">{field.label}</p>
              <p className={`text-white text-sm font-medium truncate mt-0.5 ${field.capitalize ? 'capitalize' : ''}`}>
                {field.value}
              </p>
            </div>
            {field.copyable && field.value !== 'Not set' && renderCopyBtn(field.label)}
          </div>
        ))}

        {/* Member Since */}
        {memberSince && (
          <div className="flex items-center gap-3.5 px-3 py-3.5 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-[#0b0e14] border border-white/10 flex items-center justify-center text-amber-400 shrink-0">
              <IconCalendar />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-slate-400 text-[10px] font-medium uppercase tracking-wider">Member Since</p>
              <p className="text-white text-sm font-medium mt-0.5">{memberSince}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const logoutBtn = (
    <button
      type="button"
      onClick={handleLogout}
      className="w-full flex items-center justify-center gap-2.5 py-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 font-semibold hover:bg-rose-500/20 hover:border-rose-400/50 active:scale-[0.98] transition-all"
    >
      <IconLogout />
      <span>Sign Out</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0d1017] text-white pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-8">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] animate-[fadeSlideDown_0.3s_ease] px-4 w-full max-w-sm">
          <div className="rounded-2xl border border-amber-400/40 bg-[#121722] backdrop-blur-xl px-4 py-3 text-sm text-amber-300 text-center shadow-2xl">
            {toast}
          </div>
        </div>
      )}

      {/* ── Header Bar ── */}
      <div className="sticky top-[var(--app-header-height,56px)] z-40 bg-[#0d1017]/95 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="flex items-center gap-3 px-4 py-3 max-w-lg md:max-w-6xl mx-auto">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center hover:border-amber-400/50 active:scale-95 transition-all text-white"
            aria-label="Back"
          >
            <IconBack />
          </button>
          <h2 className="text-base md:text-lg font-semibold tracking-wide flex-1 text-white">My Profile</h2>
        </div>
      </div>

      {/* ═══════════ MOBILE LAYOUT ═══════════ */}
      <div className="md:hidden max-w-lg mx-auto px-4 pt-4 space-y-4">
        {heroCard}
        {quickActionsBlock('grid-cols-4')}
        {accountInfoBlock}
        {logoutBtn}
        <div className="h-2" />
      </div>

      {/* ═══════════ DESKTOP LAYOUT ═══════════ */}
      <div className="hidden md:block max-w-5xl mx-auto px-6 lg:px-8 pt-4">
        <div className="grid grid-cols-[310px_1fr] gap-5 items-start">
          {/* Left Sidebar */}
          <div className="sticky top-[72px] space-y-3">
            {heroCard}
            {quickActionsBlock('grid-cols-4')}
            {logoutBtn}
          </div>

          {/* Right Content */}
          <div className="space-y-3">
            <div className="rounded-xl bg-[#121722] border border-white/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <h3 className="text-white font-bold text-xs uppercase tracking-wider">Account Details</h3>
                <span className="text-[11px] text-slate-400">Personal &amp; Wallet Info</span>
              </div>

              <div className="p-3.5 grid grid-cols-2 gap-2.5">
                <div className="col-span-2 flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0b0e14] border border-white/10 hover:border-amber-400/40 transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-[#121722] flex items-center justify-center text-amber-400 shrink-0">
                    <IconId />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider">User ID</p>
                    <p className="text-white text-xs font-mono truncate">{userId}</p>
                  </div>
                  {renderCopyBtn('User ID')}
                </div>

                {infoFields.map((field) => (
                  <div key={field.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0b0e14] border border-white/10 hover:border-amber-400/40 transition-colors">
                    <div className={`w-9 h-9 rounded-lg bg-[#121722] flex items-center justify-center shrink-0 ${field.color}`}>
                      {field.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider">{field.label}</p>
                      <p className={`text-white text-xs sm:text-sm font-medium truncate ${field.capitalize ? 'capitalize' : ''}`}>
                        {field.value}
                      </p>
                    </div>
                    {field.copyable && field.value !== 'Not set' && renderCopyBtn(field.label)}
                  </div>
                ))}

                {memberSince && (
                  <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0b0e14] border border-white/10 hover:border-amber-400/40 transition-colors">
                    <div className="w-9 h-9 rounded-lg bg-[#121722] flex items-center justify-center text-amber-400 shrink-0">
                      <IconCalendar />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider">Member Since</p>
                      <p className="text-white text-xs sm:text-sm font-medium">{memberSince}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#121722] border border-white/10 px-3 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">Status</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold">Active</span>
              </div>
              <div className="rounded-xl bg-[#121722] border border-white/10 px-3 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">Total Bets</span>
                <span className="text-white text-sm font-extrabold tabular-nums">{quickStats.totalBets}</span>
              </div>
              <div className="rounded-xl bg-[#121722] border border-white/10 px-3 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">This Month</span>
                <span className="text-amber-300 text-sm font-extrabold tabular-nums">{quickStats.monthBets}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Animations CSS ── */}
      <style>{`
        @keyframes fadeSlideDown {
          from { opacity: 0; transform: translate(-50%, -12px); }
          to   { opacity: 1; transform: translate(-50%, 0); }
        }
      `}</style>
    </div>
  );
};

export default Profile;
