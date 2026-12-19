import React, { useContext, useEffect, useState } from 'react'
import { UserDataContext } from '../context/UserContext'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

const UserProtectedWrapper = ({ children }) => {
  const token = localStorage.getItem('token')
  const navigate = useNavigate()
  const { user, setUser } = useContext(UserDataContext)
  const [isLoading, setIsLoading] = useState(!user?._id && Boolean(token))

  useEffect(() => {
    if (!token) {
      navigate('/login')
      return
    }

    if (user?._id) {
      setIsLoading(false)
      return
    }

    let isMounted = true
    axios
      .get(`${import.meta.env.VITE_BASE_URL}/users/profile`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      .then((response) => {
        if (!isMounted) return
        if (response.status === 200 && response.data) {
          setUser(response.data)
        }
        setIsLoading(false)
      })
      .catch((err) => {
        if (!isMounted) return
        if (err.response?.status === 401) {
          localStorage.removeItem('token')
          navigate('/login')
        } else {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [token, user?._id, navigate, setUser])

  if (isLoading) {
    return (
      <div className='h-screen flex items-center justify-center dm-bg-page dm-text-primary'>
        <div className='flex items-center gap-2 text-sm font-medium dm-text-muted'>
          <i className='ri-loader-4-line animate-spin text-xl' />
          <span>Loading your account...</span>
        </div>
      </div>
    )
  }

  return <>{children}</>
}

export default UserProtectedWrapper
