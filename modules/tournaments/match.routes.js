const express = require('express');
const router = express.Router();
const c = require('./match.controller');
const { verifyToken, isAdmin, isScorerOrAdmin } = require('../../middlewares/auth.middleware');

const rateLimit = require('express-rate-limit');

// 🔥 Phase 4 Fix: Scoring Rate Limiter (২ সেকেন্ডে সর্বোচ্চ ৩টি রিকোয়েস্ট)
const scoringLimiter = rateLimit({
    windowMs: 2 * 1000, 
    max: 3,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        res.status(429).json({
            success: false,
            message: 'Too many actions! Please wait a moment before clicking again.'
        });
    }
});

// Public routes
router.get('/', c.getAllMatches);
router.get('/tournament/:tournamentId', c.getMatchesByTournament);
router.get('/:id', c.getMatchById);
router.get('/:id/balls', c.getMatchBalls);
router.get('/:id/advanced-stats', c.getAdvancedMatchStats); // 🔥 Phase 12: Analytics & Stats


// Admin only routes
router.post('/', verifyToken, isAdmin, c.createMatch);
router.put('/:id', verifyToken, isAdmin, c.updateMatch);     // 🔥 Update Route 
router.delete('/:id', verifyToken, isAdmin, c.deleteMatch);

router.put('/:id/toss', verifyToken, isScorerOrAdmin, c.updateToss);
router.post('/:id/lineup', verifyToken, isScorerOrAdmin, c.setLineup);

router.post('/:id/ball', verifyToken, isScorerOrAdmin, scoringLimiter, c.addBallEvent);
router.post('/:id/switch-innings', verifyToken, isScorerOrAdmin, c.switchInnings);
router.post('/:id/undo', verifyToken, isScorerOrAdmin, scoringLimiter, c.undoLastBall);
router.post('/:id/football-event', verifyToken, isScorerOrAdmin, scoringLimiter, c.addFootballEvent);
router.post('/:id/undo-football', verifyToken, isScorerOrAdmin, scoringLimiter, c.undoLastFootballEvent);

// 🔥 Phase 9: Assign Scorer Route
router.post('/:id/assign-scorers', verifyToken, isAdmin, c.assignScorers);

router.put('/:id/status', verifyToken, isScorerOrAdmin, c.updateMatchStatus);
router.post('/:id/end', verifyToken, isScorerOrAdmin, c.endMatch);
router.post('/:id/repair', verifyToken, isAdmin, c.repairMatch);


module.exports = router;