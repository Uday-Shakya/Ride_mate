import React from 'react'
import { getVehicleImage } from '../utils/vehicleImages'

const VehiclePanel = (props) => {
  return (
    <div>
      <h5 className='p-1 text-center w-[93%] absolute top-0 cursor-pointer' onClick={() => {
        props.setVehiclePanel(false)
      }}><i className="text-3xl dm-text-muted ri-arrow-down-double-line"></i></h5>
      <h3 className='text-2xl font-semibold mb-5 dm-text-primary'>Choose a Vehicle</h3>
      <div onClick={() => {
        props.setConfirmRidePanel(true)
        props.selectVehicle('car')

      }} className='flex border rounded-xl mb-2 p-3 w-full items-center justify-between dm-bg-card dm-border cursor-pointer hover:border-violet-500 transition-colors'>
        <img className='h-12 w-16 object-contain rounded-md' src={getVehicleImage('car')} alt="Cab Economy" />
        <div className='ml-2 w-1/2'>
          <h4 className='font-medium text-base dm-text-primary'>Cab Economy <span className='text-xs dm-text-muted'><i className='ri-user-3-fill'></i> 4</span></h4>
          <h5 className='font-medium text-sm dm-text-secondary'>2 min away</h5>
          <p className='font-medium text-xs dm-text-muted'>Affordable Compact Rides</p>
        </div>
        <h2 className='text-lg font-semibold dm-text-primary'>₹{props.fare.car}</h2>
      </div>
      <div onClick={() => {
        props.setConfirmRidePanel(true)
        props.selectVehicle('moto')

      }} className='flex border rounded-xl mb-2 p-3 w-full items-center justify-between dm-bg-card dm-border cursor-pointer hover:border-violet-500 transition-colors'>
        <img className='h-12 w-16 object-contain rounded-md' src={getVehicleImage('moto')} alt="Moto" />
        <div className='ml-2 w-1/2'>
          <h4 className='font-medium text-base dm-text-primary'>Moto <span className='text-xs dm-text-muted'><i className='ri-user-3-fill'></i> 1</span></h4>
          <h5 className='font-medium text-sm dm-text-secondary'>5 min away</h5>
          <p className='font-medium text-xs dm-text-muted'>Affordable motorcycle rides</p>
        </div>
        <h2 className='text-lg font-semibold dm-text-primary'>₹{props.fare.moto}</h2>
      </div>
      <div onClick={() => {
        props.setConfirmRidePanel(true)
        props.selectVehicle('auto')
      }} className='flex border rounded-xl mb-2 p-3 w-full items-center justify-between dm-bg-card dm-border cursor-pointer hover:border-violet-500 transition-colors'>
        <img className='h-12 w-16 object-contain rounded-md' src={getVehicleImage('auto')} alt="Auto" />
        <div className='ml-2 w-1/2'>
          <h4 className='font-medium text-base dm-text-primary'>Auto <span className='text-xs dm-text-muted'><i className='ri-user-3-fill'></i> 3</span></h4>
          <h5 className='font-medium text-sm dm-text-secondary'>3 min away</h5>
          <p className='font-medium text-xs dm-text-muted'>Affordable Rides</p>
        </div>
        <h2 className='text-lg font-semibold dm-text-primary'>₹{props.fare.auto}</h2>
      </div>
    </div>
  )
}

export default VehiclePanel