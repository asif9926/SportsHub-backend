const jwt = require('jsonwebtoken');
const User = require('../modules/user/user.model');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

exports.verifyToken = asyncHandler(async (req, res, next) => {
    const token =
        req.cookies?.accessToken ||
        req.headers?.authorization?.replace('Bearer ', '');

    if (!token) throw new ApiError(401, 'Unauthorized: No token provided');

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    } catch (err) {
        throw new ApiError(401, 'Unauthorized: Invalid or expired token');
    }

    // ✅ Fix: decoded.id (service এ id দিয়ে sign করা হয়েছে, _id নয়)
    const user = await User.findById(decoded.id);
    if (!user) throw new ApiError(401, 'Unauthorized: User not found');

    req.user = user;
    next();
});

exports.isAdmin = asyncHandler(async (req, res, next) => {
    if (req.user?.role !== 'admin') {
        throw new ApiError(403, 'Forbidden: Admin access required');
    }
    next();
});

exports.isScorerOrAdmin = asyncHandler(async (req, res, next) => {
    // 🔥 Fix: Admin এবং Scorer উভয়কেই এক্সেস দেওয়া
    if (req.user?.role !== 'admin' && req.user?.role !== 'scorer') {
        throw new ApiError(403, 'Forbidden: Scorer or Admin access required');
    }
    next();
});