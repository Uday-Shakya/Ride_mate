import React, { useState } from 'react'
import axios from 'axios'

const PhoneOtpLogin = ({ endpointPrefix, onSuccess }) => {
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState('phone') // 'phone' | 'otp'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [devOtp, setDevOtp] = useState('')

  const baseUrl = (import.meta.env.VITE_BASE_URL || '').replace(/\/+$/, '')

  const handleSendOtp = async (e) => {
    e?.preventDefault()
    setError('')
    setInfo('')
    setDevOtp('')
    setLoading(true)

    try {
      const response = await axios.post(`${baseUrl}${endpointPrefix}/phone/send-otp`, {
        phone: phone.trim(),
      })
      if (response.status === 200) {
        setStep('otp')
        setInfo(response.data?.message || 'OTP sent successfully.')
        if (response.data?.devOtp) {
          setDevOtp(response.data.devOtp)
        }
      }
    } catch (err) {
      if (err.response?.data?.errors && Array.isArray(err.response.data.errors)) {
        setError(err.response.data.errors.map((item) => item.msg).join(', '))
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Unable to send OTP right now. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await axios.post(`${baseUrl}${endpointPrefix}/phone/verify-otp`, {
        phone: phone.trim(),
        otp: otp.trim(),
      })
      if (response.status === 200 && onSuccess) {
        onSuccess(response.data)
      }
    } catch (err) {
      if (err.response?.data?.errors && Array.isArray(err.response.data.errors)) {
        setError(err.response.data.errors.map((item) => item.msg).join(', '))
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Invalid OTP. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className='space-y-4'>
      {error && (
        <div className='dm-error border px-4 py-2.5 rounded-lg text-sm font-medium'>
          {error}
        </div>
      )}

      {info && (
        <div className='bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-4 py-2.5 rounded-lg text-xs font-medium'>
          <p>{info}</p>
          {devOtp && (
            <p className='mt-1 font-mono font-bold'>
              Dev OTP: {devOtp}
            </p>
          )}
        </div>
      )}

      {step === 'phone' ? (
        <form onSubmit={handleSendOtp}>
          <h3 className='text-lg font-medium mb-2 dm-text-primary'>Enter Phone Number</h3>
          <input
            required
            type='tel'
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder='+91 9876543210'
            className='dm-input mb-6 rounded-lg px-4 py-2 border w-full text-lg placeholder:text-base'
          />
          <button
            disabled={loading}
            className='dm-btn-primary disabled:opacity-60 font-semibold mb-3 rounded-lg px-4 py-2 w-full text-lg'
          >
            {loading ? 'Sending OTP...' : 'Send OTP'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp}>
          <h3 className='text-lg font-medium mb-2 dm-text-primary'>Enter 6-digit OTP</h3>
          <input
            required
            type='text'
            inputMode='numeric'
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            placeholder='123456'
            className='dm-input mb-4 rounded-lg px-4 py-2 border w-full text-lg tracking-widest font-mono text-center placeholder:text-base'
          />
          <button
            disabled={loading || otp.length !== 6}
            className='dm-btn-primary disabled:opacity-60 font-semibold mb-3 rounded-lg px-4 py-2 w-full text-lg'
          >
            {loading ? 'Verifying...' : 'Verify & Login'}
          </button>
          <div className='flex items-center justify-between text-xs dm-text-muted'>
            <button
              type='button'
              onClick={() => {
                setStep('phone')
                setOtp('')
                setInfo('')
                setDevOtp('')
                setError('')
              }}
              className='underline hover:opacity-80'
            >
              Change phone number
            </button>
            <button
              type='button'
              disabled={loading}
              onClick={handleSendOtp}
              className='text-blue-600 font-semibold hover:opacity-80 disabled:opacity-50'
            >
              Resend OTP
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export default PhoneOtpLogin
