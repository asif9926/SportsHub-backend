const User = require('./user.model');
const ApiError = require('../../utils/ApiError');
const { cloudinary } = require('../../middlewares/upload.middleware');

exports.getUserProfile = async (userId) => {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found!');
    return user.toSafeObject();
};

exports.uploadImageService = async (userId, file) => {
    if (!file) throw new ApiError(400, 'No file uploaded!');

    // ✅ Fix: profileImagePublicId save করা হচ্ছে
    await User.findByIdAndUpdate(userId, {
        profileImage: file.path,
        profileImagePublicId: file.filename,
    });

    return { image: file.path };
};

exports.deleteAccountService = async (userId) => {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found!');

    // ✅ Fix: Cloudinary থেকে profile image delete
    if (user.profileImagePublicId) {
        try {
            await cloudinary.uploader.destroy(user.profileImagePublicId);
        } catch (err) {
            console.error('Cloudinary delete failed:', err.message);
        }
    }

    await User.findByIdAndDelete(userId);
    return true;
};