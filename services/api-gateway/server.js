const http = require('http');
const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const { createProxyMiddleware } = require('http-proxy-middleware');
const socketIo = require('socket.io');

const PORT = process.env.PORT || 3000;
const USER_SERVICE_URL = (process.env.USER_SERVICE_URL || 'http://localhost:3001').replace(/\/+$/, '');
const CAPTAIN_SERVICE_URL = (process.env.CAPTAIN_SERVICE_URL || 'http://localhost:3002').replace(/\/+$/, '');
const MAPS_SERVICE_URL = (process.env.MAPS_SERVICE_URL || 'http://localhost:3003').replace(/\/+$/, '');
const RIDE_SERVICE_URL = (process.env.RIDE_SERVICE_URL || 'http://localhost:3004').replace(/\/+$/, '');
const INTERNAL_SECRET = process.env.INTERNAL_SERVICE_SECRET || 'ridemate-internal-secret';

const defaultOrigins = [
    'http://localhost:5173',
    'http://localhost:4173',
    'http://localhost:3000',
];
const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins]));

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
};

const app = express();
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.get('/', (req, res) => {
    res.json({
        service: 'ridemate-api-gateway',
        status: 'ok',
        routes: {
            users: '/users',
            captains: '/captains',
            maps: '/maps',
            rides: '/rides',
        },
    });
});

app.get('/health', async (req, res) => {
    const targets = {
        userService: USER_SERVICE_URL,
        captainService: CAPTAIN_SERVICE_URL,
        mapsService: MAPS_SERVICE_URL,
        rideService: RIDE_SERVICE_URL,
    };

    const results = {};
    let allHealthy = true;

    await Promise.all(
        Object.entries(targets).map(async ([name, url]) => {
            try {
                const { data } = await axios.get(`${url}/health`, { timeout: 3000 });
                results[name] = data;
                if (data?.status && data.status !== 'ok') allHealthy = false;
            } catch (err) {
                allHealthy = false;
                results[name] = { status: 'unreachable', error: err.message };
            }
        })
    );

    return res.status(allHealthy ? 200 : 503).json({
        status: allHealthy ? 'ok' : 'degraded',
        gateway: 'ok',
        services: results,
    });
});

const makeProxy = (target, name) =>
    createProxyMiddleware({
        target,
        changeOrigin: true,
        proxyTimeout: 25000,
        timeout: 25000,
        on: {
            error: (err, req, res) => {
                console.error(`[Gateway] Proxy error for ${name}:`, err.message);
                if (!res.headersSent && typeof res.status === 'function') {
                    res.status(502).json({
                        message: `${name} is temporarily unavailable`,
                    });
                }
            },
        },
    });

// Proxy routes mounted BEFORE express.json() so request bodies stream through intact
app.use('/users', makeProxy(USER_SERVICE_URL, 'user-service'));
app.use('/captains', makeProxy(CAPTAIN_SERVICE_URL, 'captain-service'));
app.use('/maps', makeProxy(MAPS_SERVICE_URL, 'maps-service'));
app.use('/rides', makeProxy(RIDE_SERVICE_URL, 'ride-service'));

const server = http.createServer(app);

const io = socketIo(server, {
    cors: {
        origin: corsOptions.origin,
        methods: ['GET', 'POST'],
        credentials: true,
    },
});

io.on('connection', (socket) => {
    console.log(`[Gateway Socket] Connected: ${socket.id}`);

    socket.on('join', async (data) => {
        const { userId, userType } = data || {};
        if (!userId) return;

        try {
            if (userType === 'user') {
                await axios.patch(
                    `${USER_SERVICE_URL}/internal/users/${userId}/socket`,
                    { socketId: socket.id },
                    { headers: { 'x-internal-secret': INTERNAL_SECRET }, timeout: 5000 }
                );
            } else if (userType === 'captain') {
                await axios.patch(
                    `${CAPTAIN_SERVICE_URL}/internal/captains/${userId}/socket`,
                    { socketId: socket.id },
                    { headers: { 'x-internal-secret': INTERNAL_SECRET }, timeout: 5000 }
                );
            }
        } catch (err) {
            console.error(`[Gateway Socket] Failed to update socketId (${userType}):`, err.message);
        }
    });

    socket.on('update-location-captain', async (data) => {
        const { userId, location } = data || {};
        if (!userId || !location || location.ltd === undefined || location.lng === undefined) {
            return socket.emit('error', { message: 'Invalid location data' });
        }

        try {
            await axios.patch(
                `${CAPTAIN_SERVICE_URL}/internal/captains/${userId}/location`,
                { location: { ltd: location.ltd, lng: location.lng } },
                { headers: { 'x-internal-secret': INTERNAL_SECRET }, timeout: 5000 }
            );
        } catch (err) {
            console.error('[Gateway Socket] Failed to update captain location:', err.message);
        }
    });

    socket.on('disconnect', () => {
        console.log(`[Gateway Socket] Disconnected: ${socket.id}`);
    });
});

// Internal endpoint used by ride-service to emit real-time socket events
app.post('/internal/emit', express.json(), (req, res) => {
    if (req.headers['x-internal-secret'] !== INTERNAL_SECRET) {
        return res.status(403).json({ message: 'Forbidden' });
    }

    const { socketId, event, data } = req.body || {};
    if (!socketId || !event) {
        return res.status(400).json({ message: 'socketId and event are required' });
    }

    io.to(socketId).emit(event, data);
    return res.status(200).json({ emitted: true });
});

app.use((err, req, res, next) => {
    if (err && err.message && err.message.startsWith('Origin ') && err.message.includes('CORS')) {
        return res.status(403).json({ message: err.message });
    }
    console.error('[Gateway Error]', err);
    return res.status(err.status || 500).json({ message: err.message || 'Internal gateway error' });
});

server.listen(PORT, () => {
    console.log(`[API Gateway] Running on port ${PORT}`);
    console.log(`  /users    -> ${USER_SERVICE_URL}`);
    console.log(`  /captains -> ${CAPTAIN_SERVICE_URL}`);
    console.log(`  /maps     -> ${MAPS_SERVICE_URL}`);
    console.log(`  /rides    -> ${RIDE_SERVICE_URL}`);
});
