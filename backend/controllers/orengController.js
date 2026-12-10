import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/user/user.js';
import { Wallet, WalletTransaction } from '../models/wallet/wallet.js';
import OrengSession from '../models/oreng/orengSession.js';
import OrengTransaction from '../models/oreng/orengTransaction.js';
import {
    buildOrengLaunchUrl,
    createOrengToken,
    fetchOrengGames,
    fetchOrengProviders,
    isValidOrengApiKey,
} from '../services/orengService.js';
import { getCasinoSettingsSnapshot } from '../utils/casinoVisibility.js';

const roundCurrency = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const resolveUserForSeamless = async ({ userId, token }) => {
    let user = null;
    const rawUserId = String(userId || '').trim();
    if (rawUserId) {
        if (mongoose.Types.ObjectId.isValid(rawUserId)) {
            user = await User.findById(rawUserId).select('_id username isActive').lean();
        }
        if (!user) {
            user = await User.findOne({ username: rawUserId }).select('_id username isActive').lean();
        }
    }

    if (!user) {
        const rawToken = String(token || '').trim();
        if (rawToken) {
            const session = await OrengSession.findOne({ token: rawToken }).select('userId').lean();
            if (session?.userId) {
                user = await User.findById(session.userId).select('_id username isActive').lean();
            }
        }
    }

    if (!user) return { user: null, suspended: false };
    if (user.isActive === false) return { user: null, suspended: true };
    return { user, suspended: false };
};

/**
 * GET /api/v1/oreng/providers
 */
