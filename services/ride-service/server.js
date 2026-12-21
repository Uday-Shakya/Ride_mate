const crypto = require('crypto');
const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const axios = require('axios');
const mongoose = require('mongoose');
const { body, query, validationResult } = require('express-validator');

const { connectToDb, getDbStatus } = require('./db');
const rideModel = require('./models/ride.model');

const PORT = process.env.PORT || 3004;
const DB_URI = process.env.RIDE_DB_CONNECT || process.env.DB_CONNECT;
const USER_SERVICE_URL = (process.env.USER_SERVICE_URL || 'http://localhost:3001').replace(/\/+$/, '');
const CAPTAIN_SERVICE_URL = (process.env.CAPTAIN_SERVICE_URL || 'http://localhost:3002').replace(/\/+$/, '');
const MAPS_SERVICE_URL = (process.env.MAPS_SERVICE_URL || 'http://localhost:3003').replace(/\/+$/, '');
const API_GATEWAY_URL = (process.env.API_GATEWAY_URL || 'http://localhost:3000').replace(/\/+$/, '');
const INTERNAL_SECRET = process.env.INTERNAL_SERVICE_SECRET || 'ridemate-internal-secret';

const internalHeaders = { 'x-internal-secret': INTERNAL_SECRET };

const app = express();
app.use(cors());
app.use(express.json());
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
        const { data } = await axios.get(`${USER_SERVICE_URL}/internal/auth/verify`, {
            headers: { Authorization: `Bearer ${token}`, ...internalHeaders },
            timeout: 5000,
        });
        req.user = data.user;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized' });
    }
};

const authCaptain = async (req, res, next) => {
    const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Unauthorized' });

    try {
        const { data } = await axios.get(`${CAPTAIN_SERVICE_URL}/internal/auth/verify`, {
            headers: { Authorization: `Bearer ${token}`, ...internalHeaders },
            timeout: 5000,
        });
        req.captain = data.captain;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized' });
    }
};

const getOtp = (num = 6) => crypto.randomInt(10 ** (num - 1), 10 ** num).toString();

async function fetchUser(userId) {
    if (!userId) return null;
    try {
        const { data } = await axios.get(`${USER_SERVICE_URL}/internal/users/${userId}`, {
            headers: internalHeaders,
            timeout: 5000,
        });
        return data.user || null;
    } catch {
        return null;
    }
}

async function fetchCaptain(captainId) {
    if (!captainId) return null;
    try {
        const { data } = await axios.get(`${CAPTAIN_SERVICE_URL}/internal/captains/${captainId}`, {
            headers: internalHeaders,
            timeout: 5000,
        });
        return data.captain || null;
    } catch {
        return null;
    }
}

async function emitSocketEvent(socketId, event, data) {
    if (!socketId) return;
    try {
        await axios.post(
            `${API_GATEWAY_URL}/internal/emit`,
            { socketId, event, data },
            { headers: internalHeaders, timeout: 5000 }
        );
    } catch (err) {
        console.error(`[Ride Service] Failed to emit '${event}':`, err.message);
    }
}

async function computeFare(pickup, destination) {
    const { data: distanceTime } = await axios.get(`${MAPS_SERVICE_URL}/internal/distance-time`, {
        params: { origin: pickup, destination },
        headers: internalHeaders,
        timeout: 10000,
    });

    const baseFare = { auto: 30, car: 50, moto: 20 };
    const perKmRate = { auto: 10, car: 15, moto: 8 };
    const perMinuteRate = { auto: 2, car: 3, moto: 1.5 };

    const fare = {
        auto: Math.round(
            baseFare.auto + (distanceTime.distance.value / 1000) * perKmRate.auto + (distanceTime.duration.value / 60) * perMinuteRate.auto
        ),
        car: Math.round(
            baseFare.car + (distanceTime.distance.value / 1000) * perKmRate.car + (distanceTime.duration.value / 60) * perMinuteRate.car
        ),
        moto: Math.round(
            baseFare.moto + (distanceTime.distance.value / 1000) * perKmRate.moto + (distanceTime.duration.value / 60) * perMinuteRate.moto
        ),
    };

    return { fare, distanceTime };
}

async function hydrateRide(rideDoc, { includeUser = false, includeCaptain = false } = {}) {
    const ride = typeof rideDoc.toObject === 'function' ? rideDoc.toObject() : { ...rideDoc };
    const [user, captain] = await Promise.all([
        includeUser && ride.user ? fetchUser(ride.user) : null,
        includeCaptain && ride.captain ? fetchCaptain(ride.captain) : null,
    ]);
    if (includeUser && user) ride.user = user;
    if (includeCaptain && captain) ride.captain = captain;
    return ride;
}

app.get('/health', (req, res) => {
    const db = getDbStatus();
    return res.status(db === 'connected' ? 200 : 503).json({
        service: 'ride-service',
        status: db === 'connected' ? 'ok' : 'degraded',
        db,
    });
});

