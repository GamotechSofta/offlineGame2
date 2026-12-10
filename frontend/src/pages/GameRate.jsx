import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getRatesCurrent } from '../api/bets';

const DEFAULT_RATES = {
  single: 10,
  oddEven: 10,
  jodi: 100,
  singlePatti: 150,
  doublePatti: 300,
  triplePatti: 1000,
  halfSangam: 5000,
  fullSangam: 10000,
};

const toRate = (val, fallback) => {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const GameRate = () => {
  const navigate = useNavigate();
  const [ratesMap, setRatesMap] = useState(DEFAULT_RATES);

  useEffect(() => {
    let active = true;
    const loadRates = async () => {
      try {
        const res = await getRatesCurrent();
        if (!active) return;
        const data = res?.data && typeof res.data === 'object' ? res.data : null;
        if (res?.success && data) {
          setRatesMap({
            single: Number(data.single ?? DEFAULT_RATES.single),
            oddEven: Number(data.oddEven ?? data.odd_even ?? data.oddEvenRate ?? data.odd_even_rate ?? DEFAULT_RATES.oddEven),
            jodi: Number(data.jodi ?? DEFAULT_RATES.jodi),
            singlePatti: Number(data.singlePatti ?? DEFAULT_RATES.singlePatti),
            doublePatti: Number(data.doublePatti ?? DEFAULT_RATES.doublePatti),
            triplePatti: Number(data.triplePatti ?? DEFAULT_RATES.triplePatti),
            halfSangam: Number(data.halfSangam ?? DEFAULT_RATES.halfSangam),
            fullSangam: Number(data.fullSangam ?? DEFAULT_RATES.fullSangam),
          });
        }
      } catch {
        // keep defaults silently
      }
    };
    loadRates();
    return () => { active = false; };
  }, []);

  const GAME_RATE_ROWS = useMemo(
    () => [
      { game: 'Single Digit', desc: '0 – 9 Single Ank', rate: toRate(ratesMap.single, DEFAULT_RATES.single) },
      { game: 'Odd Even', desc: 'Odd / Even Ank', rate: toRate(ratesMap.oddEven, DEFAULT_RATES.oddEven) },
      { game: 'Jodi', desc: '00 – 99 Pair', rate: toRate(ratesMap.jodi, DEFAULT_RATES.jodi) },
      { game: 'Single Patti', desc: '3 Unique Digits', rate: toRate(ratesMap.singlePatti, DEFAULT_RATES.singlePatti) },
      { game: 'Double Patti', desc: '2 Matching Digits', rate: toRate(ratesMap.doublePatti, DEFAULT_RATES.doublePatti) },
      { game: 'Triple Patti', desc: '3 Identical Digits', rate: toRate(ratesMap.triplePatti, DEFAULT_RATES.triplePatti) },
      { game: 'Half Sangam', desc: 'Pana + Digit Combo', rate: toRate(ratesMap.halfSangam, DEFAULT_RATES.halfSangam) },
      { game: 'Full Sangam', desc: 'Open + Close Pana', rate: toRate(ratesMap.fullSangam, DEFAULT_RATES.fullSangam) },
    ],
    [ratesMap]
  );

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-3xl mx-auto space-y-3">
        <div className="flex items-center justify-between gap-3">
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
            <h1 className="text-base sm:text-xl font-extrabold text-white">Game Payout Rates</h1>
          </div>
          <span className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            Example: ₹10 Bet
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#121722]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#0b0e14] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pl-3.5 pr-2 w-10">#</th>
                <th className="py-2.5 px-2.5">Game Type</th>
                <th className="py-2.5 px-2.5 text-right">Rate (₹1 =)</th>
                <th className="py-2.5 pl-2.5 pr-3.5 text-right">₹10 Wins</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
              {GAME_RATE_ROWS.map((row, idx) => (
                <tr key={row.game} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-2.5 pl-3.5 pr-2 font-mono text-[11px] text-slate-500 tabular-nums">{idx + 1}</td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-bold text-white">{row.game}</div>
                    <div className="text-[11px] text-slate-400">{row.desc}</div>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-extrabold text-amber-400 tabular-nums">
                    {row.rate}x
                  </td>
                  <td className="py-2.5 pl-2.5 pr-3.5 text-right font-bold text-emerald-400 tabular-nums">
                    ₹{(row.rate * 10).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default GameRate;
