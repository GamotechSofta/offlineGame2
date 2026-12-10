import React, { useEffect, useMemo, useRef, useState } from 'react';
import BidLayout from '../BidLayout';
import BidReviewModal from './BidReviewModal';
import { useBettingWindow } from '../BettingWindowContext';
import { placeBet, updateUserBalance } from '../../../api/bets';
import { generateDPCommon, validateDigit } from './dpCommonGenerator';

const DPCommon = ({ market, title }) => {
    const [session, setSession] = useState(() => (market?.status === 'running' ? 'CLOSE' : 'OPEN'));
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
    const [digitInput, setDigitInput] = useState('');
    const [pointsInput, setPointsInput] = useState('');
    const [generatedRows, setGeneratedRows] = useState([]);
    const [isReviewOpen, setIsReviewOpen] = useState(false);
    const [reviewRows, setReviewRows] = useState([]);

    const handleDateChange = (newDate) => {
        try {
            localStorage.setItem('betSelectedDate', newDate);
        } catch (e) {}
        setSelectedDate(newDate);
    };

    const showWarning = (msg) => {
        setWarning(msg);
        window.clearTimeout(showWarning._t);
        showWarning._t = window.setTimeout(() => setWarning(''), 2200);
    };

    const isRunning = market?.status === 'running';
    useEffect(() => {
        if (isRunning) setSession('CLOSE');
    }, [isRunning]);

    const rowsWithPoints = useMemo(
        () => generatedRows.filter((row) => Number(row.points) > 0),
        [generatedRows]
    );
    const bidsCount = rowsWithPoints.length;
    const totalPoints = useMemo(
        () => rowsWithPoints.reduce((sum, row) => sum + (Number(row.points) || 0), 0),
        [rowsWithPoints]
    );

    const clearLocal = () => {
        setDigitInput('');
        setPointsInput('');
        setGeneratedRows([]);
    };

    const lastAutoWarnKeyRef = useRef('');

    // Auto-generate rows when digit + points are ready (no Generate button).
    useEffect(() => {
        const digitCheck = validateDigit(digitInput);
        const pts = Number(pointsInput);
        const hasPoints = Number.isFinite(pts) && pts > 0;

        if (!digitCheck.valid || !hasPoints) {
            setGeneratedRows([]);
            return;
        }

        const result = generateDPCommon({ digit: digitInput, points: pts });
        const warnKey = `${digitInput}|${pts}`;
        if (!result.success) {
            setGeneratedRows([]);
            if (lastAutoWarnKeyRef.current !== warnKey) {
                lastAutoWarnKeyRef.current = warnKey;
                showWarning(result.message);
            }
            return;
        }

        lastAutoWarnKeyRef.current = '';
        setGeneratedRows((prev) => {
            const byPana = new Map(prev.map((r) => [r.pana, r]));
            for (const row of result.data) {
                if (!byPana.has(row.pana)) {
                    byPana.set(row.pana, {
                        id: `${row.pana}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                        pana: row.pana,
                        points: String(row.points),
                    });
                } else {
                    // Always sync points with current input for this mode.
                    byPana.set(row.pana, { ...byPana.get(row.pana), points: String(row.points) });
                }
            }
            return Array.from(byPana.values()).sort((a, b) => Number(a.pana) - Number(b.pana));
        });
    }, [digitInput, pointsInput]);

    const updatePoint = (id, value) => {
        const clean = (value ?? '').toString().replace(/\D/g, '').slice(0, 6);
        setGeneratedRows((prev) => prev.map((row) => (row.id === id ? { ...row, points: clean } : row)));
    };

    const removeRow = (id) => {
        setGeneratedRows((prev) => prev.filter((row) => row.id !== id));
    };

    const openReview = () => {
        const items = rowsWithPoints.map((row) => ({
            id: row.id,
            number: row.pana,
            points: String(row.points),
            type: session,
        }));
        if (!items.length) {
            showWarning('Generate and keep at least one row with points.');
            return;
        }
        setReviewRows(items);
        setIsReviewOpen(true);
    };

    const totalPointsForFooter = useMemo(
        () => reviewRows.reduce((sum, r) => sum + Number(r.points || 0), 0),
        [reviewRows]
    );

    const handleSubmitBet = async () => {
        const marketId = market?._id || market?.id;
        if (!marketId) throw new Error('Market not found');
        const payload = reviewRows
            .map((row) => ({
                betType: 'panna',
                betNumber: String(row.number || '').trim(),
                amount: Number(row.points) || 0,
                betOn: String(row?.type || session).toUpperCase() === 'CLOSE' ? 'close' : 'open',
            }))
            .filter((bet) => /^[0-9]{3}$/.test(bet.betNumber) && bet.amount > 0);
        if (!payload.length) throw new Error('No valid bets to place');

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const selectedDateObj = new Date(selectedDate);
        selectedDateObj.setHours(0, 0, 0, 0);
        const scheduledDate = selectedDateObj > today ? selectedDate : null;

        const result = await placeBet(marketId, payload, scheduledDate);
        if (!result.success) throw new Error(result.message || 'Failed to place bet');
        if (result.data?.newBalance != null) updateUserBalance(result.data.newBalance);

        setIsReviewOpen(false);
        setReviewRows([]);
        clearLocal();
        const todayStr = new Date().toISOString().split('T')[0];
        setSelectedDate(todayStr);
        try {
            localStorage.setItem('betSelectedDate', todayStr);
        } catch (e) {}
    };

    const dateText = new Date().toLocaleDateString('en-GB');
    const marketTitle = market?.gameName || market?.marketName || title;
    const { allowed: bettingAllowed } = useBettingWindow();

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

    return (
        <BidLayout
            market={market}
            title={title}
            bidsCount={bidsCount}
            totalPoints={totalPoints}
            session={session}
            setSession={setSession}
            showDateSession
            selectedDate={selectedDate}
            setSelectedDate={handleDateChange}
            hideFooter
            walletBalance={walletBefore}
            contentPaddingClass="pb-[calc(8.5rem+env(safe-area-inset-bottom,0px))] md:pb-8"
        >
            <div className="p-3 sm:p-4 pb-24 md:pb-6 sm:pb-8 min-h-0">
                {warning && (
                    <div className="fixed top-[calc(var(--app-header-height,56px)+10px)] left-1/2 -translate-x-1/2 z-[60] bg-[#121722] border border-emerald-500/30 text-emerald-400 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-medium shadow-xl max-w-[calc(100%-2rem)] sm:max-w-md backdrop-blur-sm">
                        {warning}
                    </div>
                )}

                <div className="mb-3 text-slate-400 text-xs">
                    Enter a single digit (0-9) and points — panna list will generate automatically. Double Patti only (e.g. 112,
                    200, 344).
                </div>

                <div className="flex flex-col md:flex-row gap-4 sm:gap-5 items-stretch md:items-start">
                    <div className="flex flex-col gap-3 w-full md:w-1/2 shrink-0 min-w-0">
                        <div>
                            <label className="block text-xs sm:text-sm font-semibold text-slate-400 mb-1.5">
                                Enter Digit (0-9)
                            </label>
                            <input
                                type="text"
                                value={digitInput}
                                onChange={(e) => setDigitInput((e.target.value ?? '').replace(/\D/g, '').slice(0, 1))}
                                placeholder="e.g. 2"
                                className="w-full min-h-[44px] h-11 sm:h-12 bg-[#121722] border border-white/15 rounded-lg px-3 text-sm sm:text-base font-semibold text-white"
                            />
                        </div>
                        <div>
                            <label className="block text-xs sm:text-sm font-semibold text-slate-400 mb-1.5">Enter Points</label>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={pointsInput}
                                onChange={(e) => setPointsInput((e.target.value ?? '').replace(/\D/g, '').slice(0, 6))}
                                placeholder="Points"
                                className="w-full min-h-[44px] h-11 sm:h-12 bg-[#121722] border border-white/15 rounded-lg px-3 text-sm sm:text-base font-semibold text-white"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={clearLocal}
                            className="w-full min-h-[48px] py-3.5 rounded-lg border-2 border-amber-400/30 text-amber-400 bg-[#121722] font-bold text-base hover:bg-amber-500/10 active:scale-[0.98] transition-all"
                        >
                            Clear
                        </button>
                    </div>

                    <div className="w-full md:w-1/2 flex-1 min-w-0 rounded-lg border border-white/10 overflow-hidden flex flex-col min-h-[200px] sm:min-h-[260px] bg-[#121722]">
                        <div className="grid grid-cols-[72px_1fr_48px] gap-2 bg-amber-500 text-slate-950 font-bold text-xs sm:text-sm py-2.5 px-2 sm:px-3">
                            <div className="text-center">Pana</div>
                            <div className="text-center">Point</div>
                            <div className="text-center">Delete</div>
                        </div>
                        <div className="max-h-[240px] sm:max-h-[280px] overflow-y-auto flex-1 bg-[#121722]">
                            {generatedRows.length === 0 ? (
                                <div className="py-6 text-center text-slate-500 text-sm">Enter digit and points to generate</div>
                            ) : (
                                generatedRows.map((row) => (
                                    <div
                                        key={row.id}
                                        className="grid grid-cols-[72px_1fr_48px] gap-2 items-center py-2.5 px-2 sm:px-3 border-b border-white/10 min-h-[44px]"
                                    >
                                        <div className="text-center font-bold text-white text-sm sm:text-base">{row.pana}</div>
                                        <div className="px-1 sm:px-2 min-w-0">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={row.points}
                                                onChange={(e) => updatePoint(row.id, e.target.value)}
                                                className="w-full min-h-[40px] h-9 border border-white/15 rounded-md px-2 text-center text-sm font-semibold text-white"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeRow(row.id)}
                                            className="min-h-[40px] h-9 flex items-center justify-center rounded-md bg-rose-500/15 text-rose-400"
                                            aria-label="Delete"
                                        >
                                            <svg
                                                xmlns="http://www.w3.org/2000/svg"
                                                className="h-5 w-5"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                                strokeWidth={2}
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                                />
                                            </svg>
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>

                <div className="mt-3 mb-1 flex items-center gap-6 text-amber-400">
                    <div className="text-center">
                        <div className="text-[11px] text-slate-400">Count</div>
                        <div className="text-2xl leading-none font-bold">{bidsCount}</div>
                    </div>
                    <div className="text-center">
                        <div className="text-[11px] text-slate-400">Bet Amount</div>
                        <div className="text-2xl leading-none font-bold">{totalPoints}</div>
                    </div>
                </div>

                <div className="flex flex-col gap-2 mt-4">
                    <button
                        type="button"
                        onClick={clearLocal}
                        className="px-4 py-2.5 rounded-xl text-sm font-semibold border-2 border-amber-400/30 text-amber-400 bg-[#121722] hover:bg-amber-500/10 active:scale-[0.98] transition-all"
                    >
                        Clear
                    </button>
                    <button
                        type="button"
                        onClick={openReview}
                        disabled={!bidsCount || !bettingAllowed}
                        className={`w-full bg-amber-500 text-slate-950 font-bold py-3.5 min-h-[52px] rounded-lg shadow-lg hover:bg-amber-400 transition-all active:scale-[0.98] ${
                            !bidsCount || !bettingAllowed ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                    >
                        Add to Cart {bidsCount > 0 && `(${bidsCount})`}
                    </button>
                </div>
            </div>

            <BidReviewModal
                open={isReviewOpen}
                onClose={() => setIsReviewOpen(false)}
                onSubmit={handleSubmitBet}
                marketTitle={marketTitle}
                dateText={dateText}
                labelKey="Pana"
                rows={reviewRows}
                walletBefore={walletBefore}
                totalBids={reviewRows.length}
                totalAmount={totalPointsForFooter}
            />
        </BidLayout>
    );
};

export default DPCommon;
