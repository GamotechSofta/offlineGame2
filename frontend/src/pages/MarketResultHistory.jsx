import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import ResultDatePicker from '../components/ResultDatePicker';
import { useRefreshOnMarketReset } from '../hooks/useRefreshOnMarketReset';
import { useSectionAutoRefresh } from '../hooks/useSectionAutoRefresh';

const toDateKeyIST = (d) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return '';
  }
};

const MarketResultHistory = () => {
  const navigate = useNavigate();
  const [results, setResults] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyDeclared, setOnlyDeclared] = useState(false);
  const todayKey = useMemo(() => toDateKeyIST(new Date()), []);

  const handleDateChange = (nextDate) => {
    const k = toDateKeyIST(nextDate);
    if (k && k > todayKey) {
      setSelectedDate(new Date());
      return;
    }
    setSelectedDate(nextDate);
  };

  const fetchResults = React.useCallback(async (dateToFetch = selectedDate) => {
    try {
      const dateKey = toDateKeyIST(dateToFetch) || todayKey;
      const res = await fetch(`${API_BASE_URL}/markets/result-history?date=${encodeURIComponent(dateKey)}`);
      const data = await res.json();
      if (data?.success && Array.isArray(data?.data)) setResults(data.data);
    } catch {
      // ignore network error
    }
  }, [selectedDate, todayKey]);

  useEffect(() => {
    let active = true;
    const dateKey = toDateKeyIST(selectedDate) || todayKey;
    fetch(`${API_BASE_URL}/markets/result-history?date=${encodeURIComponent(dateKey)}`)
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.success && Array.isArray(data?.data)) setResults(data.data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [selectedDate, todayKey]);

  useSectionAutoRefresh({
    enabled: true,
    intervalMs: 30000,
    immediate: false,
    onRefresh: () => void fetchResults(),
  });

  useRefreshOnMarketReset(() => void fetchResults());

  const rows = useMemo(() => {
    const list = Array.isArray(results) ? results : [];
    const mapped = list
      .map((x) => {
        const result = (x?.displayResult || '***-**-***').toString().trim();
        const isDeclared = result !== '***-**-***';
        return {
          id: x?._id || `${x?.marketId || ''}-${x?.dateKey || ''}`,
          name: (x?.marketName || '').toString().trim(),
          result,
          isDeclared,
        };
      })
      .filter((x) => x.name);
    mapped.sort((a, b) => a.name.localeCompare(b.name));
    return mapped.filter((r) => {
      if (onlyDeclared && !r.isDeclared) return false;
      const q = searchTerm.trim().toLowerCase();
      if (q && !r.name.toLowerCase().includes(q) && !r.result.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [results, searchTerm, onlyDeclared]);

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-6xl mx-auto space-y-3">
        {/* Compact Header + Date Picker */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="!min-h-0 w-9 h-9 shrink-0 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold tracking-wide truncate text-white">Market Results</h1>
          </div>

          <ResultDatePicker
            value={selectedDate}
            onChange={handleDateChange}
            maxDate={new Date()}
            label=""
            buttonClassName="px-3.5 py-1.5 rounded-xl bg-[#121722] border border-white/15 text-amber-300 font-bold text-xs shadow-sm hover:border-amber-400 transition-colors"
          />
        </div>

        {/* Search + Filter */}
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
              placeholder="Search market or number..."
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

          <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#121722] p-0.5">
            <button
              type="button"
              onClick={() => setOnlyDeclared(false)}
              className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                !onlyDeclared ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              All ({results.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyDeclared(true)}
              className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                onlyDeclared ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Declared
            </button>
          </div>
        </div>

        {/* Multi-Col Compact Results Grid */}
        {rows.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-10 text-center text-xs text-slate-400">
            No markets found.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {rows.map((r) => (
              <div
                key={r.id}
                className="rounded-xl bg-[#121722] border border-[#5a542c]/70 px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-amber-400/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold tracking-wide text-white truncate">
                    {r.name.toUpperCase()}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    {r.isDeclared ? 'Result Declared' : 'Awaiting Result'}
                  </div>
                </div>
                <div className="text-sm sm:text-base font-extrabold tracking-wider text-[#e5484d] tabular-nums shrink-0">
                  {r.result}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MarketResultHistory;
