const dotenv = require('dotenv');
dotenv.config();
const express = require('express');
const cors = require('cors');
const { corsOptions } = require('./config/cors');
const app = express();
const cookieparser = require('cookie-parser');
const connectToDb = require('./db/db');
const userRoutes = require('./routes/user.routes');
const captainRoutes = require('./routes/captain.routes');
const mapsRoutes = require('./routes/maps.routes');
const rideRoutes = require('./routes/ride.routes');

connectToDb();

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({extended: true}));
app.use(cookieparser());


app.get('/', (req, res) => {
    res.send('Hello World');
});

app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.use('/users', userRoutes);
app.use('/captains', captainRoutes);
app.use('/maps', mapsRoutes);
app.use('/rides', rideRoutes);

app.use((err, req, res, next) => {
    if (err && err.message && err.message.startsWith('Origin ') && err.message.includes('CORS')) {
        return res.status(403).json({ message: err.message });
    }
    console.error('[Server Error]', err);
    return res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

module.exports = app;