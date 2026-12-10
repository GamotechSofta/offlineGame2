import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import { isPastClosingTime, isMarketOpenOnISTDay } from '../utils/marketTiming';
import { useRefreshOnMarketReset } from '../hooks/useRefreshOnMarketReset';
import { useSectionAutoRefresh } from '../hooks/useSectionAutoRefresh';

const getStatusBadge = (status, weeklyOff) => {
  if (status === 'closed' && weeklyOff) {
    return {
      text: 'WEEKLY OFF',
      cls: 'bg-[#b91c1c] text-white',
    };
  }
  if (status === 'closed') {
    return {
      text: 'RUNNING FOR TOMORROW',
      cls: 'bg-[#cc2424] text-white',
    };
  }
  if (status === 'running') {
    return {
      text: 'RUNNING FOR CLOSE',
      cls: 'bg-[#d96200] text-white',
    };
  }
  return {
    text: 'MARKET IS OPEN',
    cls: 'bg-[#098743] text-white',
  };
};

const getTimePeriod = (startingTime) => {
  if (!startingTime) return 'day';
  const [hStr] = String(startingTime).split(':');
  const hour = parseInt(hStr, 10);
  if (!Number.isFinite(hour)) return 'day';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'day';
  return 'night';
};

const MarketCard = ({ market, onOpen }) => {
  const isClickable = market.status === 'open' || market.status === 'running';
  const badge = getStatusBadge(market.status, market.weeklyOff);

  return (
    <article
      onClick={() => isClickable && onOpen(market)}
      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#5a542c] bg-[#121923] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isClickable
          ? 'cursor-pointer hover:-translate-y-1 hover:border-amber-400/80 hover:shadow-[0_12px_28px_rgba(0,0,0,0.45)] active:scale-[0.98]'
          : 'cursor-not-allowed'
      }`}
    >
      <div className="px-2 pt-2 pb-2 sm:px-3 sm:pt-2.5 sm:pb-2.5 text-center">
        <h3 className="truncate text-[11px] sm:text-[13px] font-extrabold uppercase tracking-wide text-white">
          {market.gameName}
        </h3>

        <div className="mt-0.5 sm:mt-1 tabular-nums text-[11px] sm:text-sm font-extrabold tracking-[0.14em] sm:tracking-[0.16em] text-[#e5484d]">
          {market.result}
        </div>

        <div className="mt-1.5 sm:mt-2 flex items-center justify-between gap-1 sm:gap-1.5 rounded-xl bg-[#363d49] px-1.5 py-1 sm:px-3 sm:py-1.5 text-[9.5px] sm:text-xs">
          <div className="min-w-0 text-center leading-tight">
            <div className="whitespace-nowrap tabular-nums font-bold text-white">
              {market.startingTimeFormatted || '-'}
            </div>
            <div className="mt-0.5 text-[8px] sm:text-[9px] font-semibold uppercase tracking-wider text-slate-300">
              OPEN
            </div>
          </div>

          <div className="hidden min-[360px]:flex shrink-0 items-center justify-center text-slate-300">
            <svg className="h-3 w-3 sm:h-3.5 sm:w-3.5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
              <circle cx="12" cy="13" r="8" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4l2.5 1.5M9.5 3h5M12 3v2" />
            </svg>
          </div>

          <div className="min-w-0 text-center leading-tight">
            <div className="whitespace-nowrap tabular-nums font-bold text-white">
              {market.closingTimeFormatted || '-'}
            </div>
            <div className="mt-0.5 text-[8px] sm:text-[9px] font-semibold uppercase tracking-wider text-slate-300">
              CLOSE
            </div>
          </div>
        </div>
      </div>

      <div className={`truncate px-1.5 sm:px-2.5 py-1.5 text-center text-[8.5px] sm:text-[10px] font-extrabold uppercase tracking-normal sm:tracking-wider ${badge.cls}`}>
        {badge.text}
      </div>
    </article>
  );
};

const Section1 = ({ searchQuery = '', onSearchChange, hideSearchInput = false }) => {
  const navigate = useNavigate();
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [showAllPopular, setShowAllPopular] = useState(false);
  const [showAllMarkets, setShowAllMarkets] = useState(true);
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const formatTime = (time24) => {
    if (!time24) return '';
    const [hours, minutes] = time24.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const getMarketStatus = (market) => {
    if (!isMarketOpenOnISTDay(market)) {
      return { status: 'closed', timer: null, weeklyOff: true };
    }
    if (isPastClosingTime(market)) {
      return { status: 'closed', timer: null };
    }
    const hasOpening = market.openingNumber && /^\d{3}$/.test(String(market.openingNumber));
    const hasClosing = market.closingNumber && /^\d{3}$/.test(String(market.closingNumber));

    if (hasOpening && hasClosing) {
      return { status: 'closed', timer: null };
    }
    if (hasOpening && !hasClosing) {
      return { status: 'running', timer: null };
    }
    return { status: 'open', timer: null, weeklyOff: false };
  };

  const fetchMarkets = useCallback(async (background = false) => {
    try {
      if (!background) setLoading(true);
      const response = await fetch(`${API_BASE_URL}/markets/get-markets`);
      const data = await response.json();

      if (data.success) {
        const mainOnly = (data.data || []).filter((m) => m.marketType !== 'startline');
        const transformedMarkets = mainOnly.map((market) => {
          const st = getMarketStatus(market);
          const openingTimeFormatted = formatTime(market.startingTime);
          const closingTimeFormatted = formatTime(market.closingTime);
          return {
            id: market._id,
            gameName: market.marketName,
            timeRange: `${openingTimeFormatted} - ${closingTimeFormatted}`,
            result: market.displayResult || '***-**-***',
            status: st.status,
            timer: st.timer,
            weeklyOff: !!st.weeklyOff,
            winNumber: market.winNumber,
            startingTime: market.startingTime,
            closingTime: market.closingTime,
            betClosureTime: market.betClosureTime ?? 0,
            openingNumber: market.openingNumber,
            closingNumber: market.closingNumber,
            openDays: market.openDays,
            startingTimeFormatted: openingTimeFormatted,
            closingTimeFormatted: closingTimeFormatted,
            period: getTimePeriod(market.startingTime),
          };
        });
        setMarkets(transformedMarkets);
      }
    } catch (error) {
      if (!background) console.error('Error fetching markets:', error);
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMarkets(false);
  }, [fetchMarkets]);

  useSectionAutoRefresh({
    enabled: true,
    intervalMs: 45000,
    immediate: false,
    onRefresh: () => void fetchMarkets(true),
  });

  useRefreshOnMarketReset(() => void fetchMarkets(true));

  const openMarket = (market) => {
    navigate('/bidoptions', { state: { market } });
  };

  const filteredMarkets = useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();
    return markets.filter((m) => {
      if (q && !String(m.gameName || '').toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'open') return m.status === 'open' || m.status === 'running';
      if (filter === 'close') return m.status === 'closed';
      if (filter === 'morning' || filter === 'day' || filter === 'night') {
        return m.period === filter;
      }
      return true;
    });
  }, [markets, searchQuery, filter]);

  const popularMarkets = useMemo(() => {
    const openFirst = [...filteredMarkets].sort((a, b) => {
      const score = (s) => (s === 'open' ? 0 : s === 'running' ? 1 : 2);
      return score(a.status) - score(b.status);
    });
    return showAllPopular ? openFirst : openFirst.slice(0, 5);
  }, [filteredMarkets, showAllPopular]);

  const visibleAllMarkets = useMemo(() => {
    return showAllMarkets ? filteredMarkets : filteredMarkets.slice(0, 12);
  }, [filteredMarkets, showAllMarkets]);

  const filterButtons = [
    { id: 'all', label: 'All' },
    { id: 'open', label: 'Open', dot: 'bg-emerald-400' },
    { id: 'close', label: 'Close', dot: 'bg-red-500' },
    { id: 'morning', label: 'Morning' },
    { id: 'day', label: 'Day' },
    { id: 'night', label: 'Night' },
  ];

  return (
    <section id="all-markets" className="w-full space-y-5 home-enter home-enter-delay-2">
      {/* Search + Filter Bar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        {!hideSearchInput && (
          <div className="relative w-full flex-1 lg:max-w-md">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <input
              id="hub-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Search markets, games..."
              className="w-full rounded-full border border-white/10 bg-[#0e1525] py-2 pl-9 pr-4 text-xs sm:text-sm text-white placeholder-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>
        )}

        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hidden pb-0.5 sm:flex-wrap sm:pb-0">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`!min-h-0 shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 sm:py-1 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-white/10 bg-[#0e1525] text-slate-300 hover:border-amber-400/40'
                }`}
              >
                {btn.dot && !active && <span className={`h-1.5 w-1.5 rounded-full ${btn.dot}`} />}
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Popular Markets */}
      {!loading && popularMarkets.length > 0 && (
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-amber-400" viewBox="0 0 24 24" fill="currentColor">
                <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm0 2h14v2H5v-2z" />
              </svg>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                Popular Markets
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAllPopular((v) => !v)}
              className="!min-h-0 py-1 text-xs font-semibold text-amber-400 hover:text-amber-300"
            >
              {showAllPopular ? 'Show less' : 'View All →'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {popularMarkets.map((market) => (
              <MarketCard
                key={`pop-${market.id}`}
                market={market}
                onOpen={openMarket}
                showClock={false}
              />
            ))}
          </div>
        </div>
      )}

      {/* All Markets */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-4 w-4 grid-cols-2 gap-0.5 rounded bg-amber-400 p-0.5">
              <span className="rounded-[1px] bg-slate-950" />
              <span className="rounded-[1px] bg-slate-950" />
              <span className="rounded-[1px] bg-slate-950" />
              <span className="rounded-[1px] bg-slate-950" />
            </span>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              All Markets
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAllMarkets((v) => !v)}
            className="!min-h-0 py-1 text-xs font-semibold text-amber-400 hover:text-amber-300"
          >
            {showAllMarkets ? `${filteredMarkets.length} Markets` : 'View All →'}
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[...Array(5)].map((_, idx) => (
              <div
                key={`mkt-skeleton-${idx}`}
                className="h-28 animate-pulse rounded-2xl border border-[#5a542c] bg-[#121923]"
              />
            ))}
          </div>
        ) : visibleAllMarkets.length === 0 ? (
          <div className="rounded-2xl border border-[#5a542c] bg-[#121923] py-10 text-center text-sm text-slate-400">
            No markets match your filter.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {visibleAllMarkets.map((market) => (
              <MarketCard
                key={market.id}
                market={market}
                onOpen={openMarket}
                showClock
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Section1;
