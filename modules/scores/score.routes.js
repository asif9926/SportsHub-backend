const express = require('express');
const router = express.Router();
const scoreController = require('./score.controller');

// ==========================================
// পাবলিক রাউট (RapidAPI থেকে ইন্টারন্যাশনাল ম্যাচ দেখার জন্য)
// ==========================================
router.get('/football', scoreController.getFootballScores);
router.get('/cricket', scoreController.getCricketScores);
router.get('/:sport/results', scoreController.getRecentResults);

module.exports = router;