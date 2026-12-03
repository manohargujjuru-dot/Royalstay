// ================= Role-Based Access Control =================
// Every dashboard route declares which roles may open it. The sidebar and route guard
// both read from this single map, so a user never sees or reaches a module outside their role.

export const STAFF_ROLES = ['super_admin', 'admin', 'receptionist', 'housekeeping', 'service', 'accounts'];

export const NAV = [
  { group: 'Overview' },
  { path: '/app/dashboard', label: 'Admin Dashboard', icon: 'LayoutDashboard', roles: ['super_admin', 'admin'] },
  { path: '/app/reception', label: 'Reception Desk', icon: 'ConciergeBell', roles: ['super_admin', 'admin', 'receptionist'] },

  { group: 'Front Office' },
  { path: '/app/bookings', label: 'All Bookings', icon: 'CalendarCheck', roles: ['super_admin', 'admin', 'receptionist', 'accounts'] },
  { path: '/app/calendar', label: 'Room Calendar', icon: 'CalendarRange', roles: ['super_admin', 'admin', 'receptionist'] },
  { path: '/app/walk-in', label: 'Walk-in Booking', icon: 'UserPlus', roles: ['super_admin', 'admin', 'receptionist'] },
  { path: '/app/check-in', label: 'Check-in', icon: 'LogIn', roles: ['super_admin', 'admin', 'receptionist'] },
  { path: '/app/check-out', label: 'Check-out', icon: 'LogOut', roles: ['super_admin', 'admin', 'receptionist'] },

  { group: 'Operations' },
  { path: '/app/housekeeping', label: 'Housekeeping', icon: 'Sparkles', roles: ['super_admin', 'admin', 'housekeeping', 'receptionist'] },
  { path: '/app/service-tasks', label: 'Service Requests', icon: 'BellRing', roles: ['super_admin', 'admin', 'service', 'receptionist'] },

  { group: 'Finance' },
  { path: '/app/payments', label: 'Payments & Billing', icon: 'CreditCard', roles: ['super_admin', 'admin', 'accounts', 'receptionist'] },

  { group: 'Management' },
  { path: '/app/rooms', label: 'Rooms & Categories', icon: 'BedDouble', roles: ['super_admin', 'admin'] },
  { path: '/app/services', label: 'Services Catalogue', icon: 'Gem', roles: ['super_admin', 'admin'] },
  { path: '/app/reports', label: 'Reports & Analytics', icon: 'BarChart3', roles: ['super_admin', 'admin', 'accounts'] },
  { path: '/app/notifications', label: 'Notifications', icon: 'Send', roles: ['super_admin', 'admin'] },
  { path: '/app/users', label: 'Users & Roles', icon: 'ShieldCheck', roles: ['super_admin'] },
  { path: '/app/settings', label: 'Hotel Settings', icon: 'Settings', roles: ['super_admin', 'admin'] },
  { path: '/app/audit', label: 'Audit Log', icon: 'ScrollText', roles: ['super_admin'] },
];

export const HOME_BY_ROLE = {
  super_admin: '/app/dashboard',
  admin: '/app/dashboard',
  receptionist: '/app/reception',
  housekeeping: '/app/housekeeping',
  service: '/app/service-tasks',
  accounts: '/app/payments',
  customer: '/account',
};

export const canAccess = (role, path) => {
  const item = NAV.find((n) => n.path && path.startsWith(n.path));
  return !item || item.roles.includes(role);
};

export const navFor = (role) => {
  const out = [];
  let pendingGroup = null;
  for (const n of NAV) {
    if (n.group) { pendingGroup = n; continue; }
    if (n.roles.includes(role)) {
      if (pendingGroup) { out.push(pendingGroup); pendingGroup = null; }
      out.push(n);
    }
  }
  return out;
};

// Permission matrix shown in Users & Roles (descriptive, mirrors the spec)
export const PERMISSIONS = [
  { perm: 'System configuration & settings', roles: ['super_admin', 'admin'] },
  { perm: 'User & role management', roles: ['super_admin'] },
  { perm: 'Room / category / pricing management', roles: ['super_admin', 'admin'] },
  { perm: 'View all bookings', roles: ['super_admin', 'admin', 'receptionist', 'accounts'] },
  { perm: 'Walk-in booking', roles: ['super_admin', 'admin', 'receptionist'] },
  { perm: 'Check-in / Check-out', roles: ['super_admin', 'admin', 'receptionist'] },
  { perm: 'KYC verification', roles: ['super_admin', 'admin', 'receptionist'] },
  { perm: 'Housekeeping status updates', roles: ['super_admin', 'admin', 'housekeeping'] },
  { perm: 'Report maintenance issues', roles: ['super_admin', 'admin', 'housekeeping', 'receptionist'] },
  { perm: 'Service request fulfilment', roles: ['super_admin', 'admin', 'service'] },
  { perm: 'Payment collection', roles: ['super_admin', 'admin', 'receptionist', 'accounts'] },
  { perm: 'Refunds & invoice generation', roles: ['super_admin', 'admin', 'accounts'] },
  { perm: 'Reports & analytics', roles: ['super_admin', 'admin', 'accounts'] },
  { perm: 'Online booking & own profile', roles: ['customer'] },
];
