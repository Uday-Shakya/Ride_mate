const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const axios = require('axios');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');

const { connectToDb, getDbStatus } = require('./db');
const captainModel = require('./models/captain.model');
const blacklistTokenModel = require('./models/blacklistToken.model');
const { normalizePhone, generateOtp, sendOtpSms } = require('./sms');

const PORT = process.env.PORT || 3002;
const DB_URI = process.env.CAPTAIN_DB_CONNECT || process.env.DB_CONNECT;
const RIDE_SERVICE_URL = (process.env.RIDE_SERVICE_URL || 'http://localhost:3004').replace(/\/+$/, '');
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

const authCaptain = async (req, res, next) => {
    const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Unauthorized' });

    try {
        const isBlacklisted = await blacklistTokenModel.findOne({ token });
        if (isBlacklisted) return res.status(401).json({ message: 'Unauthorized' });

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const captain = await captainModel.findById(decoded._id);
        if (!captain) return res.status(401).json({ message: 'Unauthorized' });

        req.captain = captain;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized' });
    }
};

app.get('/health', (req, res) => {
    const db = getDbStatus();
    return res.status(db === 'connected' ? 200 : 503).json({
        service: 'captain-service',
        status: db === 'connected' ? 'ok' : 'degraded',
        db,
    });
});

