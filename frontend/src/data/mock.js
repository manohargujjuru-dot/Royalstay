// ================= Royal Stay – mock data (frontend only) =================
import { DEFAULT_RATES } from './rates';
const U = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

export const IMG = {
  hero: '/images/hotel-evening.jpg',
  heroSlides: ['/images/hotel-evening.jpg', '/images/hotel-courtyard.jpg', '/images/hotel-lobby.jpg', '/images/hotel-seaside.jpg'],
  facade: '/images/hotel-facade.jpg',
  pool: U('photo-1566073771259-6a8506099945', 1600),
  lobby: '/images/hotel-lobby.jpg',
  resort: U('photo-1520250497591-112f2f40a3f4'),
  exterior: '/images/hotel-courtyard.jpg',
  spa: U('photo-1544161515-4ab6ce6db874'),
  restaurant: U('photo-1414235077428-338989a2e8c0'),
  poolNight: U('photo-1571896349842-33c89424de2d'),
  resortPool: U('photo-1540541338287-41700207dee6'),
  gym: U('photo-1534438327276-14e5300c3a48'),
  cab: U('photo-1449965408869-eaa3f722e40d'),
  airport: U('photo-1436491865332-7a61a109cc05'),
  guide: U('photo-1469854523086-cc02fe5d8800'),
  laundry: U('photo-1545173168-9f1947eebb7f'),
  bed: U('photo-1505693416388-ac5ce068fe85'),
  dining: U('photo-1559339352-11d035aa65de'),
};

export const HOTEL = {
  name: 'Royal Stay',
  tagline: 'Luxury Hotel & Suites',
  phone: '+91 98765 43210',
  email: 'reservations@royalstay.com',
  address: '12 Palace Road, Banjara Hills, Hyderabad, Telangana 500034',
  checkInTime: '12:00 PM',
  checkOutTime: '11:00 AM',
  mapEmbed: 'https://www.google.com/maps?q=Banjara+Hills+Hyderabad&output=embed',
};

export const AMENITIES = ['Free Wi-Fi', 'Air Conditioning', 'Smart TV', 'Mini Bar', 'Room Service', 'Safe Locker', 'Tea / Coffee Maker', 'Rain Shower', 'Bathtub', 'Work Desk', 'City View', 'Pool View', 'Living Area', 'Butler Service', 'Private Balcony', 'Jacuzzi'];

export const CATEGORIES = [
  {
    id: 'standard', name: 'Standard Room', rate: 3499, extraBed: 800, adults: 2, children: 1, bed: 'Queen Bed', size: 280,
    desc: 'A refined, comfortable retreat with elegant interiors, perfect for solo travellers and couples on a short stay.',
    amenities: ['Free Wi-Fi', 'Air Conditioning', 'Smart TV', 'Tea / Coffee Maker', 'Rain Shower', 'Work Desk'],
    images: [U('photo-1631049307264-da0ec9d70304'), U('photo-1590490360182-c33d57733427'), U('photo-1595576508898-0ad5c879a061')],
    pano: '/panos/standard-room.jpg', status: 'Active',
  },
  {
    id: 'deluxe', name: 'Deluxe Room', rate: 5499, extraBed: 1000, adults: 2, children: 2, bed: 'King Bed', size: 360,
    desc: 'Spacious king room with premium linens, a cosy seating nook and sweeping city views from floor-to-ceiling windows.',
    amenities: ['Free Wi-Fi', 'Air Conditioning', 'Smart TV', 'Mini Bar', 'Room Service', 'Safe Locker', 'Rain Shower', 'City View'],
    images: [U('photo-1611892440504-42a792e24d32'), U('photo-1582719478250-c89cae4dc85b'), U('photo-1595576508898-0ad5c879a061')],
    pano: '/panos/deluxe-room.jpg', status: 'Active',
  },
  {
    id: 'premium', name: 'Premium Room', rate: 7999, extraBed: 1200, adults: 3, children: 2, bed: 'King Bed + Sofa Bed', size: 450,
    desc: 'Elevated comfort with a private balcony overlooking the pool, marble bathroom with bathtub and curated in-room bar.',
    amenities: ['Free Wi-Fi', 'Air Conditioning', 'Smart TV', 'Mini Bar', 'Room Service', 'Safe Locker', 'Bathtub', 'Pool View', 'Private Balcony'],
    images: [U('photo-1618773928121-c32242e63f39'), U('photo-1596394516093-501ba68a0ba6'), U('photo-1591088398332-8a7791972843')],
    pano: '/panos/premium-room.jpg', status: 'Active',
  },
  {
    id: 'suite', name: 'Royal Suite', rate: 14999, extraBed: 1500, adults: 4, children: 2, bed: 'Super King Bed', size: 820,
    desc: 'Our signature suite: separate living room, jacuzzi, dedicated butler and panoramic views — royalty, redefined.',
    amenities: ['Free Wi-Fi', 'Air Conditioning', 'Smart TV', 'Mini Bar', 'Butler Service', 'Living Area', 'Jacuzzi', 'Bathtub', 'Private Balcony', 'City View'],
    images: [U('photo-1578683010236-d716f9a3f461'), U('photo-1590490360182-c33d57733427'), U('photo-1560448204-e02f11c3d0e2')],
    pano: '/panos/suite-lounge.jpg', status: 'Active',
  },
];

