const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');

const { connectToDb, getDbStatus } = require('./db');
const userModel = require('./models/user.model');
const blacklistTokenModel = require('./models/blacklistToken.model');
const { normalizePhone, generateOtp, sendOtpSms } = require('./sms');

const PORT = process.env.PORT || 3001;
const DB_URI = process.env.USER_DB_CONNECT || process.env.DB_CONNECT;
const INTERNAL_SECRET = process.env.INTERNAL_SERVICE_SECRET || 'ridemate-internal-secret';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(cookieParser());

connectToDb(DB_URI);

const requireInternalSecret = (req, res, next) => {
    if (req.headers['x-internal-secret'] !== INTERNAL_SECRET) {
        return res.status(403).json({ message: 'Forbidden' });
    }
    return next();
};

const authUser = async (req, res, next) => {
    const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Unauthorized' });

    try {
        const isBlacklisted = await blacklistTokenModel.findOne({ token });
        if (isBlacklisted) return res.status(401).json({ message: 'Unauthorized' });

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await userModel.findById(decoded._id);
        if (!user) return res.status(401).json({ message: 'Unauthorized' });

        req.user = user;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized' });
    }
};

const profileUpdateValidators = [
    body('email').isEmail().withMessage('Invalid Email'),
    body('fullname.firstname').isLength({ min: 3 }).withMessage('First Name must be at least 3 characters long'),
    body('fullname.lastname').optional({ checkFalsy: true }).isLength({ min: 3 }).withMessage('Last Name must be at least 3 characters long'),
    body('newPassword').optional({ checkFalsy: true }).isLength({ min: 6 }).withMessage('New password must be at least 6 characters long'),
    body('currentPassword').optional({ checkFalsy: true }).isString(),
];

app.get('/health', (req, res) => {
    const db = getDbStatus();
    return res.status(db === 'connected' ? 200 : 503).json({
        service: 'user-service',
        status: db === 'connected' ? 'ok' : 'degraded',
        db,
    });
});

app.post(
    '/register',
    [
        body('email').isEmail().withMessage('Invalid Email'),
        body('fullname.firstname').isLength({ min: 3 }).withMessage('First Name must be at least 3 characters long'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

            const { fullname, email, password } = req.body;
            const existing = await userModel.findOne({ email });
            if (existing) return res.status(400).json({ message: 'User already exist' });

            const hashedPassword = await userModel.hashPassword(password);
            const user = await userModel.create({
                fullname: {
                    firstname: fullname.firstname,
                    lastname: fullname.lastname,
                },
                email,
                password: hashedPassword,
            });

            const token = user.generateAuthToken();
            const safeUser = user.toObject();
            delete safeUser.password;

            return res.status(201).json({ token, user: safeUser });
        } catch (err) {
            if (err.code === 11000) return res.status(400).json({ message: 'User already exist' });
            if (err.name === 'ValidationError') {
                return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
            }
            return next(err);
        }
    }
);

app.post(
    '/login',
    [
        body('email').isEmail().withMessage('Invalid Email'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

            const { email, password } = req.body;
            const user = await userModel.findOne({ email }).select('+password');
            if (!user) return res.status(401).json({ message: 'Invalid email or password' });

            const isMatch = await user.comparePassword(password);
            if (!isMatch) return res.status(401).json({ message: 'Invalid email or password' });

            const token = user.generateAuthToken();
            res.cookie('token', token);

            const safeUser = user.toObject();
            delete safeUser.password;

            return res.status(200).json({ token, user: safeUser });
        } catch (err) {
            return next(err);
        }
    }
);

app.get('/profile', authUser, (req, res) => {
    return res.status(200).json(req.user);
});

const updateProfileHandler = async (req, res, next) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        const user = await userModel.findById(req.user._id).select('+password');
        if (!user) return res.status(404).json({ message: 'User not found' });

        const { fullname, email, phone, currentPassword, newPassword } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        if (normalizedEmail !== user.email.toLowerCase()) {
            const existing = await userModel.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
            if (existing) return res.status(400).json({ message: 'Email is already in use' });
            user.email = normalizedEmail;
        }

        if (typeof phone === 'string') {
            const trimmedPhone = phone.trim();
            if (!trimmedPhone) {
                user.phone = undefined;
            } else {
                const normalizedPhone = normalizePhone(trimmedPhone);
                if (!normalizedPhone) return res.status(400).json({ message: 'Please enter a valid phone number' });
                if (normalizedPhone !== user.phone) {
                    const owner = await userModel.findOne({ phone: normalizedPhone, _id: { $ne: user._id } });
                    if (owner) return res.status(400).json({ message: 'Phone number is already in use' });
                    user.phone = normalizedPhone;
                }
            }
        }

        user.fullname.firstname = fullname.firstname.trim();
        if (typeof fullname.lastname === 'string') {
            user.fullname.lastname = fullname.lastname.trim() || undefined;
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

        return res.status(200).json({ message: 'Profile updated successfully', user: safeUser });
    } catch (err) {
        if (err.code === 11000) return res.status(400).json({ message: 'Email is already in use' });
        if (err.name === 'ValidationError') {
            return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
        }
        return next(err);
    }
};

app.patch('/profile', authUser, profileUpdateValidators, updateProfileHandler);
app.put('/profile', authUser, profileUpdateValidators, updateProfileHandler);

app.patch('/profile-picture', authUser, async (req, res, next) => {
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
        if (!user) return res.status(404).json({ message: 'User not found' });

        return res.status(200).json({ message: 'Profile picture updated successfully', user });
    } catch (err) {
        return next(err);
    }
});

app.post(
    '/phone/send-otp',
    [body('phone').isString().isLength({ min: 10 }).withMessage('Please enter a valid phone number')],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
            const phone = normalizePhone(req.body.phone);
            if (!phone) return res.status(400).json({ message: 'Please enter a valid phone number' });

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
);

app.post(
    '/phone/verify-otp',
    [
        body('phone').isString().isLength({ min: 10 }).withMessage('Please enter a valid phone number'),
        body('otp').isString().isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
            const phone = normalizePhone(req.body.phone);
            if (!phone) return res.status(400).json({ message: 'Please enter a valid phone number' });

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

            const isValid = await bcrypt.compare(String(req.body.otp).trim(), user.phoneOtp);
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
);

app.get('/logout', authUser, async (req, res, next) => {
    try {
        res.clearCookie('token');
        const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
        if (token) {
            await blacklistTokenModel.create({ token });
        }
        return res.status(200).json({ message: 'Logged out successfully' });
    } catch (err) {
        return next(err);
    }
});

// Internal service-to-service endpoints
app.get('/internal/auth/verify', requireInternalSecret, authUser, (req, res) => {
    return res.status(200).json({ user: req.user });
});

app.get('/internal/users/:id', requireInternalSecret, async (req, res, next) => {
    try {
        const user = await userModel.findById(req.params.id);
        if (!user) return res.status(404).json({ message: 'User not found' });
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
});

app.patch('/internal/users/:id/socket', requireInternalSecret, async (req, res, next) => {
    try {
        const { socketId } = req.body;
        const user = await userModel.findByIdAndUpdate(req.params.id, { socketId }, { new: true });
        if (!user) return res.status(404).json({ message: 'User not found' });
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
});

app.use((err, req, res, next) => {
    console.error('[User Service Error]', err);
    return res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
    console.log(`[User Service] Running on port ${PORT}`);
});
