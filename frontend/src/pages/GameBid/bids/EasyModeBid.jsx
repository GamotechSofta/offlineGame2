import React, { useEffect, useMemo, useRef, useState } from 'react';
import BidLayout from '../BidLayout';
import BidReviewModal from './BidReviewModal';
import { placeBet, updateUserBalance } from '../../../api/bets';

const EasyModeBid = ({
    market,
    title,
    label,
    maxLength = 3,
    validateInput,
    showBidsList = false,
    openReviewOnAdd = true,
    showFooterSubmit = false,
    showInlineSubmit = false,
    showModeTabs = false,
    specialModeType = null, // 'jodi' | 'doublePana' | 'singlePana'
    desktopSplit = false,
    validDoublePanas = [],
    validSinglePanas = [],
    apiBetType = null, // when set, used in payload instead of derived betType (e.g. 'sp-common')
}) => {
    const [activeTab, setActiveTab] = useState('easy'); // easy | special
    const [jodiSpecialQuickSelected, setJodiSpecialQuickSelected] = useState(null);
    const lockSessionToOpen = specialModeType === 'jodi';
    const [session, setSession] = useState(() => (lockSessionToOpen ? 'OPEN' : (market?.status === 'running' ? 'CLOSE' : 'OPEN')));
    const [bids, setBids] = useState([]);
    const [reviewRows, setReviewRows] = useState([]);
    const [inputNumber, setInputNumber] = useState('');
    const [inputPoints, setInputPoints] = useState('');
    const pointsInputRef = useRef(null);
    const bidSeqRef = useRef(0);
    const [isReviewOpen, setIsReviewOpen] = useState(false);
    const [warning, setWarning] = useState('');
    const [matchingPanas, setMatchingPanas] = useState([]);
    const [selectedSum, setSelectedSum] = useState(null);
    const [selectedDate, setSelectedDate] = useState(() => {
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
    
    // Save to localStorage when date changes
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

    const isRunning = market?.status === 'running'; // "CLOSED IS RUNNING"
    useEffect(() => {
        if (lockSessionToOpen) {
            if (session !== 'OPEN') setSession('OPEN');
            return;
        }
        if (isRunning) setSession('CLOSE');
    }, [isRunning, lockSessionToOpen, session]);

    useEffect(() => {
        if (activeTab === 'easy') setJodiSpecialQuickSelected(null);
    }, [activeTab]);

    const jodiNumbers = useMemo(
        () => Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0')),
        []
    );

    const isPanaSumMode = specialModeType === 'doublePana' || specialModeType === 'singlePana';
    const validPanasForSumMode =
        specialModeType === 'doublePana' ? validDoublePanas : (specialModeType === 'singlePana' ? validSinglePanas : []);
    const [specialInputs, setSpecialInputs] = useState(() => {
        if (specialModeType === 'jodi') {
            return Object.fromEntries(Array.from({ length: 100 }, (_, i) => [String(i).padStart(2, '0'), '']));
        } else if (isPanaSumMode && validPanasForSumMode && validPanasForSumMode.length > 0) {
            return Object.fromEntries(validPanasForSumMode.map((pana) => [pana, '']));
        }
        return {};
    });

    const defaultValidate = (n) => {
        if (!n || !n.toString().trim()) return false;
        return true;
    };
    const isValid = validateInput || defaultValidate;

    // Merge bids by (number + type) and sum points (prevents duplicates in list)
    const mergeBids = (prev, incoming) => {
        const map = new Map();
        for (const b of prev || []) {
            const num = (b?.number ?? '').toString().trim();
            const type = (b?.type ?? '').toString().trim();
            const key = `${num}__${type}`;
            map.set(key, { ...b, number: num, type, points: String(Number(b?.points || 0) || 0) });
        }
        for (const b of incoming || []) {
            const num = (b?.number ?? '').toString().trim();
            const type = (b?.type ?? '').toString().trim();
            const key = `${num}__${type}`;
            const pts = Number(b?.points || 0) || 0;
            const existing = map.get(key);
            if (existing) {
                existing.points = String((Number(existing.points || 0) || 0) + pts);
            } else {
                map.set(key, {
                    id: b?.id ?? `bid-${++bidSeqRef.current}`,
                    number: num,
                    points: String(pts),
                    type,
                });
            }
        }
        return Array.from(map.values());
    };

    const handleAddBid = () => {
        const pts = Number(inputPoints);
        const n = inputNumber?.toString().trim() || '';

        if (!pts || pts <= 0) {
            showWarning('Please enter points.');
            return;
        }

        if (!n) {
            showWarning(maxLength === 2 ? 'Please enter Digit (00-99).' : `Please enter ${labelKey}.`);
            return;
        }

        // Jodi specific: must be exactly 2 digits (00-99)
        if (maxLength === 2 && n.length !== 2) {
            showWarning('Please enter 2-digit Digit (00-99).');
            return;
        }

        if (!isValid(n)) {
            showWarning(maxLength === 2 ? 'Invalid Digit. Use 00-99.' : 'Invalid number.');
            return;
        }

        const bid = { id: `bid-${++bidSeqRef.current}`, number: inputNumber.toString().trim(), points: String(pts), type: session };
        setBids((prev) => {
            const next = mergeBids(prev, [bid]);
            if (openReviewOnAdd) {
                setReviewRows(next);
                setIsReviewOpen(true);
            }
            return next;
        });
        setInputNumber('');
        setInputPoints('');
    };

    const lastAutoAddKeyRef = useRef('');

    const handleDeleteBid = (id) => setBids((prev) => prev.filter((b) => b.id !== id));
    const handleUpdateBidPoint = (id, value) => {
        const clean = (value ?? '').toString().replace(/\D/g, '').slice(0, 6);
        setBids((prev) => prev.map((b) => (b.id === id ? { ...b, points: clean } : b)));
    };

    const handleAddSpecialToList = () => {
        if (specialModeType !== 'jodi' && specialModeType !== 'doublePana' && specialModeType !== 'singlePana') return;
        const toAdd = Object.entries(specialInputs)
            .filter(([, pts]) => Number(pts) > 0)
            .map(([num, pts]) => ({
                id: Date.now() + Number(num) + Math.random(),
                number: num,
                points: String(pts),
                type: session,
            }));
        if (!toAdd.length) {
            const label =
                specialModeType === 'jodi' ? 'Digit (00-99)'
                : (specialModeType === 'doublePana' ? 'Double Pana' : 'Single Pana');
            showWarning(`Please enter points for at least one ${label}.`);
            return;
        }
        setBids((prev) => mergeBids(prev, toAdd));
        if (specialModeType === 'jodi') {
            resetSpecialInputs();
        } else if (isPanaSumMode && validPanasForSumMode.length > 0) {
            setSpecialInputs(Object.fromEntries(validPanasForSumMode.map((n) => [n, ''])));
        }
    };

    const handleSubmitFromSpecial = () => {
        if (specialModeType !== 'jodi' && specialModeType !== 'doublePana' && specialModeType !== 'singlePana') return;
        const toAdd = Object.entries(specialInputs)
            .filter(([, pts]) => Number(pts) > 0)
            .map(([num, pts]) => ({
                id: Date.now() + Number(num) + Math.random(),
                number: num,
                points: String(pts),
                type: session,
            }));

        if (!toAdd.length && bids.length === 0) {
            const label =
                specialModeType === 'jodi' ? 'Digit (00-99)'
                : (specialModeType === 'doublePana' ? 'Double Pana' : 'Single Pana');
            showWarning(`Please enter points for at least one ${label}.`);
            return;
        }

        setBids((prev) => {
            const next = mergeBids(prev, toAdd);
            setReviewRows(next);
            setIsReviewOpen(true);
            return next;
        });
        if (specialModeType === 'jodi') {
            setSpecialInputs(Object.fromEntries(jodiNumbers.map((n) => [n, ''])));
            setJodiSpecialQuickSelected(null);
        } else if (isPanaSumMode && validPanasForSumMode.length > 0) {
            setSpecialInputs(Object.fromEntries(validPanasForSumMode.map((n) => [n, ''])));
        }
    };

    // Find all double pana numbers whose digit sum matches the target (or unit place matches)
    const findPanaBySum = (targetNum) => {
        if (!isPanaSumMode || !validPanasForSumMode || validPanasForSumMode.length === 0) return [];
        const matches = [];
        for (const pana of validPanasForSumMode) {
            const digits = pana.split('').map(Number);
            const sum = digits[0] + digits[1] + digits[2];
            // Check if sum equals target, or if unit place of sum equals target
            const unitPlace = sum % 10;
            if (sum === targetNum || unitPlace === targetNum) {
                matches.push(pana);
            }
        }
        return matches;
    };

    const handleKeypadClick = (num) => {
        if (!isPanaSumMode) return;
        const pts = Number(inputPoints);
        
        // Find all matching pana numbers
        const matches = findPanaBySum(num);
        setMatchingPanas(matches);
        setSelectedSum(num);
        
        // If points are entered, add all matching numbers to bids (increase points if already exists)
        if (pts && pts > 0) {
            if (matches.length > 0) {
                setBids((prev) => {
                    const bidsMap = new Map(prev.map(b => [b.number, { ...b, points: Number(b.points) || 0 }]));
                    
                    // For each matching pana, either add new bid or increase points
                    matches.forEach((pana) => {
                        if (bidsMap.has(pana)) {
                            // Increase points for existing bid
                            const existingBid = bidsMap.get(pana);
                            existingBid.points = existingBid.points + pts;
                            existingBid.points = String(existingBid.points);
                        } else {
                            // Add new bid
                            bidsMap.set(pana, {
                                id: Date.now() + Math.random() + Math.random() * matches.indexOf(pana),
                                number: pana,
                                points: String(pts),
                                type: session
                            });
                        }
                    });
                    
                    return Array.from(bidsMap.values());
                });
                showWarning(`Added ${matches.length} ${specialModeType === 'doublePana' ? 'double' : 'single'} pana numbers with sum ${num}`);
            } else {
                showWarning(`No valid ${specialModeType === 'doublePana' ? 'double' : 'single'} pana numbers found with sum ${num}`);
            }
        } else {
            // If no points, just show the matching numbers
            if (matches.length > 0) {
                showWarning(`Found ${matches.length} ${specialModeType === 'doublePana' ? 'double' : 'single'} pana numbers with sum ${num}. Enter points to add them.`);
            } else {
                showWarning(`No valid ${specialModeType === 'doublePana' ? 'double' : 'single'} pana numbers found with sum ${num}`);
            }
        }
    };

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

    const handleNumberInputChange = (e) => {
        const val = e.target.value;
        const prevLen = (inputNumber ?? '').toString().length;
        const focusPointsIfComplete = (nextVal) => {
            if (!maxLength) return;
            const nextLen = (nextVal ?? '').toString().length;
            if (nextLen === maxLength && nextLen > prevLen) {
                // Only move focus if the number is valid
                const ok = isValid(nextVal);
                if (!ok) {
                    // Show warning here itself; don't jump to points
                    showWarning(maxLength === 2 ? 'Invalid Digit. Use 00-99.' : 'Invalid number.');
                    return;
                }
                window.requestAnimationFrame(() => {
                    pointsInputRef.current?.focus?.();
                });
            }
        };
        if (maxLength === 1) {
            const digit = val.replace(/\D/g, '').slice(-1);
            setInputNumber(digit);
            focusPointsIfComplete(digit);
        } else if (maxLength === 2) {
            // Allow only 2 digits (00-99) and keep leading zeros
            const twoDigits = val.replace(/\D/g, '').slice(0, 2);
            setInputNumber(twoDigits);
            focusPointsIfComplete(twoDigits);
        } else if (maxLength === 3) {
            // Allow only 3 digits
            const threeDigits = val.replace(/\D/g, '').slice(0, 3);
            setInputNumber(threeDigits);
            focusPointsIfComplete(threeDigits);
        } else {
            setInputNumber(val);
        }
    };

    const totalPoints = bids.reduce((sum, b) => sum + Number(b.points), 0);
    const specialLiveStats = useMemo(() => {
        const isSpecialTab = showModeTabs && activeTab === 'special';
        const canTrackSpecial =
            specialModeType === 'jodi' || specialModeType === 'doublePana' || specialModeType === 'singlePana';
        if (!isSpecialTab || !canTrackSpecial) return { count: bids.length, total: totalPoints };

        const map = new Map();
        for (const b of bids) {
            const num = String(b?.number ?? '').trim();
            const type = String(b?.type ?? session).trim() || session;
            if (!num) continue;
            map.set(`${num}__${type}`, { points: Number(b?.points || 0) || 0 });
        }
        for (const [num, pts] of Object.entries(specialInputs || {})) {
            const p = Number(pts || 0);
            if (!num || p <= 0) continue;
            const key = `${String(num).trim()}__${session}`;
            const cur = map.get(key);
            if (cur) cur.points += p;
            else map.set(key, { points: p });
        }
        let total = 0;
        for (const item of map.values()) total += Number(item.points || 0);
        return { count: map.size, total };
    }, [showModeTabs, activeTab, specialModeType, bids, totalPoints, specialInputs, session]);
    const labelKey = label?.split(' ').pop() || 'Number';

    // Auto-add when number + points are valid (no Add-to-List button).
    useEffect(() => {
        const pts = Number(inputPoints);
        const n = inputNumber?.toString().trim() || '';
        if (!Number.isFinite(pts) || pts <= 0) return;
        if (!n) return;
        if (maxLength === 2 && n.length !== 2) return;
        if (!isValid(n)) return;
        const key = `${n}|${pts}|${session}|${maxLength}|${labelKey}`;
        if (lastAutoAddKeyRef.current === key) return;
        lastAutoAddKeyRef.current = key;
        handleAddBid();
    }, [inputNumber, inputPoints, session, maxLength, labelKey]);
    const dateText = new Date().toLocaleDateString('en-GB'); // dd/mm/yyyy
    const marketTitle = market?.gameName || market?.marketName || title;
    const showInvalidNumberStyle = maxLength === 3; // Pana inputs
    const isNumberComplete = !!inputNumber && (maxLength ? String(inputNumber).length === maxLength : true);
    const isNumberInvalid = showInvalidNumberStyle && isNumberComplete && !isValid(inputNumber);

    // Calculate total points betted for each sum (0-9) for double pana
    const pointsBySum = useMemo(() => {
        if (!isPanaSumMode || !validPanasForSumMode || validPanasForSumMode.length === 0) {
            return {};
        }
        const sumMap = {};
        for (let i = 0; i <= 9; i++) {
            sumMap[i] = 0;
        }
        bids.forEach((bid) => {
            const pana = bid.number;
            if (validPanasForSumMode.includes(pana)) {
                const digits = pana.split('').map(Number);
                const sum = digits[0] + digits[1] + digits[2];
                const unitPlace = sum % 10;
                const points = Number(bid.points) || 0;
                // Add points to the sum that would match (either actual sum if <= 9, or unit place)
                if (sum <= 9) {
                    sumMap[sum] = (sumMap[sum] || 0) + points;
                } else {
                    sumMap[unitPlace] = (sumMap[unitPlace] || 0) + points;
                }
            }
        });
        return sumMap;
    }, [bids, isPanaSumMode, validPanasForSumMode]);

    const submitBtnClass = (enabled) =>
        enabled
            ? 'w-full bg-amber-500 text-slate-950 font-bold py-3.5 min-h-[48px] rounded-lg shadow-md hover:bg-amber-400 transition-all active:scale-[0.98]'
            : 'w-full bg-[#121722]/10 text-slate-400 font-bold py-3.5 min-h-[48px] rounded-lg shadow-md opacity-50 cursor-not-allowed';

    const quickPointValues = [10, 20, 30, 40, 50];
    const handleQuickPointClick = (pts) => {
        setInputPoints(String(pts));
    };

    /** Jodi special mode: add selected Quick Points to one cell (repeat clicks stack). */
    const applyJodiQuickToCell = (num) => {
        const delta = Number(jodiSpecialQuickSelected);
        if (!jodiSpecialQuickSelected || !Number.isFinite(delta) || delta <= 0) {
            return;
        }
        setSpecialInputs((prev) => {
            const cur = Number(prev[num] || 0) || 0;
            const next = Math.min(cur + delta, 999999);
            return { ...prev, [num]: String(next) };
        });
    };

    const modeHeader = showModeTabs ? (
        <div className="space-y-2 md:space-y-3">
            <div className="grid grid-cols-2 gap-2 md:gap-3">
                <button
                    type="button"
                    onClick={() => setActiveTab('easy')}
                    className={`min-h-[40px] py-2 md:min-h-[44px] md:py-3 rounded-lg font-bold text-sm shadow-sm border-2 active:scale-[0.98] transition-colors ${
                        activeTab === 'easy'
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-[#121722] text-slate-400 border-white/15 hover:border-white/25'
                    }`}
                >
                    EASY MODE
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('special')}
                    className={`min-h-[40px] py-2 md:min-h-[44px] md:py-3 rounded-lg font-bold text-sm shadow-sm border-2 active:scale-[0.98] transition-colors ${
                        activeTab === 'special'
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-[#121722] text-slate-400 border-white/15 hover:border-white/25'
                    }`}
                >
                    SPECIAL MODE
                </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-white/15 bg-[#121722] px-3 py-2 text-center">
                    <div className="text-[11px] text-slate-400 font-medium">Count</div>
                    <div className="text-base font-bold text-amber-400 leading-tight">{specialLiveStats.count}</div>
                </div>
                <div className="rounded-xl border border-white/15 bg-[#121722] px-3 py-2 text-center">
                    <div className="text-[11px] text-slate-400 font-medium">Bet Amount</div>
                    <div className="text-base font-bold text-amber-400 leading-tight">{specialLiveStats.total}</div>
                </div>
            </div>
            {specialModeType === 'jodi' && activeTab === 'special' && (
                <div className="flex flex-row items-center gap-2">
                    <label className="text-slate-200 text-xs sm:text-sm font-medium shrink-0 w-24 sm:w-28">Quick Points</label>
                    <div className="flex-1 min-w-0 grid grid-cols-5 gap-1.5 sm:gap-2">
                        {quickPointValues.map((pts) => (
                            <button
                                key={pts}
                                type="button"
                                onClick={() => {
                                    const val = String(pts);
                                    setJodiSpecialQuickSelected((prev) => (prev === val ? null : val));
                                }}
                                className={`py-2 min-h-[36px] rounded-lg border-2 text-xs sm:text-sm font-medium transition-colors active:scale-95 ${
                                    jodiSpecialQuickSelected === String(pts)
                                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                                        : 'border-white/15 bg-[#121722] text-amber-400 hover:border-amber-400'
                                }`}
                            >
                                {pts}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setSpecialInputs(Object.fromEntries(jodiNumbers.map((n) => [n, ''])));
                            setJodiSpecialQuickSelected(null);
                        }}
                        className="px-3 sm:px-4 py-2 min-h-[36px] rounded-lg border-2 border-white/15 bg-[#121722] text-xs sm:text-sm font-medium text-amber-400 hover:border-amber-400 active:scale-95"
                    >
                        Clear
                    </button>
                </div>
            )}
        </div>
    ) : null;

    const bidsList = showBidsList ? (
        <>
            <div className="grid grid-cols-4 gap-1 sm:gap-2 text-center text-amber-400 font-bold text-xs sm:text-sm mb-2 px-1">
                <div>{labelKey}</div>
                <div>Point</div>
                <div>Type</div>
                <div>Delete</div>
            </div>
            <div className="h-px bg-[#121722]/10 w-full mb-2"></div>
            <div className="space-y-2">
                {bids.map((bid) => (
                    <div
                        key={bid.id}
                        className="grid grid-cols-4 gap-1 sm:gap-2 text-center items-center py-2.5 px-2 bg-[#0b0e14] rounded-lg border-2 border-white/15 text-sm"
                    >
                        <div className="font-bold text-white">
                            {maxLength === 2 && typeof bid.number === 'string' && bid.number.length === 2 ? (
                                <span className="inline-flex items-center gap-2 justify-center">
                                    <span>{bid.number[0]}</span>
                                    <span>{bid.number[1]}</span>
                                </span>
                            ) : (
                                bid.number
                            )}
                        </div>
                        <div className="px-0.5 min-w-0">
                            <input
                                type="text"
                                inputMode="numeric"
                                value={bid.points}
                                onChange={(e) => handleUpdateBidPoint(bid.id, e.target.value)}
                                className="w-full h-8 rounded-lg bg-[#121722] text-white border border-white/15 text-center font-bold text-amber-400 text-sm focus:outline-none focus:border-amber-400"
                            />
                        </div>
                        <div className="text-sm text-slate-400">{bid.type}</div>
                        <div className="flex justify-center">
                            <button
                                type="button"
                                onClick={() => handleDeleteBid(bid.id)}
                                className="p-2 text-rose-400 hover:text-rose-400 active:scale-95"
                                aria-label="Delete"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path
                                        fillRule="evenodd"
                                        d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </>
    ) : null;

    const resetSpecialInputs = () => {
        if (specialModeType === 'jodi') {
            setSpecialInputs(Object.fromEntries(jodiNumbers.map((n) => [n, ''])));
            setJodiSpecialQuickSelected(null);
        } else if (isPanaSumMode && validPanasForSumMode.length > 0) {
            setSpecialInputs(Object.fromEntries(validPanasForSumMode.map((n) => [n, ''])));
        }
    };

    /** Clear form: bids list, inputs, and special-mode point fields (does not reset schedule date). */
    const handleFormClear = () => {
        setBids([]);
        setInputNumber('');
        setInputPoints('');
        setMatchingPanas([]);
        setSelectedSum(null);
        resetSpecialInputs();
        setJodiSpecialQuickSelected(null);
    };

    const clearAll = () => {
        setBids([]);
        setInputNumber('');
        setInputPoints('');
        setMatchingPanas([]);
        setSelectedSum(null);
        resetSpecialInputs();
        setJodiSpecialQuickSelected(null);
        // Reset scheduled date to today after bet is placed
        const today = new Date().toISOString().split('T')[0];
        setSelectedDate(today);
        try {
            localStorage.removeItem('betSelectedDate');
        } catch (e) {
            // Ignore errors
        }
    };

    const handleCancelBet = () => {
        setIsReviewOpen(false);
        clearAll();
    };

    const handleSubmitBet = async () => {
        const marketId = market?._id || market?.id;
        if (!marketId) throw new Error('Market not found');
        const rows = bids.length ? bids : reviewRows;
        if (!rows.length) throw new Error('No bets to place');
        const betType = apiBetType || (specialModeType === 'jodi' ? 'jodi' : (specialModeType === 'singlePana' || specialModeType === 'doublePana' ? 'panna' : 'single'));
        const payload = rows.map((r) => ({
            betType,
            betNumber: String(r?.number ?? '').trim(),
            amount: Number(r?.points) || 0,
            betOn: lockSessionToOpen ? 'open' : (String(r?.type || session).toUpperCase() === 'CLOSE' ? 'close' : 'open'),
        })).filter((b) => b.betNumber && b.amount > 0);
        if (!payload.length) throw new Error('No valid bets to place');
        
        // Check if date is in the future (scheduled bet)
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const selectedDateObj = new Date(selectedDate);
        selectedDateObj.setHours(0, 0, 0, 0);
        const scheduledDate = selectedDateObj > today ? selectedDate : null;
        
        const result = await placeBet(marketId, payload, scheduledDate);
        if (!result.success) throw new Error(result.message || 'Failed to place bet');
        if (result.data?.newBalance != null) updateUserBalance(result.data.newBalance);
        setIsReviewOpen(false);
        clearAll();
    };

    return (
        <BidLayout
            market={market}
            title={title}
            bidsCount={specialLiveStats.count}
            totalPoints={specialLiveStats.total}
            session={session}
            setSession={setSession}
            sessionOptionsOverride={lockSessionToOpen ? ['OPEN'] : null}
            lockSessionSelect={lockSessionToOpen}
            hideSessionSelectCaret={lockSessionToOpen}
            hideFooter={!showFooterSubmit}
            contentPaddingClass={
                showFooterSubmit
                    ? 'pb-[calc(13.5rem+env(safe-area-inset-bottom,0px))] md:pb-32'
                    : showInlineSubmit
                        ? 'pb-[calc(11.5rem+env(safe-area-inset-bottom,0px))] md:pb-8'
                        : 'pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] md:pb-8'
            }
            walletBalance={walletBefore}
            onSubmit={() => {
                setReviewRows(bids);
                setIsReviewOpen(true);
            }}
            showDateSession={true}
            showSessionOnMobile={true}
            extraHeader={null}
            selectedDate={selectedDate}
            setSelectedDate={handleDateChange}
        >
            <div className="px-3 sm:px-4 py-2 sm:py-2 md:py-2 md:max-w-7xl md:mx-auto">
                {showModeTabs && !desktopSplit && <div className="mb-2 md:mb-4">{modeHeader}</div>}
                {warning && (
                    <div className="fixed top-[calc(var(--app-header-height,56px)+10px)] left-1/2 -translate-x-1/2 z-[60] bg-[#121722] border-2 border-white/15 text-amber-400 rounded-lg sm:rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-medium shadow-xl max-w-[calc(100%-2rem)] sm:max-w-md">
                        {warning}
                    </div>
                )}

                {showModeTabs && activeTab === 'special' ? (
                    <>
                        {specialModeType === 'jodi' ? (
                            <>
                                {showModeTabs && desktopSplit && <div className="mb-4">{modeHeader}</div>}
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 xl:grid-rows-10 xl:grid-flow-col xl:gap-2">
                                    {jodiNumbers.map((num) => {
                                        const ptsVal = Number(specialInputs[num]) || 0;
                                        const hasBet = ptsVal > 0;
                                        return (
                                        <div
                                            key={num}
                                            role="presentation"
                                            className={`flex items-center gap-1.5 rounded-lg p-0.5 transition-all duration-200 ${
                                                jodiSpecialQuickSelected ? 'cursor-pointer' : ''
                                            } ${
                                                hasBet ? 'bg-amber-500/15 ring-1 ring-amber-400/50' : ''
                                            }`}
                                            onClick={() => applyJodiQuickToCell(num)}
                                        >
                                            <div
                                                className={`w-10 h-9 border-0 flex items-center justify-center rounded-l-md font-bold text-xs shrink-0 select-none active:opacity-90 transition-colors ${hasBet ? 'bg-amber-500 text-slate-950' : 'bg-[#1a2234] text-amber-300 border border-white/10'}`}
                                            >
                                                <span className="inline-flex items-center gap-1">
                                                    <span>{num[0]}</span>
                                                    <span>{num[1]}</span>
                                                </span>
                                            </div>
                                            <input
                                                type="number"
                                                min="0"
                                                placeholder="Pts"
                                                value={specialInputs[num] || ''}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    applyJodiQuickToCell(num);
                                                }}
                                                onChange={(e) => {
                                                    const nextVal = e.target.value.replace(/\D/g, '').slice(0, 6);
                                                    setSpecialInputs((p) => ({ ...p, [num]: nextVal }));
                                                }}
                                                className={`w-full h-9 border-0 text-white placeholder-slate-500 rounded-r-md focus:outline-none focus:ring-0 px-2 text-xs font-semibold transition-colors ${
                                                    hasBet ? 'bg-[#121722] shadow-inner' : 'bg-[#121722]'
                                                }`}
                                            />
                                        </div>
                                        );
                                    })}
                                </div>
                                {/* Mobile: sticky Submit button for special mode */}
                                {showInlineSubmit && (
                                    <div className="md:hidden fixed left-0 right-0 bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] z-40 px-3">
                                        {(() => {
                                            const enabled = bids.length > 0 || Object.values(specialInputs).some((v) => Number(v) > 0);
                                            const disabled = bids.length === 0 && !Object.values(specialInputs).some((v) => Number(v) > 0);
                                            return (
                                                <button
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={handleSubmitFromSpecial}
                                                    className={submitBtnClass(enabled)}
                                                >
                                                    Submit Bet
                                                </button>
                                            );
                                        })()}
                                    </div>
                                )}
                                {showInlineSubmit && (
                                    <div className="md:hidden h-15" aria-hidden="true" />
                                )}
                            </>
                        ) : (specialModeType === 'doublePana' || specialModeType === 'singlePana') && validPanasForSumMode.length > 0 ? (
                            <>
                                <div className={desktopSplit ? 'md:grid md:grid-cols-2 md:gap-6 md:items-start' : ''}>
                                    <div>
                                        {showModeTabs && desktopSplit && <div className="mb-4">{modeHeader}</div>}

                                        <div className="flex flex-col gap-3 mb-4">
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
                                                        onClick={handleFormClear}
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
                                                        <button
                                                            key={pts}
                                                            type="button"
                                                            onClick={() => handleQuickPointClick(pts)}
                                                            className="py-2 min-h-[36px] rounded-lg border-2 border-white/15 bg-[#121722] text-sm font-medium text-amber-400 hover:border-amber-400 active:scale-95"
                                                        >
                                                            {pts}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Select Sum Keypad (Single Pana styled like Single Digit Bulk) */}
                                        <div className="flex gap-4 mb-4">
                                            <div className={`flex-1 rounded-xl ${(specialModeType === 'singlePana' || specialModeType === 'doublePana') ? 'p-0 bg-transparent border-0' : 'bg-[#121722] border-2 border-white/15 p-2'}`}>
                                                {!(specialModeType === 'singlePana' || specialModeType === 'doublePana') && (
                                                    <h3 className="text-sm font-bold text-amber-400 mb-3 text-center">Select Sum</h3>
                                                )}
                                                <div className="grid grid-cols-5 sm:grid-cols-5 gap-1.5 sm:gap-2 md:gap-3">
                                                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                                                        const totalPointsForSum = pointsBySum[num] || 0;
                                                        const hasPoints = Number(inputPoints) > 0;
                                                        return (
                                                            <button
                                                                key={num}
                                                                type="button"
                                                                disabled={!hasPoints}
                                                                onClick={(e) => {
                                                                    if (!hasPoints) return;
                                                                    e.preventDefault();
                                                                    e.stopPropagation();
                                                                    handleKeypadClick(num);
                                                                }}
                                                                className={`relative aspect-square min-h-[40px] sm:min-h-[44px] md:min-h-[48px] rounded-lg sm:rounded-xl font-bold text-sm sm:text-base flex items-center justify-center transition-all active:scale-90 shadow-lg select-none ${
                                                                    (specialModeType === 'singlePana' || specialModeType === 'doublePana')
                                                                        ? `text-slate-950 bg-amber-500 border border-white/10 ${hasPoints ? 'cursor-pointer hover:border-[#d4af37]/50' : 'cursor-not-allowed opacity-50'}`
                                                                        : `text-white bg-[#121722] border-2 border-white/15 ${hasPoints ? 'cursor-pointer hover:border-white/25 hover:bg-[#161d2b] active:bg-white/10' : 'cursor-not-allowed opacity-50'}`
                                                                }`}
                                                                style={{ 
                                                                    touchAction: 'manipulation',
                                                                    WebkitTapHighlightColor: 'transparent',
                                                                    userSelect: 'none',
                                                                    WebkitUserSelect: 'none'
                                                                }}
                                                            >
                                                                {num}
                                                                {totalPointsForSum > 0 && (
                                                                    <span className="absolute top-0.5 right-0.5 sm:top-0.5 sm:right-0.5 bg-amber-500 text-slate-950 text-[8px] sm:text-[9px] font-bold rounded-full min-w-[14px] sm:min-w-[16px] h-3.5 sm:h-4 px-0.5 sm:px-1 flex items-center justify-center shadow-md">
                                                                        {totalPointsForSum > 999 ? '999+' : totalPointsForSum}
                                                                    </span>
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                            {!(specialModeType === 'singlePana' || specialModeType === 'doublePana') && (
                                                <div className="flex items-center">
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            (specialModeType === 'jodi' || specialModeType === 'doublePana')
                                                                ? bids.length === 0 && !Object.values(specialInputs).some((v) => Number(v) > 0)
                                                                : !bids.length
                                                        }
                                                        onClick={(specialModeType === 'jodi' || specialModeType === 'doublePana') ? handleSubmitFromSpecial : () => { setReviewRows(bids); setIsReviewOpen(true); }}
                                                        className={`py-3 px-6 bg-amber-500 text-slate-950 font-bold rounded-xl shadow-md hover:bg-amber-400 transition-all active:scale-[0.98] ${
                                                            (specialModeType === 'jodi' || specialModeType === 'doublePana')
                                                                ? (bids.length === 0 && !Object.values(specialInputs).some((v) => Number(v) > 0))
                                                                    ? 'opacity-50 cursor-not-allowed'
                                                                    : ''
                                                                : !bids.length
                                                                    ? 'opacity-50 cursor-not-allowed'
                                                                    : ''
                                                        }`}
                                                    >
                                                        Submit Bet
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Mobile: keep list below on small screens */}
                                        {desktopSplit && <div className="md:hidden mt-4">{bidsList}</div>}
                                        {!desktopSplit && bidsList}

                                        {/* Mobile: sticky submit for Single/Double Pana special mode */}
                                        {showInlineSubmit && (specialModeType === 'singlePana' || specialModeType === 'doublePana') && (
                                            <>
                                                <div className="md:hidden fixed left-0 right-0 bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] z-40 px-3 mb-3">
                                                    <button
                                                        type="button"
                                                        disabled={!bids.length}
                                                        onClick={handleSubmitFromSpecial}
                                                        className={submitBtnClass(!!bids.length)}
                                                    >
                                                        Submit Bet
                                                    </button>
                                                </div>
                                                <div className="md:hidden h-16" aria-hidden="true" />
                                            </>
                                        )}
                                    </div>

                                    {/* Desktop: list on right side */}
                                    {desktopSplit && <div className="hidden md:block">{bidsList}</div>}
                                </div>
                            </>
                        ) : (
                            <div className="bg-[#121722] border-2 border-white/15 rounded-2xl p-4 text-center text-slate-400">
                                <div className="text-white font-semibold mb-1">Special Mode</div>
                                <div className="text-sm text-slate-400">This bet type uses Easy Mode only.</div>
                            </div>
                        )}

                        {showInlineSubmit && (
                            <>
                                {/* Desktop/Tablet inline submit */}
                                <div className="hidden md:block mt-4">
                                    {(() => {
                                        const enabled =
                                            (specialModeType === 'jodi' || specialModeType === 'doublePana' || specialModeType === 'singlePana')
                                                ? bids.length > 0 || Object.values(specialInputs).some((v) => Number(v) > 0)
                                                : bids.length > 0;
                                        return (
                                    <button
                                        type="button"
                                        disabled={
                                            (specialModeType === 'jodi' || specialModeType === 'doublePana')
                                                ? bids.length === 0 && !Object.values(specialInputs).some((v) => Number(v) > 0)
                                                : !bids.length
                                        }
                                        onClick={(specialModeType === 'jodi' || specialModeType === 'doublePana' || specialModeType === 'singlePana') ? handleSubmitFromSpecial : () => { setReviewRows(bids); setIsReviewOpen(true); }}
                                        className={submitBtnClass(enabled)}
                                    >
                                        Submit Bet
                                    </button>
                                        );
                                    })()}
                                </div>
                            </>
                        )}
                    </>
                ) : (
                    <>
                        <div className={desktopSplit ? 'md:grid md:grid-cols-2 md:gap-6 md:items-start' : ''}>
                            <div>
                                {showModeTabs && desktopSplit && <div className="mb-4">{modeHeader}</div>}

                <div className="flex flex-col gap-3 mb-4">
                    {(specialModeType === 'singlePana' || specialModeType === 'doublePana' || specialModeType === 'jodi') ? (
                        <>
                            <div className="flex flex-row items-center gap-2">
                                <label className="text-slate-200 text-sm font-medium shrink-0 w-28">Quick Points</label>
                                <div className="flex-1 min-w-0 grid grid-cols-5 gap-2">
                                    {quickPointValues.map((pts) => (
                                        <button
                                            key={pts}
                                            type="button"
                                            onClick={() => handleQuickPointClick(pts)}
                                            className="py-2 min-h-[36px] rounded-lg border-2 border-white/15 bg-[#121722] text-sm font-medium text-amber-400 hover:border-amber-400 active:scale-95"
                                        >
                                            {pts}
                                        </button>
                                    ))}
                                </div>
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
                                        onClick={handleFormClear}
                                        className="px-4 min-h-[40px] rounded-xl border-2 border-white/15 bg-[#121722] text-amber-400 text-sm font-medium hover:border-amber-400 active:scale-95"
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>
                            <div className="flex flex-row items-center gap-2">
                                <label className="text-slate-200 text-sm font-medium shrink-0 w-28">{label}:</label>
                                <input
                                                    type={maxLength === 1 || maxLength === 2 ? 'text' : 'number'}
                                    inputMode="numeric"
                                    value={inputNumber}
                                    onChange={handleNumberInputChange}
                                    placeholder={maxLength === 1 ? 'e.g. 2' : labelKey}
                                    maxLength={maxLength}
                                    className={`flex-1 min-w-0 bg-[#121722] border-2 border-white/15 text-white placeholder-slate-500 rounded-xl py-2.5 min-h-[40px] px-4 text-left text-sm focus:ring-2 focus:outline-none ${
                                        isNumberInvalid ? 'border-rose-500 focus:border-rose-500 focus:ring-red-500/20' : 'focus:ring-amber-400 focus:border-amber-400'
                                    }`}
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="flex flex-row items-center gap-2">
                                <label className="text-slate-200 text-sm font-medium shrink-0 w-28">{label}:</label>
                                <input
                                                    type={maxLength === 1 || maxLength === 2 ? 'text' : 'number'}
                                    inputMode="numeric"
                                    value={inputNumber}
                                    onChange={handleNumberInputChange}
                                    placeholder={maxLength === 1 ? 'e.g. 2' : labelKey}
                                    maxLength={maxLength}
                                    className={`flex-1 min-w-0 bg-[#121722] border-2 border-white/15 text-white placeholder-slate-500 rounded-xl py-2.5 min-h-[40px] px-4 text-left text-sm focus:ring-2 focus:outline-none ${
                                        isNumberInvalid ? 'border-rose-500 focus:border-rose-500 focus:ring-red-500/20' : 'focus:ring-amber-400 focus:border-amber-400'
                                    }`}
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
                                        onClick={handleFormClear}
                                        className="px-4 min-h-[40px] rounded-xl border-2 border-white/15 bg-[#121722] text-amber-400 text-sm font-medium hover:border-amber-400 active:scale-95"
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                    {!(specialModeType === 'singlePana' || specialModeType === 'doublePana' || specialModeType === 'jodi') && (
                        <div className="flex flex-row items-center gap-2">
                            <label className="text-slate-200 text-sm font-medium shrink-0 w-28">Quick Points</label>
                            <div className="flex-1 min-w-0 grid grid-cols-5 gap-2">
                                {quickPointValues.map((pts) => (
                                    <button
                                        key={pts}
                                        type="button"
                                        onClick={() => handleQuickPointClick(pts)}
                                        className="py-2 min-h-[36px] rounded-lg border-2 border-white/15 bg-[#121722] text-sm font-medium text-amber-400 hover:border-amber-400 active:scale-95"
                                    >
                                        {pts}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                                <div className="grid grid-cols-1 gap-3 mb-5 sm:mb-6 md:grid-cols-1">
                                    <button
                                        type="button"
                                        disabled={!bids.length}
                                        onClick={() => { setReviewRows(bids); setIsReviewOpen(true); }}
                                        className={submitBtnClass(!!bids.length)}
                                    >
                                        Submit Bet
                                    </button>
                                </div>

                                {/* Mobile: keep list below on small screens */}
                                {desktopSplit && <div className="md:hidden">{bidsList}</div>}
                                {!desktopSplit && bidsList}
                            </div>

                            {/* Desktop: list on right side */}
                            {desktopSplit && <div className="hidden md:block">{bidsList}</div>}
                        </div>
                    </>
                )}
            </div>

            <BidReviewModal
                open={isReviewOpen}
                onClose={handleCancelBet}
                onSubmit={handleSubmitBet}
                marketTitle={marketTitle}
                dateText={dateText}
                labelKey={labelKey}
                rows={bids}
                walletBefore={walletBefore}
                totalBids={bids.length}
                totalAmount={totalPoints}
            />
        </BidLayout>
    );
};

export default EasyModeBid;
