const userModel = require('../models/user.model');
const userService = require('../services/user.service');
const { validationResult } = require('express-validator');
const blacklistTokenModel = require('../models/blacklistToken.model');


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

        const { fullname, email, currentPassword, newPassword } = req.body;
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
 