// Physical rooms: category -> room numbers
const roomPlan = { standard: [101, 102, 103, 104, 105, 106], deluxe: [201, 202, 203, 204, 205, 206], premium: [301, 302, 303, 304], suite: [401, 402] };
const initialStatus = { 102: 'Occupied', 104: 'Cleaning', 201: 'Occupied', 203: 'Reserved', 205: 'Maintenance', 302: 'Occupied', 304: 'Cleaning', 401: 'Occupied', 106: 'Blocked' };
export const ROOMS = Object.entries(roomPlan).flatMap(([cat, nos]) =>
  nos.map((no) => ({ no: String(no), categoryId: cat, floor: Math.floor(no / 100), status: initialStatus[no] || 'Available' }))
);

export const SERVICES = [
  { id: 'spa', qtyRule: 'per_person', name: 'Spa & Wellness', desc: 'Signature 60-minute Ayurvedic massage & aromatherapy session.', price: 2499, unit: 'per person', image: IMG.spa, available: true, category: 'Wellness' },
  { id: 'cab', qtyRule: 'items', options: DEFAULT_RATES.cab, name: 'Cab / Taxi', desc: 'Chauffeur-driven sedan. The fare depends on the distance you travel.', price: 2200, unit: 'per day', image: IMG.cab, available: true, category: 'Transport' },
  { id: 'airport', qtyRule: 'once', options: DEFAULT_RATES.airport, name: 'Airport Pickup & Drop', desc: 'Luxury sedan transfer to/from Rajiv Gandhi International Airport.', price: 1499, unit: 'per trip', image: IMG.airport, available: true, category: 'Transport' },
  { id: 'guide', qtyRule: 'per_day', options: DEFAULT_RATES.guide, name: 'Tourist Guide', desc: 'Certified city guide for heritage walks — Charminar, Golconda & more.', price: 1800, unit: 'per day', image: IMG.guide, available: true, category: 'Experiences' },
  { id: 'food', qtyRule: 'per_person_night', options: DEFAULT_RATES.food, name: 'Restaurant & Food Package', desc: 'Breakfast, lunch & dinner buffet at The Royal Table.', price: 1999, unit: 'per person / day', image: IMG.restaurant, available: true, category: 'Dining' },
  { id: 'laundry', qtyRule: 'items', options: DEFAULT_RATES.laundry, name: 'Laundry', desc: 'Same-day wash, dry-clean & press service.', price: 499, unit: 'per bag', image: IMG.laundry, available: true, category: 'Housekeeping' },
  { id: 'extrabed', qtyRule: 'per_night', name: 'Extra Bed', desc: 'Rollaway bed with fresh linen and pillows.', price: 1000, unit: 'per night', image: IMG.bed, available: true, category: 'Room' },
  { id: 'candle', qtyRule: 'per_day', name: 'Candlelight Dinner', desc: 'Private poolside dinner for two with a curated 5-course menu.', price: 5999, unit: 'per couple', image: IMG.dining, available: false, category: 'Dining' },
];

