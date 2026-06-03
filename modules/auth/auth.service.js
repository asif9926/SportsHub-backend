const User = require('../user/user.model');
const ApiError = require('../../utils/ApiError');
const { sendOtpEmail, sendWelcomeEmail } = require('../../utils/sendEmail');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ✅ Fix: Access token 15m, Refresh token 30d
const generateTokens = (userId, role) => {
    const accessToken = jwt.sign(
        { id: userId, role },
        process.env.ACCESS_TOKEN_SECRET,
        { expiresIn: '15m' } // এটি ১৫ মিনিটই থাকবে
    );
    const refreshToken = jwt.sign(
        { id: userId },
        process.env.REFRESH_TOKEN_SECRET,
        { expiresIn: '30d' } // 🔥 7d থেকে পাল্টে 30d করা হলো
    );
    return { accessToken, refreshToken };
};


const isValidEmailDomain = async (email) => {
    try {
        const domain = email.trim().toLowerCase().split('@')[1];
        if (!domain) return false;
        const trustedDomains = [
            'gmail.com',
            'yahoo.com',
            'outlook.com',
            'hotmail.com',
            'icloud.com',
            'green.edu.bd',
            'live.com',
        ];
        return trustedDomains.includes(domain);
    } catch {
        return false;
    }
};

exports.registerUser = async ({ username, email, password }) => {
    const isDomainValid = await isValidEmailDomain(email);
    if (!isDomainValid) throw new ApiError(400, 'Invalid email domain!');

    const emailLower = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: emailLower });

    if (existingUser) {
        if (!existingUser.isVerified) {
            const otp = crypto.randomInt(100000, 999999).toString();
            existingUser.otp = otp;
            // ✅ Fix: otpExpires (model এর field নাম)
            existingUser.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
            await existingUser.save({ validateBeforeSave: false });

            try {
                await sendOtpEmail({
                    to: emailLower,
                    username: existingUser.username,
                    otp,
                    type: 'verification',
                });
            } catch (err) {
                console.error('Email Sending Failed:', err.message);
                throw new ApiError(500, 'Failed to send OTP email.');
            }

            throw new ApiError(400, 'Account exists but unverified. New OTP sent!');
        }
        throw new ApiError(409, 'An account with this email already exists!');
    }

    const otp = crypto.randomInt(100000, 999999).toString();

    const newUser = await User.create({
        username: username.trim(),
        email: emailLower,
        password,
        otp,
        // ✅ Fix: otpExpires
        otpExpires: new Date(Date.now() + 10 * 60 * 1000),
        isVerified: false,
    });

    try {
        await sendOtpEmail({
            to: emailLower,
            username: username.trim(),
            otp,
            type: 'verification',
        });
    } catch (err) {
        console.error('Email Sending Failed:', err.message);
        // User create হয়েছে, কিন্তু email গেলো না — user delete করে দাও
        await User.findByIdAndDelete(newUser._id);
        throw new ApiError(500, 'Failed to send OTP email. Please try again.');
    }

    return { email: newUser.email };
};

exports.verifyOtp = async ({ email, otp }) => {
    // ✅ Fix: +otpExpires select করা হচ্ছে
    const user = await User.findOne({ email: email.toLowerCase() })
        .select('+otp +otpExpires');

    if (!user) throw new ApiError(404, 'User not found!');
    if (user.isVerified) throw new ApiError(400, 'Account is already verified!');

    // ✅ Fix: OTP expire check যোগ করা হয়েছে
    if (!user.otpExpires || user.otpExpires < Date.now()) {
        throw new ApiError(400, 'OTP has expired! Please request a new one.');
    }
    if (user.otp !== otp) throw new ApiError(400, 'Invalid OTP!');

    user.isVerified = true;
    user.otp = undefined;
    user.otpExpires = undefined;
    await user.save({ validateBeforeSave: false });

    try {
        await sendWelcomeEmail({ to: user.email, username: user.username });
    } catch (err) {
        console.error('Welcome Email Failed:', err.message);
    }

    return { email: user.email };
};

