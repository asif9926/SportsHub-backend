const userService = require('./user.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');

exports.getProfile = asyncHandler(async (req, res) => {
    const user = await userService.getUserProfile(req.user.id);
    res.status(200).json(new ApiResponse(200, user, 'Profile fetched successfully'));
});

exports.uploadImage = asyncHandler(async (req, res) => {
    // ✅ req.user.id ব্যবহার করা হয়েছে
    const result = await userService.uploadImageService(req.user.id, req.file);
    res.status(200).json(new ApiResponse(200, result, 'Image uploaded successfully'));
});

exports.deleteAccount = asyncHandler(async (req, res) => {
    // ✅ req.user.id ব্যবহার করা হয়েছে
    await userService.deleteAccountService(req.user.id);
    res
        .status(200)
        .clearCookie('refreshToken')
        .json(new ApiResponse(200, null, 'Account deleted successfully'));
});