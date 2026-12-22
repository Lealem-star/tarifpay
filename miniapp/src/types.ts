export type Lang = 'en' | 'am';

export interface PassengerProfile {
  id: string;
  fullName: string;
  phone: string | null;
  coinsBalance: number;
  lifetimeCoins: number;
  totalTrips: number;
  totalSpent: number;
  avgCost?: number;
}

export interface MidRouteStop {
  id: string;
  name: string;
  fare: number;
  sortOrder: number;
}

export interface DriverLookupResponse {
  driver: {
    driverCode: string;
    fullName: string;
    carModel: string;
    plateNumber: string;
    paymentMode: 'BASIC' | 'ADVANCED';
    seatCount: number;
  };
  activeRoute: {
    id: string;
    fromName: string;
    toName: string;
    fare: number;
    stops: MidRouteStop[];
  } | null;
  activeTrip: {
    id: string;
    routeId: string | null;
    status: 'ACTIVE' | 'FINISHED';
    seatCount: number;
    seats: boolean[];
    totalPaid: number;
    ridersCount: number;
  } | null;
}

export interface TravelRecord {
  id: string;
  amount: number;
  seatNumber: number | null;
  coinsEarned: number;
  createdAt: string;
  driver: {
    fullName: string;
    driverCode: string;
    carModel: string;
    plateNumber: string;
  };
  route: {
    fromName: string;
    toName: string;
  } | null;
}

export interface PassengerMeResponse {
  passenger: PassengerProfile;
  travels: TravelRecord[];
}

export interface PreOrderResponse {
  mode: 'live' | 'sandbox_mock';
  orderId: string;
  merchOrderId: string;
  prepayId: string;
  rawRequest: string;
  amount: number;
  seatNumber: number | null;
  driver: {
    driverCode: string;
    fullName: string;
    carModel: string;
    plateNumber: string;
  };
}

export interface OrderVerificationResponse {
  merchOrderId: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  amount: number;
  seatNumber: number | null;
  coinsEarned: number;
  paidAt: string | null;
  createdAt: string;
}

export type BridgeRuntimeKind =
  | 'macle_jsapi'
  | 'macle_legacy_webview'
  | 'browser';

export type NativePaymentOutcome =
  | { status: 'verify_required'; message?: string }
  | { status: 'cancelled'; message: string }
  | { status: 'failed'; message: string }
  | { status: 'browser_fallback' };
