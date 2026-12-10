import { verifyUserToken } from '../utils/userJwt.js';
import User from '../models/user/user.js';

/**
 * Sets req.userId when an active, non-revoked Bearer / userToken cookie is present; never 401.
 */
export async function optionalUserQuiz(req, res, next) {
  req.userId = null;
  try {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = req.cookies?.userToken ? String(req.cookies.userToken).trim() : '';
    const token = bearerToken || cookieToken;
    if (!token) return next();
    const payload = verifyUserToken(token);
    const userId = payload?.userId;
    if (!userId) return next();

    const user = await User.findById(userId).select('isActive sessionVersion currentAuthToken').lean();
    if (!user || !user.isActive) return next();

    const tokenSessionVersion = Number(payload?.sv);
    const currentSessionVersion = Number(user?.sessionVersion);
    if (
      Number.isFinite(tokenSessionVersion) &&
      Number.isFinite(currentSessionVersion) &&
      tokenSessionVersion !== currentSessionVersion
    ) {
      return next();
    }

    const activeToken = user?.currentAuthToken ? String(user.currentAuthToken).trim() : '';
    if (activeToken && activeToken !== token) {
      return next();
    }

    req.userId = userId;
  } catch {
    /* ignore invalid token for public quiz flows */
  }
  return next();
}
