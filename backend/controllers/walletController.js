import { Wallet, WalletTransaction } from '../models/wallet/wallet.js';
import User from '../models/user/user.js';
import Bet from '../models/bet/bet.js';
import Admin from '../models/admin/admin.js';
import mongoose from 'mongoose';
import { getBookieUserIds } from '../utils/bookieFilter.js';
import { isBookiePanelRole } from '../utils/adminRoles.js';
import { logActivity, getClientIp } from '../utils/activityLogger.js';
import { emitUserWalletUpdate } from '../socket/walletSocketBridge.js';
import { invalidateAdminReadCaches } from '../services/cacheInvalidationService.js';
import { mirrorOperatorWalletForPlayerAdjust } from '../utils/operatorWalletService.js';

const getActorLabel = (admin) => {
    if (admin?.role === 'bookie') return 'Bookie';
    if (admin?.role === 'super_bookie') return 'Super Bookie';
    return 'Admin';
};

export const getAllWallets = async (req, res) => {
    try {
        const query = {};
        const bookieUserIds = await getBookieUserIds(req.admin);
        if (bookieUserIds !== null) {
            query.userId = { $in: bookieUserIds };
        }
        const wallets = await Wallet.find(query)
            .populate('userId', 'username email phone')
            .sort({ balance: -1 })
            .limit(2000)
            .lean();

        res.status(200).json({ success: true, data: wallets });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

export const getTransactions = async (req, res) => {
    try {
        const { userId, includeBet } = req.query;
        const query = {};
        const bookieUserIds = await getBookieUserIds(req.admin);
        if (bookieUserIds !== null) {
            if (userId) {
                const allowedSet = new Set(bookieUserIds.map((id) => String(id)));
                if (!allowedSet.has(String(userId))) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied for this user',
                    });
                }
                query.userId = userId;
            } else {
                query.userId = { $in: bookieUserIds };
            }
        } else if (userId) {
            query.userId = userId;
        }
        const transactions = await WalletTransaction.find(query)
            .populate('userId', 'username email phone')
            .sort({ createdAt: -1 })
            .limit(1000)
            .lean();

        const includeBetData = ['1', 'true', 'yes', 'y'].includes(String(includeBet || '').toLowerCase());
        
        if (!includeBetData || !Array.isArray(transactions) || transactions.length === 0) {
            return res.status(200).json({ success: true, data: transactions });
        }

        const isObjectIdLike = (v) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v.trim());
        const refIds = Array.from(
            new Set(transactions.map((t) => String(t?.referenceId || '').trim()).filter(isObjectIdLike))
        );

        if (refIds.length === 0) {
            return res.status(200).json({ success: true, data: transactions });
        }

        const bets = await Bet.find({ _id: { $in: refIds } })
            .populate('marketId', 'marketName')
            .select('betType betNumber marketId')
            .lean();

        const betMap = new Map((bets || []).map((b) => [String(b._id), b]));
        const enriched = transactions.map((t) => {
            const ref = String(t?.referenceId || '').trim();
            const b = betMap.get(ref);
            if (!b) return t;
            return {
                ...t,
                bet: {
                    betType: b?.betType,
                    betNumber: b?.betNumber,
                    marketId: b?.marketId?._id || b?.marketId,
                    marketName: b?.marketId?.marketName || '',
                },
            };
        });

        res.status(200).json({ success: true, data: enriched });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * User-facing: get wallet transactions for the authenticated player.
 * Requires verifyUser (JWT). Query/body: { limit? }.
 * Returns latest transactions (most recent first).
 */
export const getMyTransactions = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: 'Authentication required' });
        }
        const limitRaw = req.query?.limit ?? req.body?.limit;
        let limit = Number(limitRaw);
        if (!Number.isFinite(limit) || limit <= 0) limit = 200;
        limit = Math.min(limit, 1000);

        const includeBetRaw = req.query?.includeBet ?? req.body?.includeBet;
        const includeBet = ['1', 'true', 'yes', 'y'].includes(String(includeBetRaw || '').toLowerCase());

        const transactions = await WalletTransaction.find({ userId })
            .select('type amount description referenceId createdAt')
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        if (!includeBet || !Array.isArray(transactions) || transactions.length === 0) {
            return res.status(200).json({ success: true, data: transactions });
        }

        const isObjectIdLike = (v) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v.trim());
        const refIds = Array.from(
            new Set(transactions.map((t) => String(t?.referenceId || '').trim()).filter(isObjectIdLike))
        );

        if (refIds.length === 0) {
            return res.status(200).json({ success: true, data: transactions });
        }

        const bets = await Bet.find({ _id: { $in: refIds }, userId })
            .populate('marketId', 'marketName')
            .select('betType betNumber marketId')
            .lean();

        const betMap = new Map((bets || []).map((b) => [String(b._id), b]));
        const enriched = transactions.map((t) => {
            const ref = String(t?.referenceId || '').trim();
            const b = betMap.get(ref);
            if (!b) return t;
            return {
                ...t,
                bet: {
                    betType: b?.betType,
                    betNumber: b?.betNumber,
                    marketId: b?.marketId?._id || b?.marketId,
                    marketName: b?.marketId?.marketName || '',
                },
            };
        });

        return res.status(200).json({ success: true, data: enriched });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

