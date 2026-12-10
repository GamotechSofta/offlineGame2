import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../../config/api';

const WithdrawFund = () => {
    const navigate = useNavigate();
    const [config, setConfig] = useState(null);
    const [bankAccounts, setBankAccounts] = useState([]);
    const [walletBalance, setWalletBalance] = useState(0);
    const [amount, setAmount] = useState('');
    const [selectedBankId, setSelectedBankId] = useState('');
    const [userNote, setUserNote] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [showNoBankModal, setShowNoBankModal] = useState(false);
    const [submittedAmount, setSubmittedAmount] = useState(0);
    const [bankFetchCompleted, setBankFetchCompleted] = useState(false);

    const user = (() => {
        try {
            return JSON.parse(localStorage.getItem('user') || '{}') || {};
        } catch {
            return {};
        }
    })();
    const userId = user?.id || user?._id || '';

    const fetchConfig = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/payments/config`);
            const data = await res.json();
            if (data.success) {
                setConfig(data.data);
            }
        } catch (err) {
            console.error('Failed to fetch config:', err);
        }
    }, []);

    const fetchBankAccounts = useCallback(async () => {
        if (!userId) {
            setBankFetchCompleted(true);
            return;
        }
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/bank-details`);
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                const accounts = data.data || [];
                setBankAccounts(accounts);
                // Auto-select default account
                const defaultAcc = accounts.find(acc => acc.isDefault);
                if (defaultAcc) {
                    setSelectedBankId(defaultAcc._id);
                }
                setBankFetchCompleted(true);
            }
        } catch (err) {
            console.error('Failed to fetch bank accounts:', err);
            setBankFetchCompleted(true);
        }
    }, [userId]);

    useEffect(() => {
        if (!bankFetchCompleted) return;
        if (bankAccounts.length === 0) {
            setShowNoBankModal(true);
        }
    }, [bankAccounts.length, bankFetchCompleted]);

    const fetchWalletBalance = useCallback(async () => {
        if (!userId) return;
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/wallet/balance`);
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setWalletBalance(data.data?.balance || 0);
            }
        } catch (err) {
            console.error('Failed to fetch balance:', err);
        }
    }, [userId]);

    useEffect(() => {
        fetchConfig();
        fetchBankAccounts();
        fetchWalletBalance();
    }, [fetchConfig, fetchBankAccounts, fetchWalletBalance]);

    const minWithdraw = config?.minWithdrawal || 500;
    const configMaxWithdraw = config?.maxWithdrawal || 25000;
    const withdrawableMax = Math.min(configMaxWithdraw, walletBalance);
    const canWithdraw = withdrawableMax >= minWithdraw && bankAccounts.length > 0;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        if (!userId) {
            setError('Please login to withdraw funds');
            return;
        }

        const numAmount = parseFloat(amount);

        if (walletBalance < minWithdraw) {
            setError(
                walletBalance <= 0
                    ? 'Insufficient wallet balance. Add funds before withdrawing.'
                    : `Minimum withdrawal is ₹${minWithdraw}. Your available balance is ₹${Math.floor(walletBalance).toLocaleString('en-IN')}.`,
            );
            return;
        }

        if (!numAmount || numAmount < minWithdraw || numAmount > configMaxWithdraw) {
            setError(`Amount must be between ₹${minWithdraw} and ₹${configMaxWithdraw}`);
            return;
        }

        if (numAmount > walletBalance) {
            setError('Insufficient wallet balance');
            return;
        }

        if (!selectedBankId) {
            setError('Please select a bank account');
            return;
        }

        setLoading(true);

        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/payments/withdraw`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({
                    amount: numAmount,
                    bankDetailId: selectedBankId,
                    userNote,
                }),
            });
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setSubmittedAmount(numAmount);
                setShowSuccessModal(true);
                setAmount('');
                setUserNote('');
                fetchWalletBalance();
            } else {
                setError(data.message || 'Failed to submit request');
            }
        } catch {
            setError('Network error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Wallet Balance Card */}
            <div className="rounded-2xl bg-transparent p-0">
                <div className="bg-[#0b0e14] rounded-2xl shadow-lg border border-white/10 overflow-hidden">
                    <div className="px-4 pt-3 pb-2 flex items-center justify-center gap-2 text-sm text-slate-300">
                        <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 2a10 10 0 100 20 10 10 0 000-20z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2 12h20" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 2c3.5 3.5 3.5 16.5 0 20" />
                        </svg>
                        <span className="font-semibold tracking-wide text-white">ShriBalaji</span>
                    </div>

                    <div className="bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-3 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-950/20 border border-slate-950/30 flex items-center justify-center shrink-0">
                            <div className="w-8 h-8 rounded-full bg-[#0b0e14] flex items-center justify-center text-sm font-extrabold text-amber-400">
                                ₹
                            </div>
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-950/80 leading-none">Available Balance</div>
                            <div className="text-slate-950 font-extrabold text-lg sm:text-xl leading-tight truncate tabular-nums">
                                ₹ {Math.floor(Number(walletBalance || 0)).toLocaleString('en-IN')}
                            </div>
                        </div>
                    </div>

                    <div className="px-4 py-3 flex items-center justify-between bg-[#121722]">
                        <div className="text-sm text-white truncate">
                            {user?.username || user?.name || 'User'}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" />
                            <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
                        </div>
                    </div>
                </div>

                <div className="mt-3 text-slate-400 text-sm">
                    Min: ₹{minWithdraw} | Max: ₹{configMaxWithdraw}
                    {walletBalance < minWithdraw && (
                        <span className="block mt-1 text-amber-400">
                            {walletBalance <= 0
                                ? 'Add funds to your wallet to withdraw.'
                                : `You need at least ₹${minWithdraw} to withdraw (balance: ₹${Math.floor(walletBalance).toLocaleString('en-IN')}).`}
                        </span>
                    )}
                </div>
            </div>

            {/* Messages */}
            {error && (
                <div className="p-4 bg-rose-500/15 border border-rose-500/30 rounded-xl text-rose-300 text-sm">
                    {error}
                </div>
            )}
            {success && (
                <div className="p-4 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-300 text-sm">
                    {success}
                </div>
            )}

            {/* No Bank Account Warning */}
            {bankAccounts.length === 0 && (
                <div className="p-3 bg-amber-500/10 border border-amber-400/30 rounded-xl text-amber-300 text-xs sm:text-sm">
                    <p className="font-medium">No bank account added!</p>
                    <p className="text-amber-200/80 mt-1 leading-snug">Please add a bank account first from the &quot;Bank Detail&quot; section to withdraw funds.</p>
                </div>
            )}

            {/* Withdraw Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
                {/* Amount Input */}
                <div>
                    <label className="block text-slate-300 text-sm font-medium mb-2">Amount (₹)</label>
                    <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder={canWithdraw ? 'Enter amount' : 'Insufficient balance'}
                        disabled={!canWithdraw}
                        className="w-full bg-[#0b0e14] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400 disabled:opacity-50 disabled:cursor-not-allowed"
                        {...(canWithdraw
                            ? { min: minWithdraw, max: withdrawableMax }
                            : {})}
                    />
                    <button
                        type="button"
                        onClick={() => setAmount(withdrawableMax.toString())}
                        disabled={!canWithdraw}
                        className="!min-h-0 mt-2 text-amber-400 text-sm hover:text-amber-300 disabled:text-slate-600 disabled:cursor-not-allowed"
                    >
                        Withdraw Max (₹{withdrawableMax.toLocaleString('en-IN')})
                    </button>
                </div>

                {/* Bank Account Selection */}
                <div>
                    <label className="block text-slate-300 text-sm font-medium mb-2">Select Bank Account</label>
                    <div className="space-y-2">
                        {bankAccounts.map((acc) => (
                            <label
                                key={acc._id}
                                className={`flex items-center p-4 bg-[#0b0e14] border rounded-xl cursor-pointer transition-colors ${
                                    selectedBankId === acc._id
                                        ? 'border-amber-400/70 bg-[#141a28]'
                                        : 'border-white/10 hover:border-white/25'
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="bankAccount"
                                    value={acc._id}
                                    checked={selectedBankId === acc._id}
                                    onChange={(e) => setSelectedBankId(e.target.value)}
                                    className="sr-only"
                                />
                                <div className="flex-1">
                                    <p className="text-white font-medium">{acc.accountHolderName}</p>
                                    {acc.accountNumber && (
                                        <p className="text-slate-400 text-sm">
                                            {acc.bankName} - ****{acc.accountNumber.slice(-4)}
                                        </p>
                                    )}
                                    {acc.upiId && (
                                        <p className="text-slate-400 text-sm">UPI: {acc.upiId}</p>
                                    )}
                                </div>
                                {acc.isDefault && (
                                    <span className="px-2 py-1 bg-amber-500/15 text-amber-300 text-xs rounded-full border border-amber-400/30">
                                        Default
                                    </span>
                                )}
                                <div className={`w-5 h-5 rounded-full border-2 ml-3 flex items-center justify-center ${
                                    selectedBankId === acc._id ? 'border-amber-400' : 'border-slate-500'
                                }`}>
                                    {selectedBankId === acc._id && (
                                        <div className="w-3 h-3 bg-amber-400 rounded-full"></div>
                                    )}
                                </div>
                            </label>
                        ))}
                    </div>
                </div>

                {/* Note */}
                <div>
                    <label className="block text-slate-300 text-sm font-medium mb-2">
                        Note <span className="text-slate-500">(Optional)</span>
                    </label>
                    <textarea
                        value={userNote}
                        onChange={(e) => setUserNote(e.target.value)}
                        placeholder="Any special instructions..."
                        className="w-full bg-[#0b0e14] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400 resize-none"
                        rows={2}
                    />
                </div>

                {/* Submit Button */}
                <button
                    type="submit"
                    disabled={loading || !canWithdraw}
                    className="w-full py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl transition-all disabled:opacity-50 shadow-md"
                >
                    {loading ? 'Submitting...' : 'Submit Withdrawal Request'}
                </button>
            </form>

            {/* Info */}
            <div className="bg-[#0b0e14] rounded-xl p-4 border border-white/10">
                <h4 className="text-amber-400 font-semibold mb-2">Withdrawal Info:</h4>
                <ul className="text-slate-300 text-sm space-y-1">
                    <li>• Withdrawals are processed within 24 hours</li>
                    <li>• Ensure your bank details are correct</li>
                    <li>• Minimum withdrawal: ₹{minWithdraw}</li>
                    <li>• Maximum withdrawal: ₹{configMaxWithdraw}</li>
                </ul>
            </div>

            {/* Success Modal */}
            {showSuccessModal && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-[#121722] rounded-2xl max-w-sm w-full p-6 border border-white/15 shadow-2xl text-center">
                        {/* Success Icon */}
                        <div className="w-20 h-20 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-10 h-10 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                        </div>

                        <h3 className="text-xl font-bold text-white mb-2">Withdrawal Request Submitted!</h3>
                        
                        <div className="bg-[#0b0e14] rounded-xl p-4 mb-4 border border-white/10">
                            <p className="text-slate-400 text-sm">Amount</p>
                            <p className="text-2xl font-bold text-amber-400 tabular-nums">₹{submittedAmount.toLocaleString()}</p>
                        </div>

                        <p className="text-slate-300 text-sm mb-6">
                            Your withdrawal request has been submitted successfully. 
                            Amount will be transferred to your bank account after admin approval within 24 hours.
                        </p>

                        <div className="space-y-3">
                            <button
                                onClick={() => setShowSuccessModal(false)}
                                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-xl transition-colors shadow-md"
                            >
                                Done
                            </button>
                            <button
                                onClick={() => {
                                    setShowSuccessModal(false);
                                    window.location.href = '/funds?tab=withdraw-fund-history';
                                }}
                                className="w-full py-3 bg-[#0b0e14] border border-white/15 hover:border-amber-400/50 text-amber-400 font-medium rounded-xl transition-colors"
                            >
                                View History
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* No Bank Account Modal */}
            {showNoBankModal && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-[#121722] rounded-2xl max-w-sm w-full p-6 border border-white/15 shadow-2xl text-center">
                        <div className="w-16 h-16 bg-amber-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-8 h-8 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.105 0-2 .672-2 1.5S10.895 11 12 11s2 .672 2 1.5S13.105 14 12 14m0-8v1m0 10v1m8-6a8 8 0 11-16 0 8 8 0 0116 0z" />
                            </svg>
                        </div>
                        <h3 className="text-lg font-bold text-white mb-2">No Bank Account Added</h3>
                        <p className="text-slate-300 text-sm mb-6">
                            Please add a bank account first from Bank Detail to continue withdrawal.
                        </p>
                        <div className="space-y-3">
                            <button
                                onClick={() => {
                                    setShowNoBankModal(false);
                                    navigate('/funds?tab=bank-detail');
                                }}
                                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-xl transition-colors shadow-md"
                            >
                                Add Bank Account
                            </button>
                            <button
                                onClick={() => setShowNoBankModal(false)}
                                className="w-full py-3 bg-[#0b0e14] border border-white/15 hover:border-amber-400/50 text-slate-300 font-medium rounded-xl transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default WithdrawFund;
