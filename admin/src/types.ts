export interface AdminUser {
  email: string;
  role: 'admin';
}

export interface MidRouteStop {
  id: string;
  name: string;
  fare: number;
  sortOrder: number;
}

export interface DriverSummary {
  id: string;
  driverCode: string;
  fullName: string;
  phone: string;
  carModel: string;
  plateNumber: string;
  agentCode: string | null;
  isVerified: boolean;
  paymentMode: 'BASIC' | 'ADVANCED';
  offlinePayments: boolean;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  nextStopEnabled: boolean;
  theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  language: 'EN' | 'AM';
  balance: number;
  totalIncome: number;
  totalPassengers: number;
  totalTrips: number;
  activeRouteId: string | null;
  createdAt: string;
  counts?: {
    routes: number;
    trips: number;
    transactions: number;
  };
}

export interface AdminRouteItem {
  id: string;
  fromName: string;
  toName: string;
  fare: number;
  stops: MidRouteStop[];
  createdAt: string;
  isActive?: boolean;
  driver?: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
  };
}

export interface AdminTripItem {
  id: string;
  routeId: string | null;
  status: 'ACTIVE' | 'FINISHED';
  seatCount: number;
  seats: boolean[];
  totalPaid: number;
  ridersCount: number;
  startedAt: string;
  finishedAt: string | null;
  driver?: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    carModel: string;
    plateNumber: string;
  };
  route?: {
    id: string;
    fromName: string;
    toName: string;
    fare: number;
  } | null;
}

export interface AdminTransactionItem {
  id: string;
  tripId: string | null;
  type: 'FARE' | 'WITHDRAWAL';
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  amount: number;
  seatNumber: number | null;
  reference: string | null;
  createdAt: string;
  driver?: {
    id: string;
    fullName: string;
    phone: string;
    driverCode: string;
    plateNumber: string;
  };
}

export interface OverviewResponse {
  stats: {
    totalDrivers: number;
    verifiedDrivers: number;
    activeTrips: number;
    totalTrips: number;
    totalRoutes: number;
    totalTransactions: number;
    grossVolume: number;
    totalWithdrawn: number;
    totalDriverBalances: number;
  };
  dailyRevenue: Array<{
    date: string;
    amount: number;
    count: number;
  }>;
  recentTransactions: AdminTransactionItem[];
}

export interface DriverDetailResponse {
  driver: DriverSummary;
  routes: AdminRouteItem[];
  trips: AdminTripItem[];
  transactions: AdminTransactionItem[];
}
