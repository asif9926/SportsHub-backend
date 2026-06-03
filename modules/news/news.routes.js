const express = require('express');
const router = express.Router();
const newsController = require('./news.controller');
const { uploadPost } = require('../../middlewares/upload.middleware');
// ✅ isAdmin ইমপোর্ট করা হলো
const { verifyToken, isAdmin } = require('../../middlewares/auth.middleware'); 

router.get('/', newsController.getAllNews);
router.get('/:id', newsController.getNewsById);
// ✅ isAdmin যোগ করা হলো
router.post('/', verifyToken, isAdmin, uploadPost.single('newsImage'), newsController.createNews);
router.delete('/:id', verifyToken, isAdmin, newsController.deleteNews);

module.exports = router;