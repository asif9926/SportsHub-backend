const express = require('express');
const router = express.Router();
const adminController = require('./admin.controller');
const { verifyToken, isAdmin } = require('../../middlewares/auth.middleware');

// ✅ Fix: দুটো route এই isAdmin guard যোগ করা হয়েছে
router.get('/dashboard-data', verifyToken, isAdmin, adminController.getDashboardData);
router.post('/send-email', verifyToken, isAdmin, adminController.sendBroadcastEmail);

module.exports = router;