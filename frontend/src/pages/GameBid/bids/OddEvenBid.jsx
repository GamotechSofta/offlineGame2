import React, { useEffect, useMemo, useState } from 'react';
import BidLayout from '../BidLayout';
import BidReviewModal from './BidReviewModal';
import { placeBet, updateUserBalance } from '../../../api/bets';

const ODD_DIGITS = [1, 3, 5, 7, 9];
const EVEN_DIGITS = [0, 2, 4, 6, 8];

const OddEvenBid = ({ market, title }) => {
    const [session, setSession] = useState(() => (market?.status === 'running' ? 'CLOSE' : 'OPEN'));
    const [choice, setChoice] = useState('odd'); // 'odd' | 'even'
    const [inputPoints, setInputPoints] = useState('');
    const [bids, setBids] = useState([]);
    const [isReviewOpen, setIsReviewOpen] = useState(false);
    const [warning, setWarning] = useState('');
    const [selectedDate, setSelectedDate] = useState(() => {
        try {
            const savedDate = localStorage.getItem('betSelectedDate');
            if (savedDate) {
                const today = new Date().toISOString().split('T')[0];
                if (savedDate > today) return savedDate;
            }
        } catch (e) {}
        return new Date().toISOString().split('T')[0];
    });

    const digits = choice === 'odd' ? ODD_DIGITS : EVEN_DIGITS;

    const handleDateChange = (newDate) => {
        try {
            localStorage.setItem('betSelectedDate', newDate);
        } catch (e) {}
        setSelectedDate(newDate);
    };
    const quickPointValues = [10, 20, 30, 40, 50];

    const showWarning = (msg) => {
        setWarning(msg);
        window.clearTimeout(showWarning._t);
        showWarning._t = window.setTimeout(() => setWarning(''), 2200);
    };

    const clearAll = () => {
        setBids([]);
        setInputPoints('');
        const today = new Date().toISOString().split('T')[0];
        setSelectedDate(today);
        try {
            localStorage.removeItem('betSelectedDate');
        } catch (e) {}
    };

    const handleAddBid = () => {
        const pts = Number(inputPoints);
        if (!pts || pts <= 0) {
            showWarning('Please enter points.');
            return;
        }
        const nextMap = new Map();
        for (const b of bids) {
            nextMap.set(`${b.number}-${b.type}`, b);
        }
        for (const num of digits) {
            const row = {
                id: `${num}-${session}`,
                number: String(num),
                points: String(pts),
                type: session,
            };
            nextMap.set(`${row.number}-${row.type}`, row);
        }
        setBids(Array.from(nextMap.values()));
        setInputPoints('');
    };

    const totalPoints = bids.reduce((sum, b) => sum + Number(b.points), 0);
    const dateText = new Date().toLocaleDateString('en-GB');
    const marketTitle = market?.gameName || market?.marketName || title;
    const isRunning = market?.status === 'running';

    useEffect(() => {
        if (isRunning) setSession('CLOSE');
    }, [isRunning]);

    const walletBefore = useMemo(() => {
        try {
            const u = JSON.parse(localStorage.getItem('user') || 'null');
            const val = u?.wallet ?? u?.balance ?? u?.points ?? u?.walletAmount ?? u?.wallet_amount ?? u?.amount ?? 0;
            const n = Number(val);
            return Number.isFinite(n) ? n : 0;
        } catch (e) {
            return 0;
        }
    }, []);

    const handleSubmitBet = async () => {
        const marketId = market?._id || market?.id;
        if (!marketId) throw new Error('Market not found');
        const bets = bids.map((b) => ({
            betType: 'single',
            betNumber: String(b.number),
            amount: Number(b.points) || 0,
            betOn: String(b?.type || session).toUpperCase() === 'CLOSE' ? 'close' : 'open',
        }));

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const selectedDateObj = new Date(selectedDate);
        selectedDateObj.setHours(0, 0, 0, 0);
        const scheduledDate = selectedDateObj > today ? selectedDate : null;

        const result = await placeBet(marketId, bets, scheduledDate);
        if (!result.success) throw new Error(result.message);
        if (result.data?.newBalance != null) updateUserBalance(result.data.newBalance);
        setIsReviewOpen(false);
        clearAll();
    };

    const handleCancelBet = () => {
        setIsReviewOpen(false);
    };

    const handleOpenSubmit = () => {
        if (!bids.length) {
            showWarning('Please add odd/even points first.');
            return;
        }
        setIsReviewOpen(true);
    };

    const handleDeleteBid = (id) => {
        setBids((prev) => prev.filter((b) => b.id !== id));
    };

    const dateRowStats = (
        <>
            <div className="w-full basis-full min-w-0 shrink-0 md:hidden px-3 py-1">
                <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded-xl border border-white/15 bg-[#121722] px-2 py-1.5 text-center">
                        <div className="text-[11px] text-slate-400 font-medium">Count</div>
                        <div className="text-base font-bold text-amber-400 leading-tight">{bids.length}</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-[#121722] px-2 py-1.5 text-center">
                        <div className="text-[11px] text-slate-400 font-medium">Bet Amount</div>
                        <div className="text-base font-bold text-amber-400 leading-tight">{totalPoints}</div>
                    </div>
                </div>
            </div>
            <div className="hidden md:flex items-center gap-2 shrink-0">
                <div className="rounded-full border-2 border-white/15 bg-[#121722] h-[44px] px-3 flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-400 uppercase leading-none">Bets</span>
                    <span className="text-sm font-bold text-amber-400">{bids.length}</span>
                </div>
                <div className="rounded-full border-2 border-white/15 bg-[#121722] h-[44px] px-3 flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-400 uppercase leading-none">Points</span>
                    <span className="text-sm font-bold text-amber-400">{totalPoints}</span>
                </div>
            </div>
        </>
    );

    const leftColumn = (
        <div className="space-y-4">
            {warning && (
                <div className="bg-rose-500/15 border-2 border-rose-500/30 text-rose-400 rounded-xl px-4 py-3 text-sm">
                    {warning}
                </div>
            )}
            <div className="grid grid-cols-2 gap-3">
                <button
                    type="button"
                    onClick={() => setChoice('odd')}
                    className={`h-10 rounded-lg font-bold text-xs border-2 transition-colors ${choice === 'odd' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-[#121722] text-slate-400 border-white/15 hover:border-white/25'}`}
                >
                    Odd
                </button>
                <button
                    type="button"
                    onClick={() => setChoice('even')}
                    className={`h-10 rounded-lg font-bold text-xs border-2 transition-colors ${choice === 'even' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-[#121722] text-slate-400 border-white/15 hover:border-white/25'}`}
                >
                    Even
                </button>
            </div>
            <div className="flex items-center gap-3">
                <label className="text-slate-200 text-sm font-medium shrink-0">Enter Points:</label>
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Point"
                        value={inputPoints}
                        onChange={(e) => setInputPoints(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full h-10 bg-[#121722] border-2 border-white/15 text-white placeholder-slate-500 rounded-full focus:outline-none focus:border-amber-400 px-4 text-sm font-semibold text-center min-w-0"
                    />
                    <button
                        type="button"
                        onClick={clearAll}
                        className="h-10 px-4 rounded-lg border-2 border-white/15 bg-[#121722] text-amber-400 text-sm font-semibold hover:border-amber-400 active:scale-95 shrink-0"
                    >
                        Clear
                    </button>
                </div>
            </div>
            <div className="flex items-center gap-3">
                <label className="text-slate-200 text-sm font-medium shrink-0">Quick Points</label>
                <div className="grid grid-cols-5 gap-2 flex-1 min-w-0">
                    {quickPointValues.map((pts) => (
                        <button
                            key={pts}
                            type="button"
                            onClick={() => setInputPoints(String(pts))}
                            className="h-10 rounded-lg border-2 border-white/15 bg-[#121722] text-amber-400 text-sm font-semibold hover:border-amber-400 active:scale-95"
                        >
                            {pts}
                        </button>
                    ))}
                </div>
            </div>
            <div className="flex gap-3">
                <button
                    onClick={handleAddBid}
                    className="flex-1 bg-amber-500 text-slate-950 font-bold h-10 rounded-lg shadow-md hover:bg-amber-400 transition-all active:scale-[0.98] text-xs"
                >
                    Add
                </button>
                <button
                    type="button"
                    onClick={handleOpenSubmit}
                    disabled={!bids.length}
                    className={`flex-1 font-bold h-10 rounded-lg shadow-md transition-all text-xs ${
                        bids.length
                            ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-[0.98]'
                            : 'bg-[#121722]/10 text-slate-500 cursor-not-allowed'
                    }`}
                >
                    Submit
                </button>
            </div>
            <div>
                <div className="grid grid-cols-4 gap-1 sm:gap-2 text-center text-amber-400 font-bold text-xs sm:text-sm mb-2 px-1">
                    <div>Ank</div>
                    <div>Point</div>
                    <div>Type</div>
                    <div>Delete</div>
                </div>
                <div className="h-px bg-[#121722]/10 w-full mb-2" />
                <div className="space-y-2">
                    {bids.length ? (
                        bids.map((b) => (
                            <div
                                key={b.id}
                                className="grid grid-cols-4 gap-1 sm:gap-2 text-center items-center py-2.5 px-2 bg-[#0b0e14] rounded-lg border-2 border-white/15 text-sm"
                            >
                                <div className="font-bold text-white">{b.number}</div>
                                <div className="px-0.5 min-w-0">
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={b.points}
                                        onChange={(e) =>
                                            setBids((prev) =>
                                                prev.map((row) =>
                                                    row.id === b.id ? { ...row, points: e.target.value.replace(/\D/g, '').slice(0, 6) } : row
                                                )
                                            )
                                        }
                                        className="w-full h-8 rounded-lg bg-[#121722] text-white border border-white/15 text-center font-bold text-amber-400 text-sm focus:outline-none focus:border-amber-400"
                                    />
                                </div>
                                <div className="text-sm text-slate-400">{b.type}</div>
                                <div className="flex justify-center">
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteBid(b.id)}
                                        className="p-2 text-rose-400 hover:text-rose-400 active:scale-95"
                                        aria-label="Delete"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="px-3 py-4 text-center text-sm text-slate-500">No bids added yet.</div>
                    )}
                </div>
            </div>

        </div>
    );

    return (
        <BidLayout
            market={market}
            title={title}
            bidsCount={bids.length}
            totalPoints={totalPoints}
            showDateSession={true}
            showSessionOnMobile={true}
            extraHeader={null}
            session={session}
            setSession={setSession}
            sessionRightSlot={dateRowStats}
            hideFooter
            walletBalance={walletBefore}
            selectedDate={selectedDate}
            setSelectedDate={handleDateChange}
            contentPaddingClass="pb-28 md:pb-6"
        >
            <div className="px-3 sm:px-4 py-4 sm:py-2 md:max-w-3xl md:mx-auto md:items-start">
                {leftColumn}
            </div>

            <BidReviewModal
                open={isReviewOpen}
                onClose={handleCancelBet}
                onSubmit={handleSubmitBet}
                marketTitle={marketTitle}
                dateText={dateText}
                labelKey="Digit"
                rows={bids}
                walletBefore={walletBefore}
                totalBids={bids.length}
                totalAmount={totalPoints}
            />
        </BidLayout>
    );
};

export default OddEvenBid;