app.get(
    '/get-fare',
    authUser,
    query('pickup').isString().isLength({ min: 3 }).withMessage('Invalid pickup address'),
    query('destination').isString().isLength({ min: 3 }).withMessage('Invalid destination address'),
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        try {
            const { fare } = await computeFare(req.query.pickup, req.query.destination);
            return res.status(200).json(fare);
        } catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
);

app.post(
    '/create',
    authUser,
    body('pickup').isString().isLength({ min: 3 }).withMessage('Invalid pickup address'),
    body('destination').isString().isLength({ min: 3 }).withMessage('Invalid destination address'),
    body('vehicleType').isString().isLength({ min: 3 }).withMessage('Invalid vehicle type'),
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        const { pickup, destination, vehicleType } = req.body;

        try {
            const { fare, distanceTime } = await computeFare(pickup, destination);
            const ride = await rideModel.create({
                user: req.user._id,
                pickup,
                destination,
                vehicleType,
                otp: getOtp(6),
                fare: fare[vehicleType],
                distance: distanceTime.distance.value,
                duration: distanceTime.duration.value,
            });

            res.status(201).json(ride);

            // Dispatch to nearby captains asynchronously via maps-service + captain-service + api-gateway
            (async () => {
                try {
                    let coords = {};
                    try {
                        const coordRes = await axios.get(`${MAPS_SERVICE_URL}/internal/coordinates`, {
                            params: { address: pickup },
                            headers: internalHeaders,
                            timeout: 6000,
                        });
                        coords = coordRes.data || {};
                    } catch (coordErr) {
                        console.warn('[Ride Dispatch] Geocode fallback:', coordErr.message);
                    }

                    const { data: nearbyData } = await axios.get(`${CAPTAIN_SERVICE_URL}/internal/captains/search/nearby`, {
                        params: { ltd: coords.ltd, lng: coords.lng, radius: 10 },
                        headers: internalHeaders,
                        timeout: 6000,
                    });

                    const captains = nearbyData?.captains || [];
                    const ridePayload = ride.toObject();
                    ridePayload.user = req.user;
                    ridePayload.otp = '';

                    await Promise.all(
                        captains
                            .filter((c) => c.socketId)
                            .map((c) => emitSocketEvent(c.socketId, 'new-ride', ridePayload))
                    );
                } catch (dispatchErr) {
                    console.error('[Ride Dispatch Error]:', dispatchErr.message);
                }
            })();
        } catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
);

