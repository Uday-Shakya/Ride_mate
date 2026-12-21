const userModel = require('../models/user.model');
const userService = require('../services/user.service');
const { validationResult } = require('express-validator');
const blacklistTokenModel = require('../models/blacklistToken.model');
const { normalizePhone, generateOtp, sendOtpSms } = require('../services/sms.service');


module.exports.registerUser = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { fullname, email, password } = req.body;

        const isUserAlreayExist = await userModel.findOne({
            email
        });
        if (isUserAlreayExist) {
            return res.status(400).json({ message: 'User already exist' });
        }

        const hashedPassword = await userModel.hashPassword(password);

        const user = await userService.createUser({
            firstname: fullname.firstname,
            lastname: fullname.lastname,
            email,
            password: hashedPassword
        });

        const token = user.generateAuthToken();

        return res.status(201).json({ token, user });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(400).json({ message: 'User already exist' });
        }
        if (err.name === 'ValidationError') {
            const messages = Object.values(err.errors).map((e) => e.message);
            return res.status(400).json({ message: messages.join(', ') });
        }
        return next(err);
    }
}
module.exports.loginUser = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { email, password } = req.body;

        const user = await userModel.findOne({ email }).select('+password');

        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const isMatch = await user.comparePassword(password);

        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const token = user.generateAuthToken();

        res.cookie('token', token);

        return res.status(200).json({ token, user });
    } catch (err) {
        return next(err);
    }
}

module.exports.getUserProfile = async (req, res, next) => {

    res.status(200).json(req.user);

}

module.exports.updateUserProfile = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        if (!req.user?._id) {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        const user = await userModel.findById(req.user._id).select('+password');
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const { fullname, email, phone, currentPassword, newPassword } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        if (normalizedEmail !== user.email.toLowerCase()) {
            const existingUser = await userModel.findOne({
                email: normalizedEmail,
                _id: { $ne: user._id }
            });
            if (existingUser) {
                return res.status(400).json({ message: 'Email is already in use' });
            }
            user.email = normalizedEmail;
        }

        if (typeof phone === 'string') {
            const trimmedPhone = phone.trim();
            if (!trimmedPhone) {
                user.phone = undefined;
            } else {
                const normalizedPhone = normalizePhone(trimmedPhone);
                if (!normalizedPhone) {
                    return res.status(400).json({ message: 'Please enter a valid phone number' });
                }
                if (normalizedPhone !== user.phone) {
                    const phoneOwner = await userModel.findOne({
                        phone: normalizedPhone,
                        _id: { $ne: user._id }
                    });
                    if (phoneOwner) {
                        return res.status(400).json({ message: 'Phone number is already in use' });
                    }
                    user.phone = normalizedPhone;
                }
            }
        }

        user.fullname.firstname = fullname.firstname.trim();
        if (typeof fullname.lastname === 'string') {
            const trimmedLast = fullname.lastname.trim();
            user.fullname.lastname = trimmedLast || undefined;
        }

        if (newPassword) {
            if (!currentPassword) {
                return res.status(400).json({ message: 'Current password is required to set a new password' });
            }
            const isMatch = await user.comparePassword(currentPassword);
            if (!isMatch) {
                return res.status(400).json({ message: 'Current password is incorrect' });
            }
            user.password = await userModel.hashPassword(newPassword);
        }

        await user.save();

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json({
            message: 'Profile updated successfully',
            user: safeUser
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(400).json({ message: 'Email is already in use' });
        }
        if (err.name === 'ValidationError') {
            const messages = Object.values(err.errors).map((e) => e.message);
            return res.status(400).json({ message: messages.join(', ') });
        }
        return next(err);
    }
}
module.exports.logoutUser = async (req, res, next) => {
    try {
        res.clearCookie('token');
        const token = req.cookies.token || req.headers.authorization?.split(' ')[1];

        if (token) {
            await blacklistTokenModel.create({ token });
        }

        return res.status(200).json({ message: 'Logged out successfully' });
    } catch (err) {
        return next(err);
    }
}

module.exports.updateUserProfilePicture = async (req, res, next) => {
    try {
        const { profilePicture } = req.body;
        if (!profilePicture || typeof profilePicture !== 'string') {
            return res.status(400).json({ message: 'Valid profile picture URL or image data is required' });
        }

        const user = await userModel.findByIdAndUpdate(
            req.user._id,
            { profilePicture: profilePicture.trim() },
            { new: true }
        );

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        return res.status(200).json({
            message: 'Profile picture updated successfully',
            user
        });
    } catch (err) {
        return next(err);
    }
}

module.exports.sendPhoneOtp = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const phone = normalizePhone(req.body.phone);
        if (!phone) {
            return res.status(400).json({ message: 'Please enter a valid phone number' });
        }

        const user = await userModel.findOne({ phone }).select('+phoneOtp +phoneOtpExpires +phoneOtpAttempts');
        if (!user) {
            return res.status(404).json({
                message: 'No account found with this phone number. Log in with email and add your phone number in Profile settings.',
            });
        }

        const otp = generateOtp();
        user.phoneOtp = await userModel.hashPassword(otp);
        user.phoneOtpExpires = new Date(Date.now() + 5 * 60 * 1000);
        user.phoneOtpAttempts = 0;
        await user.save();

        const delivery = await sendOtpSms(phone, otp);
        return res.status(200).json({
            message: delivery.mode === 'sms' ? 'OTP sent to your phone number' : 'OTP generated (check server logs in dev mode)',
            phone,
            expiresInSeconds: 300,
            mode: delivery.mode,
            ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
        });
    } catch (err) {
        return next(err);
    }
}

module.exports.verifyPhoneOtp = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const phone = normalizePhone(req.body.phone);
        const otp = String(req.body.otp || '').trim();
        if (!phone) {
            return res.status(400).json({ message: 'Please enter a valid phone number' });
        }

        const user = await userModel.findOne({ phone }).select('+phoneOtp +phoneOtpExpires +phoneOtpAttempts');
        if (!user || !user.phoneOtp || !user.phoneOtpExpires) {
            return res.status(400).json({ message: 'No active OTP found. Please request a new OTP.' });
        }

        if (user.phoneOtpExpires < new Date()) {
            user.phoneOtp = undefined;
            user.phoneOtpExpires = undefined;
            user.phoneOtpAttempts = 0;
            await user.save();
            return res.status(400).json({ message: 'OTP has expired. Please request a new OTP.' });
        }

        if ((user.phoneOtpAttempts || 0) >= 5) {
            user.phoneOtp = undefined;
            user.phoneOtpExpires = undefined;
            user.phoneOtpAttempts = 0;
            await user.save();
            return res.status(429).json({ message: 'Too many invalid attempts. Please request a new OTP.' });
        }

        const bcrypt = require('bcrypt');
        const isValid = await bcrypt.compare(otp, user.phoneOtp);
        if (!isValid) {
            user.phoneOtpAttempts = (user.phoneOtpAttempts || 0) + 1;
            await user.save();
            return res.status(401).json({ message: 'Invalid OTP. Please try again.' });
        }

        user.phoneOtp = undefined;
        user.phoneOtpExpires = undefined;
        user.phoneOtpAttempts = 0;
        await user.save();

        const token = user.generateAuthToken();
        res.cookie('token', token);

        const safeUser = user.toObject();
        delete safeUser.phoneOtp;
        delete safeUser.phoneOtpExpires;
        delete safeUser.phoneOtpAttempts;

        return res.status(200).json({ token, user: safeUser });
    } catch (err) {
        return next(err);
    }
}
 