import React from 'react'
import { Route, Routes, Navigate } from 'react-router-dom'
import Start from './pages/Start'
import UserLogin from './pages/UserLogin'
import UserSignup from './pages/UserSignup'
import Captainlogin from './pages/Captainlogin'
import CaptainSignup from './pages/CaptainSignup'
import Home from './pages/Home'
import UserProtectedWrapper from './pages/UserProtectedWrapper'
import UserLogout from './pages/UserLogout'
import CaptainHome from './pages/CaptainHome'
import CaptainProtectWrapper from './pages/CaptainProtectWrapper'
import CaptainLogout from './pages/CaptainLogout'
import Riding from './pages/Riding'
import CaptainRiding from './pages/CaptainRiding'
import CaptainPayment from './pages/CaptainPayment'
import UserSettings from './pages/UserSettings'
import 'remixicon/fonts/remixicon.css'

const App = () => {
  return (
    <div>
      <Routes>
        <Route path="/" element={<Start />} />
        <Route path="/login" element={< UserLogin />} />
        <Route path='/riding' element={< Riding />} />
        <Route path='/captain-riding' element={< CaptainRiding />} />
        <Route path='/captain-payment' element={
          <CaptainProtectWrapper>
            <CaptainPayment />
          </CaptainProtectWrapper>
        } />
        <Route path="/signup" element={< UserSignup />} />
        <Route path="/captain-login" element={< Captainlogin />} />
        <Route path="/Captain-signup" element={< CaptainSignup />} />
        <Route path="/home" element={<UserProtectedWrapper> < Home /></UserProtectedWrapper>} />
        <Route path="/profile" element={<UserProtectedWrapper><UserSettings initialView="menu" /></UserProtectedWrapper>} />
        <Route path="/settings" element={<UserProtectedWrapper><UserSettings initialView="settings" /></UserProtectedWrapper>} />

        <Route path='/user/logout' element={<UserProtectedWrapper> < UserLogout /></UserProtectedWrapper>} />
        <Route path='/captain-home' element={<CaptainProtectWrapper> < CaptainHome /></CaptainProtectWrapper>
        } />

        <Route path='/captain/logout' element={
          <CaptainProtectWrapper>
            <CaptainLogout />
          </CaptainProtectWrapper>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />

      </Routes>
    </div>
  )
}

export default App