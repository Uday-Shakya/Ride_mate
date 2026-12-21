import React, { useState, useContext } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserDataContext } from '../context/UserContext'
import axios from 'axios'
import RideMate_Logo from '../assets/RideMate_Logo.png'
import DarkModeToggle from '../components/DarkModeToggle'
import PhoneOtpLogin from '../components/PhoneOtpLogin'

const UserLogin = () => {
  const [loginMode, setLoginMode] = useState('email') // 'email' | 'phone'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const { setUser } = useContext(UserDataContext)
  const navigate = useNavigate()

  const handleAuthSuccess = (data) => {
    setUser(data.user)
    localStorage.setItem('token', data.token)
    navigate('/home')
  }

  const submitHandler = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const response = await axios.post(`${import.meta.env.VITE_BASE_URL}/users/login`, {
        email,
        password,
      })
      if (response.status === 200) {
        handleAuthSuccess(response.data)
      }
      setEmail('')
      setPassword('')
    } catch (err) {
      if (err.response?.data?.errors && Array.isArray(err.response.data.errors)) {
        setError(err.response.data.errors.map((item) => item.msg).join(', '))
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Login failed. Please check your credentials.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className='p-7 h-screen flex flex-col justify-between dm-bg-page'>
      <div>
        <div className='flex items-center justify-between mb-6'>
          <img className='w-16' src={RideMate_Logo} alt='RideMate' />
          <DarkModeToggle />
        </div>

        {/* Email / Phone OTP switcher */}
        <div className='grid grid-cols-2 gap-1 p-1 rounded-xl dm-bg-surface border dm-border mb-6'>
          <button
            type='button'
            onClick={() => { setLoginMode('email'); setError('') }}
            className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
              loginMode === 'email' ? 'dm-btn-primary' : 'dm-text-muted'
            }`}
          >
            Email
          </button>
          <button
            type='button'
            onClick={() => { setLoginMode('phone'); setError('') }}
            className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
              loginMode === 'phone' ? 'dm-btn-primary' : 'dm-text-muted'
            }`}
          >
            Phone OTP
          </button>
        </div>

        {loginMode === 'email' ? (
          <>
            {error && (
              <div className='dm-error border px-4 py-2.5 rounded-lg mb-5 text-sm font-medium'>
                {error}
              </div>
            )}
            <form onSubmit={submitHandler}>
              <h3 className='text-lg font-medium mb-2 dm-text-primary'>What's Your Email ?</h3>
              <input
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className='dm-input mb-7 rounded-lg px-4 py-2 border w-full text-lg placeholder:text-base'
                type='email'
                placeholder='email@example.com'
              />
              <h3 className='text-lg font-medium mb-2 dm-text-primary'>Enter Your Password</h3>
              <input
                className='dm-input mb-7 rounded-lg px-4 py-2 border w-full text-lg placeholder:text-base'
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                type='password'
                placeholder='password'
              />
              <button
                disabled={loading}
                className='dm-btn-primary disabled:opacity-60 font-semibold mb-3 rounded-lg px-4 py-2 w-full text-lg'
              >
                {loading ? 'Logging in...' : 'Login'}
              </button>
            </form>
          </>
        ) : (
          <PhoneOtpLogin endpointPrefix='/users' onSuccess={handleAuthSuccess} />
        )}

        <p className='text-center dm-text-muted mt-3'>
          New here? <Link to='/signup' className='text-blue-600'>Create new Account</Link>
        </p>
      </div>
      <div>
        <Link to='/captain-login' className='dm-btn-captain flex items-center justify-center font-semibold mb-5 rounded-lg px-4 py-2 w-full text-lg'>
          Sign in as Captain
        </Link>
      </div>
    </div>
  )
}

export default UserLogin
