const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const axios = require('axios');
const { query, validationResult } = require('express-validator');

const PORT = process.env.PORT || 3003;
const USER_SERVICE_URL = (process.env.USER_SERVICE_URL || 'http://localhost:3001').replace(/\/+$/, '');
const INTERNAL_SECRET = process.env.INTERNAL_SERVICE_SECRET || 'ridemate-internal-secret';

const app = express();
app.use(cors());
app.use(express.json());
app.use(cookieParser());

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
            headers: {
                Authorization: `Bearer ${token}`,
                'x-internal-secret': INTERNAL_SECRET,
            },
            timeout: 5000,
        });
        req.user = data.user;
        return next();
    } catch {
        return res.status(401).json({ message: 'Unauthorized' });
    }
};

const getApiKey = () => process.env.GEOAPIFY_API_KEY || process.env.GOOGLE_MAPS_API;

async function getAddressCoordinates(address) {
    if (!address) throw new Error('Address is required');

    const coordMatch = String(address).trim().match(/^(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)$/);
    if (coordMatch) {
        return { ltd: parseFloat(coordMatch[1]), lng: parseFloat(coordMatch[3]) };
    }

    const apiKey = getApiKey();
    if (!apiKey) throw new Error('GEOAPIFY_API_KEY is missing');

    const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(address)}&apiKey=${apiKey}`;
    const { data } = await axios.get(url, { timeout: 8000 });
    if (data?.features?.length > 0) {
        const feature = data.features[0];
        return {
            ltd: feature.properties?.lat ?? feature.geometry?.coordinates[1],
            lng: feature.properties?.lon ?? feature.geometry?.coordinates[0],
        };
    }
    throw new Error('Unable to fetch coordinates');
}

async function getDistanceTime(origin, destination) {
    if (!origin || !destination) throw new Error('Origin and destination are required');

    const apiKey = getApiKey();
    if (!apiKey) throw new Error('GEOAPIFY_API_KEY is missing');

    const originCoords = await getAddressCoordinates(origin);
    const destCoords = await getAddressCoordinates(destination);

    const url = `https://api.geoapify.com/v1/routing?waypoints=${originCoords.ltd},${originCoords.lng}|${destCoords.ltd},${destCoords.lng}&mode=drive&apiKey=${apiKey}`;
    const { data } = await axios.get(url, { timeout: 8000 });

    if (data?.features?.length > 0) {
        const properties = data.features[0].properties;
        const distanceMeters = Math.round(properties.distance);
        const durationSeconds = Math.round(properties.time);

        return {
            distance: { text: `${(distanceMeters / 1000).toFixed(1)} km`, value: distanceMeters },
            duration: { text: `${Math.round(durationSeconds / 60)} mins`, value: durationSeconds },
            status: 'OK',
        };
    }
    throw new Error('No routes found');
}

async function getAutoCompleteSuggestions(input) {
    if (!input) throw new Error('Input is required');

    const apiKey = getApiKey();
    if (!apiKey) throw new Error('GEOAPIFY_API_KEY is missing');

    const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(input)}&apiKey=${apiKey}`;
    const { data } = await axios.get(url, { timeout: 8000 });

    if (data?.features) {
        return data.features.map((f) => f.properties?.formatted).filter(Boolean);
    }
    throw new Error('Unable to fetch suggestions');
}

app.get('/health', (req, res) => {
    return res.status(200).json({
        service: 'maps-service',
        status: 'ok',
        geoapifyConfigured: Boolean(getApiKey()),
    });
});

app.get('/get-coordinates', query('address').isString().isLength({ min: 3 }), authUser, async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
        const coordinates = await getAddressCoordinates(req.query.address);
        return res.status(200).json(coordinates);
    } catch (err) {
        console.error('[Maps Service] Geocode error:', err.message);
        return res.status(404).json({ message: 'Coordinates not found' });
    }
});

app.get(
    '/get-distance-time',
    query('origin').isString().isLength({ min: 3 }),
    query('destination').isString().isLength({ min: 3 }),
    authUser,
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

        try {
            const distanceTime = await getDistanceTime(req.query.origin, req.query.destination);
            return res.status(200).json(distanceTime);
        } catch (err) {
            console.error('[Maps Service] Routing error:', err.message);
            return res.status(500).json({ message: 'Internal server error' });
        }
    }
);

app.get('/get-suggestions', query('input').isString().isLength({ min: 3 }), authUser, async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
        const suggestions = await getAutoCompleteSuggestions(req.query.input);
        return res.status(200).json(suggestions);
    } catch (err) {
        console.error('[Maps Service] Autocomplete error:', err.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
});

// Internal service-to-service endpoints
app.get('/internal/coordinates', requireInternalSecret, async (req, res) => {
    try {
        const coordinates = await getAddressCoordinates(req.query.address);
        return res.status(200).json(coordinates);
    } catch (err) {
        return res.status(404).json({ message: err.message });
    }
});

app.get('/internal/distance-time', requireInternalSecret, async (req, res) => {
    try {
        const distanceTime = await getDistanceTime(req.query.origin, req.query.destination);
        return res.status(200).json(distanceTime);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`[Maps Service] Running on port ${PORT}`);
});
