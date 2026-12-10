import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';

const INR = (n) => {
  const num = Number(n);
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString('en-IN');
};

const timeRanges = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: '7 Days' },
  { key: 'month', label: '30 Days' },
  { key: 'all', label: 'All Time' },
];

const rankPillTone = (rank) => {
  if (rank === 1) return 'bg-amber-500 text-slate-950 border-amber-400';
  if (rank === 2) return 'bg-slate-300 text-slate-950 border-slate-200';
  if (rank === 3) return 'bg-amber-700 text-white border-amber-600';
  return 'bg-[#0b0e14] text-slate-300 border-white/15';
};

const TopWinners = () => {
  const navigate = useNavigate();
  const [timeRange, setTimeRange] = useState('today');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);

  const fetchWinners = async (range) => {
    setLoading(true);
    setError('');
    try {
      const qs = range && range !== 'all' ? `?timeRange=${encodeURIComponent(range)}` : '';
      const res = await fetch(`${API_BASE_URL}/bets/public/top-winners${qs}`);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to load top winners');
      }
      setRows(Array.isArray(data.data) ? data.data : []);
    } catch (e) {
      setRows([]);
      setError(e?.message || 'Failed to load top winners');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWinners(timeRange);
  }, [timeRange]);

  const normalized = useMemo(() => {
    return (rows || []).map((r, idx) => ({
      rank: idx + 1,
      username: r?.userId?.username || r?.user?.username || 'Player',
      totalWinnings: Number(r?.totalWinnings ?? 0) || 0,
      totalWins: Number(r?.totalWins ?? 0) || 0,
      winRate: r?.winRate != null ? String(r.winRate) : '',
    }));
  }, [rows]);

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-4xl mx-auto space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold text-white">Top Winners</h1>
          </div>

          <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#121722] p-0.5">
            {timeRanges.map((t) => {
              const active = t.key === timeRange;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTimeRange(t.key)}
                  className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="px-3 py-2 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Loading leaderboard...
          </div>
        ) : normalized.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-10 text-center text-xs text-slate-400">
            No winners found for this period.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#121722]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#0b0e14] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pl-3.5 pr-2 w-14">Rank</th>
                  <th className="py-2.5 px-2.5">Player</th>
                  <th className="py-2.5 px-2.5 text-right">Wins</th>
                  <th className="py-2.5 px-2.5 text-right hidden sm:table-cell">Win Rate</th>
                  <th className="py-2.5 pl-2.5 pr-3.5 text-right">Total Won</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
                {normalized.map((r) => (
                  <tr key={`${r.rank}-${r.username}`} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-2.5 pl-3.5 pr-2">
                      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-[11px] font-extrabold tabular-nums ${rankPillTone(r.rank)}`}>
                        {r.rank}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 font-bold text-white truncate max-w-[180px]">{r.username}</td>
                    <td className="py-2.5 px-2.5 text-right text-slate-300 tabular-nums">{INR(r.totalWins)}</td>
                    <td className="py-2.5 px-2.5 text-right text-slate-300 tabular-nums hidden sm:table-cell">
                      {r.winRate ? `${r.winRate}%` : '—'}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-3.5 text-right font-extrabold text-amber-400 tabular-nums">
                      ₹{INR(r.totalWinnings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default TopWinners;
