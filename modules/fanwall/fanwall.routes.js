const express = require('express');
const router = express.Router();
const fanWallController = require('./fanwall.controller');
const { verifyToken } = require('../../middlewares/auth.middleware');
const { uploadPost } = require('../../middlewares/upload.middleware');

// ✅ /my-posts সবার আগে রাখা হলো
router.get('/my-posts', verifyToken, fanWallController.getMyPosts);
router.get('/', fanWallController.getWallPosts);

router.post('/', verifyToken, uploadPost.single('image'), fanWallController.createPost);
router.put('/:id/like', verifyToken, fanWallController.toggleLike); // 👈 /:id সবার নিচে

module.exports = router;