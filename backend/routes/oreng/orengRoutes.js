import express from 'express';
import {
    getMyOrengHistory,
    getOrengGames,
    getOrengProviders,
    handleOrengCallback,
    launchOrengGame,
} from '../../controllers/orengController.js';
import { verifyUser } from '../../middleware/userAuth.js';

const orengRouter = express.Router();

// Seamless Operations callback (called by operations.oreng.in with Api-Key header)
orengRouter.post('/callback', handleOrengCallback);

// Operator API operations
orengRouter.get('/providers', getOrengProviders);
orengRouter.get('/games', getOrengGames);
orengRouter.get('/my-history', verifyUser, getMyOrengHistory);
orengRouter.post('/launch/:gid', verifyUser, launchOrengGame);

export default orengRouter;
