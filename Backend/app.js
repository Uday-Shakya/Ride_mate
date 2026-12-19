const dotenv = require('dotenv');
dotenv.config();
const express = require('express');
const cors = require('cors');
const { corsOptions } = require('./config/cors');
const app = express();
const cookieparser = require('cookie-parser');
const { connectToDb, ensureDbConnected, getDbStatus } = require('./db/db');
const userRoutes = require('./routes/user.routes');
const captainRoutes = require('./routes/captain.routes');
const mapsRoutes = require('./routes/maps.routes');
const rideRoutes = require('./routes/ride.routes');

connectToDb();

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(cookieparser());


app.get('/', (req, res) => {
    res.send('Hello World');
});

app.get('/health', (req, res) => {
    const dbStatus = getDbStatus();
    res.status(dbStatus === 'connected' ? 200 : 503).json({
        status: dbStatus === 'connected' ? 'ok' : 'degraded',
        db: dbStatus,
    });
});

async function requireDbConnection(req, res, next) {
    const ready = await ensureDbConnected();
    if (!ready) {
        return res.status(503).json({
            message: 'Database connection unavailable. Please try again in a moment.',
        });
    }
    return next();
}

app.use('/users', requireDbConnection, userRoutes);
app.use('/captains', requireDbConnection, captainRoutes);
app.use('/maps', mapsRoutes);
app.use('/rides', requireDbConnection, rideRoutes);

app.use((err, req, res, next) => {
    if (err && err.message && err.message.startsWith('Origin ') && err.message.includes('CORS')) {
        return res.status(403).json({ message: err.message });
    }
    console.error('[Server Error]', err);
    return res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

module.exports = app;