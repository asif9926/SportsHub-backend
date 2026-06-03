const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, 'Username is required'],
        trim: true,
        minlength: 3,
        maxlength: 30,
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        trim: true,
        lowercase: true,
    },
    password: { type: String, select: false },
    authProvider: {
        type: String,
        enum: ['local', 'google'],
        default: 'local',
    },
    googleId: { type: String, default: null },
    isVerified: { type: Boolean, default: false },
    role: {
    type: String,
    enum: ['user', 'admin', 'scorer'],
    default: 'user',
},
    profileImage: { type: String, default: '' },
    profileImagePublicId: { type: String, default: '' },
    refreshToken: { type: String, default: null, select: false },
    otp: { type: String, select: false },
    otpExpires: { type: Date, select: false },
    resetPasswordOtp: { type: String, default: null, select: false },
    resetPasswordExpires: { type: Date, default: null, select: false },
}, { timestamps: true });

userSchema.pre('save', async function () {
    if (!this.isModified('password') || !this.password) return;
    this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.isPasswordCorrect = async function (candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeObject = function () {
    const obj = this.toObject();
    delete obj.password;
    delete obj.refreshToken;
    delete obj.otp;
    delete obj.otpExpires;
    delete obj.resetPasswordOtp;
    delete obj.resetPasswordExpires;
    delete obj.__v;
    return obj;
};

module.exports = mongoose.model('User', userSchema);