export const FACILITIES = [
  { icon: 'Waves', title: 'Infinity Pool', text: 'Temperature-controlled rooftop pool with skyline views.' },
  { icon: 'Sparkles', title: 'Royal Spa', text: 'Ayurvedic therapies, steam and sauna by expert therapists.' },
  { icon: 'UtensilsCrossed', title: 'Fine Dining', text: 'Multi-cuisine restaurant and an all-day café.' },
  { icon: 'Dumbbell', title: 'Fitness Centre', text: '24×7 gym with modern equipment and trainers.' },
  { icon: 'Wifi', title: 'High-Speed Wi-Fi', text: 'Complimentary fibre internet across the property.' },
  { icon: 'Car', title: 'Valet Parking', text: 'Secure covered parking with valet assistance.' },
  { icon: 'Briefcase', title: 'Business Centre', text: 'Meeting rooms and a banquet hall for 300 guests.' },
  { icon: 'ConciergeBell', title: '24×7 Concierge', text: 'Travel desk, currency exchange and guest relations.' },
];

export const KYC_TYPES = ['Aadhaar Card', 'Passport', 'Driving Licence', 'Voter ID', 'PAN Card'];

export const COUPONS = {
  ROYAL10: { type: 'percent', value: 10, label: '10% off on room charges' },
  WELCOME500: { type: 'flat', value: 500, label: '₹500 off for new guests' },
  SUITE20: { type: 'percent', value: 20, label: '20% off on Royal Suite', category: 'suite' },
};
export const TAX_RATE = 0.12;

export const ROLES = {
  super_admin: 'Super Admin',
  admin: 'Hotel Admin / Manager',
  receptionist: 'Receptionist',
  housekeeping: 'Housekeeping Staff',
  service: 'Service Staff',
  accounts: 'Accounts Staff',
  customer: 'Customer',
};

export const USERS = [
  { id: 'u1', name: 'Arjun Rao', email: 'superadmin@royalstay.com', phone: '9000000001', role: 'super_admin', status: 'Active', lastLogin: '2026-11-25 09:12' },
  { id: 'u2', name: 'Meera Kapoor', email: 'manager@royalstay.com', phone: '9000000002', role: 'admin', status: 'Active', lastLogin: '2026-11-25 08:40' },
  { id: 'u3', name: 'Rahul Verma', email: 'reception@royalstay.com', phone: '9000000003', role: 'receptionist', status: 'Active', lastLogin: '2026-11-25 07:55' },
  { id: 'u4', name: 'Sneha Iyer', email: 'reception2@royalstay.com', phone: '9000000004', role: 'receptionist', status: 'Active', lastLogin: '2026-11-24 22:10' },
  { id: 'u5', name: 'Lakshmi Devi', email: 'housekeeping@royalstay.com', phone: '9000000005', role: 'housekeeping', status: 'Active', lastLogin: '2026-11-25 07:00' },
  { id: 'u6', name: 'Ravi Kumar', email: 'hk2@royalstay.com', phone: '9000000006', role: 'housekeeping', status: 'Active', lastLogin: '2026-11-25 07:05' },
  { id: 'u7', name: 'Imran Khan', email: 'service@royalstay.com', phone: '9000000007', role: 'service', status: 'Active', lastLogin: '2026-11-25 08:15' },
  { id: 'u8', name: 'Priya Nair', email: 'accounts@royalstay.com', phone: '9000000008', role: 'accounts', status: 'Active', lastLogin: '2026-11-25 09:30' },
  { id: 'u9', name: 'Vikram Shetty', email: 'service2@royalstay.com', phone: '9000000009', role: 'service', status: 'Inactive', lastLogin: '2026-11-10 18:20' },
];

export const DEMO_CUSTOMER = { id: 'c1', name: 'Ananya Sharma', email: 'guest@royalstay.com', phone: '9876543210', role: 'customer', address: 'Jubilee Hills, Hyderabad', city: 'Hyderabad', verified: true };

const svc = (id, qty, date) => ({ id, qty, date });
const mk = (n, o) => ({ id: `RS-2026-${n}`, createdAt: '2026-11-20', services: [], kyc: { type: 'Aadhaar Card', number: 'XXXX-XXXX-4521', status: 'Verified', file: 'aadhaar.pdf' }, additionalGuests: [], ...o });