exports.googleLoginService = async (token) => {
    let payload;
    try {
        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
        payload = ticket.getPayload();
    } catch (err) {
        throw new ApiError(401, 'Invalid Google token!');
    }

    const { email, name, picture, sub: googleId } = payload;
    let user = await User.findOne({ email: email.toLowerCase() });
    let isNewUser = false;

    if (user) {
        if (!user.googleId) user.googleId = googleId;
        if (!user.profileImage) user.profileImage = picture;
        user.isVerified = true;
    } else {
        user = new User({
            username: name,
            email: email.toLowerCase(),
            authProvider: 'google',
            googleId,
            profileImage: picture,
            isVerified: true,
            role: 'user',
        });
        isNewUser = true;
    }

    const { accessToken, refreshToken } = generateTokens(user._id, user.role);
    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });

    try {
        if (isNewUser) {
            await sendWelcomeEmail({ to: user.email, username: user.username });
        }
    } catch (err) {
        console.error('Welcome Email Failed:', err.message);
    }

    return { user: user.toSafeObject(), accessToken, refreshToken };
};

exports.loginUser = async ({ email, password }) => {
    const user = await User.findOne({ email: email.toLowerCase() })
        .select('+password +refreshToken');

    if (!user) throw new ApiError(404, 'No account found!');
    if (!user.isVerified) throw new ApiError(403, 'Please verify your email first!');
    if (!user.password) throw new ApiError(400, 'Please login with Google.');

    const isMatch = await user.isPasswordCorrect(password);
    if (!isMatch) throw new ApiError(401, 'Incorrect password!');

    const { accessToken, refreshToken } = generateTokens(user._id, user.role);
    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });

    return { user: user.toSafeObject(), accessToken, refreshToken };
};

exports.refreshAccessToken = async (incomingToken) => {
    if (!incomingToken) throw new ApiError(401, 'No refresh token provided.');

    let decoded;
    try {
        decoded = jwt.verify(incomingToken, process.env.REFRESH_TOKEN_SECRET);
    } catch {
        throw new ApiError(403, 'Invalid or expired refresh token.');
    }

    const user = await User.findById(decoded.id).select('+refreshToken');
    if (!user || user.refreshToken !== incomingToken) {
        throw new ApiError(403, 'Refresh token revoked. Please login again.');
    }

    // ✅ Fix: 15m access token
    const newAccessToken = jwt.sign(
        { id: user._id, role: user.role },
        process.env.ACCESS_TOKEN_SECRET,
        { expiresIn: '15m' }
    );

    return { accessToken: newAccessToken };
};

exports.logoutUser = async (userId) => {
    await User.findByIdAndUpdate(userId, { refreshToken: null });
    return true;
};

exports.forgotPasswordService = async (email) => {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) throw new ApiError(404, 'No account found!');
    if (!user.isVerified) throw new ApiError(403, 'Please verify your account first!');
    if (!user.password) throw new ApiError(400, 'Google accounts cannot reset password.');

    const resetOtp = crypto.randomInt(100000, 999999).toString();
    user.resetPasswordOtp = resetOtp;
    user.resetPasswordExpires = new Date(Date.now() + 10 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    try {
        await sendOtpEmail({
            to: email,
            username: user.username,
            otp: resetOtp,
            type: 'reset',
        });
    } catch (err) {
        console.error('Reset Email Failed:', err.message);
        throw new ApiError(500, 'Failed to send reset OTP. Please try again.');
    }

    return { email: user.email };
};

exports.resetPasswordService = async ({ email, otp, newPassword }) => {
    const user = await User.findOne({ email: email.toLowerCase() })
        .select('+resetPasswordOtp +resetPasswordExpires');

    if (!user) throw new ApiError(404, 'User not found!');
    if (user.resetPasswordOtp !== otp) throw new ApiError(400, 'Invalid OTP!');
    if (!user.resetPasswordExpires || user.resetPasswordExpires < Date.now()) {
        throw new ApiError(400, 'OTP has expired!');
    }

    user.password = newPassword;
    user.resetPasswordOtp = null;
    user.resetPasswordExpires = null;
    user.refreshToken = null;
    await user.save();

    return true;
};