import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useBettingWindow } from './BettingWindowContext';

const getWalletFromStorage = () => {
    try {
        const u = JSON.parse(localStorage.getItem('user') || 'null');
        const val =
            u?.wallet ||
            u?.balance ||
            u?.points ||
            u?.walletAmount ||
            u?.wallet_amount ||
            u?.amount ||
            0;
        const n = Number(val);
        return Number.isFinite(n) ? n : 0;
    } catch (e) {
        return 0;
    }
};

const BidLayout = ({
    market,
    title,
    children,
    bidsCount,
    totalPoints,
    showDateSession = true,
    extraHeader,
    session = 'OPEN',
    setSession = () => {},
    sessionRightSlot = null,
    showSessionOnMobile = false,
    // Optional: override allowed session options for this page (e.g. ['OPEN'])
    sessionOptionsOverride = null,
    // Optional: lock session dropdown (prevents selecting OPEN/CLOSE)
    lockSessionSelect = false,
    // Optional: hide the session dropdown caret icon
    hideSessionSelectCaret = false,
    dateSessionControlClassName = '',
    dateSessionGridClassName = '',
    footerRightOnDesktop = false,
    hideFooter = false,
    walletBalance,
    onSubmit = () => {},
    showFooterStats = true,
    submitLabel = 'Submit Bets',
    contentPaddingClass,
    selectedDate = null,
    setSelectedDate = null,
}) => {
    const navigate = useNavigate();
    const location = useLocation();
    const contentRef = useRef(null);
    const dateInputRef = React.useRef(null);
    const { allowed: bettingAllowed, closeOnly: bettingCloseOnly, message: bettingMessage } = useBettingWindow();
    const todayDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');
    const [wallet, setWallet] = useState(() =>
        Number.isFinite(Number(walletBalance)) ? Number(walletBalance) : getWalletFromStorage()
    );
    
    // Get minimum date (today) for date picker - calculate once
    const minDate = React.useMemo(() => {
        return new Date().toISOString().split('T')[0];
    }, []); // Only calculate once on mount
    
    // Internal state for date if not provided via props
    // Try to restore from localStorage, otherwise default to today
    const [internalDate, setInternalDate] = React.useState(() => {
        try {
            const savedDate = localStorage.getItem('betSelectedDate');
            if (savedDate) {
                const today = new Date().toISOString().split('T')[0];
                // Only restore if saved date is in the future (not today)
                if (savedDate > today) {
                    return savedDate;
                }
            }
        } catch (e) {
            // Ignore errors
        }
        const today = new Date();
        return today.toISOString().split('T')[0]; // Format: YYYY-MM-DD
    });
    
    const currentDate = selectedDate !== null ? selectedDate : internalDate;
    const setCurrentDate = setSelectedDate !== null ? setSelectedDate : (newDate) => {
        // Save to localStorage when date changes
        try {
            localStorage.setItem('betSelectedDate', newDate);
        } catch (e) {
            // Ignore errors
        }
        setInternalDate(newDate);
    };
    useEffect(() => {
        // Lock all bid screens to today's date only.
        if (currentDate !== minDate) setCurrentDate(minDate);
    }, [currentDate, minDate]);

    const marketStatus = market?.status;
    const isRunning = marketStatus === 'running'; // "CLOSED IS RUNNING"
    
    // Check if selected date is today or in the future
    // Compare dates as strings (YYYY-MM-DD format)
    const isToday = currentDate === minDate;
    // Schedule button should only show if date is in the future (not today)
    const isScheduled = currentDate > minDate;
    
    // Determine session options based on date selection and betting window:
    // - If today and (market is running OR opening time passed = closeOnly): only CLOSE
    // - If today and market is open: both OPEN and CLOSE
    // - If scheduled (future date): always both OPEN and CLOSE
    const sessionOptions =
        Array.isArray(sessionOptionsOverride) && sessionOptionsOverride.length
            ? sessionOptionsOverride
            : (isToday && (isRunning || bettingCloseOnly) ? ['CLOSE'] : ['OPEN', 'CLOSE']);

    useEffect(() => {
        // If market is "CLOSED IS RUNNING" and it's today, force session to CLOSE and lock it.
        if (Array.isArray(sessionOptionsOverride) && sessionOptionsOverride.length) {
            const desired = sessionOptionsOverride[0];
            if (desired && session !== desired) setSession(desired);
            return;
        }
        // Force CLOSE if it's today and (market is running OR opening time has passed = closeOnly)
        if (isToday && (isRunning || bettingCloseOnly) && session !== 'CLOSE') {
            setSession('CLOSE');
        }
        // If scheduled (future date) and session was locked to CLOSE, allow OPEN option
        if (isScheduled && sessionOptions.includes('OPEN') && session === 'CLOSE' && isRunning) {
            // Don't force change, but allow user to choose OPEN for scheduled bets
        }
    }, [isToday, isScheduled, isRunning, bettingCloseOnly, session, setSession, sessionOptionsOverride, sessionOptions, currentDate]);

    // Scroll to top when route changes
    useEffect(() => {
        const timer = setTimeout(() => {
            // Scroll window
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            if (document.documentElement) document.documentElement.scrollTop = 0;
            if (document.body) document.body.scrollTop = 0;
            
            // Scroll content container
            if (contentRef.current) {
                contentRef.current.scrollTop = 0;
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [location.pathname]);

    useEffect(() => {
        const syncFromStorage = () => {
            const propWallet = Number(walletBalance);
            if (Number.isFinite(propWallet)) {
                setWallet(propWallet);
                return;
            }
            setWallet(getWalletFromStorage());
        };

        const onBalanceUpdated = (e) => {
            const next = Number(e?.detail?.balance);
            if (Number.isFinite(next)) {
                setWallet(next);
            } else {
                syncFromStorage();
            }
        };

        syncFromStorage();
        window.addEventListener('balanceUpdated', onBalanceUpdated);
        window.addEventListener('userLogin', syncFromStorage);
        window.addEventListener('storage', syncFromStorage);
        return () => {
            window.removeEventListener('balanceUpdated', onBalanceUpdated);
            window.removeEventListener('userLogin', syncFromStorage);
            window.removeEventListener('storage', syncFromStorage);
        };
    }, [walletBalance]);

    return (
        <div className="min-h-screen min-h-ios-screen bg-[#0d1017] text-white font-sans w-full max-w-full overflow-x-hidden">
            {/* Header */}
            <div
                className="bg-[#121722]/95 backdrop-blur-md border-b border-white/10 py-1.5 flex items-center justify-between gap-2 sticky top-[var(--app-header-height,56px)] z-30 shadow-sm"
                style={{ paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}
            >
                <button
                    onClick={() => market ? navigate('/bidoptions', { state: { market } }) : navigate(-1)}
                    className="!min-h-0 p-1.5 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-200 hover:text-amber-300 active:scale-95 transition touch-manipulation"
                    aria-label="Back"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                    </svg>
                </button>
                <h1 className="text-xs sm:text-sm md:text-base font-bold uppercase tracking-wide truncate flex-1 text-center mx-1 text-white min-w-0">
                    {market?.gameName ? `${market.gameName} - ${title}` : title}
                </h1>
                <div className="bg-[#0b0e14] text-amber-400 px-2 sm:px-2.5 py-0.5 rounded-full flex items-center gap-1.5 text-[11px] sm:text-sm font-bold shadow-md shrink-0 border border-amber-500/40 tabular-nums">
                    <img
                        src="https://res.cloudinary.com/dnyp5jknp/image/upload/v1771394532/wallet_n1oyef.png"
                        alt="Wallet"
                        className="w-5 h-5 sm:w-5 sm:h-5 object-contain"
                    />
                    ₹{Math.floor(wallet).toLocaleString('en-IN')}
                </div>
            </div>

            {!bettingAllowed && bettingMessage && (
                <div className="mx-3 sm:mx-6 mt-2 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm font-medium flex items-center gap-2">
                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                    {bettingMessage}
                </div>
            )}

            {showDateSession && (
                <div
                    className={`pt-1 pb-2 gap-1.5 md:pt-2 md:pb-4 md:gap-3 flex flex-row flex-wrap overflow-hidden ${dateSessionGridClassName}`}
                    style={{ paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}
                >
                    {/* Date Input Button */}
                    <div className="relative flex-1 min-w-0 shrink overflow-hidden">
                        <div className="absolute inset-y-0 left-0 pl-2 sm:pl-3 flex items-center pointer-events-none z-10">
                            <svg className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                        </div>
                        <input
                            ref={dateInputRef}
                            type="text"
                            value={todayDate}
                            readOnly
                            className={`w-full pl-8 pr-2.5 py-1.5 min-h-[40px] h-[40px] sm:pl-10 sm:pr-3 sm:py-2.5 sm:min-h-[44px] sm:h-[44px] bg-[#121722] border border-white/15 text-white rounded-full text-xs sm:text-sm font-bold text-center focus:outline-none focus:border-amber-400 cursor-pointer truncate ${dateSessionControlClassName}`}
                            style={{
                                colorScheme: 'dark',
                            }}
                            title="Current date"
                        />
                    </div>

                    {/* Session Select */}
                    <div className={`relative flex-1 min-w-0 ${showSessionOnMobile ? '' : 'hidden md:block'}`}>
                        <select
                            value={session}
                            onChange={(e) => setSession(e.target.value)}
                            disabled={lockSessionSelect || (isToday && isRunning)}
                            className={`w-full appearance-none bg-[#121722] border border-white/15 text-white font-bold text-xs sm:text-sm py-1.5 min-h-[40px] h-[40px] px-3 pr-7 sm:py-2.5 sm:min-h-[44px] sm:h-[44px] sm:px-4 sm:pr-8 rounded-full text-center focus:outline-none focus:border-amber-400 ${(lockSessionSelect || (isToday && isRunning)) ? 'opacity-60 cursor-not-allowed' : ''} ${dateSessionControlClassName}`}
                        >
                            {sessionOptions.map((opt) => (
                                <option key={opt} value={opt} className="bg-[#121722] text-white">
                                    {opt}
                                </option>
                            ))}
                        </select>
                        {!hideSessionSelectCaret && (
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 sm:px-4 text-slate-400">
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                                </svg>
                            </div>
                        )}
                    </div>

                    {sessionRightSlot}
                </div>
            )}
            {extraHeader}

            <div
                ref={contentRef}
                className={`flex-1 overflow-y-auto overflow-x-hidden w-full max-w-full ios-scroll-touch ${
                    contentPaddingClass ?? (hideFooter ? 'pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-8' : 'pb-[calc(13.5rem+env(safe-area-inset-bottom,0px))] md:pb-32')
                }`}
                style={{ paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}
            >
                {children}
            </div>

            {/* Footer - Card centered in right 50% on desktop (hidden when submit card is in content) - iOS safe area */}
            {!hideFooter && (
            <div
                className="fixed bottom-[calc(80px+env(safe-area-inset-bottom,0px))] left-0 right-0 md:bottom-0 z-10 py-3 md:grid md:grid-cols-2 md:gap-0"
                style={{
                    paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                    paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
                }}
            >
                <div className="hidden md:block" />
                <div className="flex justify-center md:justify-center">
                    <div
                        className={`w-full max-w-sm md:max-w-md rounded-2xl flex flex-col sm:flex-row items-center gap-4 sm:gap-6 ${
                            showFooterStats
                                ? 'bg-[#121722]/95 backdrop-blur-md border border-white/15 shadow-2xl px-4 py-4'
                                : 'bg-transparent border-0 shadow-none p-0'
                        }`}
                    >
                        {showFooterStats && (
                            <div className="flex items-center gap-6 sm:gap-8 shrink-0">
                                <div className="text-center">
                                    <div className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider">Bets</div>
                                    <div className="text-base sm:text-lg font-bold text-amber-400 tabular-nums">{bidsCount}</div>
                                </div>
                                <div className="text-center">
                                    <div className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider">Points</div>
                                    <div className="text-base sm:text-lg font-bold text-amber-400 tabular-nums">{totalPoints}</div>
                                </div>
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={onSubmit}
                            disabled={!bidsCount || !bettingAllowed}
                            className={`flex-1 w-full sm:w-auto sm:min-w-[140px] font-bold py-3 px-6 rounded-xl shadow-lg transition-all text-sm sm:text-base ${
                                bidsCount && bettingAllowed
                                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-[0.98]'
                                    : 'bg-white/10 text-slate-400 cursor-not-allowed'
                            }`}
                        >
                            {submitLabel}
                        </button>
                    </div>
                </div>
            </div>
            )}
        </div>
    );
};

export default BidLayout;