app.post(
    '/register',
    [
        body('fullname.firstname').isLength({ min: 3 }).withMessage('First name must be at least 3 characters long'),
        body('fullname.lastname').optional({ checkFalsy: true }).isLength({ min: 1 }).withMessage('Last name must be at least 1 character long'),
        body('email').isEmail().withMessage('Please enter a valid email'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
        body('vehicle.color').isLength({ min: 3 }).withMessage('Color must be at least 3 characters long'),
        body('vehicle.plate').isLength({ min: 3 }).withMessage('Plate must be at least 3 characters long'),
        body('vehicle.capacity').isInt({ min: 1 }).withMessage('Capacity must be at least 1'),
        body('vehicle.vehicleType').isIn(['car', 'motorcycle', 'auto', 'moto']).withMessage('Invalid vehicle type'),
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

            const { fullname, email, password, vehicle } = req.body;
            const existing = await captainModel.findOne({ email });
            if (existing) return res.status(400).json({ message: 'Captain already exist' });

            const hashedPassword = await captainModel.hashPassword(password);
            const captain = await captainModel.create({
                fullname: {
                    firstname: fullname.firstname,
                    lastname: fullname.lastname,
                },
                email,
                password: hashedPassword,
                vehicle: {
                    color: vehicle.color,
                    plate: vehicle.plate,
                    capacity: vehicle.capacity,
                    vehicleType: vehicle.vehicleType,
                },
            });

            const token = captain.generateAuthToken();
            const safeCaptain = captain.toObject();
            delete safeCaptain.password;

            return res.status(201).json({ token, captain: safeCaptain });
        } catch (err) {
            if (err.code === 11000) return res.status(400).json({ message: 'Captain already exist' });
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
        body('email').isEmail().withMessage('Please enter a valid email'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

            const { email, password } = req.body;
            const captain = await captainModel.findOne({ email }).select('+password');
            if (!captain) return res.status(401).json({ message: 'Invalid email or password' });

            const isMatch = await captain.comparePassword(password);
            if (!isMatch) return res.status(401).json({ message: 'Invalid email or password' });

            const token = captain.generateAuthToken();
            res.cookie('token', token);

            const safeCaptain = captain.toObject();
            delete safeCaptain.password;

            return res.status(200).json({ token, captain: safeCaptain });
        } catch (err) {
            return next(err);
        }
    }
);

app.get('/profile', authCaptain, (req, res) => {
    return res.status(200).json({ captain: req.captain });
});

app.get('/ratings', authCaptain, async (req, res, next) => {
    try {
        const { data } = await axios.get(
            `${RIDE_SERVICE_URL}/internal/rides/captain/${req.captain._id}?ratedOnly=true`,
            { headers: { 'x-internal-secret': INTERNAL_SECRET }, timeout: 8000 }
        );

        return res.status(200).json({
            rating: req.captain.rating || 5.0,
            totalRatings: req.captain.totalRatings || 0,
            reviews: data?.rides || [],
        });
    } catch (err) {
        return next(err);
    }
});

app.get('/stats', authCaptain, async (req, res, next) => {
    try {
        const { data } = await axios.get(
            `${RIDE_SERVICE_URL}/internal/rides/captain/${req.captain._id}?status=completed`,
            { headers: { 'x-internal-secret': INTERNAL_SECRET }, timeout: 8000 }
        );

        const completedRides = data?.rides || [];
        let earnedToday = 0;
        let totalMeters = 0;
        let totalDurationSec = 0;

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        completedRides.forEach((ride) => {
            const rideDate = ride.completedAt ? new Date(ride.completedAt) : new Date(ride.createdAt || now);
            if (rideDate >= startOfToday) {
                earnedToday += ride.fare || 0;
            }
            if (ride.distance && typeof ride.distance === 'number') {
                totalMeters += ride.distance;
            } else if (ride.fare) {
                totalMeters += Math.round((ride.fare / 12) * 1000);
            }
            if (ride.duration && typeof ride.duration === 'number') {
                totalDurationSec += ride.duration;
            } else if (ride.fare) {
                totalDurationSec += Math.round((ride.fare / 10) * 150);
            }
        });

        return res.status(200).json({
            earnedToday,
            totalJobs: completedRides.length,
            totalDistance: Number((totalMeters / 1000).toFixed(1)),
            hoursOnline: Number((totalDurationSec / 3600).toFixed(1)),
            rating: req.captain.rating || 5.0,
            totalRatings: req.captain.totalRatings || 0,
            vehicle: req.captain.vehicle,
            profilePicture: req.captain.profilePicture,
        });
    } catch (err) {
        return next(err);
    }
});

app.patch('/profile-picture', authCaptain, async (req, res, next) => {
    try {
        const { profilePicture } = req.body;
        if (!profilePicture || typeof profilePicture !== 'string') {
            return res.status(400).json({ message: 'Valid profile picture URL or image data is required' });
        }

        const captain = await captainModel.findByIdAndUpdate(
            req.captain._id,
            { profilePicture: profilePicture.trim() },
            { new: true }
        );
        return res.status(200).json({ message: 'Profile picture updated successfully', captain });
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

            const captain = await captainModel.findOne({ phone }).select('+phoneOtp +phoneOtpExpires +phoneOtpAttempts');
            if (!captain) {
                return res.status(404).json({
                    message: 'No captain account found with this phone number. Please log in with email.',
                });
            }

            const otp = generateOtp();
            captain.phoneOtp = await captainModel.hashPassword(otp);
            captain.phoneOtpExpires = new Date(Date.now() + 5 * 60 * 1000);
            captain.phoneOtpAttempts = 0;
            await captain.save();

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

            const captain = await captainModel.findOne({ phone }).select('+phoneOtp +phoneOtpExpires +phoneOtpAttempts');
            if (!captain || !captain.phoneOtp || !captain.phoneOtpExpires) {
                return res.status(400).json({ message: 'No active OTP found. Please request a new OTP.' });
            }
            if (captain.phoneOtpExpires < new Date()) {
                captain.phoneOtp = undefined;
                captain.phoneOtpExpires = undefined;
                captain.phoneOtpAttempts = 0;
                await captain.save();
                return res.status(400).json({ message: 'OTP has expired. Please request a new OTP.' });
            }
            if ((captain.phoneOtpAttempts || 0) >= 5) {
                captain.phoneOtp = undefined;
                captain.phoneOtpExpires = undefined;
                captain.phoneOtpAttempts = 0;
                await captain.save();
                return res.status(429).json({ message: 'Too many invalid attempts. Please request a new OTP.' });
            }

            const isValid = await bcrypt.compare(String(req.body.otp).trim(), captain.phoneOtp);
            if (!isValid) {
                captain.phoneOtpAttempts = (captain.phoneOtpAttempts || 0) + 1;
                await captain.save();
                return res.status(401).json({ message: 'Invalid OTP. Please try again.' });
            }

            captain.phoneOtp = undefined;
            captain.phoneOtpExpires = undefined;
            captain.phoneOtpAttempts = 0;
            await captain.save();

            const token = captain.generateAuthToken();
            res.cookie('token', token);
            const safeCaptain = captain.toObject();
            delete safeCaptain.phoneOtp;
            delete safeCaptain.phoneOtpExpires;
            delete safeCaptain.phoneOtpAttempts;
            return res.status(200).json({ token, captain: safeCaptain });
        } catch (err) {
            return next(err);
        }
    }
);

app.get('/logout', authCaptain, async (req, res, next) => {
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
app.get('/internal/auth/verify', requireInternalSecret, authCaptain, (req, res) => {
    return res.status(200).json({ captain: req.captain });
});

app.get('/internal/captains/search/nearby', requireInternalSecret, async (req, res, next) => {
    try {
        const ltd = req.query.ltd !== undefined ? Number(req.query.ltd) : undefined;
        const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
        const radius = req.query.radius !== undefined ? Number(req.query.radius) : 50;
        const searchRadius = Number.isFinite(radius) && radius > 2 ? radius : 50;

        let captains = [];
        if (Number.isFinite(ltd) && Number.isFinite(lng)) {
            try {
                captains = await captainModel.find({
                    location: {
                        $geoWithin: {
                            $centerSphere: [[ltd, lng], searchRadius / 6371],
                        },
                    },
                });
            } catch (err) {
                console.error('[Captain Service] $geoWithin error:', err.message);
            }
        }

        if (!captains.length) {
            captains = await captainModel.find({
                socketId: { $exists: true, $nin: [null, ''] },
            });
        }

        return res.status(200).json({ captains });
    } catch (err) {
        return next(err);
    }
});

app.get('/internal/captains/:id', requireInternalSecret, async (req, res, next) => {
    try {
        const captain = await captainModel.findById(req.params.id);
        if (!captain) return res.status(404).json({ message: 'Captain not found' });
        return res.status(200).json({ captain });
    } catch (err) {
        return next(err);
    }
});

app.patch('/internal/captains/:id/socket', requireInternalSecret, async (req, res, next) => {
    try {
        const { socketId } = req.body;
        const captain = await captainModel.findByIdAndUpdate(req.params.id, { socketId }, { new: true });
        if (!captain) return res.status(404).json({ message: 'Captain not found' });
        return res.status(200).json({ captain });
    } catch (err) {
        return next(err);
    }
});

app.patch('/internal/captains/:id/location', requireInternalSecret, async (req, res, next) => {
    try {
        const { location } = req.body;
        if (!location || location.ltd === undefined || location.lng === undefined) {
            return res.status(400).json({ message: 'Invalid location data' });
        }
        const captain = await captainModel.findByIdAndUpdate(
            req.params.id,
            { location: { ltd: location.ltd, lng: location.lng } },
            { new: true }
        );
        if (!captain) return res.status(404).json({ message: 'Captain not found' });
        return res.status(200).json({ captain });
    } catch (err) {
        return next(err);
    }
});

app.patch('/internal/captains/:id/rating', requireInternalSecret, async (req, res, next) => {
    try {
        const { rating, totalRatings } = req.body;
        const captain = await captainModel.findByIdAndUpdate(
            req.params.id,
            { rating, totalRatings },
            { new: true }
        );
        if (!captain) return res.status(404).json({ message: 'Captain not found' });
        return res.status(200).json({ captain });
    } catch (err) {
        return next(err);
    }
});

app.use((err, req, res, next) => {
    console.error('[Captain Service Error]', err);
    return res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
    console.log(`[Captain Service] Running on port ${PORT}`);
});