export const BOOKINGS = [
  mk(1001, { guest: { name: 'Ananya Sharma', email: 'guest@royalstay.com', phone: '9876543210', gender: 'Female', age: 29 }, customerId: 'c1', categoryId: 'deluxe', roomNo: null, checkIn: '2026-11-25', checkOut: '2026-11-28', adults: 2, children: 0, channel: 'Online', status: 'Confirmed', services: [svc('airport', 1, '2026-11-25'), svc('spa', 2, '2026-11-26')], payment: { total: 26117, paid: 10000, method: 'UPI' }, createdAt: '2026-11-12' }),
  mk(1002, { guest: { name: 'Rohan Mehta', email: 'rohan.m@gmail.com', phone: '9812345670', gender: 'Male', age: 41 }, categoryId: 'suite', roomNo: null, checkIn: '2026-11-25', checkOut: '2026-11-27', adults: 2, children: 1, channel: 'Online', status: 'Confirmed', services: [svc('food', 3, '2026-11-25')], payment: { total: 40316, paid: 40316, method: 'Card' }, kyc: { type: 'Passport', number: 'Z1234567', status: 'Pending', file: 'passport.jpg' } }),
  mk(1003, { guest: { name: 'Kavya Reddy', email: 'kavya.r@yahoo.com', phone: '9988776655', gender: 'Female', age: 34 }, categoryId: 'standard', roomNo: '102', checkIn: '2026-11-23', checkOut: '2026-11-25', adults: 1, children: 0, channel: 'Walk-in', status: 'Checked-in', payment: { total: 7838, paid: 4000, method: 'Cash' } }),
  mk(1004, { guest: { name: 'David Thomas', email: 'david.t@outlook.com', phone: '9123456780', gender: 'Male', age: 52 }, categoryId: 'deluxe', roomNo: '201', checkIn: '2026-11-22', checkOut: '2026-11-25', adults: 2, children: 0, channel: 'Online', status: 'Checked-in', services: [svc('laundry', 2, '2026-11-23'), svc('cab', 1, '2026-11-24')], payment: { total: 23794, paid: 23794, method: 'Card' } }),
  mk(1005, { guest: { name: 'Fatima Begum', email: 'fatima.b@gmail.com', phone: '9345678901', gender: 'Female', age: 38 }, categoryId: 'premium', roomNo: '302', checkIn: '2026-11-24', checkOut: '2026-11-27', adults: 2, children: 2, channel: 'Online', status: 'Checked-in', services: [svc('guide', 1, '2026-11-25')], payment: { total: 28892, paid: 15000, method: 'UPI' } }),
  mk(1006, { guest: { name: 'Sanjay Gupta', email: 'sanjay.g@gmail.com', phone: '9456789012', gender: 'Male', age: 45 }, categoryId: 'suite', roomNo: '401', checkIn: '2026-11-21', checkOut: '2026-11-26', adults: 2, children: 0, channel: 'Walk-in', status: 'Checked-in', payment: { total: 83994, paid: 50000, method: 'Card' } }),
  mk(1007, { guest: { name: 'Neha Joshi', email: 'neha.j@gmail.com', phone: '9567890123', gender: 'Female', age: 27 }, categoryId: 'deluxe', roomNo: '203', checkIn: '2026-11-26', checkOut: '2026-11-29', adults: 2, children: 1, channel: 'Online', status: 'Confirmed', payment: { total: 18477, paid: 5000, method: 'UPI' }, kyc: { type: 'Driving Licence', number: 'TS09 2019 0012345', status: 'Pending', file: 'dl.jpg' } }),
  mk(1008, { guest: { name: 'Ananya Sharma', email: 'guest@royalstay.com', phone: '9876543210', gender: 'Female', age: 29 }, customerId: 'c1', categoryId: 'premium', roomNo: '303', checkIn: '2026-09-10', checkOut: '2026-09-13', adults: 2, children: 0, channel: 'Online', status: 'Checked-out', payment: { total: 26876, paid: 26876, method: 'Card' }, createdAt: '2026-08-28' }),
  mk(1009, { guest: { name: 'Ananya Sharma', email: 'guest@royalstay.com', phone: '9876543210', gender: 'Female', age: 29 }, customerId: 'c1', categoryId: 'standard', roomNo: null, checkIn: '2026-07-02', checkOut: '2026-07-04', adults: 1, children: 0, channel: 'Online', status: 'Cancelled', payment: { total: 7838, paid: 7838, method: 'UPI', refunded: 6270 }, createdAt: '2026-06-20' }),
  mk(1010, { guest: { name: 'Arvind Pillai', email: 'arvind.p@gmail.com', phone: '9678901234', gender: 'Male', age: 60 }, categoryId: 'standard', roomNo: null, checkIn: '2026-11-27', checkOut: '2026-11-30', adults: 2, children: 0, channel: 'Walk-in', status: 'Confirmed', payment: { total: 11757, paid: 3000, method: 'Cash' } }),
  mk(1011, { guest: { name: 'Isha Malhotra', email: 'isha.m@gmail.com', phone: '9789012345', gender: 'Female', age: 31 }, categoryId: 'premium', roomNo: null, checkIn: '2026-11-25', checkOut: '2026-11-26', adults: 2, children: 0, channel: 'Online', status: 'Confirmed', payment: { total: 8959, paid: 0, method: '—' }, kyc: { type: 'Aadhaar Card', number: 'XXXX-XXXX-9981', status: 'Pending', file: 'aadhaar.jpg' } }),
  mk(1012, { guest: { name: 'Karthik Subramanian', email: 'karthik.s@gmail.com', phone: '9890123456', gender: 'Male', age: 36 }, categoryId: 'deluxe', roomNo: null, checkIn: '2026-11-18', checkOut: '2026-11-20', adults: 2, children: 0, channel: 'Online', status: 'Cancelled', payment: { total: 12318, paid: 12318, method: 'Card', refunded: 12318 }, createdAt: '2026-11-05' }),
];

