// Starting rate lists. The hotel changes them in Admin → Services Catalogue.
// perKm: true means the price is for one kilometre and the guest types the distance.
export const DEFAULT_RATES = {
  airport: [
    { label: 'Pickup: airport to hotel', price: 1499 },
    { label: 'Drop: hotel to airport', price: 1499 },
  ],
  guide: [
    { label: 'Half day (4 hours)', price: 1000 },
    { label: 'Full day (8 hours)', price: 1800 },
  ],
  food: [
    { label: 'Breakfast only', price: 499 },
    { label: 'Half board: breakfast + dinner', price: 1299 },
    { label: 'Full board: all meals', price: 1999 },
  ],
  cab: [
    { label: 'Up to 5 km', price: 150 },
    { label: 'Up to 10 km', price: 280 },
    { label: 'Up to 20 km', price: 500 },
    { label: 'Up to 40 km', price: 900 },
    { label: 'Full day, up to 80 km', price: 2200 },
    { label: 'Other distance', price: 25, perKm: true },
  ],
  laundry: [
    { label: 'Shirt / T-shirt: wash & iron', price: 60 },
    { label: 'Trousers / jeans: wash & iron', price: 80 },
    { label: 'Saree: wash & iron', price: 150 },
    { label: 'Suit (2 piece): dry clean', price: 350 },
    { label: 'Jacket / dress: dry clean', price: 220 },
    { label: 'Ironing only (per piece)', price: 30 },
  ],
};
