import React, { useEffect, useMemo, useRef, useState } from 'react';
import BidLayout from '../BidLayout';
import BidReviewModal from './BidReviewModal';
import { useBettingWindow } from '../BettingWindowContext';
import { placeBet, updateUserBalance } from '../../../api/bets';
import { generateCPCommon } from './cpCommonGenerator';

const CpCommonBid = ({ market, title }) => {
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
    const [selectedDigits, setSelectedDigits] = useState([]);
    const [includeSp, setIncludeSp] = useState(false);
    const [includeDp, setIncludeDp] = useState(false);
    const [includeTriple, setIncludeTriple] = useState(false);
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

    const toggleDigit = (d) => {
        const digit = String(d);
        if (selectedDigits.includes(digit)) {
            setSelectedDigits((prev) => prev.filter((x) => x !== digit));
            return;
        }
        if (selectedDigits.length >= 2) {
            showWarning('Select at most 2 digits for CP (Common Pana).');
            return;
        }
        setSelectedDigits([...selectedDigits, digit].sort((a, b) => Number(a) - Number(b)));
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
        setSelectedDigits([]);
        setPointsInput('');
        setGeneratedRows([]);
        setIncludeSp(false);
        setIncludeDp(false);
        setIncludeTriple(false);
    };

    const lastAutoWarnKeyRef = useRef('');
    const rowBatchSeqRef = useRef(0);

    // Auto-generate rows when inputs are ready (no Generate/Add-to-list button).
    useEffect(() => {
        const digitsInput = selectedDigits.join('');
        const pts = Number(pointsInput);
        const hasDigits = digitsInput.length >= 1 && digitsInput.length <= 2;
        const hasPoints = Number.isFinite(pts) && pts > 0;
        const hasAnyFilter = includeSp || includeDp || includeTriple;

        if (!hasDigits || !hasPoints || !hasAnyFilter) {
            setGeneratedRows([]);
            return;
        }

        const useSingles = includeSp || includeTriple;
        const useDoubles = includeDp || includeTriple;
        const result = generateCPCommon({
            digitsInput,
            points: pts,
            includeSingles: useSingles,
            includeDoubles: useDoubles,
            includeTriples: includeTriple,
        });

        const warnKey = `${digitsInput}|${pts}|${useSingles ? 1 : 0}|${useDoubles ? 1 : 0}|${includeTriple ? 1 : 0}`;
        if (!result.success) {
            setGeneratedRows([]);
            if (lastAutoWarnKeyRef.current !== warnKey) {
                lastAutoWarnKeyRef.current = warnKey;
                showWarning(result.message);
            }
            return;
        }

        lastAutoWarnKeyRef.current = '';
        const batchId = ++rowBatchSeqRef.current;
        setGeneratedRows(
            result.data.map((row, idx) => ({
                id: `${row.pana}-${batchId}-${idx}`,
                pana: row.pana,
                points: String(row.points),
            }))
        );
    }, [selectedDigits, pointsInput, includeSp, includeDp, includeTriple]);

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
                betType: 'cp-common',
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
            showSessionOnMobile
            selectedDate={selectedDate}
            setSelectedDate={handleDateChange}
            hideFooter
            walletBalance={walletBefore}
            contentPaddingClass="pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] md:pb-8"
            dateSessionGridClassName="!pb-1"
            dateSessionControlClassName="!min-h-[36px] !h-[36px] !py-1.5 !text-[11px] sm:!text-xs"
            extraHeader={
                <>
                    <div className="md:hidden w-full px-3 py-1">
                        <div className="grid grid-cols-2 gap-1.5 md:gap-2">
                            <div className="rounded-xl border border-white/15 bg-[#121722] px-2 py-1.5 md:px-3 md:py-2 text-center">
                                <div className="text-[11px] text-slate-400 font-medium">Count</div>
                                <div className="text-base font-bold text-amber-400 leading-tight">{bidsCount}</div>
                            </div>
                            <div className="rounded-xl border border-white/15 bg-[#121722] px-2 py-1.5 md:px-3 md:py-2 text-center">
                                <div className="text-[11px] text-slate-400 font-medium">Bet Amount</div>
                                <div className="text-base font-bold text-amber-400 leading-tight">{totalPoints}</div>
                            </div>
                        </div>
                    </div>
                    <div className="hidden md:flex pr-12 pl-1 pb-0 justify-end w-full">
                        <div className="inline-flex items-center gap-2 md:gap-4">
                            <div className="text-center">
                                <div className="text-[10px] md:text-xs text-slate-400">Count</div>
                                <div className="text-xs md:text-base font-bold text-amber-400">{bidsCount}</div>
                            </div>
                            <div className="w-px h-6 md:h-8 bg-white/10" />
                            <div className="text-center">
                                <div className="text-[10px] md:text-xs text-slate-400">Bet Amount</div>
                                <div className="text-xs md:text-base font-bold text-amber-400">{totalPoints}</div>
                            </div>
                        </div>
                    </div>
                </>
            }
        >
            <div className="px-3 sm:px-4 pt-0 pb-2 min-h-0">
                {warning && (
                    <div className="fixed top-[calc(var(--app-header-height,56px)+10px)] left-1/2 -translate-x-1/2 z-[60] bg-[#121722] border border-emerald-500/30 text-emerald-400 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-medium shadow-xl max-w-[calc(100%-2rem)] sm:max-w-md backdrop-blur-sm">
                        {warning}
                    </div>
                )}

                <div className="flex flex-col md:flex-row gap-4 sm:gap-5 items-stretch md:items-start">
                    <div className="flex flex-col gap-3 w-full md:w-1/2 shrink-0 min-w-0">
                        <div>
                            <div className="mb-2">
                                <div className="flex items-center justify-between mb-1 gap-3">
                                    <div className="block text-[11px] sm:text-xs font-semibold text-slate-400">
                                        Select Digits
                                    </div>
                                    <div className="flex items-center gap-2 sm:gap-3">
                                        <label className="inline-flex items-center gap-2 text-[12px] sm:text-sm font-semibold text-white">
                                        <input
                                            type="checkbox"
                                            className="h-5 w-5 sm:h-6 sm:w-6 rounded border-2 border-white/30 text-amber-400 focus:ring-amber-400"
                                            checked={includeSp}
                                            onChange={(e) => setIncludeSp(e.target.checked)}
                                        />
                                        <span>SP</span>
                                        </label>
                                        <label className="inline-flex items-center gap-2 text-[12px] sm:text-sm font-semibold text-white">
                                            <input
                                                type="checkbox"
                                                className="h-5 w-5 sm:h-6 sm:w-6 rounded border-2 border-white/30 text-amber-400 focus:ring-amber-400"
                                                checked={includeDp}
                                                onChange={(e) => setIncludeDp(e.target.checked)}
                                            />
                                            <span>DP</span>
                                        </label>
                                        <label className="inline-flex items-center gap-2 text-[12px] sm:text-sm font-semibold text-white">
                                            <input
                                                type="checkbox"
                                                className="h-5 w-5 sm:h-6 sm:w-6 rounded border-2 border-white/30 text-amber-400 focus:ring-amber-400"
                                                checked={includeTriple}
                                                onChange={(e) => setIncludeTriple(e.target.checked)}
                                            />
                                            <span>SPDPT</span>
                                        </label>
                                    </div>
                                </div>
                            </div>
                            <div className="grid grid-cols-5 gap-2">
                                {Array.from({ length: 10 }, (_, i) => i).map((d) => {
                                    const selected = selectedDigits.includes(String(d));
                                    return (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => toggleDigit(d)}
                                            aria-pressed={selected}
                                            className={`min-h-[40px] h-10 rounded-md font-bold text-sm sm:text-base transition-all active:scale-[0.98] border ${
                                                selected
                                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                                    : 'bg-[#121722] text-amber-400 border-white/15 hover:bg-amber-500/10'
                                            }`}
                                        >
                                            {d}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex items-center gap-2 mt-3">
                                <label className="shrink-0 w-24 text-xs sm:text-sm font-semibold text-slate-400">Enter Digit</label>
                                <input
                                    type="text"
                                    value={selectedDigits.join(',')}
                                    readOnly
                                    placeholder="e.g. 1,2"
                                    className="flex-1 min-w-0 min-h-[40px] h-10 sm:h-11 bg-[#121722] border border-white/15 rounded-lg px-3 text-sm sm:text-base font-semibold text-white"
                                />
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <label className="shrink-0 w-24 text-xs sm:text-sm font-semibold text-slate-400">Enter Points</label>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={pointsInput}
                                onChange={(e) => setPointsInput((e.target.value ?? '').replace(/\D/g, '').slice(0, 6))}
                                placeholder="Points"
                                className="flex-1 min-w-0 min-h-[40px] h-10 sm:h-11 bg-[#121722] border border-white/15 rounded-lg px-3 text-sm sm:text-base font-semibold text-white"
                            />
                            <button
                                type="button"
                                onClick={clearLocal}
                                className="min-h-[40px] h-10 px-4 rounded-md text-[11px] sm:text-xs font-semibold border-2 border-amber-400/30 text-amber-400 bg-[#121722] hover:bg-amber-500/10 active:scale-[0.98] transition-all shrink-0"
                            >
                                Clear
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            <label className="shrink-0 w-24 text-xs sm:text-sm font-semibold text-slate-400">Quick Points</label>
                            <div className="flex-1 min-w-0 grid grid-cols-5 gap-2">
                                {[10, 20, 30, 40, 50].map((pts) => {
                                    const selected = String(pointsInput || '') === String(pts);
                                    return (
                                        <button
                                            key={pts}
                                            type="button"
                                            onClick={() => setPointsInput(String(pts))}
                                            className={`min-h-[34px] h-9 rounded-md text-xs sm:text-sm font-semibold border transition-all active:scale-[0.98] ${
                                                selected
                                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                                    : 'bg-[#121722] text-amber-400 border-white/15 hover:bg-amber-500/10'
                                            }`}
                                        >
                                            {pts}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={openReview}
                                disabled={!bidsCount || !bettingAllowed}
                                className={`flex-1 bg-amber-500 text-slate-950 font-semibold text-sm sm:text-base py-2.5 min-h-[40px] h-10 rounded-lg shadow-lg hover:bg-amber-400 transition-all active:scale-[0.98] ${
                                    !bidsCount || !bettingAllowed ? 'opacity-50 cursor-not-allowed' : ''
                                }`}
                            >
                                Submit Bet {bidsCount > 0 && `(${bidsCount})`}
                            </button>
                        </div>
                    </div>

                    <div className="w-full md:w-1/2 flex-1 min-w-0">
                        <div className="grid grid-cols-4 gap-1 sm:gap-2 text-center text-amber-400 font-bold text-xs sm:text-sm mb-2 px-1">
                            <div>Pana</div>
                            <div>Point</div>
                            <div>Type</div>
                            <div>Delete</div>
                        </div>
                        <div className="h-px bg-[#121722]/10 w-full mb-2" />
                        <div className="max-h-[520px] sm:max-h-[560px] overflow-y-auto space-y-2 pr-0.5">
                            {generatedRows.length === 0 ? (
                                <div className="py-6 text-center text-slate-500 text-sm">
                                    Select digits, choose SP/DP/SPDPT and enter points to generate
                                </div>
                            ) : (
                                generatedRows.map((row) => (
                                    <div key={row.id} className="grid grid-cols-4 gap-1 sm:gap-2 text-center items-center py-2.5 px-2 bg-[#0b0e14] rounded-lg border-2 border-white/15 text-sm">
                                        <div className="font-bold text-white">{row.pana}</div>
                                        <div className="px-0.5 min-w-0">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={row.points}
                                                onChange={(e) => updatePoint(row.id, e.target.value)}
                                                className="w-full h-8 rounded-lg bg-[#121722] text-white border border-white/15 text-center font-bold text-amber-400 text-sm focus:outline-none focus:border-amber-400"
                                            />
                                        </div>
                                        <div className="text-sm font-semibold text-amber-400">{session}</div>
                                        <div className="flex justify-center">
                                            <button
                                                type="button"
                                                onClick={() => removeRow(row.id)}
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
                            )}
                        </div>
                    </div>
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

export default CpCommonBid;




