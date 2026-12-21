import React, { useContext, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { UserDataContext } from '../context/UserContext'
import DarkModeToggle from '../components/DarkModeToggle'
import RateCaptainModal from '../components/RateCaptainModal'
import ChangeProfilePictureModal from '../components/ChangeProfilePictureModal'
import { DEFAULT_AVATAR } from '../utils/avatars'
import { getVehicleImage, getVehicleLabel } from '../utils/vehicleImages'

const STATUS_BADGES = {
  completed: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  ongoing: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
  accepted: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30',
  pending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
  cancelled: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
}

const MENU_ITEMS = [
  { id: 'help', label: 'Help', icon: 'ri-question-line' },
  { id: 'payment', label: 'Payment', icon: 'ri-bank-card-line' },
  { id: 'rides', label: 'My Rides', icon: 'ri-history-line' },
  { id: 'safety', label: 'Safety', icon: 'ri-shield-check-line' },
  { id: 'refer', label: 'Refer and Earn', subtitle: 'Get ₹50', icon: 'ri-gift-line' },
  { id: 'rewards', label: 'My Rewards', icon: 'ri-award-line' },
  { id: 'pass', label: 'Power Pass', icon: 'ri-ticket-2-line' },
  { id: 'coins', label: 'RideMate Coins', icon: 'ri-coin-line' },
  { id: 'notifications', label: 'Notifications', icon: 'ri-notification-3-line' },
  { id: 'claims', label: 'Claims', icon: 'ri-shield-line' },
  { id: 'settings', label: 'Settings', icon: 'ri-settings-3-line' },
]

const SUBVIEW_TITLES = {
  'edit-profile': 'Edit Profile',
  settings: 'Account Settings',
  rides: 'My Rides',
  help: 'Help & Support',
  payment: 'Payment Methods',
  safety: 'Safety Toolkit',
  refer: 'Refer and Earn',
  rewards: 'My Rewards',
  pass: 'Power Pass',
  coins: 'RideMate Coins',
  notifications: 'Notifications',
  claims: 'Ride Claims & Coverage',
}

const UserSettings = ({ initialView = 'menu' }) => {
  const { user, setUser } = useContext(UserDataContext)

  const [activeView, setActiveView] = useState(initialView)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [showPasswordFields, setShowPasswordFields] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')

  const [rides, setRides] = useState([])
  const [ridesLoading, setRidesLoading] = useState(false)
  const [ridesError, setRidesError] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [ratingRide, setRatingRide] = useState(null)
  const [showRatingModal, setShowRatingModal] = useState(false)

  const [defaultPayment, setDefaultPayment] = useState(() => localStorage.getItem('ridemate_default_payment') || 'upi')
  const [notifyRideUpdates, setNotifyRideUpdates] = useState(() => localStorage.getItem('ridemate_notify_rides') !== 'false')
  const [notifyOffers, setNotifyOffers] = useState(() => localStorage.getItem('ridemate_notify_offers') !== 'false')
  const [copiedReferral, setCopiedReferral] = useState(false)
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false)

  useEffect(() => {
    setActiveView(initialView)
  }, [initialView])

  useEffect(() => {
    setFirstName(user?.fullname?.firstname || user?.fullName?.firstName || '')
    setLastName(user?.fullname?.lastname || user?.fullName?.lastName || '')
    setEmail(user?.email || '')
    setPhone(user?.phone || '')
  }, [user])

  const fetchPreviousRides = async () => {
    setRidesLoading(true)
    setRidesError('')
    try {
      const token = localStorage.getItem('token')
      const response = await axios.get(
        `${import.meta.env.VITE_BASE_URL}/rides/user-rides?includeAll=true&limit=50`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )
      setRides(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      console.error('Failed to fetch previous rides:', err)
      setRidesError('Unable to load your previous rides right now. Please try again.')
    } finally {
      setRidesLoading(false)
    }
  }

  useEffect(() => {
    fetchPreviousRides()
  }, [])

  const handleProfileSubmit = async (e) => {
    e.preventDefault()
    setProfileError('')
    setProfileSuccess('')

    if (firstName.trim().length < 3) {
      setProfileError('First name must be at least 3 characters long.')
      return
    }
    if (lastName.trim().length > 0 && lastName.trim().length < 3) {
      setProfileError('Last name must be at least 3 characters long.')
      return
    }
    if (showPasswordFields && newPassword) {
      if (!currentPassword) {
        setProfileError('Enter your current password to set a new password.')
        return
      }
      if (newPassword.length < 6) {
        setProfileError('New password must be at least 6 characters long.')
        return
      }
    }

    setSaving(true)
    try {
      const token = localStorage.getItem('token')
      const payload = {
        fullname: {
          firstname: firstName.trim(),
          lastname: lastName.trim(),
        },
        email: email.trim(),
        phone: phone.trim(),
      }
      if (showPasswordFields && newPassword) {
        payload.currentPassword = currentPassword
        payload.newPassword = newPassword
      }

      const response = await axios.patch(
        `${import.meta.env.VITE_BASE_URL}/users/profile`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (response.data?.user) {
        setUser(response.data.user)
      }
      setProfileSuccess(response.data?.message || 'Profile updated successfully!')
      setCurrentPassword('')
      setNewPassword('')
      setShowPasswordFields(false)
    } catch (err) {
      if (err.response?.data?.errors && Array.isArray(err.response.data.errors)) {
        setProfileError(err.response.data.errors.map((item) => item.msg).join(', '))
      } else if (err.response?.data?.message) {
        setProfileError(err.response.data.message)
      } else {
        setProfileError('Could not update your details. Please try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  const filteredRides = useMemo(() => {
    if (statusFilter === 'all') return rides
    return rides.filter((item) => (item.status || 'pending').toLowerCase() === statusFilter)
  }, [rides, statusFilter])

  const completedRidesCount = useMemo(
    () => rides.filter((r) => (r.status || '').toLowerCase() === 'completed').length,
    [rides]
  )

  const displayName = `${firstName || 'Rider'} ${lastName || ''}`.trim()
  const referralCode = `RIDE${(firstName || 'MATE').slice(0, 4).toUpperCase()}50`

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralCode)
      setCopiedReferral(true)
      setTimeout(() => setCopiedReferral(false), 2000)
    } catch { /* ignore clipboard failure */ }
  }

  const handlePaymentSelect = (method) => {
    setDefaultPayment(method)
    localStorage.setItem('ridemate_default_payment', method)
  }

  return (
    <div className='min-h-screen dm-bg-page pb-24'>
      {/* Top Bar */}
      <header className='sticky top-0 z-20 dm-bg-page/95 backdrop-blur px-4 pt-4 pb-3 border-b dm-border'>
        <div className='max-w-lg mx-auto flex items-center justify-between gap-3'>
          {activeView === 'menu' ? (
            <h1 className='text-2xl font-extrabold dm-text-primary tracking-tight'>Profile</h1>
          ) : (
            <div className='flex items-center gap-3'>
              <button
                type='button'
                onClick={() => {
                  setActiveView('menu')
                  setProfileError('')
                  setProfileSuccess('')
                }}
                className='w-9 h-9 rounded-full dm-bg-card border dm-border flex items-center justify-center dm-text-primary hover:opacity-80'
                aria-label='Back to Profile'
              >
                <i className='ri-arrow-left-line text-lg' />
              </button>
              <h1 className='text-lg font-bold dm-text-primary'>
                {SUBVIEW_TITLES[activeView] || 'Profile'}
              </h1>
            </div>
          )}

          <div className='flex items-center gap-2'>
            <div className='dm-toggle-pill rounded-full px-2.5 py-1 border dm-border'>
              <DarkModeToggle />
            </div>
            <Link
              to='/home'
              className='w-9 h-9 rounded-full dm-bg-card border dm-border flex items-center justify-center dm-text-primary hover:opacity-80'
              title='Back to Ride Map'
              aria-label='Home'
            >
              <i className='ri-home-5-line text-base' />
            </Link>
          </div>
        </div>
      </header>

      <main className='max-w-lg mx-auto px-4 pt-4'>
        {/* MAIN RAPIDO-STYLE PROFILE MENU */}
        {activeView === 'menu' && (
          <div className='space-y-4'>
            {/* Elevated Profile & Rating Card */}
            <section className='dm-bg-surface rounded-2xl border dm-border shadow-md overflow-hidden'>
              <div className='w-full px-4 py-4 flex items-center justify-between gap-3'>
                <div className='flex items-center gap-3.5 min-w-0 flex-1'>
                  <button
                    type='button'
                    onClick={() => setIsPhotoModalOpen(true)}
                    className='relative w-12 h-12 rounded-full flex items-center justify-center shrink-0 border-2 border-slate-800 dark:border-slate-200 border-t-transparent dark:border-t-transparent rotate-12 group'
                    title='Change profile picture'
                  >
                    <img
                      src={user?.profilePicture || DEFAULT_AVATAR}
                      onError={(e) => { e.currentTarget.src = DEFAULT_AVATAR }}
                      alt={displayName}
                      className='w-10 h-10 rounded-full object-cover -rotate-12'
                    />
                    <span className='absolute -bottom-1 -right-1 -rotate-12 w-5 h-5 rounded-full bg-amber-500 text-gray-950 flex items-center justify-center text-[10px] shadow'>
                      <i className='ri-camera-line' />
                    </span>
                  </button>
                  <button
                    type='button'
                    onClick={() => setActiveView('edit-profile')}
                    className='min-w-0 flex-1 text-left hover:opacity-80 transition-opacity'
                  >
                    <h2 className='text-base font-bold dm-text-primary truncate capitalize'>
                      {displayName}
                    </h2>
                    <p className='text-xs dm-text-muted truncate'>
                      {email || 'Tap to update your details'}
                    </p>
                  </button>
                </div>
                <button
                  type='button'
                  onClick={() => setActiveView('edit-profile')}
                  aria-label='Edit profile'
                  className='p-1 dm-text-muted hover:opacity-80 shrink-0'
                >
                  <i className='ri-arrow-right-s-line text-xl' />
                </button>
              </div>

              <div className='border-t dm-border mx-4' />

              <button
                type='button'
                onClick={() => setActiveView('rides')}
                className='w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors'
              >
                <div className='flex items-center gap-3.5'>
                  <span className='w-7 h-7 flex items-center justify-center'>
                    <i className='ri-star-fill text-xl text-amber-400' />
                  </span>
                  <span className='text-sm font-bold dm-text-primary'>
                    {user?.rating ? Number(user.rating).toFixed(2) : '5.00'} My Rating
                  </span>
                  <span className='text-xs dm-text-muted'>
                    ({completedRidesCount} {completedRidesCount === 1 ? 'trip' : 'trips'})
                  </span>
                </div>
                <i className='ri-arrow-right-s-line text-xl dm-text-muted shrink-0' />
              </button>
            </section>

            {/* Menu List */}
            <section className='dm-bg-surface rounded-2xl border dm-border divide-y dm-border overflow-hidden'>
              {MENU_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => setActiveView(item.id)}
                  className='w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors'
                >
                  <div className='flex items-center gap-3.5 min-w-0'>
                    <i className={`${item.icon} text-xl dm-text-muted shrink-0`} />
                    <div className='min-w-0'>
                      <span className='text-sm font-semibold dm-text-primary block'>
                        {item.label}
                      </span>
                      {item.subtitle && (
                        <span className='text-xs dm-text-muted block'>
                          {item.subtitle}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className='flex items-center gap-2 shrink-0'>
                    {item.id === 'rides' && rides.length > 0 && (
                      <span className='text-[11px] font-bold px-2 py-0.5 rounded-full dm-bg-card dm-text-muted border dm-border'>
                        {rides.length}
                      </span>
                    )}
                    <i className='ri-arrow-right-s-line text-xl dm-text-muted' />
                  </div>
                </button>
              ))}
            </section>

            {/* Captain Promo Banner (matching Rapido's "Become a Captain!" card) */}
            <Link
              to='/captain-signup'
              className='block rounded-2xl overflow-hidden border dm-border bg-amber-50/70 dark:bg-amber-500/10 hover:opacity-95 transition-opacity'
            >
              <div className='flex items-center justify-between gap-3 p-4'>
                <div>
                  <h3 className='text-sm font-bold dm-text-primary'>
                    Earn money with RideMate
                  </h3>
                  <p className='text-xs dm-text-muted mt-0.5'>Become a Captain!</p>
                </div>
                <div className='flex items-center gap-2 shrink-0'>
                  <div className='w-12 h-12 rounded-xl bg-amber-400/25 flex items-center justify-center text-amber-600 dark:text-amber-400 text-2xl'>
                    <i className='ri-e-bike-2-fill' />
                  </div>
                  <i className='ri-arrow-right-s-line text-xl dm-text-muted' />
                </div>
              </div>
            </Link>
          </div>
        )}

        {/* EDIT PROFILE & ACCOUNT SETTINGS VIEW */}
        {(activeView === 'edit-profile' || activeView === 'settings') && (
          <div className='space-y-4'>
            <section className='dm-bg-surface rounded-2xl border dm-border p-5 space-y-4 shadow-sm'>
              <div className='flex items-center justify-between gap-3 pb-3 border-b dm-border'>
                <div className='flex items-center gap-3'>
                  <img
                    src={user?.profilePicture || DEFAULT_AVATAR}
                    onError={(e) => { e.currentTarget.src = DEFAULT_AVATAR }}
                    alt={displayName}
                    className='w-14 h-14 rounded-full object-cover border-2 border-amber-400 shadow-sm shrink-0'
                  />
                  <div>
                    <h2 className='text-base font-bold dm-text-primary'>Personal Information</h2>
                    <p className='text-xs dm-text-muted mt-0.5'>
                      Update your photo, name, email, or password.
                    </p>
                  </div>
                </div>
                <button
                  type='button'
                  onClick={() => setIsPhotoModalOpen(true)}
                  className='px-3 py-1.5 rounded-xl dm-bg-card border dm-border text-xs font-bold dm-text-primary hover:opacity-80 flex items-center gap-1.5 shrink-0'
                >
                  <i className='ri-camera-line text-amber-500' />
                  <span>Change Icon</span>
                </button>
              </div>

              {profileError && (
                <div className='dm-error border px-4 py-2.5 rounded-xl text-xs font-medium'>
                  {profileError}
                </div>
              )}

              {profileSuccess && (
                <div className='bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2'>
                  <i className='ri-checkbox-circle-fill text-base' />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <form onSubmit={handleProfileSubmit} className='space-y-4'>
                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                  <div>
                    <label className='block text-xs font-semibold dm-text-secondary mb-1.5'>
                      First Name
                    </label>
                    <input
                      type='text'
                      required
                      minLength={3}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder='First name'
                      className='dm-input w-full rounded-xl px-3.5 py-2.5 border text-sm'
                    />
                  </div>

                  <div>
                    <label className='block text-xs font-semibold dm-text-secondary mb-1.5'>
                      Last Name
                    </label>
                    <input
                      type='text'
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder='Last name'
                      className='dm-input w-full rounded-xl px-3.5 py-2.5 border text-sm'
                    />
                  </div>
                </div>

                <div>
                  <label className='block text-xs font-semibold dm-text-secondary mb-1.5'>
                    Email Address
                  </label>
                  <input
                    type='email'
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder='email@example.com'
                    className='dm-input w-full rounded-xl px-3.5 py-2.5 border text-sm'
                  />
                </div>

                <div>
                  <label className='block text-xs font-semibold dm-text-secondary mb-1.5'>
                    Phone Number (for OTP Login)
                  </label>
                  <input
                    type='tel'
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder='+91 9876543210'
                    className='dm-input w-full rounded-xl px-3.5 py-2.5 border text-sm'
                  />
                </div>

                <div className='pt-1 border-t dm-border'>
                  <button
                    type='button'
                    onClick={() => {
                      setShowPasswordFields((prev) => !prev)
                      setCurrentPassword('')
                      setNewPassword('')
                    }}
                    className='text-xs font-semibold text-violet-600 dark:text-violet-400 flex items-center gap-1.5 py-1'
                  >
                    <i className={showPasswordFields ? 'ri-lock-unlock-line' : 'ri-lock-password-line'} />
                    <span>{showPasswordFields ? 'Cancel Password Change' : 'Change Password'}</span>
                  </button>

                  {showPasswordFields && (
                    <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3'>
                      <div>
                        <label className='block text-xs font-semibold dm-text-secondary mb-1.5'>
                          Current Password
                        </label>
                        <input
                          type='password'
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder='Current password'
                          className='dm-input w-full rounded-xl px-3.5 py-2.5 border text-sm'
                        />
                      </div>
                      <div>
                        <label className='block text-xs font-semibold dm-text-secondary mb-1.5'>
                          New Password
                        </label>
                        <input
                          type='password'
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder='At least 6 characters'
                          className='dm-input w-full rounded-xl px-3.5 py-2.5 border text-sm'
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type='submit'
                  disabled={saving}
                  className='dm-btn-primary disabled:opacity-60 w-full py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer'
                >
                  {saving ? (
                    <>
                      <i className='ri-loader-4-line animate-spin' />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <i className='ri-save-3-line' />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </form>
            </section>

            {/* Preferences & Logout */}
            <section className='dm-bg-surface rounded-2xl border dm-border divide-y dm-border overflow-hidden'>
              <Link
                to='/user/logout'
                className='px-4 py-3.5 flex items-center justify-between text-rose-500 hover:bg-rose-500/5 transition-colors'
              >
                <div className='flex items-center gap-3'>
                  <i className='ri-logout-box-r-line text-xl' />
                  <span className='text-sm font-semibold'>Logout</span>
                </div>
                <i className='ri-arrow-right-s-line text-xl' />
              </Link>
            </section>
          </div>
        )}

        {/* PREVIOUS RIDES VIEW */}
        {activeView === 'rides' && (
          <div className='space-y-3'>
            <div className='flex items-center justify-between gap-2 flex-wrap'>
              <div className='flex items-center gap-1.5 overflow-x-auto pb-1'>
                {['all', 'completed', 'ongoing', 'pending', 'cancelled'].map((status) => (
                  <button
                    key={status}
                    type='button'
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize border transition-colors ${statusFilter === status
                      ? 'dm-btn-primary border-transparent'
                      : 'dm-bg-surface dm-border dm-text-muted'
                      }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <button
                type='button'
                onClick={fetchPreviousRides}
                disabled={ridesLoading}
                className='text-xs font-semibold dm-text-secondary flex items-center gap-1 px-2.5 py-1 rounded-lg dm-bg-surface border dm-border hover:opacity-80'
              >
                <i className={`ri-refresh-line ${ridesLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {ridesLoading ? (
              <div className='dm-bg-surface rounded-2xl border dm-border py-12 text-center space-y-2'>
                <i className='ri-loader-4-line animate-spin text-3xl text-amber-500' />
                <p className='text-xs dm-text-muted'>Loading your previous rides...</p>
              </div>
            ) : ridesError ? (
              <div className='dm-error border rounded-2xl p-4 text-center text-xs space-y-2'>
                <p>{ridesError}</p>
                <button
                  type='button'
                  onClick={fetchPreviousRides}
                  className='px-3 py-1.5 rounded-lg bg-rose-500 text-white font-bold'
                >
                  Retry
                </button>
              </div>
            ) : filteredRides.length === 0 ? (
              <div className='dm-bg-surface rounded-2xl border dm-border py-12 px-4 text-center space-y-3'>
                <div className='w-14 h-14 mx-auto rounded-full dm-bg-card flex items-center justify-center text-2xl dm-text-muted'>
                  <i className='ri-roadster-line' />
                </div>
                <div>
                  <h3 className='text-sm font-bold dm-text-primary'>
                    {statusFilter === 'all' ? 'No rides yet' : `No ${statusFilter} rides`}
                  </h3>
                  <p className='text-xs dm-text-muted mt-1'>
                    Your past and active bookings will appear here.
                  </p>
                </div>
                <Link
                  to='/home'
                  className='inline-flex items-center gap-1.5 px-4 py-2 rounded-xl dm-btn-primary text-xs font-semibold'
                >
                  <i className='ri-map-pin-line' />
                  <span>Book a Ride</span>
                </Link>
              </div>
            ) : (
              <div className='space-y-3'>
                {filteredRides.map((ride) => {
                  const captain = ride.captain
                  const captainName = captain?.fullname
                    ? `${captain.fullname.firstname || ''} ${captain.fullname.lastname || ''}`.trim()
                    : 'Not assigned'
                  const vehicleType = captain?.vehicle?.vehicleType || ride.vehicleType || 'car'
                  const statusKey = (ride.status || 'pending').toLowerCase()
                  const badgeStyle =
                    STATUS_BADGES[statusKey] ||
                    'bg-gray-500/15 text-gray-500 border-gray-500/30'
                  const isRated = Boolean(ride.rating)

                  return (
                    <div
                      key={ride._id}
                      className='dm-bg-surface rounded-2xl border dm-border p-4 space-y-3 shadow-sm'
                    >
                      <div className='flex items-center justify-between gap-3'>
                        <div className='flex items-center gap-3 min-w-0'>
                          {captain ? (
                            <img
                              src={captain.profilePicture || DEFAULT_AVATAR}
                              onError={(e) => { e.currentTarget.src = DEFAULT_AVATAR }}
                              alt={captainName}
                              className='w-11 h-11 rounded-full object-cover border dm-border shrink-0'
                            />
                          ) : (
                            <img
                              src={getVehicleImage(vehicleType)}
                              alt={getVehicleLabel(vehicleType)}
                              className='w-14 h-10 object-contain rounded-lg shrink-0'
                            />
                          )}
                          <div className='min-w-0'>
                            <div className='flex items-center gap-2 flex-wrap'>
                              <h3 className='text-sm font-bold dm-text-primary capitalize truncate'>
                                {captain ? captainName : getVehicleLabel(vehicleType)}
                              </h3>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${badgeStyle}`}
                              >
                                {statusKey}
                              </span>
                            </div>
                            <p className='text-[11px] dm-text-muted capitalize truncate'>
                              {captain?.vehicle
                                ? `${captain.vehicle.color || ''} ${captain.vehicle.vehicleType || vehicleType} • ${captain.vehicle.plate || ''}`.trim()
                                : getVehicleLabel(vehicleType)}
                            </p>
                          </div>
                        </div>

                        <div className='text-right shrink-0'>
                          <span className='text-base font-extrabold dm-text-primary'>
                            ₹{ride.fare || 0}
                          </span>
                        </div>
                      </div>

                      <div className='text-xs space-y-1.5 dm-bg-card p-3 rounded-xl border dm-border'>
                        <p className='truncate dm-text-primary'>
                          <i className='ri-map-pin-2-fill text-rose-500 mr-1.5' />
                          <span className='dm-text-muted'>From: </span>
                          {ride.pickup}
                        </p>
                        <p className='truncate dm-text-primary'>
                          <i className='ri-map-pin-user-line text-emerald-500 mr-1.5' />
                          <span className='dm-text-muted'>To: </span>
                          {ride.destination}
                        </p>
                      </div>

                      {captain && (
                        <div className='flex items-center justify-between gap-2 pt-0.5'>
                          {isRated ? (
                            <div className='flex items-center gap-2 text-xs min-w-0'>
                              <span className='inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-500 font-bold shrink-0'>
                                <i className='ri-star-fill text-amber-400' />
                                <span>{ride.rating} / 5</span>
                              </span>
                              {ride.feedback && (
                                <span className='text-[11px] dm-text-muted truncate'>
                                  "{ride.feedback}"
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className='text-[11px] font-semibold dm-text-muted'>
                              Not rated yet
                            </span>
                          )}

                          <button
                            type='button'
                            onClick={() => {
                              setRatingRide(ride)
                              setShowRatingModal(true)
                            }}
                            className={`px-3 py-1.5 text-xs font-bold rounded-xl shrink-0 ${isRated
                              ? 'dm-bg-card border dm-border dm-text-primary hover:opacity-80'
                              : 'bg-amber-500 hover:bg-amber-600 text-gray-950'
                              }`}
                          >
                            <i className='ri-star-smile-fill mr-1' />
                            {isRated ? 'Change Rating' : 'Rate Captain'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* HELP VIEW */}
        {activeView === 'help' && (
          <section className='dm-bg-surface rounded-2xl border dm-border p-5 space-y-4'>
            <h2 className='text-base font-bold dm-text-primary'>How can we help?</h2>
            <div className='space-y-2.5 text-xs'>
              <div className='p-3.5 rounded-xl dm-bg-card border dm-border'>
                <p className='font-bold dm-text-primary'>Fare & Payment Questions</p>
                <p className='dm-text-muted mt-1'>
                  Fares are calculated upfront based on distance and vehicle type. You can pay via UPI or Cash after your ride ends.
                </p>
              </div>
              <div className='p-3.5 rounded-xl dm-bg-card border dm-border'>
                <p className='font-bold dm-text-primary'>Lost Item or Trip Issue</p>
                <p className='dm-text-muted mt-1'>
                  Check captain and vehicle details in <strong>My Rides</strong> or email support at <strong>support@ridemate.app</strong>.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* PAYMENT VIEW */}
        {activeView === 'payment' && (
          <section className='dm-bg-surface rounded-2xl border dm-border p-5 space-y-3'>
            <h2 className='text-base font-bold dm-text-primary'>Preferred Payment Method</h2>
            {[
              { id: 'upi', label: 'UPI (QR / App)', desc: 'Pay directly via any UPI app after the ride', icon: 'ri-qr-code-line' },
              { id: 'cash', label: 'Cash', desc: 'Pay cash directly to the captain', icon: 'ri-money-rupee-circle-line' },
            ].map((option) => (
              <button
                key={option.id}
                type='button'
                onClick={() => handlePaymentSelect(option.id)}
                className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 ${defaultPayment === option.id
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'dm-border dm-bg-card'
                  }`}
              >
                <div className='flex items-center gap-3'>
                  <i className={`${option.icon} text-xl dm-text-primary`} />
                  <div>
                    <p className='text-sm font-bold dm-text-primary'>{option.label}</p>
                    <p className='text-xs dm-text-muted'>{option.desc}</p>
                  </div>
                </div>
                {defaultPayment === option.id && (
                  <i className='ri-checkbox-circle-fill text-xl text-emerald-500' />
                )}
              </button>
            ))}
          </section>
        )}

        {/* SAFETY VIEW */}
        {activeView === 'safety' && (
          <section className='dm-bg-surface rounded-2xl border dm-border p-5 space-y-3'>
            <h2 className='text-base font-bold dm-text-primary'>Your Ride Safety</h2>
            <div className='p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3'>
              <div>
                <p className='text-sm font-bold text-rose-600 dark:text-rose-400'>Emergency Helpline</p>
                <p className='text-xs dm-text-muted'>24/7 police & emergency assistance</p>
              </div>
              <a
                href='tel:112'
                className='px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold shrink-0'
              >
                Call 112
              </a>
            </div>
            <div className='p-3.5 rounded-xl dm-bg-card border dm-border text-xs space-y-1.5'>
              <p className='font-bold dm-text-primary'>Verified OTP Ride Start</p>
              <p className='dm-text-muted'>
                Every trip begins only after you share your unique 6-digit OTP with your Captain and verify their vehicle plate.
              </p>
            </div>
          </section>
        )}

        {/* REFER AND EARN VIEW */}
        {activeView === 'refer' && (
          <section className='dm-bg-surface rounded-2xl border dm-border p-5 space-y-4 text-center'>
            <div className='w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center text-3xl'>
              <i className='ri-gift-2-fill' />
            </div>
            <div>
              <h2 className='text-base font-bold dm-text-primary'>Invite Friends, Get ₹50</h2>
              <p className='text-xs dm-text-muted mt-1'>
                Share your RideMate referral code with friends for savings on their first trip.
              </p>
            </div>
            <div className='p-3 rounded-xl dm-bg-card border dm-border flex items-center justify-between gap-2'>
              <span className='font-mono font-bold text-sm dm-text-primary tracking-wider'>
                {referralCode}
              </span>
              <button
                type='button'
                onClick={handleCopyReferral}
                className='px-3 py-1.5 rounded-lg dm-btn-primary text-xs font-semibold'
              >
                {copiedReferral ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
          </section>
        )}

        {/* NOTIFICATIONS VIEW */}
        {activeView === 'notifications' && (
          <section className='dm-bg-surface rounded-2xl border dm-border divide-y dm-border'>
            <div className='p-4 flex items-center justify-between gap-3'>
              <div>
                <p className='text-sm font-bold dm-text-primary'>Ride Status Updates</p>
                <p className='text-xs dm-text-muted'>Captain arrival, OTP & trip completion alerts</p>
              </div>
              <input
                type='checkbox'
                checked={notifyRideUpdates}
                onChange={(e) => {
                  setNotifyRideUpdates(e.target.checked)
                  localStorage.setItem('ridemate_notify_rides', String(e.target.checked))
                }}
                className='w-5 h-5 accent-[#0d6e7b]'
              />
            </div>
            <div className='p-4 flex items-center justify-between gap-3'>
              <div>
                <p className='text-sm font-bold dm-text-primary'>Offers & Rewards</p>
                <p className='text-xs dm-text-muted'>Promo passes, discounts & RideMate Coins updates</p>
              </div>
              <input
                type='checkbox'
                checked={notifyOffers}
                onChange={(e) => {
                  setNotifyOffers(e.target.checked)
                  localStorage.setItem('ridemate_notify_offers', String(e.target.checked))
                }}
                className='w-5 h-5 accent-[#0d6e7b]'
              />
            </div>
          </section>
        )}

        {/* REWARDS / POWER PASS / COINS / CLAIMS INFO VIEWS */}
        {(activeView === 'rewards' || activeView === 'pass' || activeView === 'coins' || activeView === 'claims') && (
          <section className='dm-bg-surface rounded-2xl border dm-border p-6 text-center space-y-3'>
            <div className='w-14 h-14 mx-auto rounded-2xl dm-bg-card border dm-border flex items-center justify-center text-2xl text-amber-500'>
              <i
                className={
                  activeView === 'rewards'
                    ? 'ri-award-fill'
                    : activeView === 'pass'
                      ? 'ri-ticket-2-fill'
                      : activeView === 'coins'
                        ? 'ri-coin-fill'
                        : 'ri-shield-check-fill'
                }
              />
            </div>
            <h2 className='text-base font-bold dm-text-primary'>
              {SUBVIEW_TITLES[activeView]}
            </h2>
            <p className='text-xs dm-text-muted max-w-xs mx-auto'>
              {activeView === 'coins'
                ? `You have ${completedRidesCount * 10} RideMate Coins earned from ${completedRidesCount} completed rides.`
                : activeView === 'claims'
                  ? 'All completed RideMate trips are logged in My Rides with captain and fare details for support claims.'
                  : activeView === 'pass'
                    ? 'RideMate Power Pass gives daily commuters discounted Auto and Moto fares. Check back as new city passes roll out.'
                    : 'Complete rides and refer friends to unlock RideMate rewards and fare discounts.'}
            </p>
          </section>
        )}
      </main>

      {/* Rapido-style Fixed Bottom Navigation Bar */}
      <nav className='fixed bottom-0 inset-x-0 z-20 dm-bg-surface/95 backdrop-blur border-t dm-border'>
        <div className='max-w-lg mx-auto grid grid-cols-4 py-2'>
          <Link
            to='/home'
            className='flex flex-col items-center justify-center gap-0.5 text-xs dm-text-muted hover:opacity-80'
          >
            <i className='ri-send-plane-line text-lg' />
            <span className='font-medium'>Ride</span>
          </Link>

          <button
            type='button'
            onClick={() => setActiveView('rides')}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs ${activeView === 'rides' ? 'dm-text-primary font-bold' : 'dm-text-muted font-medium'
              }`}
          >
            <i className={activeView === 'rides' ? 'ri-history-fill text-lg' : 'ri-history-line text-lg'} />
            <span>My Rides</span>
          </button>

          <button
            type='button'
            onClick={() => setActiveView('settings')}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs ${activeView === 'settings' || activeView === 'edit-profile'
              ? 'dm-text-primary font-bold'
              : 'dm-text-muted font-medium'
              }`}
          >
            <i
              className={
                activeView === 'settings' || activeView === 'edit-profile'
                  ? 'ri-settings-3-fill text-lg'
                  : 'ri-settings-3-line text-lg'
              }
            />
            <span>Settings</span>
          </button>

          <button
            type='button'
            onClick={() => setActiveView('menu')}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs ${activeView === 'menu' ? 'dm-text-primary font-bold' : 'dm-text-muted font-medium'
              }`}
          >
            <i className={activeView === 'menu' ? 'ri-user-3-fill text-lg' : 'ri-user-3-line text-lg'} />
            <span>Profile</span>
          </button>
        </div>
      </nav>

      <RateCaptainModal
        ride={ratingRide}
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        onRated={() => {
          fetchPreviousRides()
        }}
      />

      <ChangeProfilePictureModal
        isOpen={isPhotoModalOpen}
        currentImage={user?.profilePicture}
        endpoint='/users/profile-picture'
        responseKey='user'
        subtitle='Update your profile icon visible to captains'
        onClose={() => setIsPhotoModalOpen(false)}
        onUpdated={(updatedUser) => {
          setUser((prev) => ({
            ...prev,
            ...(updatedUser || {}),
            profilePicture: updatedUser?.profilePicture || prev?.profilePicture,
          }))
          setProfileSuccess('Profile picture updated successfully!')
        }}
      />
    </div>
  )
}

export default UserSettings
