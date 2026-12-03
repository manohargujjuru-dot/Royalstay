// Default website policies. One section per line, written as "Heading: text".
// Admin → Hotel Settings → Policies edits the same format.
export const DEFAULT_POLICIES = {
  terms: [
    'Booking: All bookings are subject to availability and are confirmed only after a unique Booking ID is generated and shared with you.',
    'Identity / KYC: A valid government-issued photo ID (Aadhaar, Passport, Driving Licence, Voter ID) is mandatory for every adult guest. Online bookings require ID upload during booking.',
    'Check-in and check-out: Standard check-in is 12:00 PM and check-out is 11:00 AM. Early check-in or late check-out is subject to availability and may be chargeable.',
    'Payments: Advance, partial or full payment is accepted. Any outstanding balance must be settled at check-out. All prices are subject to applicable GST (12%).',
    'Conduct: Guests are responsible for any damage to hotel property. The hotel reserves the right to refuse service in case of misconduct.',
  ].join('\n'),
  privacy: [
    'Information we collect: Name, contact details, ID documents, payment information and stay preferences provided during registration and booking.',
    'How we use it: To process bookings, comply with legal guest-registration requirements, send confirmations and improve our services.',
    'KYC document security: Identity documents are stored privately and are accessible only to authorised front-office staff.',
    'Sharing: We never sell your data. Information is shared only with payment processors and authorities when legally required.',
    'Your rights: You can view, update or request deletion of your personal data by contacting us.',
  ].join('\n'),
  cancellation: [
    "More than 7 days before check-in: 100% refund of the amount paid.",
    '3 to 7 days before check-in: 80% refund of the amount paid.',
    '24 hours to 3 days before check-in: 50% refund of the amount paid.',
    "Less than 24 hours or no-show: No refund.",
    'Refund timeline: Refunds are processed to the original payment method within 5–7 working days.',
  ].join('\n'),
  hotel: [
    'Smoking: Smoking is not permitted indoors.',
    'Pets: Pets are not allowed.',
    'Visitors: All visitors must register at reception.',
  ].join('\n'),
};

export const POLICY_TITLES = { terms: 'Terms & Conditions', privacy: 'Privacy Policy', cancellation: 'Cancellation Policy', hotel: 'Hotel Policies' };
