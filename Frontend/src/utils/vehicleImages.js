import autoIcon from '../assets/auto.png';

const CAR_IMAGE = 'https://www.pngplay.com/wp-content/uploads/8/Uber-PNG-Photos.png';
const MOTO_IMAGE = 'https://staticimg.amarujala.com/assets/images/2025/06/05/platina-100_f5d3234f4881165edd84b6421947c86e.jpeg?q=80&w=480&dpr=2.6';

export const VEHICLE_IMAGES = {
  car: CAR_IMAGE,
  moto: MOTO_IMAGE,
  motorcycle: MOTO_IMAGE,
  bike: MOTO_IMAGE,
  auto: autoIcon,
};

export const VEHICLE_LABELS = {
  car: 'Cab Economy',
  moto: 'Moto',
  motorcycle: 'Moto',
  bike: 'Moto',
  auto: 'Auto',
};

export function getVehicleImage(vehicleType) {
  const key = String(vehicleType || 'car').toLowerCase().trim();
  return VEHICLE_IMAGES[key] || VEHICLE_IMAGES.car;
}

export function getVehicleLabel(vehicleType) {
  const key = String(vehicleType || 'car').toLowerCase().trim();
  return VEHICLE_LABELS[key] || 'Vehicle';
}
