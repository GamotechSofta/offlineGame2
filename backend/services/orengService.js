import crypto from 'crypto';
import axios from 'axios';

const DEFAULT_ORENG_BASE_URL = 'https://operations.oreng.in';
const CATALOG_CACHE_TTL_MS = 60 * 1000;
const catalogCache = new Map();

const getCachedCatalog = async (cacheKey, fetcher) => {
    const cached = catalogCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.data;
    }
    const data = await fetcher();
    catalogCache.set(cacheKey, {
        data,
        expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
    });
    return data;
};

export const getOrengConfig = () => {
    const baseUrl = String(process.env.ORENG_API_BASE_URL || DEFAULT_ORENG_BASE_URL)
        .trim()
        .replace(/\/+$/, '');
    const partnerCode = String(process.env.ORENG_PARTNER_CODE || '').trim();
    const privateApiKey = String(process.env.ORENG_PRIVATE_API_KEY || '').trim();
    const closeUrl = String(process.env.ORENG_CLOSE_URL || process.env.GAME_RETURN_URL || '').trim();
    const callbackUrl = String(process.env.ORENG_CALLBACK_URL || '').trim();

    return {
        baseUrl,
        partnerCode,
        privateApiKey,
        closeUrl,
        callbackUrl,
    };
};

export const assertOrengConfigured = () => {
    const config = getOrengConfig();
    if (!config.partnerCode || !config.privateApiKey) {
        const err = new Error(
            'Oreng integration credentials (ORENG_PARTNER_CODE, ORENG_PRIVATE_API_KEY) are not configured'
        );
        err.status = 500;
        throw err;
    }
    return config;
};

/**
 * Generates Oreng MD5 signature: md5((user_id || username) + PRIVATE_API_KEY).
 */
export const computeOrengMd5 = (identifier, privateApiKey) => {
    return crypto
        .createHash('md5')
        .update(`${String(identifier || '')}${String(privateApiKey || '')}`)
        .digest('hex');
};

/**
 * Verifies Api-Key header on incoming Seamless Operations callbacks.
 */
export const isValidOrengApiKey = (incomingApiKey) => {
    const { privateApiKey } = getOrengConfig();
    if (!privateApiKey || !incomingApiKey) return false;

    const a = Buffer.from(String(incomingApiKey).trim(), 'utf8');
    const b = Buffer.from(privateApiKey, 'utf8');
    if (a.length !== b.length) return false;

    return crypto.timingSafeEqual(a, b);
};

/**
 * Sends an API Operation POST request to https://operations.oreng.in/{partner_code}.
 */
export const callOrengOperation = async (payload) => {
    const { baseUrl, partnerCode, privateApiKey } = assertOrengConfigured();
    const url = `${baseUrl}/${encodeURIComponent(partnerCode)}`;

    const response = await axios.post(url, payload, {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Api-Key': privateApiKey,
        },
        timeout: 15000,
    });

    const body = response?.data;
    if (!body || body.status !== true) {
        const err = new Error(body?.message || 'Oreng API operation failed');
        err.status = 502;
        err.upstream = body || null;
        throw err;
    }

    return body.message;
};

/**
 * Operation 1070: Retrieve enabled providers list (cached 60s).
 */
export const fetchOrengProviders = async ({ currency } = {}) => {
    const normalizedCurrency = currency ? String(currency).trim().toUpperCase() : '';
    return getCachedCatalog(`providers:${normalizedCurrency || 'ALL'}`, () => {
        const payload = { opType: 1070 };
        if (normalizedCurrency) payload.currency = normalizedCurrency;
        return callOrengOperation(payload);
    });
};

/**
 * Operation 1071: Retrieve active games list (cached 60s).
 */
export const fetchOrengGames = async ({ currency } = {}) => {
    const normalizedCurrency = currency ? String(currency).trim().toUpperCase() : '';
    return getCachedCatalog(`games:${normalizedCurrency || 'ALL'}`, () => {
        const payload = { opType: 1071 };
        if (normalizedCurrency) payload.currency = normalizedCurrency;
        return callOrengOperation(payload);
    });
};

/**
 * Operation 1050: Create a new player session token.
 */
export const createOrengToken = async ({
    userId,
    username,
    currency = 'INR',
    token,
    closeUrl,
    callbackUrl,
    lang = 'en',
}) => {
    const config = assertOrengConfigured();
    const normalizedUserId = userId ? String(userId).trim() : '';
    const normalizedUsername = String(username || '').trim();
    const md5Identifier = normalizedUserId || normalizedUsername;

    if (!normalizedUsername) {
        const err = new Error('username is required for Oreng token creation');
        err.status = 400;
        throw err;
    }

    const payload = {
        opType: 1050,
        username: normalizedUsername,
        md5: computeOrengMd5(md5Identifier, config.privateApiKey),
    };

    if (normalizedUserId) payload.user_id = normalizedUserId;
    if (currency) payload.currency = String(currency).trim().toUpperCase();
    if (token) payload.token = String(token).trim();

    const resolvedCloseUrl = closeUrl || config.closeUrl;
    const resolvedCallbackUrl = callbackUrl || config.callbackUrl;
    if (resolvedCloseUrl) payload.close_url = resolvedCloseUrl;
    if (resolvedCallbackUrl) payload.callback_url = resolvedCallbackUrl;
    if (lang) payload.lang = String(lang).trim();

    return callOrengOperation(payload);
};

/**
 * Builds the Oreng Launch URL:
 * https://operations.oreng.in/{partner_code}/launch/{gid}/{token}?extsess=...&lang=...
 */
export const buildOrengLaunchUrl = ({ gid, token, extsess, lang }) => {
    const { baseUrl, partnerCode } = assertOrengConfigured();
    const url = new URL(
        `${baseUrl}/${encodeURIComponent(partnerCode)}/launch/${encodeURIComponent(String(gid))}/${encodeURIComponent(String(token))}`
    );

    if (extsess) url.searchParams.set('extsess', String(extsess));
    if (lang) url.searchParams.set('lang', String(lang));

    return url.toString();
};
