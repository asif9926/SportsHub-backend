const express = require('express');
const router = express.Router();
const c = require('./team.controller');
const { verifyToken, isAdmin } = require('../../middlewares/auth.middleware');
const { uploadTeamLogo, uploadPlayerPic } = require('../../middlewares/upload.middleware');

router.get('/tournament/:tournamentId', c.getTeamsByTournament);
router.get('/:teamId', c.getTeamById);
// 🔥 Phase 10: Public Pages Routes
router.get('/:teamId/matches', c.getTeamMatches);
router.get('/:teamId/players/:playerId', c.getPlayerStats);

// 🔥 FIX: .single('image') অ্যাড করা হয়েছে
router.post('/', verifyToken, isAdmin, uploadTeamLogo.single('image'), c.createTeam);
router.delete('/:teamId', verifyToken, isAdmin, c.deleteTeam);
router.post('/:teamId/players', verifyToken, isAdmin, uploadPlayerPic.single('image'), c.addPlayer);
router.delete('/:teamId/players/:playerId', verifyToken, isAdmin, c.removePlayer);

module.exports = router;