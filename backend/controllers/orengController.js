import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/user/user.js';
import { Wallet, WalletTransaction } from '../models/wallet/wallet.js';
import OrengSession from '../models/oreng/orengSession.js';
import {
    buildOrengLaunchUrl,
    createOrengToken,
    fetchOrengGames,
    fetchOrengProviders,
    isValidOrengApiKey,
} from '../services/orengService.js';

const roundCurrency = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const resolveUserForSeamless = async ({ userId, token }) => {
    const rawUserId = String(userId || '').trim();
    if (rawUserId) {
        if (mongoose.Types.ObjectId.isValid(rawUserId)) {
            const byId = await User.findById(rawUserId).select('_id username').lean();
            if (byId) return byId;
        }
        const byUsername = await User.findOne({ username: rawUserId }).select('_id username').lean();
        if (byUsername) return byUsername;
    }

    const rawToken = String(token || '').trim();
    if (rawToken) {
        const session = await OrengSession.findOne({ token: rawToken }).select('userId').lean();
        if (session?.userId) {
            const bySession = await User.findById(session.userId).select('_id username').lean();
            if (bySession) return bySession;
        }
    }

    return null;
};

/**
 * GET /api/v1/oreng/providers
 */
export const getOrengProviders = async (req, res) => {
    try {
        const providers = await fetchOrengProviders({ currency: req.query?.currency });
        return res.status(200).json({
            success: true,
            data: Array.isArray(providers) ? providers : [],
        });
    } catch (error) {
        return res.status(error.status || 500).json({
            success: false,
            message: error.message || 'Failed to fetch Oreng providers',
            ...(error.upstream ? { error: error.upstream } : {}),
        });
    }
};

/**
 * GET /api/v1/oreng/games
 */
export const getOrengGames = async (req, res) => {
    try {
        const games = await fetchOrengGames({ currency: req.query?.currency });
        const list = Array.isArray(games) ? games : [];
        const providerFilter = String(req.query?.provider || '').trim().toLowerCase();
        const filtered = providerFilter
            ? list.filter((g) => String(g?.provider || '').trim().toLowerCase() === providerFilter)
            : list;

        return res.status(200).json({
            success: true,
            data: filtered,
        });
    } catch (error) {
        return res.status(error.status || 500).json({
            success: false,
            message: error.message || 'Failed to fetch Oreng games',
            ...(error.upstream ? { error: error.upstream } : {}),
        });
    }
};

/**
 * POST /api/v1/oreng/launch/:gid
 * Creates an Oreng session token (opType 1050) and returns the Launch URL.
 */
export const launchOrengGame = async (req, res) => {
    try {
        const gid = String(req.params?.gid || req.body?.gid || '').trim();
        if (!gid) {
            return res.status(400).json({ success: false, message: 'gid is required' });
        }

        const user = await User.findById(req.userId).select('_id username').lean();
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const currency = String(req.body?.currency || process.env.CURRENCY || 'INR').trim().toUpperCase();
        const lang = String(req.body?.lang || req.body?.locale || 'en').trim();
        const extsess = req.body?.extsess ? String(req.body.extsess).trim() : crypto.randomUUID();
        const closeUrl = req.body?.close_url || req.body?.returnUrl || undefined;
        const callbackUrl = req.body?.callback_url || undefined;

        const sessionToken = await createOrengToken({
            userId: String(user._id),
            username: user.username,
            currency,
            closeUrl,
            callbackUrl,
            lang,
        });

        await OrengSession.create({
            token: String(sessionToken),
            userId: user._id,
            username: user.username,
            gid,
            currency,
            extsess,
        });

        const launchUrl = buildOrengLaunchUrl({
            gid,
            token: sessionToken,
            extsess,
            lang,
        });

        return res.status(200).json({
            success: true,
            gid,
            token: sessionToken,
            launchUrl,
        });
    } catch (error) {
        return res.status(error.status || 500).json({
            success: false,
            message: error.message || 'Failed to launch Oreng game',
            ...(error.upstream ? { error: error.upstream } : {}),
        });
    }
};

