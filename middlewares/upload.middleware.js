const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;
const ApiError = require('../utils/ApiError');

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

// তোমার fileFilter টা better — ApiError use করেছ
const fileFilter = (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new ApiError(400, 'Only JPEG, PNG, and WebP images are allowed!'), false);
    }
};

// ১. Profile — তোমার টা (overwrite + fixed public_id = storage বাঁচে)
const profileStorage = new CloudinaryStorage({
    cloudinary,
    params: async (req, file) => ({
        folder: 'FSL_Profiles',
        public_id: `user_avatar_${req.user._id}`,
        overwrite: true,
        invalidate: true,
        allowed_formats: ['jpeg', 'png', 'jpg', 'webp'],
        transformation: [{ width: 500, height: 500, crop: 'fill' }],
    }),
});

// ২. Fan Wall Post — তোমার টা ঠিকই আছে
const postStorage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: 'FSL_FanWall',
        allowed_formats: ['jpeg', 'png', 'jpg', 'webp'],
    },
});

// ৩. Frame — তোমার টা ঠিকই আছে
const frameStorage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: 'FSL_Frames',
        allowed_formats: ['png', 'webp'],
    },
});

// ৪. Tournament Banner — আমার টা থেকে নাও (নতুন)
const tournamentStorage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: 'FSL_Tournaments',
        allowed_formats: ['jpeg', 'png', 'jpg', 'webp'],
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
    },
});

// ৫. Team Logo — আমার টা থেকে নাও (নতুন)
const teamStorage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: 'FSL_Teams',
        allowed_formats: ['jpeg', 'png', 'jpg', 'webp'],
        transformation: [{ width: 300, height: 300, crop: 'fill' }],
    },
});

// ৬. Player Photo — আমার টা থেকে নাও (নতুন)
const playerStorage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: 'FSL_Players',
        allowed_formats: ['jpeg', 'png', 'jpg', 'webp'],
        transformation: [{ width: 400, height: 400, crop: 'fill' }],
    },
});

// Exports
exports.uploadProfile = multer({ storage: profileStorage, limits: { fileSize: 2 * 1024 * 1024 }, fileFilter });
exports.uploadPost = multer({ storage: postStorage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter });
exports.uploadFrame = multer({ storage: frameStorage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter });
exports.uploadTournamentBanner = multer({ storage: tournamentStorage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter });
exports.uploadTeamLogo = multer({ storage: teamStorage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter });
exports.uploadPlayerPic = multer({ storage: playerStorage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter });

// Cloudinary instance export (delete করার জন্য controller এ লাগবে)
exports.cloudinary = cloudinary;