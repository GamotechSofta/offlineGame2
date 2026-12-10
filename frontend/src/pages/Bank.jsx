import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getBalance, getMyWalletTransactions } from '../api/bets';

const Bank = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [balance, setBalance] = useState(0);
  const [balanceOk, setBalanceOk] = useState(false);
  const [txs, setTxs] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all'); // all | credit | debit
  const [page, setPage] = useState(1);

  const isLoggedIn = useMemo(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || 'null');
      return !!(u?.id || u?._id);
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [b, t] = await Promise.all([getBalance(), getMyWalletTransactions(500)]);
        if (!alive) return;
        if (b?.success && b?.data?.balance != null) {
          setBalance(Number(b.data.balance) || 0);
          setBalanceOk(true);
        } else {
          setBalanceOk(false);
        }
        if (t?.success && Array.isArray(t?.data)) setTxs(t.data);
        if (!t?.success && t?.message) setError(t.message);
      } catch (e) {
        if (!alive) return;
        setError(e?.message || 'Failed to load transactions');
      } finally {
        if (alive) setLoading(false);
      }
    };

    if (isLoggedIn) load();
    else setLoading(false);

    return () => { alive = false; };
  }, [isLoggedIn]);

  const formatMoney = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0.00';
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatINR = (value) => `₹${formatMoney(value)}`;

  const formatTime = (iso) => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
      return `${date}, ${time}`;
    } catch {
      return '—';
    }
  };

  const humanBetType = (betType) => {
    const t = (betType || '').toString().toLowerCase();
    if (t === 'single') return 'Single Digit';
    if (t === 'jodi') return 'Jodi';
    if (t === 'panna') return 'Panna';
    if (t === 'half-sangam') return 'Half Sangam';
    if (t === 'full-sangam') return 'Full Sangam';
    if (t === 'odd-even') return 'Odd Even';
    return betType ? String(betType) : '';
  };

  const inferSession = (betType) => {
    const t = (betType || '').toString().toLowerCase();
    if (t === 'single' || t === 'panna') return 'OPEN';
    if (t) return 'CLOSE';
    return '';
  };

  const parseDesc = (desc) => {
    const s = (desc || '').toString().trim();
    if (!s) return { title: 'Wallet Transaction', detail: '—' };

    if (/^oreng\s+/i.test(s)) {
      const gidMatch = s.match(/gid:([^\s)]+)/i);
      const betMatch = s.match(/bet:([0-9.]+)/i);
      const winMatch = s.match(/win:([0-9.]+)/i);
      return {
        title: gidMatch?.[1] ? `Casino Game #${gidMatch[1]}` : 'Casino Game',
        detail: betMatch && winMatch ? `Bet ₹${betMatch[1]} · Win ₹${winMatch[1]}` : s,
      };
    }

    if (/^generic\s+(credit|debit)/i.test(s)) {
      const gameMatch = s.match(/game=([^|]+)/i);
      const roundMatch = s.match(/roundId=([^|]+)/i);
      const gameName = (gameMatch?.[1] || '').trim() || 'Instant Game';
      const round = (roundMatch?.[1] || '').trim();
      return {
        title: gameName,
        detail: round ? `Round ${round.slice(0, 8)}` : 'Game Round',
      };
    }

    const win = s.match(/^Win\s*–\s*(.+?)\s*\((.+)\)\s*$/i);
    if (win) {
      return { title: win[1].trim(), detail: `Win · ${win[2].trim()}` };
    }

    const placed = s.match(/^Bet\s*placed\s*–\s*(.+?)\s*\((.+)\)\s*$/i);
    if (placed) {
      return { title: placed[1].trim(), detail: `Bet · ${placed[2].trim()}` };
    }

    return { title: s, detail: 'Wallet' };
  };

  const computed = useMemo(() => {
    let running = Number(balance) || 0;
    return (txs || []).map((tx) => {
      const amt = Number(tx?.amount || 0) || 0;
      const type = (tx?.type || '').toString().toLowerCase();
      const currentBalance = balanceOk ? running : null;
      const previousBalance = balanceOk
        ? (type === 'debit' ? currentBalance + amt : currentBalance - amt)
        : null;
      const transactionAmount = type === 'debit' ? -amt : amt;
      if (balanceOk) running = previousBalance;
      return {
        id: tx?._id || tx?.id || `${tx?.createdAt || ''}-${type}-${amt}-${tx?.referenceId || ''}`,
        type: type === 'credit' ? 'Credit' : 'Debit',
        amount: amt,
        time: formatTime(tx?.createdAt),
        description: (tx?.description || '').toString(),
        bet: tx?.bet || null,
        previousBalance,
        transactionAmount,
        currentBalance,
      };
    });
  }, [txs, balance, balanceOk]);

  const filtered = useMemo(() => {
    if (typeFilter === 'all') return computed;
    return computed.filter((x) => x.type.toLowerCase() === typeFilter);
  }, [computed, typeFilter]);

  const PAGE_SIZE = 20;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const visible = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  useEffect(() => {
    setPage(1);
  }, [typeFilter, computed.length]);

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-6xl mx-auto space-y-3">
        {/* Compact Header + Balance + Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Go back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold text-white">Transaction History</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-white/10 bg-[#121722] px-3 py-1.5 text-xs">
              <span className="text-slate-400">Balance </span>
              <span className="font-extrabold text-amber-400 tabular-nums">{balanceOk ? formatINR(balance) : '—'}</span>
            </div>

            <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#121722] p-0.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'credit', label: 'Credit' },
                { id: 'debit', label: 'Debit' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    typeFilter === t.id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!isLoggedIn ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Please login to see your transaction history.
          </div>
        ) : loading ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Loading transactions...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 py-6 text-center text-xs text-rose-300">
            {error}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-10 text-center text-xs text-slate-400">
            No transactions found.
          </div>
        ) : (
          <>
            {/* Desktop Ledger Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-white/10 bg-[#121722]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0b0e14] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pl-3.5 pr-2">Time</th>
                    <th className="py-2.5 px-2.5">Game / Source</th>
                    <th className="py-2.5 px-2.5">Details / Pick</th>
                    <th className="py-2.5 px-2.5 text-center">Type</th>
                    <th className="py-2.5 px-2.5 text-right">Prev Bal</th>
                    <th className="py-2.5 px-2.5 text-right">Amount</th>
                    <th className="py-2.5 pl-2.5 pr-3.5 text-right">New Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {visible.map((tx) => {
                    const betTypeRaw = tx?.bet?.betType || '';
                    const betNumber = (tx?.bet?.betNumber || '').toString().trim();
                    const marketName = (tx?.bet?.marketName || '').toString().trim();
                    const parsed = parseDesc(tx.description);
                    const gameTitle = marketName || parsed.title;
                    const detailText = betNumber
                      ? `${humanBetType(betTypeRaw) || 'Bet'} · ${betNumber} (${inferSession(betTypeRaw)})`
                      : parsed.detail;
                    const isCredit = tx.type === 'Credit';

                    return (
                      <tr key={tx.id} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-2.5 pl-3.5 pr-2 whitespace-nowrap text-slate-300 tabular-nums">{tx.time}</td>
                        <td className="py-2.5 px-2.5 font-bold text-white uppercase max-w-[220px] truncate">{gameTitle}</td>
                        <td className="py-2.5 px-2.5 text-slate-300 max-w-[260px] truncate">{detailText}</td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isCredit ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300' : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                          }`}>
                            {tx.type}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap text-slate-400 tabular-nums">
                          {tx.previousBalance == null ? '—' : `₹${formatMoney(tx.previousBalance)}`}
                        </td>
                        <td className={`py-2.5 px-2.5 text-right whitespace-nowrap font-bold tabular-nums ${isCredit ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {isCredit ? '+' : '-'}{formatINR(tx.amount)}
                        </td>
                        <td className="py-2.5 pl-2.5 pr-3.5 text-right whitespace-nowrap font-bold text-amber-300 tabular-nums">
                          {tx.currentBalance == null ? '—' : `₹${formatMoney(tx.currentBalance)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Cards */}
            <div className="md:hidden space-y-2">
              {visible.map((tx) => {
                const betTypeRaw = tx?.bet?.betType || '';
                const betNumber = (tx?.bet?.betNumber || '').toString().trim();
                const marketName = (tx?.bet?.marketName || '').toString().trim();
                const parsed = parseDesc(tx.description);
                const gameTitle = marketName || parsed.title;
                const detailText = betNumber
                  ? `${humanBetType(betTypeRaw) || 'Bet'} #${betNumber} (${inferSession(betTypeRaw)})`
                  : parsed.detail;
                const isCredit = tx.type === 'Credit';

                return (
                  <div key={tx.id} className="rounded-xl border border-white/10 bg-[#121722] p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white uppercase truncate">{gameTitle}</div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">{detailText}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`font-extrabold tabular-nums ${isCredit ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {isCredit ? '+' : '-'}{formatINR(tx.amount)}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">{tx.time}</div>
                      </div>
                    </div>
                    {tx.currentBalance != null && (
                      <div className="mt-2 pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400">
                        <span>Prev: {tx.previousBalance == null ? '—' : `₹${formatMoney(tx.previousBalance)}`}</span>
                        <span className="font-bold text-amber-300 tabular-nums">Bal: ₹{formatMoney(tx.currentBalance)}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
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
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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

export default Bank;
