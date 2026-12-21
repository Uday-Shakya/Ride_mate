const captainController = require('../controller/captain.controller');
const express = require('express');
const router = express.Router();
const {body} = require('express-validator');
const authMiddleware = require('../middleware/auth.middleware');


router.post('/register', [
    body('fullname.firstname').isLength({min: 3}).withMessage('First name must be at least 3 characters long'),
    body('fullname.lastname').optional({ checkFalsy: true }).isLength({min: 1}).withMessage('Last name must be at least 1 character long'),
    body('email').isEmail().withMessage('Please enter a valid email'),
    body('password').isLength({min: 6}).withMessage('Password must be at least 6 characters long'),
    body('vehicle.color').isLength({min: 3}).withMessage('Color must be at least 3 characters long'),
    body('vehicle.plate').isLength({min: 3}).withMessage('Plate must be at least 3 characters long'),
    body('vehicle.capacity').isInt({min: 1}).withMessage('Capacity must be at least 1'),
    body('vehicle.vehicleType').isIn(['car', 'motorcycle', 'auto', 'moto']).withMessage('Invalid vehicle type')
], 
captainController.registerCaptain
)

router.post('/login', [
    body('email').isEmail().withMessage('Please enter a valid email'),
    body('password').isLength({min: 6}).withMessage('Password must be at least 6 characters long')
],
 captainController.loginCaptain
)

router.post('/phone/send-otp', [
    body('phone').isString().isLength({ min: 10 }).withMessage('Please enter a valid phone number'),
], captainController.sendPhoneOtp);

router.post('/phone/verify-otp', [
    body('phone').isString().isLength({ min: 10 }).withMessage('Please enter a valid phone number'),
    body('otp').isString().isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
], captainController.verifyPhoneOtp);
router.get('/profile', authMiddleware.authCaptain,captainController.getCaptainProfile);
router.get('/ratings', authMiddleware.authCaptain, captainController.getCaptainRatings);
router.get('/stats', authMiddleware.authCaptain, captainController.getCaptainStats);
router.patch('/profile-picture', authMiddleware.authCaptain, captainController.updateProfilePicture);

router.get('/logout', authMiddleware.authCaptain,captainController.logoutCaptain);

module.exports = router;