export const SERVICE_REQUESTS = [
  { id: 'SR-501', bookingId: 'RS-2026-1001', serviceId: 'airport', guest: 'Ananya Sharma', room: '—', schedule: '2026-11-25 14:30', details: 'Flight 6E-2135 arriving 14:05, Terminal 1', assignedTo: 'Imran Khan', status: 'Pending', charge: 1499 },
  { id: 'SR-502', bookingId: 'RS-2026-1004', serviceId: 'laundry', guest: 'David Thomas', room: '201', schedule: '2026-11-25 10:00', details: '2 bags — dry clean suits', assignedTo: 'Imran Khan', status: 'In Progress', charge: 998 },
  { id: 'SR-503', bookingId: 'RS-2026-1005', serviceId: 'guide', guest: 'Fatima Begum', room: '302', schedule: '2026-11-25 09:00', details: 'Golconda Fort & Qutb Shahi Tombs', assignedTo: 'Vikram Shetty', status: 'Completed', charge: 1800 },
  { id: 'SR-504', bookingId: 'RS-2026-1001', serviceId: 'spa', guest: 'Ananya Sharma', room: '—', schedule: '2026-11-26 17:00', details: 'Couple massage — 2 persons', assignedTo: '', status: 'Pending', charge: 4998 },
  { id: 'SR-505', bookingId: 'RS-2026-1002', serviceId: 'food', guest: 'Rohan Mehta', room: '—', schedule: '2026-11-25 19:30', details: 'Jain meal for 1 guest', assignedTo: '', status: 'Pending', charge: 5997 },
];

export const MAINTENANCE = [
  { id: 'MT-31', room: '205', issue: 'AC not cooling — compressor check', priority: 'High', reportedBy: 'Ravi Kumar', date: '2026-11-24', status: 'In Progress' },
  { id: 'MT-32', room: '106', issue: 'Bathroom tiles replacement', priority: 'Medium', reportedBy: 'Lakshmi Devi', date: '2026-11-20', status: 'Open' },
];

export const HK_TASKS = [
  { room: '104', type: 'Checkout Clean', assignedTo: 'Lakshmi Devi', status: 'In Progress', since: '09:40' },
  { room: '304', type: 'Checkout Clean', assignedTo: '', status: 'Pending', since: '10:15' },
];