export const getOrengProviders = async (req, res) => {
    try {
        const settings = await getCasinoSettingsSnapshot();
        if (!settings.casinoGamesEnabled) {
            return res.status(200).json({
                success: true,
                casinoGamesEnabled: false,
                data: [],
            });
        }
        const providers = await fetchOrengProviders({ currency: req.query?.currency });
        return res.status(200).json({
            success: true,
            casinoGamesEnabled: true,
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
        const settings = await getCasinoSettingsSnapshot();
        if (!settings.casinoGamesEnabled) {
            return res.status(200).json({
                success: true,
                casinoGamesEnabled: false,
                data: [],
            });
        }
        const games = await fetchOrengGames({ currency: req.query?.currency });
        const list = Array.isArray(games) ? games : [];
        const providerFilter = String(req.query?.provider || '').trim().toLowerCase();
        const filtered = providerFilter
            ? list.filter((g) => String(g?.provider || '').trim().toLowerCase() === providerFilter)
            : list;

        return res.status(200).json({
            success: true,
            casinoGamesEnabled: true,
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

        const settings = await getCasinoSettingsSnapshot();
        if (!settings.casinoGamesEnabled) {
            return res.status(403).json({
                success: false,
                message: 'Casino games are currently disabled',
            });
        }

        const user = await User.findById(req.userId).select('_id username isActive').lean();
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        if (user.isActive === false) {
            return res.status(403).json({ success: false, message: 'Account is suspended' });
        }

        const currency = String(req.body?.currency || process.env.CURRENCY || 'INR').trim().toUpperCase();
        const lang = String(req.body?.lang || req.body?.locale || 'en').trim();
        const extsess = req.body?.extsess ? String(req.body.extsess).trim() : crypto.randomUUID();

        // Never accept callback_url or close_url from client body (prevents Api-Key exfiltration)
        const sessionToken = await createOrengToken({
            userId: String(user._id),
            username: user.username,
            currency,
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
 * GET /api/v1/oreng/my-history?limit=200&gid=
 * Returns the authenticated player's Oreng Casino transactions enriched with game metadata.
 */
export const getMyOrengHistory = async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: 'Authentication required' });
        }

        const rawLimit = Number(req.query?.limit);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 1000) : 200;
        const gidFilter = String(req.query?.gid || '').trim();

        const query = { userId };
        if (gidFilter) {
            query.gid = gidFilter;
        }

        const [transactions, catalog] = await Promise.all([
            OrengTransaction.find(query)
                .select('tranid bet win netDelta gid gameType roundId status createdAt')
                .sort({ createdAt: -1 })
                .limit(limit)
                .lean(),
            fetchOrengGames().catch(() => []),
        ]);

        const gameMap = new Map();
        if (Array.isArray(catalog)) {
            for (const g of catalog) {
                if (g?.id != null) {
                    gameMap.set(String(g.id), {
                        name: String(g.name || '').trim(),
                        provider: String(g.provider || '').trim(),
                        media: String(g.media || '').trim(),
                    });
                }
            }
        }

        const data = (transactions || []).map((tx) => {
            const gidStr = tx?.gid != null ? String(tx.gid) : '';
            const meta = gameMap.get(gidStr);
            return {
                _id: tx._id,
                tranid: tx.tranid,
                gid: gidStr,
                gameName: meta?.name || (gidStr && gidStr !== 'unknown' ? `Casino Game #${gidStr}` : 'Casino Game'),
                provider: meta?.provider || '',
                gameImage: meta?.media || '',
                gameType: tx.gameType || 'play',
                roundId: tx.roundId || '',
                bet: Number(tx.bet || 0) || 0,
                win: Number(tx.win || 0) || 0,
                netDelta: Number(tx.netDelta || 0) || 0,
                status: tx.status || 'completed',
                createdAt: tx.createdAt,
            };
        });

        return res.status(200).json({ success: true, data });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch casino bet history',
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
    const { user, suspended } = await resolveUserForSeamless({
        userId: body.user_id,
        token: body.token,
    });

    if (suspended) {
        return res.status(200).json({
            status: false,
            message: 'Account is suspended',
        });
    }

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

    const { user, suspended } = await resolveUserForSeamless({
        userId: body.user_id,
        token: body.token,
    });

    if (suspended) {
        return res.status(200).json({
            status: false,
            message: 'Account is suspended',
        });
    }

    if (!user) {
        return res.status(200).json({
            status: false,
            message: 'User not found',
        });
    }

    const netDelta = roundCurrency(win - bet);
    const gameType = String(body.game_type || (Number(body.ttype) === 2 ? 'refund' : 'play')).trim();
    const gid = body.gid != null ? String(body.gid) : 'unknown';
    const roundId = body.roundid ? String(body.roundid) : '';

    // Atomic idempotency lock via unique tranid index
    let orengTx = null;
    try {
        orengTx = await OrengTransaction.create({
            tranid,
            userId: user._id,
            bet,
            win,
            netDelta,
            gid,
            gameType,
            roundId,
            status: 'pending',
        });
    } catch (err) {
        if (err?.code === 11000) {
            const wallet = await Wallet.findOne({ userId: user._id }).select('balance').lean();
            return res.status(200).json({
                status: true,
                message: roundCurrency(wallet?.balance ?? 0),
            });
        }
        throw err;
    }

    let updatedWallet = null;
    try {
        // Ensure player has enough balance to cover `bet` even if win >= bet
        const filter = bet > 0
            ? { userId: user._id, balance: { $gte: roundCurrency(bet) } }
            : { userId: user._id };

        const update = netDelta !== 0
            ? { $inc: { balance: netDelta } }
            : { $setOnInsert: { balance: 0 } };

        updatedWallet = await Wallet.findOneAndUpdate(
            filter,
            update,
            { new: true, ...(bet === 0 ? { upsert: true } : {}) }
        );

        if (!updatedWallet) {
            await OrengTransaction.deleteOne({ _id: orengTx._id }).catch(() => {});
            return res.status(200).json({
                status: false,
                message: 'Insufficient balance',
            });
        }

        await OrengTransaction.updateOne({ _id: orengTx._id }, { $set: { status: 'completed' } });
    } catch (err) {
        await OrengTransaction.deleteOne({ _id: orengTx._id }).catch(() => {});
        throw err;
    }

    const txType = netDelta < 0 ? 'debit' : 'credit';
    const txAmount = roundCurrency(Math.abs(netDelta));
    const roundSuffix = roundId ? ` round:${roundId}` : '';

    await WalletTransaction.create({
        userId: user._id,
        type: txType,
        amount: txAmount,
        description: `Oreng ${gameType} (gid:${gid}${roundSuffix}) bet:${bet} win:${win}`,
        referenceId: `oreng:${tranid}`,
    });

    return res.status(200).json({
        status: true,
        message: roundCurrency(updatedWallet?.balance ?? 0),
    });
};