export const adjustBalance = async (req, res) => {
    try {
        const { userId, amount, type } = req.body;

        if (!userId || amount == null || amount === '' || !type) {
            return res.status(400).json({
                success: false,
                message: 'userId, amount and type are required',
            });
        }

        const numAmount = Number(amount);
        if (!Number.isFinite(numAmount) || numAmount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Amount must be a positive number',
            });
        }

        if (type !== 'credit' && type !== 'debit') {
            return res.status(400).json({
                success: false,
                message: 'type must be credit or debit',
            });
        }

        const bookieUserIds = await getBookieUserIds(req.admin);
        if (bookieUserIds !== null && !bookieUserIds.some((id) => String(id) === String(userId))) {
            return res.status(403).json({
                success: false,
                message: 'You can only adjust wallet for your assigned players',
            });
        }

        const isOperatorPanelActor = isBookiePanelRole(req.admin);
        let wallet;

        if (isOperatorPanelActor) {
            const session = await mongoose.startSession();
            try {
                await session.withTransaction(async () => {
                    wallet = await Wallet.findOne({ userId }).session(session);
                    if (!wallet) {
                        wallet = new Wallet({ userId, balance: 0 });
                    }

                    if (type === 'credit') {
                        const player = await User.findById(userId).select('username').session(session);
                        await mirrorOperatorWalletForPlayerAdjust({
                            operatorAdminId: req.admin._id,
                            amount: numAmount,
                            type: 'credit',
                            playerUsername: player?.username || '',
                            actor: req.admin,
                            session,
                        });
                        wallet.balance += numAmount;
                    } else if (type === 'debit') {
                        if (wallet.balance < numAmount) {
                            const err = new Error('Insufficient balance');
                            err.status = 400;
                            throw err;
                        }
                        wallet.balance -= numAmount;
                        const player = await User.findById(userId).select('username').session(session);
                        await mirrorOperatorWalletForPlayerAdjust({
                            operatorAdminId: req.admin._id,
                            amount: numAmount,
                            type: 'debit',
                            playerUsername: player?.username || '',
                            actor: req.admin,
                            session,
                        });
                    }

                    await wallet.save({ session });
                    await WalletTransaction.create([{
                        userId,
                        type,
                        amount: numAmount,
                        description: `${getActorLabel(req.admin)} ${type}: ₹${numAmount}`,
                    }], { session });
                });
                await invalidateAdminReadCaches('operator_wallet_adjust');
            } finally {
                await session.endSession();
            }
        } else {
            if (type === 'credit') {
                wallet = await Wallet.findOneAndUpdate(
                    { userId },
                    { $inc: { balance: numAmount } },
                    { new: true, upsert: true }
                );
            } else if (type === 'debit') {
                wallet = await Wallet.findOneAndUpdate(
                    { userId, balance: { $gte: numAmount } },
                    { $inc: { balance: -numAmount } },
                    { new: true }
                );
                if (!wallet) {
                    return res.status(400).json({
                        success: false,
                        message: 'Insufficient balance',
                    });
                }
            } else {
                return res.status(400).json({
                    success: false,
                    message: 'type must be credit or debit',
                });
            }

            await WalletTransaction.create({
                userId,
                type,
                amount: numAmount,
                description: `${getActorLabel(req.admin)} ${type}: ₹${numAmount}`,
            });
        }

        emitUserWalletUpdate({
            userId: String(userId),
            balance: Number(wallet.balance || 0),
            reason: `admin_adjust_${type}`,
        });
        await invalidateAdminReadCaches('wallet_adjust');

        const player = await User.findById(userId).select('username').lean();
        if (req.admin) {
            await logActivity({
                action: 'wallet_adjust',
                performedBy: req.admin.username,
                performedByType: req.admin.role || 'admin',
                targetType: 'wallet',
                targetId: String(userId),
                details: `Wallet ${type} ₹${numAmount} for player "${player?.username || userId}"`,
                meta: { userId, amount: numAmount, type },
                ip: getClientIp(req),
            });
        }

        res.status(200).json({ success: true, data: wallet });
    } catch (error) {
        const status = error.status || 500;
        res.status(status).json({ success: false, message: error.message });
    }
};

