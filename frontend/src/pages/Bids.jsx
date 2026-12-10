import React, { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import { getRatesCurrent, getBetHistory } from '../api/bets';
import ResultDatePicker from '../components/ResultDatePicker';
import BetHistoryCard from '../components/BetHistoryCard';
import { useRefreshOnMarketReset } from '../hooks/useRefreshOnMarketReset';
import { useSectionAutoRefresh } from '../hooks/useSectionAutoRefresh';

const safeParse = (raw, fallback) => {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const formatTxnTime = (iso) => {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const time = d
      .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
      .replace(/\s+/g, ' ')
      .toUpperCase();
    return `${date}, ${time}`;
  } catch {
    return '—';
  }
};

const renderBetNumber = (val) => {
  const s = (val ?? '').toString().trim();
  if (/^\d{2}$/.test(s)) return `${s[0]} · ${s[1]}`;
  return s || '-';
};

const sumDigits = (str) => [...String(str)].reduce((acc, c) => acc + (Number(c) || 0), 0);
const lastDigit = (str) => sumDigits(str) % 10;
const normalizeMarketName = (s) => (s || '').toString().trim().toLowerCase();
const isStarlineMarketName = (s) => {
  const k = normalizeMarketName(s);
  return k.includes('starline') || k.includes('startline') || k.includes('star line') || k.includes('start line');
};

const inferBetKind = (betNumberRaw) => {
  const s = (betNumberRaw ?? '').toString().trim();
  if (!s) return 'unknown';
  if (s.includes('-')) {
    const [a, b] = s.split('-').map((x) => (x || '').trim());
    if (/^\d{3}$/.test(a) && /^\d{3}$/.test(b)) return 'full-sangam';
    if (/^\d{3}$/.test(a) && /^\d$/.test(b)) return 'half-sangam-open';
    if (/^\d$/.test(a) && /^\d{3}$/.test(b)) return 'half-sangam-close';
    return 'unknown';
  }
  if (/^\d$/.test(s)) return 'digit';
  if (/^\d{2}$/.test(s)) return 'jodi';
  if (/^\d{3}$/.test(s)) return 'panna';
  return 'unknown';
};

const labelForType = (typeRaw) => {
  const t = (typeRaw ?? '').toString().trim().toLowerCase();
  if (!t) return 'Bet';
  const map = {
    single: 'Single Digit',
    digit: 'Single Digit',
    jodi: 'Jodi',
    panna: 'Pana',
    singlepatti: 'Single Patti',
    single_patti: 'Single Patti',
    doublepatti: 'Double Patti',
    double_patti: 'Double Patti',
    triplepatti: 'Triple Patti',
    triple_patti: 'Triple Patti',
    'half-sangam': 'Half Sangam',
    halfsangam: 'Half Sangam',
    'full-sangam': 'Full Sangam',
    fullsangam: 'Full Sangam',
    'sp-motor': 'SP Motor',
    'dp-motor': 'DP Motor',
    't-motor': 'T Motor',
    'sp-common': 'SP Common',
    'cp-common': 'CP (Common Pana)',
    'dp-common': 'DP Common',
    chart: 'Chart Game',
    oddeven: 'Odd Even',
    'odd-even': 'Odd Even',
  };
  return map[t] || typeRaw || 'Bet';
};

const shortGameLabel = (label) => {
  const s = String(label || '').trim();
  if (!s) return 'Bet';
  if (s === 'Single Digit') return 'Digit';
  return s;
};

// Backend defaults (must match backend/models/rate/rate.js) – used when API rates not loaded
const DEFAULT_RATES = { single: 10, jodi: 100, singlePatti: 150, doublePatti: 300, triplePatti: 1000, halfSangam: 5000, fullSangam: 10000 };

const rateNum = (val, def) => (Number.isFinite(Number(val)) && Number(val) >= 0 ? Number(val) : def);
const getPayoutMultiplier = (kind, betNumberRaw, ratesMap) => {
  const r = ratesMap && typeof ratesMap === 'object' ? ratesMap : DEFAULT_RATES;
  if (kind === 'digit') return rateNum(r.single, DEFAULT_RATES.single);
  if (kind === 'jodi') return rateNum(r.jodi, DEFAULT_RATES.jodi);
  if (kind === 'half-sangam-open' || kind === 'half-sangam-close') return rateNum(r.halfSangam, DEFAULT_RATES.halfSangam);
  if (kind === 'full-sangam') return rateNum(r.fullSangam, DEFAULT_RATES.fullSangam);
  if (kind === 'panna') {
    const s = (betNumberRaw ?? '').toString().trim();
    if (/^\d{3}$/.test(s)) {
      const a = s[0], b = s[1], c = s[2];
      const allSame = a === b && b === c;
      const twoSame = a === b || b === c || a === c;
      if (allSame) return rateNum(r.triplePatti, DEFAULT_RATES.triplePatti);
      if (twoSame) return rateNum(r.doublePatti, DEFAULT_RATES.doublePatti);
      return rateNum(r.singlePatti, DEFAULT_RATES.singlePatti);
    }
  }
  return 0;
};

const evaluateBet = ({ market, betNumberRaw, amount, session, ratesMap }) => {
  const opening = market?.openingNumber && /^\d{3}$/.test(String(market.openingNumber)) ? String(market.openingNumber) : null;
  const closing = market?.closingNumber && /^\d{3}$/.test(String(market.closingNumber)) ? String(market.closingNumber) : null;
  const openDigit = opening ? String(lastDigit(opening)) : null;
  const closeDigit = closing ? String(lastDigit(closing)) : null;
  const jodi = openDigit != null && closeDigit != null ? `${openDigit}${closeDigit}` : null;

  const betNumber = (betNumberRaw ?? '').toString().trim();
  const kind = inferBetKind(betNumber);
  const sess = (session || '').toString().trim().toUpperCase();

  const declared =
    kind === 'digit'
      ? (sess === 'OPEN' ? !!openDigit : sess === 'CLOSE' ? !!closeDigit : !!(openDigit && closeDigit))
      : kind === 'panna'
        ? (sess === 'OPEN' ? !!opening : sess === 'CLOSE' ? !!closing : !!(opening && closing))
        : kind === 'jodi'
          ? !!jodi
          : kind === 'half-sangam-open'
            ? !!(opening && openDigit)
            : kind === 'half-sangam-close' || kind === 'full-sangam'
              ? !!(opening && closing)
            : false;

  if (!declared) return { state: 'pending', kind, payout: 0 };

  let won = false;
  if (kind === 'digit') {
    if (sess === 'OPEN') won = betNumber === openDigit;
    else if (sess === 'CLOSE') won = betNumber === closeDigit;
    else won = betNumber === openDigit || betNumber === closeDigit;
  } else if (kind === 'jodi') {
    won = betNumber === jodi;
  } else if (kind === 'panna') {
    if (sess === 'OPEN') won = betNumber === opening;
    else if (sess === 'CLOSE') won = betNumber === closing;
    else won = betNumber === opening || betNumber === closing;
  } else if (kind === 'full-sangam') {
    won = betNumber === `${opening}-${closing}`;
  } else if (kind === 'half-sangam-open') {
    // Half Sangam (O) in this app is Open Pana + Open Ank (derived from Open Pana),
    // so it can be decided as soon as OPEN result is declared.
    won = betNumber === `${opening}-${openDigit}`;
  } else if (kind === 'half-sangam-close') {
    won = betNumber === `${openDigit}-${closing}`;
  }

  if (!won) return { state: 'lost', kind, payout: 0 };

  const mul = getPayoutMultiplier(kind, betNumber, ratesMap);
  const payout = mul > 0 ? (Number(amount) || 0) * mul : 0;
  return { state: 'won', kind, payout };
};

const Bids = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const handleBack = () => {
    // Desktop: always go Home (as requested).
    try {
      if (window?.matchMedia?.('(min-width: 768px)')?.matches) {
        navigate('/');
        return;
      }
    } catch {
      // ignore matchMedia error
    }

    // Mobile: go to previous real page, not just switch sections.
    try {
      const prev = sessionStorage.getItem('prevPathname');
      if (prev && prev !== '/bids' && prev !== '/bet-history' && prev !== '/market-result-history') {
        navigate(prev);
        return;
      }
    } catch {
      // ignore sessionStorage error
    }
    navigate(-1);
  };

  const items = useMemo(() => ([
    {
      title: 'Bet History',
      subtitle: 'All Matka, Casino, Lottery & Games',
      color: '#f3b61b'
    },
    {
      title: 'Game Results',
      subtitle: 'Daily market open & close results',
      color: '#25d366',
      iconUrl: 'https://res.cloudinary.com/dzd47mpdo/image/upload/v1769799295/result_ekwn16.png'
    },
    {
      title: 'Game Bet History',
      subtitle: 'All Casino, Lottery & Instant Games',
      color: '#60a5fa',
    },
  ]), []);

  const TAB_TO_TITLE = useMemo(() => ({
    'bet-history': 'Bet History',
    'game-results': 'Game Results',
    'game-bet-history': 'Game Bet History',
  }), []);
  const TITLE_TO_TAB = useMemo(() => ({
    'Bet History': 'bet-history',
    'Game Results': 'game-results',
    'Game Bet History': 'game-bet-history',
  }), []);

  const tabParam = (searchParams.get('tab') || '').toString();
  const initialTitle = TAB_TO_TITLE[tabParam] || (items[0]?.title || 'Bet History');
  const [activeTitle, setActiveTitle] = useState(initialTitle);
  const isBetHistoryPanel = activeTitle === 'Bet History';
  const isGameResultsPanel = activeTitle === 'Game Results';
  const rightPanelTitle = activeTitle === 'Game Results' ? 'Market Result History' : activeTitle;
  const historyScope = 'main';
  const isAnyHistoryPanel = isBetHistoryPanel;

  // Desktop Bet History filters (desktop panel inside My Bets)
  const [isDesktopFilterOpen, setIsDesktopFilterOpen] = useState(false);
  const [desktopSortBy, setDesktopSortBy] = useState('newest');
  const [selectedSessions, setSelectedSessions] = useState([]); // ['OPEN','CLOSE']
  const [selectedStatuses, setSelectedStatuses] = useState([]); // ['Win','Lost','Pending']
  const [selectedMarkets, setSelectedMarkets] = useState([]); // normalized market keys
  const [draftSessions, setDraftSessions] = useState([]);
  const [draftStatuses, setDraftStatuses] = useState([]);
  const [draftMarkets, setDraftMarkets] = useState([]);

  // Keep selected desktop panel on refresh (via ?tab=...)
  useEffect(() => {
    const t = TAB_TO_TITLE[tabParam];
    if (t && t !== activeTitle) setActiveTitle(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabParam]);

  // Write the tab param whenever selection changes
  useEffect(() => {
    const nextTab = TITLE_TO_TAB[activeTitle] || 'bet-history';
    if (searchParams.get('tab') === nextTab) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTitle]);

  const handleMobileItemClick = (item) => {
    if (item?.title === 'Bet History') {
      navigate('/bet-history');
      return;
    }
    if (item?.title === 'Game Results') {
      navigate('/market-result-history');
      return;
    }
    if (item?.title === 'Game Bet History') {
      navigate('/bet-history?tab=casino&title=Casino%20%26%20Games%20History');
      return;
    }
    setActiveTitle(item.title);
  };

  const handleDesktopItemClick = (item) => {
    if (item?.title === 'Game Bet History') {
      navigate('/bet-history?tab=casino&title=Casino%20%26%20Games%20History');
      return;
    }
    setActiveTitle(item.title);
  };

  const desktopUserId = useMemo(() => {
    const u = safeParse(localStorage.getItem('user') || 'null', null);
    return u?._id || u?.id || u?.userId || u?.userid || u?.user_id || u?.uid || null;
  }, []);
  const [apiBets, setApiBets] = useState([]);
  const [betsLoading, setBetsLoading] = useState(true);

  const [markets, setMarkets] = useState([]);
  const [ratesMap, setRatesMap] = useState(null);

  const toDateKeyIST = (d) => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d || new Date());
    } catch {
      return '';
    }
  };

  const todayKey = useMemo(() => toDateKeyIST(new Date()), []);

  const [resultsDate, setResultsDate] = useState(() => new Date());
  const [resultsRows, setResultsRows] = useState([]);

  const fetchMarkets = async (background = false) => {
    try {
      const res = await fetch(`${API_BASE_URL}/markets/get-markets`);
      const data = await res.json();
      const apply = () => {
        if (data?.success && Array.isArray(data?.data)) setMarkets(data.data);
      };
      if (background) startTransition(apply);
      else apply();
    } catch {
      // ignore
    }
  };

  const fetchHistory = useCallback(async () => {
    try {
      const dateKey = toDateKeyIST(resultsDate) || toDateKeyIST(new Date());
      const res = await fetch(`${API_BASE_URL}/markets/result-history?date=${encodeURIComponent(dateKey)}`);
      const data = await res.json();
      if (data?.success && Array.isArray(data?.data)) {
        const mapped = data.data.map((x) => ({
          id: x?._id || `${x?.marketId || ''}-${x?.dateKey || ''}`,
          name: (x?.marketName || '').toString().trim(),
          result: (x?.displayResult || '***-**-***').toString().trim(),
        })).filter((x) => x.name);
        mapped.sort((a, b) => a.name.localeCompare(b.name));
        setResultsRows(mapped);
      } else {
        setResultsRows([]);
      }
    } catch {
      setResultsRows([]);
    }
  }, [resultsDate]);

  const refetchAll = async () => {
    await Promise.all([fetchMarkets(true), fetchHistory()]);
    const result = await getBetHistory();
    const apply = () => {
      if (result?.success && Array.isArray(result?.data)) setApiBets(result.data);
    };
    startTransition(apply);
  };

  useRefreshOnMarketReset(refetchAll);
  useEffect(() => {
    let alive = true;
    getRatesCurrent().then((result) => {
      if (!alive) return;
      if (result?.success && result?.data) setRatesMap(result.data);
    });
    return () => { alive = false; };
  }, []);

  const refreshMarketsAndBets = useCallback(async (background = false) => {
    await fetchMarkets(background);
    const result = await getBetHistory();
    const apply = () => {
      if (result?.success && Array.isArray(result?.data)) setApiBets(result.data);
      else setApiBets([]);
      setBetsLoading(false);
    };
    if (background) startTransition(apply);
    else apply();
  }, []);

  useEffect(() => {
    void refreshMarketsAndBets(false);
  }, [refreshMarketsAndBets]);

  useSectionAutoRefresh({
    enabled: !!desktopUserId,
    intervalMs: 30000,
    immediate: false,
    onRefresh: () => void refreshMarketsAndBets(true),
  });

  const marketByName = useMemo(() => {
    const map = new Map();
    for (const m of markets || []) {
      map.set(normalizeMarketName(m?.marketName), m);
    }
    return map;
  }, [markets]);

  useEffect(() => {
    const k = toDateKeyIST(resultsDate);
    if (k && k > todayKey) setResultsDate(new Date());
  }, [resultsDate, todayKey]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory, todayKey]);

  useSectionAutoRefresh({
    enabled: isGameResultsPanel,
    intervalMs: 45000,
    immediate: false,
    onRefresh: () => void fetchHistory(),
  });

  const desktopRows = useMemo(() => {
    return (apiBets || []).map((b, idx) => {
      const points = Number(b?.amount || 0) || 0;
      const session = (b?.betOn || '').toString().trim().toUpperCase();
      const market = (b?.marketId?.marketName || '').toString().trim() || 'MARKET';
      const marketKey = normalizeMarketName(market);
      const fromList = marketByName.get(marketKey);
      const fromBet = typeof b?.marketId === 'object' && b.marketId ? b.marketId : null;
      const mergedMarket = {
        openingNumber: fromList?.openingNumber ?? fromBet?.openingNumber,
        closingNumber: fromList?.closingNumber ?? fromBet?.closingNumber,
      };
      const computed = evaluateBet({
        market: mergedMarket,
        betNumberRaw: b?.betNumber,
        amount: points,
        session,
        ratesMap,
      });
      const storedState = b?.status === 'won' ? 'won' : b?.status === 'lost' ? 'lost' : '';
      const storedPayout = Number(b?.payout) || 0;
      const verdict =
        storedState === 'won' || storedState === 'lost'
          ? { ...computed, state: storedState, payout: storedPayout }
          : computed;
      const statusLabel = verdict.state === 'won' ? 'Win' : verdict.state === 'lost' ? 'Lost' : 'Pending';
      return {
        x: {
          id: b?._id || `bet-${idx}`,
          createdAt: b?.createdAt,
          labelKey: labelForType(b?.betType || 'Bet'),
        },
        r: { id: b?._id, number: b?.betNumber },
        idx,
        betValue: b?.betNumber != null ? renderBetNumber(b.betNumber) : '-',
        gameType: labelForType(b?.betType || 'Bet'),
        points,
        session,
        market,
        marketKey,
        verdict,
        statusLabel,
      };
    });
  }, [apiBets, marketByName, ratesMap]);

  const marketOptions = useMemo(() => {
    const fromApi = (markets || [])
      .map((m) => (m?.marketName || '').toString().trim())
      .filter(Boolean);
    const fromHistory = (desktopRows || [])
      .map((x) => (x?.market || '').toString().trim())
      .filter(Boolean);
    const uniqAll = Array.from(new Set([...fromApi, ...fromHistory]));
    const uniq =
      isAnyHistoryPanel
        ? (historyScope === 'starline'
            ? uniqAll.filter((name) => isStarlineMarketName(name))
            : uniqAll.filter((name) => !isStarlineMarketName(name)))
        : uniqAll;
    uniq.sort((a, b) => a.localeCompare(b));
    return uniq.map((label) => ({ label, key: normalizeMarketName(label) }));
  }, [markets, desktopRows, isAnyHistoryPanel, historyScope]);

  const filteredDesktopRows = useMemo(() => {
    const effectiveSelectedMarkets = isAnyHistoryPanel
      ? (historyScope === 'starline'
          ? (selectedMarkets || []).filter((k) => isStarlineMarketName(k))
          : (selectedMarkets || []).filter((k) => !isStarlineMarketName(k)))
      : selectedMarkets;
    const rows = (desktopRows || []).filter((row) => {
      if (isAnyHistoryPanel) {
        const isStar = isStarlineMarketName(row.market);
        if (historyScope === 'starline' && !isStar) return false;
        if (historyScope !== 'starline' && isStar) return false;
      }
      if (selectedSessions.length > 0 && !selectedSessions.includes(row.session)) return false;
      if (effectiveSelectedMarkets.length > 0 && !effectiveSelectedMarkets.includes(row.marketKey)) return false;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(row.statusLabel)) return false;
      return true;
    });
    const byTimeDesc = (a, b) => {
      const ta = new Date(a.x?.createdAt || 0).getTime();
      const tb = new Date(b.x?.createdAt || 0).getTime();
      return tb - ta;
    };
    const winSortRank = (state) => (state === 'won' ? 0 : state === 'pending' ? 1 : 2);
    const list = [...rows];
    list.sort((a, b) => {
      if (desktopSortBy === 'oldest') return -byTimeDesc(a, b);
      if (desktopSortBy === 'highest-stake') return (Number(b.points) || 0) - (Number(a.points) || 0) || byTimeDesc(a, b);
      if (desktopSortBy === 'highest-win') return (Number(b.verdict?.payout) || 0) - (Number(a.verdict?.payout) || 0) || byTimeDesc(a, b);
      if (desktopSortBy === 'won-first') {
        const d = winSortRank(a.verdict.state) - winSortRank(b.verdict.state);
        return d !== 0 ? d : byTimeDesc(a, b);
      }
      return byTimeDesc(a, b);
    });
    return list;
  }, [desktopRows, selectedMarkets, selectedSessions, selectedStatuses, isAnyHistoryPanel, historyScope, desktopSortBy]);

  useEffect(() => {
    if (!isDesktopFilterOpen) return;
    setDraftSessions(selectedSessions);
    setDraftStatuses(selectedStatuses);
    setDraftMarkets(selectedMarkets);
  }, [isDesktopFilterOpen, selectedMarkets, selectedSessions, selectedStatuses]);

  const toggleDraft = (arr, value, setArr) => {
    setArr((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  return (
    <div className="min-h-screen bg-[#0d1017] text-white pl-3 pr-3 sm:pl-4 sm:pr-4 pt-2 sm:pt-3 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
      <style>{`
        .hide-scrollbar {
          scrollbar-width: none; /* Firefox */
          -ms-overflow-style: none; /* IE/Edge */
        }
        .hide-scrollbar::-webkit-scrollbar {
          display: none; /* Chrome/Safari */
          width: 0;
          height: 0;
        }
      `}</style>
      <div className="w-full max-w-6xl mx-auto">
        <div className="mb-3 md:grid md:grid-cols-[280px_1fr] md:gap-5 md:items-center">
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleBack}
              className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold text-white">My Bets</h1>
          </div>

          <div className="hidden md:flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="text-lg font-extrabold text-white truncate">{rightPanelTitle}</div>
            {isGameResultsPanel ? (
              <div className="w-[260px] shrink-0">
                <ResultDatePicker
                  value={resultsDate}
                  onChange={setResultsDate}
                  maxDate={new Date()}
                  label=""
                  buttonClassName="px-3.5 py-1.5 rounded-xl bg-[#121722] border border-white/15 text-amber-300 font-bold text-xs shadow-sm hover:border-amber-400 transition-colors"
                />
              </div>
            ) : isAnyHistoryPanel ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#121722] p-0.5">
                  {[
                    { key: 'all', label: 'All', statuses: [] },
                    { key: 'win', label: 'Won', statuses: ['Win'] },
                    { key: 'lost', label: 'Lost', statuses: ['Lost'] },
                    { key: 'pending', label: 'Pending', statuses: ['Pending'] },
                  ].map(({ key, label, statuses }) => {
                    const isAll = key === 'all';
                    const active = isAll
                      ? selectedStatuses.length === 0
                      : selectedStatuses.length === 1 && selectedStatuses[0] === statuses[0];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedStatuses(statuses)}
                        className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <select
                  value={desktopSortBy}
                  onChange={(e) => setDesktopSortBy(e.target.value)}
                  aria-label="Sort bets"
                  className="h-8 rounded-xl border border-white/10 bg-[#121722] px-2.5 text-xs font-semibold text-amber-300 focus:border-amber-400 focus:outline-none"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="won-first">Won First</option>
                  <option value="highest-stake">Highest Stake</option>
                  <option value="highest-win">Highest Win</option>
                </select>
                <button
                  type="button"
                  onClick={() => setIsDesktopFilterOpen(true)}
                  className="!min-h-0 h-8 shrink-0 px-3 rounded-xl border border-white/15 bg-[#121722] text-slate-200 font-semibold text-xs hover:border-amber-400/50 hover:text-amber-300 transition-colors"
                >
                  Markets
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Mobile: compact list layout */}
        <div className="space-y-2.5 md:hidden">
          {items.map((item) => (
            <div
              key={item.title}
              onClick={() => handleMobileItemClick(item)}
              className="bg-[#121722] border border-white/10 rounded-xl p-3 flex items-center justify-between hover:border-amber-400/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-black shrink-0"
                  style={{ backgroundColor: item.color }}
                >
                  {item.iconUrl ? (
                    <img src={item.iconUrl} alt={item.title} className="w-5 h-5 object-contain" />
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2" />
                      <circle cx="12" cy="12" r="8" />
                    </svg>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{item.title}</p>
                  <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#0b0e14] border border-white/15 flex items-center justify-center text-amber-400 shrink-0">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: compact sidebar + data-rich right panel */}
        <div className="hidden md:grid md:grid-cols-[280px_1fr] md:gap-5 md:items-start">
          <aside className="md:sticky md:top-[84px] space-y-2">
            {items.map((item) => {
              const active = item.title === activeTitle;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => handleDesktopItemClick(item)}
                  className={`w-full text-left bg-[#121722] border rounded-xl p-3 flex items-center justify-between transition-colors ${
                    active ? 'border-amber-400/70 bg-[#171d2b]' : 'border-white/10 hover:border-amber-400/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-black shrink-0"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.iconUrl ? (
                        <img src={item.iconUrl} alt={item.title} className="w-5 h-5 object-contain" />
                      ) : (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2" />
                          <circle cx="12" cy="12" r="8" />
                        </svg>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${
                    active ? 'bg-amber-500 border-amber-500 text-slate-950' : 'bg-[#0b0e14] border-white/15 text-slate-400'
                  }`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              );
            })}
          </aside>

          <main className="bg-transparent border-0 p-0">
            {isAnyHistoryPanel ? (
              <div className="max-h-[calc(100vh-175px)] overflow-y-auto hide-scrollbar rounded-xl border border-white/10 bg-[#121722]">
                {betsLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400">Loading bets...</div>
                ) : !desktopUserId ? (
                  <div className="py-8 text-center text-xs text-slate-400">Please login to see your bet history.</div>
                ) : filteredDesktopRows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">No bets found for selected filter.</div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-[#0b0e14] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 pl-3.5 pr-2 w-10">#</th>
                        <th className="py-2.5 px-2.5">Time</th>
                        <th className="py-2.5 px-2.5">Market</th>
                        <th className="py-2.5 px-2.5">Session / Pick</th>
                        <th className="py-2.5 px-2.5 text-right">Stake</th>
                        <th className="py-2.5 px-2.5 text-right">Win</th>
                        <th className="py-2.5 pl-2.5 pr-3.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] text-xs">
                      {filteredDesktopRows.slice(0, 100).map(({ x, r, idx, betValue, gameType, points, session, market, verdict, statusLabel }, i) => {
                        const st = statusLabel === 'Win' ? 'won' : statusLabel === 'Lost' ? 'lost' : 'pending';
                        const badgeCls =
                          st === 'won'
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                            : st === 'lost'
                              ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                              : 'border-amber-400/40 bg-amber-500/15 text-amber-300';
                        return (
                          <tr key={`${x.id}-${r?.id ?? idx}`} className="hover:bg-white/[0.03] transition-colors">
                            <td className="py-2.5 pl-3.5 pr-2 font-mono text-[11px] text-slate-500 tabular-nums">{i + 1}</td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-300 tabular-nums">{formatTxnTime(x?.createdAt)}</td>
                            <td className="py-2.5 px-2.5 max-w-[180px]">
                              <div className="font-bold text-white uppercase truncate">{market}</div>
                              <div className="text-[11px] text-slate-400 truncate">{shortGameLabel(gameType)}</div>
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <span className="font-bold text-amber-300 tabular-nums mr-1.5">{betValue}</span>
                              {session && <span className="text-[10px] text-slate-400 uppercase">({session})</span>}
                            </td>
                            <td className="py-2.5 px-2.5 text-right whitespace-nowrap font-semibold text-white tabular-nums">
                              ₹{Number(points || 0).toLocaleString('en-IN')}
                            </td>
                            <td className={`py-2.5 px-2.5 text-right whitespace-nowrap font-bold tabular-nums ${st === 'won' ? 'text-emerald-400' : 'text-slate-500'}`}>
                              {st === 'won' ? `₹${Number(verdict.payout || 0).toLocaleString('en-IN')}` : '—'}
                            </td>
                            <td className="py-2.5 pl-2.5 pr-3.5 text-right whitespace-nowrap">
                              <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badgeCls}`}>
                                {st === 'won' ? 'Won' : statusLabel}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            ) : activeTitle === 'Game Results' ? (
              <div className="max-h-[calc(100vh-175px)] overflow-y-auto hide-scrollbar">
                {resultsRows.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
                    No markets found.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {resultsRows.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl bg-[#121722] border border-[#5a542c]/70 px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="text-xs sm:text-sm font-extrabold tracking-wide text-white truncate">{r.name.toUpperCase()}</div>
                        <div className="text-sm font-extrabold tracking-wider text-[#e5484d] tabular-nums shrink-0">{r.result}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </main>
        </div>
      </div>

      {/* Desktop Bet History Filter modal */}
      {isDesktopFilterOpen ? (
        <div className="fixed inset-0 z-[999] hidden md:flex items-center justify-center px-3 sm:px-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            aria-label="Close filter"
            onClick={() => setIsDesktopFilterOpen(false)}
          />

          <div className="relative w-full max-w-md rounded-[28px] overflow-hidden shadow-2xl border border-white/15 bg-[#121722]">
            <div className="bg-[#0b0e14] text-amber-400 text-center py-4 text-2xl font-extrabold border-b border-white/10">
              Filter Type
            </div>

            <div className="bg-[#121722] text-white">
              <div className="px-5 py-4 max-h-[70vh] overflow-y-auto">
                <div className="text-lg font-bold text-slate-300 mb-3">By Game Type</div>
                <div className="flex items-center justify-around gap-6 pb-4">
                  <label className="flex items-center gap-3 text-base sm:text-lg text-slate-200">
                    <input
                      type="checkbox"
                      className="w-6 h-6 accent-amber-500"
                      checked={draftSessions.includes('OPEN')}
                      onChange={() => toggleDraft(draftSessions, 'OPEN', setDraftSessions)}
                    />
                    Open
                  </label>
                  <label className="flex items-center gap-3 text-base sm:text-lg text-slate-200">
                    <input
                      type="checkbox"
                      className="w-6 h-6 accent-amber-500"
                      checked={draftSessions.includes('CLOSE')}
                      onChange={() => toggleDraft(draftSessions, 'CLOSE', setDraftSessions)}
                    />
                    Close
                  </label>
                </div>

                <div className="h-px bg-white/10 my-3" />

                <div className="text-lg font-bold text-slate-300 mb-3">By Winning Status</div>
                <div className="flex items-center justify-around gap-3 pb-4">
                  {['Win', 'Lost', 'Pending'].map((s) => (
                    <label key={s} className="flex items-center gap-3 text-base sm:text-lg text-slate-200">
                      <input
                        type="checkbox"
                        className="w-6 h-6 accent-amber-500"
                        checked={draftStatuses.includes(s)}
                        onChange={() => toggleDraft(draftStatuses, s, setDraftStatuses)}
                      />
                      {s}
                    </label>
                  ))}
                </div>

                <div className="h-px bg-white/10 my-3" />

                <div className="text-lg font-bold text-slate-300 mb-3">By Games</div>
                <div className="space-y-3 pb-2">
                  {marketOptions.map((name) => (
                    <label
                      key={name.key}
                      className="flex items-center gap-4 bg-[#0b0e14] rounded-xl border border-white/10 shadow-sm px-4 py-4 hover:border-amber-400/50 transition-colors"
                    >
                      <input
                        type="checkbox"
                        className="w-6 h-6 accent-amber-500"
                        checked={draftMarkets.includes(name.key)}
                        onChange={() => toggleDraft(draftMarkets, name.key, setDraftMarkets)}
                      />
                      <span className="text-sm sm:text-base font-semibold tracking-wide text-white">
                        {name.label.toUpperCase()}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-white/10">
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setIsDesktopFilterOpen(false)}
                    className="rounded-full bg-[#0b0e14] border border-white/15 text-slate-300 font-bold py-4 text-base sm:text-lg shadow-md active:scale-[0.99] hover:border-white/30 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSessions(draftSessions);
                      setSelectedStatuses(draftStatuses);
                      setSelectedMarkets(draftMarkets);
                      setIsDesktopFilterOpen(false);
                    }}
                    className="rounded-full bg-amber-500 text-slate-950 font-extrabold py-4 text-base sm:text-lg shadow-md active:scale-[0.99] hover:bg-amber-400 transition-colors"
                  >
                    Filter
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default Bids;
