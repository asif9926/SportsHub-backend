const express = require('express');
const router = express.Router();
const c = require('./tournament.controller');
const { verifyToken, isAdmin } = require('../../middlewares/auth.middleware');
const { uploadTournamentBanner } = require('../../middlewares/upload.middleware');

router.get('/', c.getAllTournaments);
router.get('/:id', c.getTournamentById);
router.get('/:id/points-table', c.getPointsTable);
router.get('/:id/fixtures', c.getFixtures);
router.get('/:id/player-leaderboard', c.getPlayerLeaderboard);


// 🔥 FIX: .single('image') অ্যাড করা হয়েছে
router.post('/', verifyToken, isAdmin, uploadTournamentBanner.single('image'), c.createTournament);
// 🔥 Phase 8: Automation Routes
router.post('/:id/generate-fixtures', verifyToken, isAdmin, c.generateRoundRobinFixtures);
router.post('/:id/generate-knockouts', verifyToken, isAdmin, c.generateKnockoutFixtures);

router.put('/:id', verifyToken, isAdmin, uploadTournamentBanner.single('image'), c.updateTournament);
router.delete('/:id', verifyToken, isAdmin, c.deleteTournament);

module.exports = router;