/**
 * Admin: set a user's wallet balance to an exact value.
 * Body: { userId, balance } (balance >= 0)
 */
export const setBalance = async (req, res) => {
    try {
        const { userId, balance } = req.body;

        if (!userId || balance == null || balance === '') {
            return res.status(400).json({
                success: false,
                message: 'userId and balance are required',
            });
        }

        const newBalance = Number(balance);
        if (!Number.isFinite(newBalance) || newBalance < 0) {
            return res.status(400).json({
                success: false,
                message: 'Balance must be a non-negative number',
            });
        }

        const bookieUserIds = await getBookieUserIds(req.admin);
        if (bookieUserIds !== null && !bookieUserIds.some((id) => String(id) === String(userId))) {
            return res.status(403).json({
                success: false,
                message: 'You can only set wallet for your assigned players',
            });
        }

        const isOperatorPanelActor = isBookiePanelRole(req.admin);
        let wallet;
        let previousBalance;
        let diff;

        if (isOperatorPanelActor) {
            const session = await mongoose.startSession();
            try {
                await session.withTransaction(async () => {
                    const prevWallet = await Wallet.findOneAndUpdate(
                        { userId },
                        { $set: { balance: newBalance } },
                        { upsert: true, new: false, session },
                    ).lean();

                    previousBalance = Number(prevWallet?.balance || 0);
                    diff = Math.round((newBalance - previousBalance) * 100) / 100;
                    wallet = { userId, balance: newBalance };

                    if (diff !== 0) {
                        const player = await User.findById(userId).select('username').session(session);
                        const mirrorType = diff > 0 ? 'credit' : 'debit';
                        await mirrorOperatorWalletForPlayerAdjust({
                            operatorAdminId: req.admin._id,
                            amount: Math.abs(diff),
                            type: mirrorType,
                            playerUsername: player?.username || '',
                            actor: req.admin,
                            session,
                        });
                    }

                    if (diff !== 0) {
                        const txType = diff >= 0 ? 'credit' : 'debit';
                        const absDiff = Math.abs(diff);
                        await WalletTransaction.create([{
                            userId,
                            type: txType,
                            amount: absDiff,
                            description: `${getActorLabel(req.admin)} ${txType}: ₹${absDiff} (set balance to ₹${newBalance}, was ₹${previousBalance})`,
                        }], { session });
                    }
                });
                await invalidateAdminReadCaches('operator_wallet_adjust');
            } finally {
                await session.endSession();
            }
        } else {
            const prevWallet = await Wallet.findOneAndUpdate(
                { userId },
                { $set: { balance: newBalance } },
                { upsert: true, new: false },
            ).lean();

            previousBalance = Number(prevWallet?.balance || 0);
            wallet = { userId, balance: newBalance };
            diff = Math.round((newBalance - previousBalance) * 100) / 100;
            if (diff !== 0) {
                const txType = diff >= 0 ? 'credit' : 'debit';
                const absDiff = Math.abs(diff);
                await WalletTransaction.create({
                    userId,
                    type: txType,
                    amount: absDiff,
                    description: `${getActorLabel(req.admin)} ${txType}: ₹${absDiff} (set balance to ₹${newBalance}, was ₹${previousBalance})`,
                });
            }
        }

        emitUserWalletUpdate({
            userId: String(userId),
            balance: Number(wallet.balance || 0),
            reason: 'admin_set_balance',
        });
        await invalidateAdminReadCaches('wallet_set_balance');

        const player = await User.findById(userId).select('username').lean();
        if (req.admin) {
            await logActivity({
                action: 'wallet_set_balance',
                performedBy: req.admin.username,
                performedByType: req.admin.role || 'admin',
                targetType: 'wallet',
                targetId: String(userId),
                details: `Wallet set to ₹${newBalance} for player "${player?.username || userId}"`,
                meta: { userId, balance: newBalance, previousBalance },
                ip: getClientIp(req),
            });
        }

        res.status(200).json({ success: true, data: wallet });
    } catch (error) {
        const status = error.status || 500;
        res.status(status).json({ success: false, message: error.message });
    }
};

/**
 * User-facing: get current wallet balance for the authenticated player.
 * Requires verifyUser (JWT).
 */
export const getBalance = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required',
            });
        }

        let wallet = await Wallet.findOne({ userId }).lean();
        if (!wallet) {
            wallet = { balance: 0 };
        }
        const balance = wallet.balance ?? 0;
        res.status(200).json({ success: true, data: { balance } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
