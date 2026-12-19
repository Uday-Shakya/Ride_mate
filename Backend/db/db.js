const mongoose = require('mongoose');
const dns = require('dns');

// Fix for Node c-ares querySrv ECONNREFUSED on Windows with MongoDB Atlas SRV strings
if (process.platform === 'win32') {
    try {
        dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
    } catch (err) {
        console.warn('Failed to configure custom DNS servers:', err.message);
    }
}

const RETRY_DELAY_MS = 10000;
let connectingPromise = null;
let retryTimer = null;
let listenersAttached = false;

function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
        retryTimer = null;
        if (mongoose.connection.readyState === 0) {
            connectToDb();
        }
    }, RETRY_DELAY_MS);
    if (typeof retryTimer.unref === 'function') {
        retryTimer.unref();
    }
}

function attachConnectionListeners() {
    if (listenersAttached) return;
    listenersAttached = true;

    mongoose.connection.on('connected', () => {
        if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }
        console.log('Connected to DB');
    });

    mongoose.connection.on('error', (err) => {
        console.error('Database connection error:', err.message);
    });

    mongoose.connection.on('disconnected', () => {
        console.warn('Database disconnected. Scheduling reconnect...');
        scheduleRetry();
    });
}

async function connectToDb() {
    if (mongoose.connection.readyState === 1) {
        return true;
    }
    if (connectingPromise) {
        return connectingPromise;
    }

    const dbUri = process.env.DB_CONNECT;
    if (!dbUri) {
        console.error('Database connection error: DB_CONNECT environment variable is not set.');
        return false;
    }

    attachConnectionListeners();

    connectingPromise = mongoose
        .connect(dbUri, {
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
            family: 4,
        })
        .then(() => true)
        .catch((err) => {
            console.error('Database connection error:', err.message);
            scheduleRetry();
            return false;
        })
        .finally(() => {
            connectingPromise = null;
        });

    return connectingPromise;
}

async function ensureDbConnected() {
    if (mongoose.connection.readyState === 1) {
        return true;
    }
    if (connectingPromise) {
        return connectingPromise;
    }
    if (retryTimer) {
        return false;
    }
    return connectToDb();
}

function getDbStatus() {
    const states = {
        0: 'disconnected',
        1: 'connected',
        2: 'connecting',
        3: 'disconnecting',
    };
    return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = connectToDb;
module.exports.connectToDb = connectToDb;
module.exports.ensureDbConnected = ensureDbConnected;
module.exports.getDbStatus = getDbStatus;
