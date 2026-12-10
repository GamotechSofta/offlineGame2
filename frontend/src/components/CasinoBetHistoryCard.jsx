import React, { useState } from 'react';

const shortId = (id) => {
  const s = (id ?? '').toString().trim();
  if (!s) return '—';
  return s.length <= 8 ? s : s.slice(-8);
};

const formatCurrency = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return `₹${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const CasinoBetHistoryCard = ({
  index,
  tranid,
  roundId,
  gameName,
  provider,
  gameType,
  bet,
  win,
  netDelta,
  timeFormatted,
}) => {
  const betNum = Number(bet) || 0;
  const winNum = Number(win) || 0;
  const deltaNum = Number.isFinite(Number(netDelta)) ? Number(netDelta) : winNum - betNum;

  const isRefund = String(gameType || '').toLowerCase() === 'refund';
  const isWon = !isRefund && (winNum > betNum || (betNum === 0 && winNum > 0));
  const isPush = !isRefund && betNum > 0 && winNum === betNum;

  const statusLabel = isRefund ? 'Refund' : isPush ? 'Push' : isWon ? 'Won' : 'Lost';
  const statusBadge = isWon
    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
    : isRefund || isPush
      ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
      : 'border-rose-400/40 bg-rose-500/15 text-rose-300';

  const cardSurface = isWon
    ? 'border-emerald-500/35 bg-[#121722] hover:border-emerald-400/60'
    : isRefund || isPush
      ? 'border-amber-400/35 bg-[#121722] hover:border-amber-400/60'
      : 'border-rose-500/30 bg-[#121722] hover:border-rose-400/55';

  const displayId = roundId || tranid;
  const [copied, setCopied] = useState(false);

  const handleCopyId = async () => {
    const value = String(displayId || '').trim();
    if (!value) return;
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <article className={`flex h-full flex-col justify-between rounded-2xl border p-3.5 sm:p-4 text-white transition-all duration-200 shadow-[0_8px_24px_rgba(0,0,0,0.35)] ${cardSurface}`}>
      <div>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">#{index}</span>
            <span className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
              {provider || 'CASINO'}
            </span>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${statusBadge}`}>
            {statusLabel}
          </span>
        </div>

        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="truncate text-sm sm:text-base font-extrabold uppercase tracking-wide text-white" title={gameName}>
              {gameName || 'Casino Game'}
            </h4>
            <p className="mt-0.5 text-xs font-medium capitalize text-slate-400">{gameType || 'play'}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.07] bg-[#0b0e14] p-2.5 text-center">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Stake</div>
            <div className="mt-0.5 text-xs sm:text-sm font-bold tabular-nums text-white">{formatCurrency(betNum)}</div>
          </div>
          <div className="border-x border-white/[0.07]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Win</div>
            <div className={`mt-0.5 text-xs sm:text-sm font-bold tabular-nums ${winNum > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
              {winNum > 0 ? formatCurrency(winNum) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Net</div>
            <div className={`mt-0.5 text-xs sm:text-sm font-bold tabular-nums ${deltaNum > 0 ? 'text-emerald-400' : deltaNum < 0 ? 'text-rose-400' : 'text-amber-300'}`}>
              {deltaNum > 0 ? `+${formatCurrency(deltaNum)}` : deltaNum < 0 ? `-${formatCurrency(deltaNum)}` : formatCurrency(0)}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[11px] text-slate-400">
        <span className="truncate tabular-nums">{timeFormatted || '—'}</span>
        <button
          type="button"
          onClick={handleCopyId}
          className="!min-h-0 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-amber-300"
          title={displayId}
        >
          <span>{copied ? 'Copied' : `#${shortId(displayId)}`}</span>
        </button>
      </div>
    </article>
  );
};

export default CasinoBetHistoryCard;
