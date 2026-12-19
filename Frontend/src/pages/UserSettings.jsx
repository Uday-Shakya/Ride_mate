import React, { useContext, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { UserDataContext } from '../context/UserContext'
import RideMate_Logo from '../assets/RideMate_Logo.png'
import DarkModeToggle from '../components/DarkModeToggle'
import RateCaptainModal from '../components/RateCaptainModal'
import { getVehicleImage, getVehicleLabel } from '../utils/vehicleImages'

const STATUS_BADGES = {
  completed: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  ongoing: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
  accepted: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30',
  pending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
  cancelled: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
}

const UserSettings = () => {
  const { user, setUser } = useContext(UserDataContext)

  const [activeTab, setActiveTab] = useState('profile')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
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

  useEffect(() => {
    setFirstName(user?.fullname?.firstname || user?.fullName?.firstName || '')
    setLastName(user?.fullname?.lastname || user?.fullName?.lastName || '')
    setEmail(user?.email || '')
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

  const initials = `${(firstName || 'U').charAt(0)}${(lastName || '').charAt(0)}`.toUpperCase()
  const displayName = `${firstName || 'Rider'} ${lastName || ''}`.trim()

  return (
    <div className='min-h-screen dm-bg-page pb-10'>
      {/* Top Bar */}
      <header className='sticky top-0 z-20 dm-bg-surface/95 backdrop-blur border-b dm-border px-4 py-3'>
        <div className='max-w-2xl mx-auto flex items-center justify-between gap-3'>
          <div className='flex items-center gap-3'>
            <Link
              to='/home'
              className='w-9 h-9 rounded-full dm-bg-card border dm-border flex items-center justify-center dm-text-primary hover:opacity-80'
              title='Back to Home'
            >
              <i className='ri-arrow-left-line text-lg' />
            </Link>
            <img className='w-16' src={RideMate_Logo} alt='RideMate' />
          </div>

          <div className='flex items-center gap-2'>
            <div className='dm-toggle-pill rounded-full px-2.5 py-1 border dm-border'>
              <DarkModeToggle />
            </div>
            <Link
              to='/user/logout'
              className='px-3 py-1.5 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/30 text-xs font-bold flex items-center gap-1 hover:bg-rose-500/20'
            >
              <i className='ri-logout-box-r-line' />
              <span>Logout</span>
            </Link>
          </div>
        </div>
      </header>

      <main className='max-w-2xl mx-auto px-4 pt-5 space-y-5'>
        {/* Profile Summary Card */}
        <section className='dm-bg-surface rounded-2xl border dm-border p-4 flex items-center justify-between gap-3 shadow-sm'>
          <div className='flex items-center gap-3.5 min-w-0'>
            <div className='w-12 h-12 rounded-2xl bg-[#0d6e7b] text-white font-bold text-lg flex items-center justify-center shrink-0'>
              {initials}
            </div>
            <div className='min-w-0'>
              <h1 className='text-lg font-bold dm-text-primary truncate capitalize'>
                {displayName}
              </h1>
              <p className='text-xs dm-text-muted truncate'>{email || 'No email loaded'}</p>
            </div>
          </div>

          <div className='text-right shrink-0'>
            <span className='text-[11px] font-semibold dm-text-muted block'>Total Rides</span>
            <span className='text-lg font-extrabold dm-text-primary'>{rides.length}</span>
          </div>
        </section>

        {/* Tabs */}
        <div className='grid grid-cols-2 gap-2 p-1 rounded-xl dm-bg-surface border dm-border'>
          <button
            type='button'
            onClick={() => setActiveTab('profile')}
            className={`py-2.5 px-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'profile'
                ? 'dm-btn-primary shadow-sm'
                : 'dm-text-muted hover:opacity-80'
            }`}
          >
            <i className='ri-user-settings-line' />
            <span>Account Details</span>
          </button>

          <button
            type='button'
            onClick={() => setActiveTab('rides')}
            className={`py-2.5 px-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'rides'
                ? 'dm-btn-primary shadow-sm'
                : 'dm-text-muted hover:opacity-80'
            }`}
          >
            <i className='ri-history-line' />
            <span>Previous Rides</span>
            <span className='text-[11px] px-1.5 py-0.5 rounded-full bg-black/15 dark:bg-white/15'>
              {rides.length}
            </span>
          </button>
        </div>

        {/* Account Details Tab */}
        {activeTab === 'profile' && (
          <section className='dm-bg-surface rounded-2xl border dm-border p-5 space-y-4 shadow-sm'>
            <div>
              <h2 className='text-base font-bold dm-text-primary'>Personal Information</h2>
              <p className='text-xs dm-text-muted mt-0.5'>
                Update your name, email address, or password.
              </p>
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

              {/* Password toggle */}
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
        )}

        {/* Previous Rides Tab */}
        {activeTab === 'rides' && (
          <section className='space-y-3'>
            <div className='flex items-center justify-between gap-2 flex-wrap'>
              <div className='flex items-center gap-1.5 overflow-x-auto pb-1'>
                {['all', 'completed', 'ongoing', 'pending', 'cancelled'].map((status) => (
                  <button
                    key={status}
                    type='button'
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize border transition-colors ${
                      statusFilter === status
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
                          <img
                            src={getVehicleImage(vehicleType)}
                            alt={getVehicleLabel(vehicleType)}
                            className='w-14 h-10 object-contain rounded-lg shrink-0'
                          />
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
                            className={`px-3 py-1.5 text-xs font-bold rounded-xl shrink-0 ${
                              isRated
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
          </section>
        )}
      </main>

      <RateCaptainModal
        ride={ratingRide}
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        onRated={() => {
          fetchPreviousRides()
        }}
      />
    </div>
  )
}

export default UserSettings