export const MONTHLY = [
  { m: 'Jun', revenue: 1840000, online: 162, offline: 58, occ: 64 },
  { m: 'Jul', revenue: 1620000, online: 141, offline: 49, occ: 58 },
  { m: 'Aug', revenue: 2010000, online: 178, offline: 61, occ: 69 },
  { m: 'Sep', revenue: 2260000, online: 196, offline: 66, occ: 74 },
  { m: 'Oct', revenue: 2590000, online: 221, offline: 72, occ: 81 },
  { m: 'Nov', revenue: 2410000, online: 208, offline: 69, occ: 78 },
];

export const NOTIFICATION_TEMPLATES = [
  { id: 'n1', event: 'Customer Registration', email: true, sms: true, whatsapp: false, audience: 'Customer' },
  { id: 'n2', event: 'Booking Confirmation', email: true, sms: true, whatsapp: true, audience: 'Customer' },
  { id: 'n3', event: 'Payment Confirmation', email: true, sms: true, whatsapp: true, audience: 'Customer' },
  { id: 'n4', event: 'Booking Cancellation / Modification', email: true, sms: true, whatsapp: true, audience: 'Customer' },
  { id: 'n5', event: 'Check-in Confirmation', email: true, sms: false, whatsapp: true, audience: 'Customer' },
  { id: 'n6', event: 'Check-out & Invoice', email: true, sms: false, whatsapp: true, audience: 'Customer' },
  { id: 'n7', event: 'Payment Reminder', email: true, sms: true, whatsapp: true, audience: 'Customer' },
  { id: 'n8', event: 'Additional Service Confirmation', email: true, sms: false, whatsapp: true, audience: 'Customer' },
  { id: 'n9', event: 'New Booking Alert', email: true, sms: false, whatsapp: false, audience: 'Staff' },
  { id: 'n10', event: 'Room Ready for Cleaning', email: false, sms: true, whatsapp: false, audience: 'Staff' },
  { id: 'n11', event: 'Service Request Assigned', email: false, sms: true, whatsapp: true, audience: 'Staff' },
];

export const NOTIFICATION_LOG = [
  { id: 1, to: 'Ananya Sharma', event: 'Booking Confirmation', channel: 'WhatsApp', time: '2026-11-25 09:02', status: 'Delivered' },
  { id: 2, to: 'Rohan Mehta', event: 'Payment Confirmation', channel: 'Email', time: '2026-11-25 08:47', status: 'Delivered' },
  { id: 3, to: 'Isha Malhotra', event: 'Payment Reminder', channel: 'SMS', time: '2026-11-25 08:30', status: 'Failed' },
  { id: 4, to: 'Lakshmi Devi', event: 'Room Ready for Cleaning', channel: 'SMS', time: '2026-11-25 08:12', status: 'Delivered' },
  { id: 5, to: 'Neha Joshi', event: 'Booking Confirmation', channel: 'Email', time: '2026-11-24 19:20', status: 'Delivered' },
];

export const REVIEWS = [
  { name: 'Priyanka & Aditya', city: 'Mumbai', text: 'The Royal Suite was breathtaking. The butler remembered every little preference — truly a royal stay.', rating: 5 },
  { name: 'James Walker', city: 'London', text: 'Seamless online booking, instant confirmation on WhatsApp and the airport pickup was right on time.', rating: 5 },
  { name: 'Deepa Krishnan', city: 'Chennai', text: 'Loved the 360° room preview — what we saw is exactly what we got. Spa was heavenly!', rating: 4 },
];

export const GALLERY = [
  { src: IMG.pool, cat: 'Pool', cls: 'wide' },
  { src: CATEGORIES[3].images[0], cat: 'Rooms', cls: 'tall' },
  { src: IMG.lobby, cat: 'Lobby' },
  { src: IMG.spa, cat: 'Spa' },
  { src: IMG.restaurant, cat: 'Dining', cls: 'tall' },
  { src: CATEGORIES[1].images[0], cat: 'Rooms' },
  { src: IMG.resort, cat: 'Exterior', cls: 'wide' },
  { src: IMG.poolNight, cat: 'Pool' },
  { src: CATEGORIES[2].images[0], cat: 'Rooms' },
  { src: IMG.dining, cat: 'Dining' },
  { src: IMG.exterior, cat: 'Exterior' },
  { src: IMG.facade, cat: 'Exterior' },
  { src: '/images/hotel-seaside.jpg', cat: 'Exterior' },
  { src: IMG.gym, cat: 'Fitness' },
];
