import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../config/api';

const formatDate = (dateStr) => {
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
};

const formatTime = (dateStr) => {
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '—';
    return d
      .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
      .replace(/\s+/g, ' ')
      .toUpperCase();
  } catch {
    return '—';
  }
};

const formatAmount = (amount) => {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '0';
  return Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const formatPassbookDescription = (raw, type) => {
  const fallback = type === 'credit' ? 'Amount Credited' : 'Amount Debited';
  const source = String(raw || '').trim();
  if (!source) return fallback;

  if (/^oreng\s+/i.test(source)) {
    const gidMatch = source.match(/gid:([^\s)]+)/i);
    const betMatch = source.match(/bet:([0-9.]+)/i);
    const winMatch = source.match(/win:([0-9.]+)/i);
    const typeMatch = source.match(/^oreng\s+([^\s(]+)/i);
    const actionLabel = (typeMatch?.[1] || 'play').toUpperCase();
    const parts = [`Casino ${actionLabel}`];
    if (gidMatch?.[1]) parts.push(`Game #${gidMatch[1]}`);
    if (betMatch?.[1] && winMatch?.[1]) {
      parts.push(`Bet ₹${betMatch[1]} / Win ₹${winMatch[1]}`);
    }
    return parts.join(' - ');
  }

  const roundIdMatch = source.match(/roundId=([^|]+)/i);
  const gameMatch = source.match(/game=([^|]+)/i);
  const betNumberMatch = source.match(/betNumber=([^|]*)/i);
  const startsGeneric = /^generic\s+(credit|debit)/i.test(source);

  if (!startsGeneric && !roundIdMatch && !gameMatch && !betNumberMatch) return source;

  const game = (gameMatch?.[1] || '').trim();
  const roundId = (roundIdMatch?.[1] || '').trim();
  const betNumber = (betNumberMatch?.[1] || '').trim();
  const action = type === 'credit' ? 'Game Win' : 'Game Bet';
  const parts = [action];
  if (game) parts.push(game);
  if (roundId) parts.push(`Round ${roundId.slice(0, 8)}`);
  if (betNumber) parts.push(`Bet #${betNumber}`);
  return parts.join(' - ');
};

const Passbook = () => {
  const ITEMS_PER_PAGE = 25;
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'credit' | 'debit'
  const [sortBy, setSortBy] = useState('newest');
  const [searchTerm, setSearchTerm] = useState('');
  const [balance, setBalance] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const user = useMemo(() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}'); }
    catch { return {}; }
  }, []);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (!user?.id && !user?._id) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const headers = getAuthHeaders();
      const [txRes, balRes] = await Promise.all([
        fetchWithAuth(`${API_BASE_URL}/wallet/my-transactions?limit=500`, { headers }),
        fetchWithAuth(`${API_BASE_URL}/wallet/balance`, { headers }),
      ]);
      if (txRes.status === 401 || balRes.status === 401) return;
      const [txData, balData] = await Promise.all([txRes.json(), balRes.json()]);
      if (txData.success) setTransactions(txData.data || []);
      if (balData.success) setBalance(balData.data?.balance ?? 0);
    } catch (err) {
      console.error('Passbook fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const stats = useMemo(() => {
    let totalCredit = 0, totalDebit = 0, creditCount = 0, debitCount = 0;
    transactions.forEach((t) => {
      const amt = Number(t.amount) || 0;
      const type = (t.type || '').toString().toLowerCase();
      if (type === 'credit') {
        totalCredit += amt;
        creditCount++;
      } else {
        totalDebit += amt;
        debitCount++;
      }
    });
    return { totalCredit, totalDebit, creditCount, debitCount };
  }, [transactions]);

  const filtered = useMemo(() => {
    let list = transactions;
    if (filter !== 'all') {
      const typeFilter = filter.toLowerCase();
      list = list.filter((t) => (t.type || '').toString().toLowerCase() === typeFilter);
    }
    const q = searchTerm.trim().toLowerCase();
    if (q) {
      list = list.filter((t) => {
        const formatted = formatPassbookDescription(t.description, t.type).toLowerCase();
        return formatted.includes(q) || String(t.amount || '').includes(q);
      });
    }
    const copy = [...list];
    copy.sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      if (sortBy === 'highest') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    return copy;
  }, [transactions, filter, searchTerm, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, searchTerm, sortBy, transactions.length]);

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-6xl mx-auto space-y-3">
        {/* Compact Header + Inline Wallet Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="!min-h-0 w-9 h-9 shrink-0 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold truncate text-white">Passbook</h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-white/10 bg-[#121722] px-3 py-1.5 text-[11px] sm:text-xs">
            <div>
              <span className="text-slate-400">Balance </span>
              <span className="font-extrabold tabular-nums text-amber-400">
                ₹{balance !== null ? formatAmount(balance) : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Credited </span>
              <span className="font-bold tabular-nums text-emerald-400" data-testid="passbook-credited">
                ₹{formatAmount(stats.totalCredit)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Debited </span>
              <span className="font-bold tabular-nums text-rose-400" data-testid="passbook-withdrawn">
                ₹{formatAmount(stats.totalDebit)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchData(true)}
              disabled={refreshing}
              className={`!min-h-0 text-amber-400 hover:text-amber-300 ${refreshing ? 'animate-spin' : ''}`}
              aria-label="Refresh"
              title="Refresh"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" />
              </svg>
            </button>
          </div>
        </div>

        {/* Single Compact Filter & Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search description or amount..."
              className="w-full h-9 rounded-xl border border-white/10 bg-[#121722] pl-8 pr-7 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="!min-h-0 absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#121722] p-0.5">
              {[
                { key: 'all', label: 'All', count: transactions.length },
                { key: 'credit', label: 'Credited', count: stats.creditCount },
                { key: 'debit', label: 'Debited', count: stats.debitCount },
              ].map((f) => {
                const active = filter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {f.label}{f.count > 0 ? ` ${f.count}` : ''}
                  </button>
                );
              })}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 rounded-xl border border-white/10 bg-[#121722] px-2.5 text-xs font-semibold text-amber-300 focus:border-amber-400 focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest">Highest Amount</option>
            </select>
          </div>
        </div>

        {/* Transactions */}
        {loading ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Loading passbook...
          </div>
        ) : paginatedTransactions.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#121722]/70 py-10 px-4 text-center">
            <p className="text-sm font-bold text-white">No transactions found</p>
            <p className="mt-1 text-xs text-slate-400">
              {filter === 'all' ? 'Your wallet transactions will appear here.' : `No ${filter} transactions match your filter.`}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-white/10 bg-[#121722]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0b0e14] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pl-3.5 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2.5">Date &amp; Time</th>
                    <th className="py-2.5 px-2.5">Description</th>
                    <th className="py-2.5 px-2.5 text-center">Type</th>
                    <th className="py-2.5 pl-2.5 pr-3.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {paginatedTransactions.map((tx, idx) => {
                    const isCredit = String(tx.type || '').toLowerCase() === 'credit';
                    const rowNum = (currentPage - 1) * ITEMS_PER_PAGE + idx + 1;
                    return (
                      <tr key={tx._id || idx} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-2.5 pl-3.5 pr-2 font-mono text-[11px] text-slate-500 tabular-nums">{rowNum}</td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-300 tabular-nums">
                          {formatDate(tx.createdAt)} · <span className="text-slate-400">{formatTime(tx.createdAt)}</span>
                        </td>
                        <td className="py-2.5 px-2.5 font-medium text-white max-w-[420px] truncate">
                          {formatPassbookDescription(tx.description, tx.type)}
                        </td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            isCredit
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                          }`}>
                            {isCredit ? 'Credit' : 'Debit'}
                          </span>
                        </td>
                        <td className={`py-2.5 pl-2.5 pr-3.5 text-right whitespace-nowrap font-bold tabular-nums ${
                          isCredit ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {isCredit ? '+' : '-'}₹{formatAmount(tx.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Rows */}
            <div className="md:hidden divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-[#121722] overflow-hidden">
              {paginatedTransactions.map((tx, idx) => {
                const isCredit = String(tx.type || '').toLowerCase() === 'credit';
                return (
                  <div key={tx._id || idx} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">
                        {formatPassbookDescription(tx.description, tx.type)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {formatDate(tx.createdAt)}, {formatTime(tx.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-xs font-extrabold tabular-nums ${isCredit ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isCredit ? '+' : '-'}₹{formatAmount(tx.amount)}
                      </p>
                      <span className={`text-[9px] font-bold uppercase tracking-wider ${isCredit ? 'text-emerald-400/80' : 'text-rose-400/80'}`}>
                        {isCredit ? 'Credit' : 'Debit'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="!min-h-0 px-3 py-1.5 rounded-lg border border-white/15 bg-[#121722] text-xs font-semibold text-amber-400 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-xs text-slate-300 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="!min-h-0 px-3 py-1.5 rounded-lg border border-white/15 bg-[#121722] text-xs font-semibold text-amber-400 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Passbook;