app.post('/confirm', authCaptain, body('rideId').isMongoId().withMessage('Invalid ride id'), async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
        const updated = await rideModel
            .findOneAndUpdate(
                { _id: req.body.rideId },
                { status: 'accepted', captain: req.captain._id },
                { new: true }
            )
            .select('+otp');

        if (!updated) return res.status(404).json({ message: 'Ride not found' });

        const ride = await hydrateRide(updated, { includeUser: true });
        ride.captain = req.captain;

        await emitSocketEvent(ride.user?.socketId, 'ride-confirmed', ride);
        return res.status(200).json(ride);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

app.get(
    '/start-ride',
    authCaptain,
    query('rideId').isMongoId().withMessage('Invalid ride id'),
    query('otp').isString().isLength({ min: 6, max: 6 }).withMessage('Invalid OTP'),
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        try {
            const rideDoc = await rideModel.findById(req.query.rideId).select('+otp');
            if (!rideDoc) return res.status(404).json({ message: 'Ride not found' });
            if (rideDoc.status !== 'accepted') return res.status(400).json({ message: 'Ride not accepted' });
            if (rideDoc.otp !== req.query.otp) return res.status(400).json({ message: 'Invalid OTP' });

            rideDoc.status = 'ongoing';
            await rideDoc.save();

            const ride = await hydrateRide(rideDoc, { includeUser: true });
            ride.captain = req.captain;

            await emitSocketEvent(ride.user?.socketId, 'ride-started', ride);
            return res.status(200).json(ride);
        } catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
);

app.post('/end-ride', authCaptain, body('rideId').isMongoId().withMessage('Invalid ride id'), async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
        const rideDoc = await rideModel
            .findOne({ _id: req.body.rideId, captain: req.captain._id })
            .select('+otp');
        if (!rideDoc) return res.status(404).json({ message: 'Ride not found' });
        if (rideDoc.status !== 'ongoing') return res.status(400).json({ message: 'Ride not ongoing' });

        rideDoc.status = 'completed';
        rideDoc.completedAt = new Date();
        await rideDoc.save();

        const ride = await hydrateRide(rideDoc, { includeUser: true });
        ride.captain = req.captain;

        await emitSocketEvent(ride.user?.socketId, 'ride-ended', ride);
        return res.status(200).json(ride);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

const rateCaptainHandler = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { rideId, rating, feedback } = req.body;
    const numericRating = Number(rating);

    try {
        const ride = await rideModel.findOne({ _id: rideId, user: req.user._id });
        if (!ride) return res.status(404).json({ message: 'Ride not found or unauthorized' });
        if (!ride.captain) return res.status(400).json({ message: 'No captain assigned to this ride' });

        ride.rating = numericRating;
        ride.feedback = feedback ? String(feedback).trim() : '';
        ride.ratedAt = new Date();
        await ride.save();

        const captainId = ride.captain;
        const stats = await rideModel.aggregate([
            {
                $match: {
                    captain: new mongoose.Types.ObjectId(captainId),
                    rating: { $exists: true, $ne: null },
                },
            },
            {
                $group: {
                    _id: '$captain',
                    avgRating: { $avg: '$rating' },
                    totalRatings: { $sum: 1 },
                },
            },
        ]);

        const avgRating = stats.length > 0 ? parseFloat(stats[0].avgRating.toFixed(1)) : numericRating;
        const totalRatings = stats.length > 0 ? stats[0].totalRatings : 1;

        const { data: capData } = await axios.patch(
            `${CAPTAIN_SERVICE_URL}/internal/captains/${captainId}/rating`,
            { rating: avgRating, totalRatings },
            { headers: internalHeaders, timeout: 6000 }
        );
        const updatedCaptain = capData?.captain;

        if (updatedCaptain?.socketId) {
            await emitSocketEvent(updatedCaptain.socketId, 'rating-received', {
                rideId: ride._id,
                rating: numericRating,
                feedback: ride.feedback,
                captainRating: updatedCaptain.rating,
                totalRatings: updatedCaptain.totalRatings,
            });
        }

        return res.status(200).json({
            message: 'Captain rated successfully',
            ride,
            captain: updatedCaptain
                ? {
                      _id: updatedCaptain._id,
                      fullname: updatedCaptain.fullname,
                      rating: updatedCaptain.rating,
                      totalRatings: updatedCaptain.totalRatings,
                  }
                : null,
        });
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
};

const ratingValidators = [
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('feedback').optional().isString().withMessage('Feedback must be a string'),
];

app.post('/rate-captain', authUser, ratingValidators, rateCaptainHandler);
app.post('/rate', authUser, ratingValidators, rateCaptainHandler);

app.get('/latest-unrated', authUser, async (req, res) => {
    try {
        const latestCompletedRide = await rideModel
            .findOne({
                user: req.user._id,
                status: 'completed',
                captain: { $exists: true, $ne: null },
            })
            .sort({ _id: -1 });

        if (!latestCompletedRide || latestCompletedRide.rating != null) {
            return res.status(200).json(null);
        }

        const hydrated = await hydrateRide(latestCompletedRide, { includeCaptain: true });
        return res.status(200).json(hydrated);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

app.get('/user-rides', authUser, async (req, res) => {
    try {
        const includeAll = req.query.includeAll === 'true';
        const parsedLimit = parseInt(req.query.limit, 10);
        const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 50) : includeAll ? 50 : 10;

        const filter = { user: req.user._id };
        if (!includeAll) {
            filter.captain = { $exists: true, $ne: null };
        }

        const docs = await rideModel.find(filter).sort({ _id: -1 }).limit(limit);
        const captainIds = Array.from(new Set(docs.map((r) => r.captain?.toString()).filter(Boolean)));

        const captainMap = {};
        await Promise.all(
            captainIds.map(async (id) => {
                const cap = await fetchCaptain(id);
                if (cap) captainMap[id] = cap;
            })
        );

        const rides = docs.map((doc) => {
            const obj = doc.toObject();
            if (obj.captain && captainMap[obj.captain.toString()]) {
                obj.captain = captainMap[obj.captain.toString()];
            }
            return obj;
        });

        return res.status(200).json(rides);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// Internal endpoint used by captain-service for /stats and /ratings
app.get('/internal/rides/captain/:captainId', requireInternalSecret, async (req, res) => {
    try {
        const filter = { captain: req.params.captainId };
        if (req.query.status) {
            filter.status = req.query.status;
        }
        if (req.query.ratedOnly === 'true') {
            filter.rating = { $exists: true, $ne: null };
        }

        const docs = await rideModel.find(filter).sort({ ratedAt: -1, _id: -1 }).limit(100);
        if (req.query.ratedOnly === 'true') {
            const userIds = Array.from(new Set(docs.map((r) => r.user?.toString()).filter(Boolean)));
            const userMap = {};
            await Promise.all(
                userIds.map(async (id) => {
                    const u = await fetchUser(id);
                    if (u) userMap[id] = u;
                })
            );
            const rides = docs.map((d) => {
                const obj = d.toObject();
                const u = obj.user ? userMap[obj.user.toString()] : null;
                return {
                    rideId: obj._id,
                    rating: obj.rating,
                    feedback: obj.feedback || '',
                    ratedAt: obj.ratedAt,
                    pickup: obj.pickup,
                    destination: obj.destination,
                    fare: obj.fare,
                    passengerName: u?.fullname
                        ? `${u.fullname.firstname || ''} ${u.fullname.lastname || ''}`.trim()
                        : 'Passenger',
                };
            });
            return res.status(200).json({ rides });
        }

        return res.status(200).json({ rides: docs });
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

app.use((err, req, res, next) => {
    console.error('[Ride Service Error]', err);
    return res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
    console.log(`[Ride Service] Running on port ${PORT}`);
});
