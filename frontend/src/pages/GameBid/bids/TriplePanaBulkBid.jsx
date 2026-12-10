import React, { useEffect, useMemo, useRef, useState } from 'react';
import BidLayout from '../BidLayout';
import BidReviewModal from './BidReviewModal';
import { placeBet, updateUserBalance } from '../../../api/bets';

const isValidTriplePana = (n) => {
    const s = (n ?? '').toString().trim();
    if (!/^[0-9]{3}$/.test(s)) return false;
    return s[0] === s[1] && s[1] === s[2];
};

const TriplePanaBulkBid = ({ market, title }) => {
    const [session, setSession] = useState(() => (market?.status === 'running' ? 'CLOSE' : 'OPEN'));
    const [bids, setBids] = useState([]);
    const [inputNumber, setInputNumber] = useState('');
    const [inputPoints, setInputPoints] = useState('');
    const pointsInputRef = useRef(null);
    const [isReviewOpen, setIsReviewOpen] = useState(false);
    const [warning, setWarning] = useState('');
    const [selectedDate, setSelectedDate] = useState(() => {
        try {
            const savedDate = localStorage.getItem('betSelectedDate');
            if (savedDate) {
                const today = new Date().toISOString().split('T')[0];
                if (savedDate > today) return savedDate;
            }
        } catch (e) {
            // Ignore errors
        }
        return new Date().toISOString().split('T')[0];
    });

    const handleDateChange = (newDate) => {
        try {
            localStorage.setItem('betSelectedDate', newDate);
        } catch (e) {
            // Ignore errors
        }
        setSelectedDate(newDate);
    };

    const showWarning = (msg) => {
        setWarning(msg);
        window.clearTimeout(showWarning._t);
        showWarning._t = window.setTimeout(() => setWarning(''), 2200);
    };

    const quickPointValues = [10, 20, 30, 40, 50];
    const handleQuickPointClick = (pts) => setInputPoints(String(pts));

    const isRunning = market?.status === 'running';
    useEffect(() => {
        if (isRunning) setSession('CLOSE');
    }, [isRunning]);

    const walletBefore = useMemo(() => {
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
    }, []);

    const mergeBids = (prev, incoming) => {
        const map = new Map();
        for (const b of prev || []) {
            const num = (b?.number ?? '').toString().trim();
            const type = (b?.type ?? '').toString().trim();
            map.set(`${num}__${type}`, { ...b, number: num, type, points: String(Number(b?.points || 0) || 0) });
        }
        for (const b of incoming || []) {
            const num = (b?.number ?? '').toString().trim();
            const type = (b?.type ?? '').toString().trim();
            const key = `${num}__${type}`;
            const pts = Number(b?.points || 0) || 0;
            const existing = map.get(key);
            if (existing) existing.points = String((Number(existing.points || 0) || 0) + pts);
            else map.set(key, { id: b?.id ?? `${Date.now()}-${Math.random()}`, number: num, points: String(pts), type });
        }
        return Array.from(map.values());
    };

    const clearAll = () => {
        setBids([]);
        setInputNumber('');
        setInputPoints('');
        const today = new Date().toISOString().split('T')[0];
        setSelectedDate(today);
        try {
            localStorage.removeItem('betSelectedDate');
        } catch (e) {
            // Ignore errors
        }
    };

    const handleSubmitBet = async () => {
        const marketId = market?._id || market?.id;
        if (!marketId) throw new Error('Market not found');
        const payload = bids.map((b) => ({
            betType: 'panna',
            betNumber: String(b.number),
            amount: Number(b.points) || 0,
            betOn: String(b?.type || session).toUpperCase() === 'CLOSE' ? 'close' : 'open',
        }));

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const selectedDateObj = new Date(selectedDate);
        selectedDateObj.setHours(0, 0, 0, 0);
        const scheduledDate = selectedDateObj > today ? selectedDate : null;

        const result = await placeBet(marketId, payload, scheduledDate);
        if (!result.success) throw new Error(result.message);
        if (result.data?.newBalance != null) updateUserBalance(result.data.newBalance);
        setIsReviewOpen(false);
        clearAll();
    };

    const handleAddBid = () => {
        const pts = Number(inputPoints);
        if (!pts || pts <= 0) {
            showWarning('Please enter points.');
            return;
        }
        const n = inputNumber?.toString().trim() || '';
        if (!n) {
            showWarning('Please enter triple pana (000-999).');
            return;
        }
        if (!isValidTriplePana(n)) {
            showWarning('Invalid triple pana. Use 000, 111, 222 ... 999.');
            return;
        }

        const bid = { id: Date.now() + Math.random(), number: n, points: String(pts), type: session };
        setBids((prev) => mergeBids(prev, [bid]));
        setInputNumber('');
        setInputPoints('');
    };

    const handleNumberInputChange = (e) => {
        const raw = e.target.value.replace(/\D/g, '').slice(0, 3);
        if (raw.length < inputNumber.length) {
            setInputNumber('');
            return;
        }
        if (!raw) {
            setInputNumber('');
            return;
        }
        const d = raw[0];
        const nextVal = `${d}${d}${d}`;
        const prevVal = (inputNumber ?? '').toString();
        setInputNumber(nextVal);
        if (nextVal.length === 3 && prevVal !== nextVal) {
            window.requestAnimationFrame(() => pointsInputRef.current?.focus?.());
        }
    };

    const handleDeleteBid = (id) => setBids((prev) => prev.filter((b) => b.id !== id));
    const totalPoints = bids.reduce((sum, b) => sum + Number(b.points || 0), 0);
    const { displayCount, displayBetAmount } = useMemo(() => {
        if (bids.length > 0) {
            return { displayCount: bids.length, displayBetAmount: totalPoints };
        }
        const pts = Number(inputPoints) || 0;
        const n = (inputNumber ?? '').toString().trim();
        const easyOk = isValidTriplePana(n) && pts > 0;
        return {
            displayCount: easyOk ? 1 : 0,
            displayBetAmount: easyOk ? pts : 0,
        };
    }, [bids, totalPoints, inputNumber, inputPoints]);
    const isPanaInvalid = !!inputNumber && inputNumber.length === 3 && !isValidTriplePana(inputNumber);
    const dateText = new Date().toLocaleDateString('en-GB');
    const marketTitle = market?.gameName || market?.marketName || title;

    const submitBtnClass = (enabled) =>
        enabled
            ? 'w-full bg-amber-500 text-slate-950 font-bold py-3.5 min-h-[48px] rounded-lg shadow-md hover:bg-amber-400 transition-all active:scale-[0.98]'
            : 'w-full bg-[#121722]/10 text-slate-400 font-bold py-3.5 min-h-[48px] rounded-lg shadow-md opacity-50 cursor-not-allowed';

    const bidsList = (
        <>
            <div className="grid grid-cols-4 gap-1 sm:gap-2 text-center text-amber-400 font-bold text-xs sm:text-sm mb-2 px-1">
                <div>Pana</div>
                <div>Point</div>
                <div>Type</div>
                <div>Delete</div>
            </div>
            <div className="h-px bg-[#121722]/10 w-full mb-2" />
            <div className="space-y-2">
                {bids.map((bid) => (
                    <div key={bid.id} className="grid grid-cols-4 gap-1 sm:gap-2 text-center items-center py-2.5 px-2 bg-[#0b0e14] rounded-lg border-2 border-white/15 text-sm">
                        <div className="font-bold text-white">{bid.number}</div>
                        <div className="font-bold text-amber-400">{bid.points}</div>
                        <div className="text-sm text-slate-400">{bid.type}</div>
                        <div className="flex justify-center">
                            <button type="button" onClick={() => handleDeleteBid(bid.id)} className="p-2 text-rose-400 hover:text-rose-400 active:scale-95" aria-label="Delete">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </>
    );

    return (
        <BidLayout
            market={market}
            title={title}
            bidsCount={displayCount}
            totalPoints={displayBetAmount}
            showDateSession={true}
            showSessionOnMobile
            selectedDate={selectedDate}
            setSelectedDate={handleDateChange}
            session={session}
            setSession={setSession}
            hideFooter
            walletBalance={walletBefore}
        >
            <div className="px-3 sm:px-4 py-2 sm:py-2 md:max-w-7xl md:mx-auto md:items-start">
                <div className="space-y-4">
                    {warning && (
                        <div className="bg-rose-500/15 border-2 border-rose-500/30 text-rose-400 rounded-xl px-4 py-3 text-sm">
                            {warning}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5 md:gap-2 px-1">
                        <div className="rounded-xl border border-white/15 bg-[#121722] px-2 py-1.5 md:px-3 md:py-2 text-center">
                            <div className="text-[11px] text-slate-400 font-medium">Count</div>
                            <div className="text-base font-bold text-amber-400 leading-tight">{displayCount}</div>
                        </div>
                        <div className="rounded-xl border border-white/15 bg-[#121722] px-2 py-1.5 md:px-3 md:py-2 text-center">
                            <div className="text-[11px] text-slate-400 font-medium">Bet Amount</div>
                            <div className="text-base font-bold text-amber-400 leading-tight">{displayBetAmount}</div>
                        </div>
                    </div>

                    <div className="md:grid md:grid-cols-2 md:gap-6 md:items-start">
                        <div>
                            <div className="flex flex-col gap-3 mt-2 mb-4 px-1">
                                <div className="flex flex-row items-center gap-2">
                                    <label className="text-slate-200 text-sm font-medium shrink-0 w-28">Enter Pana:</label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={inputNumber}
                                        onChange={handleNumberInputChange}
                                        placeholder="Pana"
                                        maxLength={3}
                                        className={`flex-1 min-w-0 bg-[#121722] border-2 border-white/15 text-white placeholder-slate-500 rounded-xl py-2.5 min-h-[40px] px-4 text-left text-sm focus:ring-2 focus:outline-none ${isPanaInvalid ? 'border-rose-500 focus:border-rose-500 focus:ring-red-500/20' : 'focus:ring-amber-400 focus:border-amber-400'}`}
                                    />
                                </div>
                                <div className="flex flex-row items-center gap-2">
                                    <label className="text-slate-200 text-sm font-medium shrink-0 w-28">Enter Points</label>
                                    <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] gap-2">
                                        <input
                                            ref={pointsInputRef}
                                            type="text"
                                            inputMode="numeric"
                                            value={inputPoints}
                                            onChange={(e) => setInputPoints(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                            placeholder="Points"
                                            className="no-spinner w-full bg-[#121722] border-2 border-white/15 text-white placeholder-slate-500 rounded-xl py-2.5 min-h-[40px] px-4 text-left text-sm focus:ring-2 focus:ring-amber-400 focus:border-amber-400 focus:outline-none"
                                        />
                                        <button
                                            type="button"
                                            onClick={clearAll}
                                            className="px-4 min-h-[40px] rounded-xl border-2 border-white/15 bg-[#121722] text-amber-400 text-sm font-medium hover:border-amber-400 active:scale-95"
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>
                                <div className="flex flex-row items-center gap-2">
                                    <label className="text-slate-200 text-sm font-medium shrink-0 w-28">Quick Points</label>
                                    <div className="flex-1 min-w-0 grid grid-cols-5 gap-2">
                                        {quickPointValues.map((pts) => (
                                            <button key={pts} type="button" onClick={() => handleQuickPointClick(pts)} className="py-2 min-h-[36px] rounded-lg border-2 border-white/15 bg-[#121722] text-sm font-medium text-amber-400 hover:border-amber-400 active:scale-95">
                                                {pts}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-3 mb-5 sm:mb-6 md:grid-cols-1">
                                <button type="button" disabled={!bids.length} onClick={() => bids.length && setIsReviewOpen(true)} className={submitBtnClass(!!bids.length)}>
                                    Submit Bet
                                </button>
                            </div>
                            <div className="md:hidden">{bidsList}</div>
                        </div>
                        <div className="hidden md:block">{bidsList}</div>
                    </div>
                </div>
            </div>

            <BidReviewModal
                open={isReviewOpen}
                onClose={() => {
                    setIsReviewOpen(false);
                    clearAll();
                }}
                onSubmit={handleSubmitBet}
                marketTitle={marketTitle}
                dateText={dateText}
                labelKey="Pana"
                rows={bids}
                walletBefore={walletBefore}
                totalBids={bids.length}
                totalAmount={totalPoints}
            />
        </BidLayout>
    );
};

export default TriplePanaBulkBid;
