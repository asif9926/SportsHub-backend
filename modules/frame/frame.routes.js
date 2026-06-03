const express = require('express');
const router = express.Router();
const frameController = require('./frame.controller');

const { uploadFrame } = require('../../middlewares/upload.middleware');
// ✅ isAdmin ইমপোর্ট করা হলো
const { verifyToken, isAdmin } = require('../../middlewares/auth.middleware');

router.get('/', frameController.getFrames);

// ✅ isAdmin যোগ করা হলো
router.post('/upload', verifyToken, isAdmin, uploadFrame.single('frameImage'), frameController.addFrame);
router.delete('/:id', verifyToken, isAdmin, frameController.deleteFrame);

module.exports = router;