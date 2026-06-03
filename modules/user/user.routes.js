const express = require('express');
const router = express.Router();
const userController = require('./user.controller');
const { verifyToken } = require('../../middlewares/auth.middleware'); 
const { uploadProfile } = require('../../middlewares/upload.middleware');

router.get('/profile', verifyToken, userController.getProfile);
router.post('/upload-image', verifyToken, uploadProfile.single('image'), userController.uploadImage);
router.delete('/delete', verifyToken, userController.deleteAccount);

module.exports = router;