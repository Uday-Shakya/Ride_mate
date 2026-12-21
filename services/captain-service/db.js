const mongoose = require('mongoose');
const dns = require('dns');

if (process.platform === 'win32') {
    try {
        dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
    } catch { /* ignore */ }
}

const RETRY_DELAY_MS = 10000;
let connectingPromise = null;
let retryTimer = null;
let listenersAttached = false;

function scheduleRetry(uri) {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
        retryTimer = null;
        if (mongoose.connection.readyState === 0) {
            connectToDb(uri);
        }
    }, RETRY_DELAY_MS);
    if (typeof retryTimer.unref === 'function') retryTimer.unref();
}

function attachListeners(uri) {
    if (listenersAttached) return;
    listenersAttached = true;

    mongoose.connection.on('connected', () => {
        if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }
        console.log('[DB] Connected');
    });
    mongoose.connection.on('error', (err) => {
        console.error('[DB] Connection error:', err.message);
    });
    mongoose.connection.on('disconnected', () => {
        console.warn('[DB] Disconnected. Scheduling retry...');
        scheduleRetry(uri);
    });
}

async function connectToDb(dbUri) {
    if (mongoose.connection.readyState === 1) return true;
    if (connectingPromise) return connectingPromise;
    if (!dbUri) {
        console.error('[DB] Connection URI is not set.');
        return false;
    }

    attachListeners(dbUri);

    connectingPromise = mongoose
        .connect(dbUri, {
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
            family: 4,
        })
        .then(() => true)
        .catch((err) => {
            console.error('[DB] Connection failed:', err.message);
            scheduleRetry(dbUri);
            return false;
        })
        .finally(() => {
            connectingPromise = null;
        });

    return connectingPromise;
}

function getDbStatus() {
    const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
    return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = { connectToDb, getDbStatus };
