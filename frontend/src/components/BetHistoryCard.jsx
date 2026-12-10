import React, { useEffect, useRef, useState } from 'react';

const shortBetId = (id) => {
  const s = (id ?? '').toString().trim();
  if (!s) return '—';
  return s.length <= 8 ? s.toLowerCase() : s.slice(-8).toLowerCase();
};

const fmtRupee = (n) => {
  const x = Number(n);
  if (!Number.isFinite(x) || x < 0) return '—';
  return `₹${Math.abs(x).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const BetHistoryCard = ({
  index,
  betId,
  session,
  marketTitle,
  gameLabel,
  betValue,
  betAmount,
  winPayout,
  points,
  statusLabel,
  timeFormatted,
}) => {
  const stake = Number(betAmount ?? points ?? 0) || 0;
  const payout = Number(winPayout ?? 0) || 0;
  const sid = shortBetId(betId);
  const sess = (session || '').toString().trim().toUpperCase();
  const statusLower = String(statusLabel || '').toLowerCase();
  const isWin = statusLower === 'win' || statusLower === 'won';
  const isLost = statusLower === 'lost' || statusLower === 'lose' || statusLower === 'loose';

  const statusText = isWin ? 'Won' : isLost ? 'Lost' : 'Pending';
  const statusBadge = isWin
    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
    : isLost
      ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
      : 'border-amber-400/40 bg-amber-500/15 text-amber-300';

  const cardSurface = isWin
    ? 'border-emerald-500/35 bg-[#121722] hover:border-emerald-400/60'
    : isLost
      ? 'border-rose-500/30 bg-[#121722] hover:border-rose-400/55'
      : 'border-white/10 bg-[#121722] hover:border-amber-400/45';

  const sessionPill =
    sess === 'OPEN'
      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
      : sess === 'CLOSE'
        ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
        : 'border-amber-400/35 bg-amber-500/10 text-amber-300';

  const net = isWin ? payout - stake : isLost ? -stake : null;

  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const copyId = async () => {
    const full = (betId ?? '').toString().trim();
    if (!full) return;
    try {
      await navigator.clipboard?.writeText(full);
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <article className={`flex h-full flex-col justify-between rounded-2xl border p-3.5 sm:p-4 text-white transition-all duration-200 shadow-[0_8px_24px_rgba(0,0,0,0.35)] ${cardSurface}`}>
      <div>
        {/* Top Row: Category & Status */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">#{index}</span>
            <span className="rounded-md border border-white/10 bg-[#0b0e14] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
              MATKA
            </span>
            {sess && (
              <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${sessionPill}`}>
                {sess}
              </span>
            )}
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${statusBadge}`}>
            {statusText}
          </span>
        </div>

        {/* Market Title + Pick */}
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="truncate text-sm sm:text-base font-extrabold uppercase tracking-wide text-white" title={marketTitle}>
              {marketTitle}
            </h4>
            <p className="mt-0.5 text-xs font-medium text-slate-400">{gameLabel}</p>
          </div>
          <div className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-right">
            <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300/80">Pick</div>
            <div className="text-sm font-extrabold tabular-nums text-amber-300">{betValue}</div>
          </div>
        </div>

        {/* Financial 3-Col Strip */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.07] bg-[#0b0e14] p-2.5 text-center">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Stake</div>
            <div className="mt-0.5 text-xs sm:text-sm font-bold tabular-nums text-white">{fmtRupee(stake)}</div>
          </div>
          <div className="border-x border-white/[0.07]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Win</div>
            <div className={`mt-0.5 text-xs sm:text-sm font-bold tabular-nums ${isWin ? 'text-emerald-400' : 'text-slate-500'}`}>
              {isWin ? fmtRupee(payout) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Net</div>
            <div
              className={`mt-0.5 text-xs sm:text-sm font-bold tabular-nums ${
                net == null ? 'text-amber-300' : net >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {net == null ? 'Wait' : `${net >= 0 ? '+' : '-'}${fmtRupee(Math.abs(net))}`}
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Time & Copy ID */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[11px] text-slate-400">
        <span className="truncate tabular-nums">{timeFormatted || '—'}</span>
        <button
          type="button"
          onClick={copyId}
          className="!min-h-0 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-amber-300"
          title={betId}
        >
          <span>{copied ? 'Copied' : `#${sid}`}</span>
          <svg className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </button>
      </div>
    </article>
  );
};

export default BetHistoryCard;
