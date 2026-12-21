const express = require('express');
const router = express.Router();
const {body} = require('express-validator');
const userController = require('../controller/user.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.post('/register',[ 
    body('email').isEmail().withMessage('Invalid Email'),
body('fullname.firstname').isLength({ min : 3 }).withMessage('First Name must be at leat 3 characterers long'),
    body('password').isLength({min: 6}).withMessage('Password must be at least 6 characters long'),
],
userController.registerUser
)
router.post('/login', [
    body('email').isEmail().withMessage('Invalid Email'),
    body('password').isLength({min: 6}).withMessage('Password must be at least 6 characters long'),
],
userController.loginUser
)

router.post('/phone/send-otp', [
    body('phone').isString().isLength({ min: 10 }).withMessage('Please enter a valid phone number'),
], userController.sendPhoneOtp)

router.post('/phone/verify-otp', [
    body('phone').isString().isLength({ min: 10 }).withMessage('Please enter a valid phone number'),
    body('otp').isString().isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
], userController.verifyPhoneOtp)
const profileUpdateValidators = [
    body('email').isEmail().withMessage('Invalid Email'),
    body('fullname.firstname').isLength({ min: 3 }).withMessage('First Name must be at least 3 characters long'),
    body('fullname.lastname').optional({ checkFalsy: true }).isLength({ min: 3 }).withMessage('Last Name must be at least 3 characters long'),
    body('newPassword').optional({ checkFalsy: true }).isLength({ min: 6 }).withMessage('New password must be at least 6 characters long'),
    body('currentPassword').optional({ checkFalsy: true }).isString().withMessage('Invalid current password'),
];

router.get('/profile', authMiddleware.authUser, userController.getUserProfile)
router.patch('/profile', authMiddleware.authUser, profileUpdateValidators, userController.updateUserProfile)
router.put('/profile', authMiddleware.authUser, profileUpdateValidators, userController.updateUserProfile)
router.patch('/profile-picture', authMiddleware.authUser, userController.updateUserProfilePicture)
router.get('/logout', authMiddleware.authUser, userController.logoutUser)

module.exports = router;