/**
 * Seamless Operations callback:
 * - opType 2051: Balance
 * - opType 2052: Credit Transfer (bet / win / refund)
 */
export const handleOrengCallback = async (req, res) => {
    try {
        const incomingApiKey = req.get('Api-Key');
        if (!isValidOrengApiKey(incomingApiKey)) {
            return res.status(401).json({
                status: false,
                message: 'Unauthorized: Invalid Api-Key',
            });
        }

        const body = req.body || {};
        const opType = Number(body.opType);

        if (opType === 2051) {
            return await handleBalanceOperation(body, res);
        }

        if (opType === 2052) {
            return await handleCreditTransferOperation(body, res);
        }

        return res.status(400).json({
            status: false,
            message: `Unsupported opType: ${body.opType}`,
        });
    } catch (error) {
        return res.status(500).json({
            status: false,
            message: error.message || 'Internal server error',
        });
    }
};

const handleBalanceOperation = async (body, res) => {
    const user = await resolveUserForSeamless({
        userId: body.user_id,
        token: body.token,
    });

    if (!user) {
        return res.status(200).json({
            status: false,
            message: 'User not found',
        });
    }

    const wallet = await Wallet.findOne({ userId: user._id }).select('balance').lean();
    const balance = roundCurrency(wallet?.balance ?? 0);

    return res.status(200).json({
        status: true,
        message: balance,
    });
};

const handleCreditTransferOperation = async (body, res) => {
    const tranid = String(body.tranid || '').trim();
    if (!tranid) {
        return res.status(200).json({
            status: false,
            message: 'tranid is required',
        });
    }

    const bet = Number(body.bet ?? 0);
    const win = Number(body.win ?? 0);
    if (!Number.isFinite(bet) || bet < 0 || !Number.isFinite(win) || win < 0) {
        return res.status(200).json({
            status: false,
            message: 'Invalid bet or win amount',
        });
    }

    const user = await resolveUserForSeamless({
        userId: body.user_id,
        token: body.token,
    });

    if (!user) {
        return res.status(200).json({
            status: false,
            message: 'User not found',
        });
    }

    const referenceId = `oreng:${tranid}`;
    const existingTxn = await WalletTransaction.findOne({
        userId: user._id,
        referenceId,
    })
        .select('_id')
        .lean();

    if (existingTxn) {
        const wallet = await Wallet.findOne({ userId: user._id }).select('balance').lean();
        return res.status(200).json({
            status: true,
            message: roundCurrency(wallet?.balance ?? 0),
        });
    }

    const netDelta = roundCurrency(win - bet);
    let updatedWallet = null;

    if (netDelta < 0) {
        const debitAmount = roundCurrency(Math.abs(netDelta));
        updatedWallet = await Wallet.findOneAndUpdate(
            { userId: user._id, balance: { $gte: debitAmount } },
            { $inc: { balance: -debitAmount } },
            { new: true }
        );

        if (!updatedWallet) {
            return res.status(200).json({
                status: false,
                message: 'Insufficient balance',
            });
        }
    } else if (netDelta > 0) {
        updatedWallet = await Wallet.findOneAndUpdate(
            { userId: user._id },
            { $inc: { balance: netDelta } },
            { new: true, upsert: true }
        );
    } else {
        updatedWallet = await Wallet.findOneAndUpdate(
            { userId: user._id },
            { $setOnInsert: { balance: 0 } },
            { new: true, upsert: true }
        );
    }

    const txType = netDelta < 0 ? 'debit' : 'credit';
    const txAmount = roundCurrency(Math.abs(netDelta));
    const gameType = String(body.game_type || (Number(body.ttype) === 2 ? 'refund' : 'play')).trim();
    const gid = body.gid != null ? String(body.gid) : 'unknown';
    const roundSuffix = body.roundid ? ` round:${body.roundid}` : '';

    await WalletTransaction.create({
        userId: user._id,
        type: txType,
        amount: txAmount,
        description: `Oreng ${gameType} (gid:${gid}${roundSuffix}) bet:${bet} win:${win}`,
        referenceId,
    });

    return res.status(200).json({
        status: true,
        message: roundCurrency(updatedWallet?.balance ?? 0),
    });
};
