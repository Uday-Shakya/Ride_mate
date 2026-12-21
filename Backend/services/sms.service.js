const crypto = require('crypto');
const axios = require('axios');

function normalizePhone(rawPhone) {
    if (!rawPhone || typeof rawPhone !== 'string') return null;
    const cleaned = rawPhone.replace(/[\s\-().]/g, '');
    if (/^\d{10}$/.test(cleaned)) {
        return `+91${cleaned}`;
    }
    if (/^\+\d{10,15}$/.test(cleaned)) {
        return cleaned;
    }
    if (/^\d{11,15}$/.test(cleaned)) {
        return `+${cleaned}`;
    }
    return null;
}

function generateOtp() {
    return crypto.randomInt(100000, 999999).toString();
}

async function sendOtpSms(phone, otp) {
    const accountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const fromNumber = (process.env.TWILIO_PHONE_NUMBER || '').trim();

    if (accountSid && authToken && fromNumber) {
        const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
        const params = new URLSearchParams({
            To: phone,
            From: fromNumber,
            Body: `Your RideMate login OTP is ${otp}. It is valid for 5 minutes.`,
        });

        try {
            await axios.post(
                `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
                params.toString(),
                {
                    headers: {
                        Authorization: `Basic ${auth}`,
                        'Content-Type': 'application/x-www-form-urlencoded',
                    },
                    timeout: 10000,
                }
            );
        } catch (err) {
            const twilioMsg = err.response?.data?.message || err.message;
            console.error('[Twilio SMS Error]:', twilioMsg);
            const smsError = new Error(`SMS delivery failed: ${twilioMsg}`);
            smsError.status = 502;
            throw smsError;
        }

        return { sent: true, mode: 'sms' };
    }

    console.log(`[OTP DEV] Phone: ${phone} | OTP: ${otp}`);
    return {
        sent: true,
        mode: 'dev',
        devOtp: process.env.NODE_ENV === 'production' ? undefined : otp,
    };
}

module.exports = { normalizePhone, generateOtp, sendOtpSms };
