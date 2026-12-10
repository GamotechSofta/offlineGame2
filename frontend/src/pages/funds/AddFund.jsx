import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../../config/api';

/**
 * NPCI-style UPI deep link for QR + "Pay with UPI".
 * URLSearchParams encodes `pa` (e.g. x@ybl) and text safely for all UPI apps.
 */
function buildUpiPayDeepLink({ upiId, payeeName, amountRupees, note }) {
    if (!upiId || typeof upiId !== 'string') return '';
    const p = new URLSearchParams();
    p.set('pa', upiId.trim());
    const pn = String(payeeName || 'Merchant').trim() || 'Merchant';
    p.set('pn', pn.slice(0, 99));
    p.set('cu', 'INR');
    if (amountRupees != null) {
        const n = Number(amountRupees);
        if (Number.isFinite(n) && n > 0) {
            p.set('am', n.toFixed(2));
        }
    }
    if (note) {
        const tn = String(note).replace(/\s+/g, ' ').trim();
        if (tn) p.set('tn', tn.slice(0, 99));
    }
    return `upi://pay?${p.toString()}`;
}

const AddFund = () => {
    const navigate = useNavigate();
    const [config, setConfig] = useState(null);
    const [amount, setAmount] = useState('');
    const [upiTransactionId, setUpiTransactionId] = useState('');
    const [screenshot, setScreenshot] = useState(null);
    const [screenshotPreview, setScreenshotPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [submittedAmount, setSubmittedAmount] = useState(0);
    const [step, setStep] = useState(1); // 1 = Amount, 2 = Payment Details
    const [addCashLoading, setAddCashLoading] = useState(false);

    useEffect(() => {
        fetchConfig();
    }, []);

    const fetchConfig = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/payments/config`);
            const data = await res.json();
            if (data.success) {
                setConfig(data.data);
            }
        } catch (err) {
            console.error('Failed to fetch config:', err);
        }
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                setError('File size must be less than 5MB');
                return;
            }
            setScreenshot(file);
            setScreenshotPreview(URL.createObjectURL(file));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        const user = JSON.parse(localStorage.getItem('user') || '{}');
        if (!(user.id || user._id)) {
            setError('Please login to add funds');
            return;
        }

        const numAmount = parseFloat(amount);
        if (!numAmount || numAmount < (config?.minDeposit || 100) || numAmount > (config?.maxDeposit || 50000)) {
            setError(`Amount must be between ₹${config?.minDeposit || 100} and ₹${config?.maxDeposit || 50000}`);
            return;
        }

        const utr = String(upiTransactionId || '').trim();
        if (!utr) {
            setError('Please enter UTR / Transaction ID');
            return;
        }
        if (!/^\d{12}$/.test(utr)) {
            setError('UTR / Transaction ID must be 12 digits');
            return;
        }

        if (!screenshot) {
            setError('Please upload payment screenshot');
            return;
        }

        setLoading(true);

        try {
            const formData = new FormData();
            formData.append('amount', numAmount);
            formData.append('upiTransactionId', utr);
            formData.append('screenshot', screenshot);

            const res = await fetchWithAuth(`${API_BASE_URL}/payments/deposit`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: formData,
            });
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setSubmittedAmount(numAmount);
                setShowSuccessModal(true);
                setAmount('');
                setUpiTransactionId('');
                setScreenshot(null);
                setScreenshotPreview(null);
                setStep(1);
            } else {
                // Show detailed error message from server
                const errorMsg = data.message || 'Failed to submit request';
                console.error('Deposit request failed:', data);
                setError(errorMsg);
            }
        } catch (err) {
            console.error('Network error:', err);
            setError('Network error. Please check if the server is running and try again.');
        } finally {
            setLoading(false);
        }
    };

    const quickAmountsStep1 = [200, 500, 1000, 2000];
    const minDeposit = config?.minDeposit || 100;
    const maxDeposit = config?.maxDeposit || 50000;
    const qrAmount = (() => {
        const n = Number(amount);
        return Number.isFinite(n) && n > 0 ? n : null;
    })();

    const depositNote = useMemo(() => {
        if (qrAmount == null) return '';
        return `Wallet add ₹${qrAmount.toLocaleString('en-IN')}`;
    }, [qrAmount]);

    /** Same link for QR image + Pay With UPI (payee, amount, note). */
    const upiDeepLink = useMemo(() => {
        if (!config?.upiId) return '';
        return buildUpiPayDeepLink({
            upiId: config.upiId,
            payeeName: config.upiName || 'ShriBalaji',
            amountRupees: qrAmount,
            note: depositNote,
        });
    }, [config?.upiId, config?.upiName, qrAmount, depositNote]);

    /** Pay With UPI: require valid selected amount so apps get pre-filled payment. */
    const payWithUpiHref = useMemo(() => {
        if (!config?.upiId) return '';
        const n = Number(amount);
        if (!Number.isFinite(n) || n < minDeposit || n > maxDeposit) return '';
        return buildUpiPayDeepLink({
            upiId: config.upiId,
            payeeName: config.upiName || 'ShriBalaji',
            amountRupees: n,
            note: `Wallet add ₹${n.toLocaleString('en-IN')}`,
        });
    }, [config?.upiId, config?.upiName, amount, minDeposit, maxDeposit]);

    const validateAmount = () => {
        const numAmount = Number(amount);
        if (!numAmount || numAmount < minDeposit || numAmount > maxDeposit) {
            setError(`Amount must be between ₹${minDeposit} and ₹${maxDeposit}`);
            return false;
        }
        return true;
    };

    const handleAddCash = () => {
        setError('');
        if (!validateAmount()) return;
        setAddCashLoading(true);
        window.setTimeout(() => {
            setAddCashLoading(false);
            setStep(2);
        }, 3000);
    };

    return (
        <div className={`space-y-4 sm:space-y-6 ${step === 2 ? 'pb-28' : ''}`}>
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

            {step === 1 ? (
                <div className="space-y-4 sm:space-y-5">
                    <div className="rounded-2xl bg-transparent p-0">
                        {/* Top card */}
                        <div className="bg-[#0b0e14] rounded-2xl shadow-lg border border-white/10 overflow-hidden">
                            <div className="px-4 pt-3 pb-2 flex items-center justify-center gap-2 text-sm text-slate-300">
                                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2a10 10 0 100 20 10 10 0 000-20z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M2 12h20" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2c3.5 3.5 3.5 16.5 0 20" />
                                </svg>
                                <span className="font-semibold tracking-wide text-white">ShriBalaji</span>
                            </div>
                            <div className="bg-gradient-to-r from-amber-500 via-amber-500 to-amber-600 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-3">
                                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-950/20 border border-slate-950/30 flex items-center justify-center shrink-0">
                                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0b0e14] flex items-center justify-center text-[13px] sm:text-sm font-extrabold text-amber-400">
                                        ₹
                                    </div>
                                </div>
                                <div className="text-slate-950 font-extrabold text-lg tabular-nums">
                                    ₹{' '}
                                    {(() => {
                                        try {
                                            const u = JSON.parse(localStorage.getItem('user') || 'null');
                                            const b = Number(u?.balance ?? u?.walletBalance ?? u?.wallet ?? 0) || 0;
                                            return Math.floor(b).toLocaleString('en-IN');
                                        } catch {
                                            return '0';
                                        }
                                    })()}
                                </div>
                            </div>

                            <div className="px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between bg-[#121722]">
                                <div className="text-[13px] sm:text-sm text-white font-medium">
                                    {(() => {
                                        try {
                                            const u = JSON.parse(localStorage.getItem('user') || 'null');
                                            return u?.username || u?.name || 'User';
                                        } catch {
                                            return 'User';
                                        }
                                    })()}
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" />
                                    <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
                                </div>
                            </div>
                        </div>

                        {/* Support button */}
                        <div className="mt-3 sm:mt-4 flex justify-center">
                            <button
                                type="button"
                                onClick={() => navigate('/support')}
                                className="!min-h-0 inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2 sm:py-2.5 rounded-full bg-[#0b0e14] border border-white/15 text-[13px] sm:text-sm font-semibold text-slate-200 shadow-sm hover:border-amber-400/50 hover:text-amber-300 transition-colors"
                            >
                                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M18 10c0 3.866-3.134 7-7 7a7.003 7.003 0 01-4-1.25L3 17l1.25-4A7.003 7.003 0 017 6c0-1.105.895-2 2-2h2a7 7 0 017 7z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 10h.01M12 10h.01M15 10h.01" />
                                </svg>
                                Support
                            </button>
                        </div>

                        {/* Amount input */}
                        <div className="mt-3 sm:mt-4 flex items-center justify-center gap-2">
                            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#0b0e14] border border-white/15 flex items-center justify-center shadow-sm shrink-0">
                                <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 18h18M4 10l8-4 8 4" />
                                </svg>
                            </div>
                            <input
                                type="number"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="Enter Amount"
                                className="flex-1 min-w-0 max-w-[520px] bg-[#0b0e14] border border-white/15 rounded-full px-4 py-2.5 sm:py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                                min={minDeposit}
                                max={maxDeposit}
                            />
                        </div>

                        {/* Quick buttons */}
                        <div className="mt-2.5 sm:mt-3 grid grid-cols-2 gap-2 max-w-[520px] mx-auto">
                            {quickAmountsStep1.map((amt) => (
                                <button
                                    key={amt}
                                    type="button"
                                    onClick={() => setAmount(String(amt))}
                                    className={`!min-h-0 h-9 rounded-lg border text-[13px] sm:text-sm font-semibold shadow-sm transition-colors ${
                                        amount === String(amt)
                                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                                            : 'bg-[#0b0e14] text-slate-200 border-white/15 hover:border-amber-400/50'
                                    }`}
                                >
                                    ₹{amt}
                                </button>
                            ))}
                        </div>

                        {/* Add Cash */}
                        <div className="mt-2.5 sm:mt-3 max-w-[520px] mx-auto">
                            <button
                                type="button"
                                onClick={handleAddCash}
                                disabled={addCashLoading}
                                className={`w-full h-10 rounded-xl bg-amber-500 text-slate-950 font-extrabold shadow-md hover:bg-amber-400 transition-all ${
                                    addCashLoading ? 'opacity-70 cursor-not-allowed' : ''
                                }`}
                            >
                                {addCashLoading ? 'Loading...' : 'Add Cash'}
                            </button>
                        </div>

                        {/* Note */}
                        <div className="mt-2.5 sm:mt-3 max-w-[520px] mx-auto bg-[#0b0e14] rounded-lg border border-white/10 px-3 py-2 text-[11px] text-slate-300">
                            Deposit time use only phone pay App Always 🙏🙏
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Amount summary + edit */}
                    <div className="flex items-center justify-between gap-3 bg-[#0b0e14] rounded-2xl p-4 border border-white/10">
                        <div className="min-w-0">
                            <div className="text-slate-400 text-sm">Selected Amount</div>
                            <div className="text-amber-400 font-extrabold text-lg truncate tabular-nums">₹{Number(amount || 0).toLocaleString('en-IN')}</div>
                            <div className="text-slate-400 text-xs mt-0.5">
                                Min: ₹{minDeposit.toLocaleString('en-IN')} | Max: ₹{maxDeposit.toLocaleString('en-IN')}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="!min-h-0 shrink-0 px-4 py-2 rounded-lg bg-[#121722] hover:border-amber-400/50 text-white text-sm font-semibold border border-white/15"
                        >
                            Back
                        </button>
                    </div>

                    {/* Payment Details */}
                    <div className="bg-[#0b0e14] rounded-2xl p-5 border border-white/10 shadow-sm">
                        <h3 className="text-lg font-bold text-white mb-4">Payment Details</h3>

                        {/* QR Code Section */}
                        <div className="flex flex-col items-center mb-5">
                            <div className="bg-white p-3 rounded-xl mb-3 shadow-md">
                                {config?.upiId ? (
                                    <img
                                        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                                            upiDeepLink || buildUpiPayDeepLink({ upiId: config.upiId, payeeName: config.upiName || 'ShriBalaji' }),
                                        )}`}
                                        alt="UPI QR Code"
                                        className="w-[180px] h-[180px]"
                                    />
                                ) : (
                                    <div className="w-[180px] h-[180px] flex items-center justify-center bg-slate-200 rounded">
                                        <span className="text-slate-600 text-sm">Loading QR...</span>
                                    </div>
                                )}
                            </div>
                            <p className="text-slate-400 text-sm text-center">
                                Scan QR code with any UPI app to pay
                            </p>
                        </div>

                        {/* OR Divider */}
                        <div className="flex items-center gap-3 mb-4">
                            <div className="flex-1 h-px bg-white/10"></div>
                            <span className="text-slate-400 text-sm">OR</span>
                            <div className="flex-1 h-px bg-white/10"></div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between bg-[#121722] rounded-xl p-4 border border-white/10">
                                <div>
                                    <p className="text-slate-400 text-sm">UPI ID</p>
                                    <p className="text-white font-mono text-base sm:text-lg">{config?.upiId || 'Loading...'}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard.writeText(config?.upiId || '');
                                        setSuccess('UPI ID copied!');
                                        setTimeout(() => setSuccess(''), 2000);
                                    }}
                                    className="!min-h-0 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-sm font-extrabold shadow-md"
                                >
                                    Copy
                                </button>
                            </div>
                            {payWithUpiHref ? (
                                <a
                                    href={payWithUpiHref}
                                    className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm sm:text-base shadow-md transition-all text-center no-underline inline-flex items-center justify-center"
                                >
                                    Pay With UPI
                                </a>
                            ) : (
                                <button
                                    type="button"
                                    disabled
                                    className="w-full py-3.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-sm sm:text-base shadow-md opacity-50 cursor-not-allowed"
                                    title={
                                        !config?.upiId
                                            ? 'UPI is loading'
                                            : `Go Back and pick amount ₹${minDeposit.toLocaleString('en-IN')}–₹${maxDeposit.toLocaleString('en-IN')}`
                                    }
                                >
                                    Pay With UPI
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Add Fund Form (Step 2) */}
                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* UTR / Transaction ID */}
                        <div>
                            <label className="block text-slate-300 text-sm font-medium mb-2">
                                UTR / Transaction ID <span className="text-rose-400">*</span>
                            </label>
                            <input
                                type="text"
                                value={upiTransactionId}
                                onChange={(e) => {
                                    const digitsOnly = String(e.target.value || '').replace(/\D/g, '').slice(0, 12);
                                    setUpiTransactionId(digitsOnly);
                                }}
                                placeholder="Enter 12-digit UTR number"
                                inputMode="numeric"
                                maxLength={12}
                                className="w-full bg-[#0b0e14] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                                required
                            />
                        </div>

                        {/* Screenshot Upload */}
                        <div>
                            <label className="block text-slate-300 text-sm font-medium mb-2">
                                Payment Screenshot <span className="text-rose-400">*</span>
                            </label>
                            <div className="relative">
                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleFileChange}
                                    className="hidden"
                                    id="screenshot-upload"
                                />
                                <label
                                    htmlFor="screenshot-upload"
                                    className="block w-full h-40 bg-[#0b0e14] border-2 border-dashed border-white/15 rounded-xl cursor-pointer hover:border-amber-400/50 transition-colors overflow-hidden"
                                >
                                    {screenshotPreview ? (
                                        <div className="h-full w-full bg-[#0b0e14] flex items-center justify-center">
                                            <img
                                                src={screenshotPreview}
                                                alt="Screenshot preview"
                                                className="block h-full w-full object-contain"
                                            />
                                        </div>
                                    ) : (
                                        <div className="h-full w-full flex flex-col items-center justify-center">
                                            <svg className="w-10 h-10 text-slate-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                            </svg>
                                            <p className="text-slate-300 text-sm">Click to upload screenshot</p>
                                            <p className="text-slate-500 text-xs mt-1">JPEG, PNG, WebP (Max 5MB)</p>
                                        </div>
                                    )}
                                </label>
                                {screenshotPreview ? (
                                    <div className="mt-2 flex justify-end">
                                        <label
                                            htmlFor="screenshot-upload"
                                            className="inline-flex items-center px-3 py-1.5 rounded-lg border border-white/15 bg-[#0b0e14] text-xs font-semibold text-amber-400 cursor-pointer hover:border-amber-400/50"
                                        >
                                            Change Screenshot
                                        </label>
                                    </div>
                                ) : null}
                            </div>
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl transition-all disabled:opacity-50 shadow-md"
                        >
                            {loading ? 'Submitting...' : 'Submit Deposit Request'}
                        </button>
                    </form>

                    {/* Instructions */}
                    <div className="bg-[#0b0e14] rounded-xl p-4 border border-white/10">
                        <h4 className="text-amber-400 font-semibold mb-2">How to Add Funds:</h4>
                        <ol className="text-slate-300 text-sm space-y-2 list-decimal list-inside">
                            <li>Scan the QR code, tap <strong>Pay With UPI</strong>, or copy the UPI ID</li>
                            <li>Open any UPI app (GPay, PhonePe, Paytm, etc.)</li>
                            <li>Send the exact amount you want to add</li>
                            <li>Take a screenshot of the successful payment</li>
                            <li>Enter amount and upload the screenshot above</li>
                        </ol>
                    </div>
                </div>
            )}

            {/* Success Modal */}
            {showSuccessModal && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-[#121722] rounded-2xl max-w-sm w-full p-6 border border-emerald-500/30 text-center shadow-2xl">
                        {/* Success Icon */}
                        <div className="w-20 h-20 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-10 h-10 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                        </div>

                        <h3 className="text-xl font-bold text-white mb-2">Request Submitted!</h3>
                        
                        <div className="bg-[#0b0e14] rounded-xl p-4 mb-4 border border-emerald-500/30">
                            <p className="text-slate-400 text-sm">Amount</p>
                            <p className="text-2xl font-bold text-emerald-400 tabular-nums">₹{submittedAmount.toLocaleString()}</p>
                        </div>

                        <p className="text-slate-300 text-sm mb-6">
                            Your deposit request has been submitted successfully. 
                            Please wait for admin approval. Usually takes 15-30 minutes.
                        </p>

                        <div className="space-y-3">
                            <button
                                onClick={() => setShowSuccessModal(false)}
                                className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl transition-colors"
                            >
                                Done
                            </button>
                            <button
                                onClick={() => {
                                    setShowSuccessModal(false);
                                    // Navigate to history - this will be handled by parent
                                    window.location.href = '/funds?tab=add-fund-history';
                                }}
                                className="w-full py-3 bg-[#0b0e14] hover:border-amber-400/50 text-amber-400 font-medium rounded-xl border border-white/15 transition-colors"
                            >
                                View History
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AddFund;
