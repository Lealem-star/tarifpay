import {
  createApi,
  type BaseQueryFn,
} from '@reduxjs/toolkit/query/react';
import { scopedApiRequest, type ApiScope } from '../../lib/api';
import type {
  AdminAuditLogsResponse,
  AdminCampaignBannerItem,
  AdminCampaignEntryItem,
  AdminCampaignItem,
  AdminCampaignOverview,
  AdminPassengerDetailResponse,
  AdminPassengerItem,
  AdminPassengersSummary,
  AdminRefundRequestItem,
  AdminTransactionItem,
  AdminUser,
  CampaignsHistoryResponse,
  CommissionConfig,
  CommissionHistoryItem,
  DriverDetailResponse,
  DriverLookupResponse,
  DriversHistoryResponse,
  DriversSummaryStats,
  DriverSummary,
  MoneySettingsHistoryResponse,
  OverviewResponse,
  PassengerEntriesResponse,
  PassengerMeResponse,
  PassengerProfile,
  PublicBannerItem,
  RefundsHistoryResponse,
  RoutesHistoryResponse,
  StaffHistoryResponse,
  SystemSettingsConfig,
  SystemSettingsHistoryResponse,
  SystemSettingsStatus,
  TransactionCommissionSummary,
  WithdrawalsHistoryResponse,
} from '../../types';

export interface ScopedQueryArgs {
  url: string;
  scope?: ApiScope;
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
}

export interface ApiErrorShape {
  message: string;
}

const scopedBaseQuery: BaseQueryFn<
  ScopedQueryArgs,
  unknown,
  ApiErrorShape
> = async ({ url, scope = 'admin', method = 'GET', body, timeoutMs }) => {
  try {
    const data = await scopedApiRequest<unknown>(url, scope, {
      method,
      timeoutMs,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { data };
  } catch (err) {
    return {
      error: {
        message: err instanceof Error ? err.message : 'Request failed',
      },
    };
  }
};

export interface PublicCampaignSummary {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  status: string;
  startDate: string;
  endDate: string;
  durationDays?: number;
  termsAndConditions?: string | null;
  prizes?: Array<{
    participantType: 'PASSENGER' | 'DRIVER';
    prizeName: string;
    prizeDescription?: string | null;
    prizeDetails?: string | null;
  }>;
}

export interface PublicCampaignResponse {
  activeCampaign: PublicCampaignSummary | null;
  latestClosedCampaign?: PublicCampaignSummary | null;
}

export interface CampaignReportData {
  campaign: AdminCampaignItem;
  entryIssuanceReport: Array<{
    participantType: string;
    status: string;
    _count: { id: number };
  }>;
  dailyEntryGeneration: Array<{
    day: string;
    participantType: string;
    total: number;
  }>;
  passengerParticipationReport: {
    uniquePassengers: number;
    totalEntries: number;
  };
  driverParticipationReport: {
    uniqueDrivers: number;
    totalEntries: number;
  };
  invalidatedEntryReport: Array<{
    publicEntryNumber: string;
    participantType: string;
    paymentReference: string | null;
    tripReference: string | null;
    invalidationReason: string | null;
    invalidatedAt: string | null;
  }>;
  auditLogs: Array<{
    id: string;
    adminEmail: string;
    action: string;
    entityType: string;
    entityId: string | null;
    reason: string | null;
    createdAt: string;
  }>;
}

export const TARIFPAY_TAG_TYPES = [
  'AdminMe',
  'AdminOverview',
  'Driver',
  'DriverDetail',
  'Transaction',
  'Refund',
  'Campaign',
  'CampaignEntries',
  'CampaignReport',
  'CampaignBanner',
  'PublicBanners',
  'PublicCampaign',
  'Staff',
  'Passenger',
  'CommissionConfig',
  'SystemSettings',
  'AuditLog',
  'StaffHistory',
  'MoneySettingsHistory',
  'SystemSettingsHistory',
  'DriversHistory',
  'RoutesHistory',
  'CampaignsHistory',
  'WithdrawalsHistory',
  'RefundsHistory',
  'PassengerMe',
  'PassengerEntries',
  'PassengerRefundHistory',
  'DriverLookup',
] as const;

export const tarifpayApi = createApi({
  reducerPath: 'tarifpayApi',
  baseQuery: scopedBaseQuery,
  tagTypes: TARIFPAY_TAG_TYPES,
  endpoints: (builder) => ({
    // ---------- Public Endpoints ----------
    getPublicBanners: builder.query<PublicBannerItem[], void>({
      query: () => ({ url: '/campaigns/banners', scope: 'public' }),
      transformResponse: (res: { banners?: PublicBannerItem[] }) =>
        Array.isArray(res?.banners) ? res.banners : [],
      providesTags: ['PublicBanners'],
    }),

    getActiveCampaign: builder.query<PublicCampaignResponse, void>({
      query: () => ({ url: '/campaigns/active', scope: 'public' }),
      providesTags: ['PublicCampaign'],
    }),

    // ---------- Passenger Endpoints ----------
    getPassengerMe: builder.query<PassengerMeResponse, void>({
      query: () => ({ url: '/passenger/me', scope: 'passenger' }),
      providesTags: ['PassengerMe'],
    }),

    updatePassengerMe: builder.mutation<
      { passenger: PassengerProfile },
      { fullName: string }
    >({
      query: (body) => ({
        url: '/passenger/me',
        scope: 'passenger',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['PassengerMe'],
    }),

    getPassengerEntries: builder.query<PassengerEntriesResponse, void>({
      query: () => ({
        url: '/campaigns/passenger/entries',
        scope: 'passenger',
      }),
      providesTags: ['PassengerEntries'],
    }),

    getPassengerRefundHistory: builder.query<
      RefundsHistoryResponse,
      {
        status?: string;
        search?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({ status, search, page = 1, pageSize = 15 }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (status && status !== 'ALL') qs.set('status', status);
        if (search?.trim()) qs.set('search', search.trim());
        return {
          url: `/passenger/refund-history?${qs.toString()}`,
          scope: 'passenger',
        };
      },
      providesTags: ['PassengerRefundHistory'],
    }),

    lookupDriver: builder.query<DriverLookupResponse, string>({
      query: (driverCode) => ({
        url: `/passenger/driver/${encodeURIComponent(driverCode)}`,
        scope: 'passenger',
      }),
      providesTags: (_res, _err, driverCode) => [
        { type: 'DriverLookup', id: driverCode },
      ],
    }),

    requestPassengerOtp: builder.mutation<
      { ok: boolean; phone: string; devOtp?: string },
      { phone: string }
    >({
      query: (body) => ({
        url: '/passenger/auth/request-otp',
        scope: 'public',
        method: 'POST',
        body,
      }),
    }),

    verifyPassengerOtp: builder.mutation<
      { token: string; passenger: PassengerProfile },
      { phone: string; code: string }
    >({
      query: (body) => ({
        url: '/passenger/auth/verify-otp',
        scope: 'public',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['PassengerMe', 'PassengerEntries'],
    }),

    // ---------- Staff / Admin Endpoints ----------
    getAdminMe: builder.query<{ admin: AdminUser }, void>({
      query: () => ({ url: '/admin/me', scope: 'admin' }),
      providesTags: ['AdminMe'],
    }),

    updateAdminProfile: builder.mutation<
      { token: string; admin: AdminUser },
      {
        fullName: string;
        phone: string;
        email: string | null;
        profilePicture: string | null;
      }
    >({
      query: (body) => ({
        url: '/admin/me/profile',
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['AdminMe', 'Staff'],
    }),

    updateAdminPassword: builder.mutation<
      { ok: boolean; message: string },
      {
        currentPassword: string;
        newPassword: string;
        confirmPassword: string;
      }
    >({
      query: (body) => ({
        url: '/admin/me/password',
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
    }),

    getAdminOverview: builder.query<OverviewResponse, void>({
      query: () => ({ url: '/admin/overview', scope: 'admin' }),
      providesTags: ['AdminOverview'],
    }),

    getAdminTransactions: builder.query<
      {
        transactions: AdminTransactionItem[];
        commissionSummary?: TransactionCommissionSummary;
      },
      { type: 'FARE' | 'WITHDRAWAL'; status: string; search: string }
    >({
      query: ({ type, status, search }) => {
        const qs = new URLSearchParams({ type, status, search });
        return { url: `/admin/transactions?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: ['Transaction'],
    }),

    updateTransactionStatus: builder.mutation<
      unknown,
      {
        id: string;
        status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
        reference?: string;
        reason?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/transactions/${id}/status`,
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: [
        'Transaction',
        'WithdrawalsHistory',
        'AdminOverview',
        'Driver',
        'DriverDetail',
      ],
    }),

    getWithdrawalsHistory: builder.query<
      WithdrawalsHistoryResponse,
      {
        driverId?: string;
        status?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({
        driverId,
        status,
        search,
        person,
        from,
        to,
        page = 1,
        pageSize = 15,
      }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (driverId) qs.set('driverId', driverId);
        if (status && status !== 'ALL') qs.set('status', status);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return {
          url: `/admin/history/withdrawals?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: ['WithdrawalsHistory'],
    }),

    getAdminRefundRequests: builder.query<
      { refundRequests: AdminRefundRequestItem[] },
      { status: string }
    >({
      query: ({ status }) => {
        const qs = new URLSearchParams({ status });
        return { url: `/admin/refund-requests?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: ['Refund'],
    }),

    getRefundsHistory: builder.query<
      RefundsHistoryResponse,
      {
        refundId?: string;
        status?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({
        refundId,
        status,
        search,
        person,
        from,
        to,
        page = 1,
        pageSize = 15,
      }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (refundId) qs.set('refundId', refundId);
        if (status && status !== 'ALL') qs.set('status', status);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return {
          url: `/admin/history/refunds?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: ['RefundsHistory'],
    }),

    createRefundRequest: builder.mutation<
      unknown,
      { merchOrderId: string; seatNumbers?: number[]; reason: string }
    >({
      query: (body) => ({
        url: '/admin/refund-requests',
        scope: 'admin',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Refund', 'RefundsHistory', 'AdminOverview'],
    }),

    approveRefundRequest: builder.mutation<
      unknown,
      { id: string; reviewNote?: string }
    >({
      query: ({ id, reviewNote }) => ({
        url: `/admin/refund-requests/${id}/approve`,
        scope: 'admin',
        method: 'PATCH',
        body: { reviewNote },
      }),
      invalidatesTags: [
        'Refund',
        'RefundsHistory',
        'AdminOverview',
        'Transaction',
        'Campaign',
        'CampaignEntries',
      ],
    }),

    rejectRefundRequest: builder.mutation<
      unknown,
      { id: string; reviewNote: string }
    >({
      query: ({ id, reviewNote }) => ({
        url: `/admin/refund-requests/${id}/reject`,
        scope: 'admin',
        method: 'PATCH',
        body: { reviewNote },
      }),
      invalidatesTags: ['Refund', 'RefundsHistory', 'AdminOverview'],
    }),

    completeRefundRequest: builder.mutation<
      unknown,
      { id: string; transferReference: string }
    >({
      query: ({ id, transferReference }) => ({
        url: `/admin/refund-requests/${id}/complete`,
        scope: 'admin',
        method: 'PATCH',
        body: { transferReference },
      }),
      invalidatesTags: ['Refund', 'RefundsHistory', 'AdminOverview'],
    }),

    getAdminDrivers: builder.query<
      { summary?: DriversSummaryStats; drivers: DriverSummary[] },
      { search: string; verified: string; vehicle: string }
    >({
      query: ({ search, verified, vehicle }) => {
        const qs = new URLSearchParams({ search, verified, vehicle });
        return { url: `/admin/drivers?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: ['Driver'],
    }),

    getAdminDriverDetail: builder.query<
      DriverDetailResponse,
      { driverId: string; range: string; from?: string; to?: string }
    >({
      query: ({ driverId, range, from, to }) => {
        const qs = new URLSearchParams({ range });
        if (range === 'custom' && from && to) {
          qs.set('from', from);
          qs.set('to', to);
        }
        return {
          url: `/admin/drivers/${driverId}?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: (_res, _err, { driverId }) => [
        { type: 'DriverDetail', id: driverId },
      ],
    }),

    getDriversHistory: builder.query<
      DriversHistoryResponse,
      {
        driverId?: string;
        eventType?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({
        driverId,
        eventType,
        search,
        person,
        from,
        to,
        page = 1,
        pageSize = 15,
      }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (driverId) qs.set('driverId', driverId);
        if (eventType && eventType !== 'ALL') qs.set('eventType', eventType);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return { url: `/admin/history/drivers?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: (_res, _err, { driverId }) => [
        'DriversHistory',
        ...(driverId ? [{ type: 'DriverDetail' as const, id: driverId }] : []),
      ],
    }),

    getRoutesHistory: builder.query<
      RoutesHistoryResponse,
      {
        driverId?: string;
        routeId?: string;
        eventType?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({
        driverId,
        routeId,
        eventType,
        search,
        person,
        from,
        to,
        page = 1,
        pageSize = 15,
      }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (driverId) qs.set('driverId', driverId);
        if (routeId) qs.set('routeId', routeId);
        if (eventType && eventType !== 'ALL') qs.set('eventType', eventType);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return { url: `/admin/history/routes?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: (_res, _err, { driverId }) => [
        'RoutesHistory',
        ...(driverId ? [{ type: 'DriverDetail' as const, id: driverId }] : []),
      ],
    }),

    patchAdminDriver: builder.mutation<
      { driver: DriverDetailResponse['driver'] },
      { driverId: string; body: Record<string, unknown> }
    >({
      query: ({ driverId, body }) => ({
        url: `/admin/drivers/${driverId}`,
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_res, _err, { driverId }) => [
        'Driver',
        'DriversHistory',
        { type: 'DriverDetail', id: driverId },
        'AdminOverview',
      ],
    }),

    patchAdminDriverStatus: builder.mutation<
      { driver: DriverDetailResponse['driver'] },
      { driverId: string; isSuspended: boolean; reason?: string }
    >({
      query: ({ driverId, ...body }) => ({
        url: `/admin/drivers/${driverId}/status`,
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_res, _err, { driverId }) => [
        'Driver',
        'DriversHistory',
        { type: 'DriverDetail', id: driverId },
        'AdminOverview',
      ],
    }),

    finishAdminTrip: builder.mutation<unknown, { tripId: string; driverId: string }>({
      query: ({ tripId }) => ({
        url: `/admin/trips/${tripId}/finish`,
        scope: 'admin',
        method: 'POST',
      }),
      invalidatesTags: (_res, _err, { driverId }) => [
        'Driver',
        { type: 'DriverDetail', id: driverId },
        'AdminOverview',
      ],
    }),

    getAdminStaff: builder.query<{ staff: AdminUser[] }, void>({
      query: () => ({ url: '/admin/staff', scope: 'admin' }),
      providesTags: ['Staff'],
    }),

    getAdminPassengers: builder.query<
      {
        totalCount: number;
        summary?: AdminPassengersSummary;
        passengers: AdminPassengerItem[];
      },
      { search: string }
    >({
      query: ({ search }) => {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('search', search.trim());
        return { url: `/admin/passengers?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: ['Passenger'],
    }),

    getAdminPassengerDetail: builder.query<AdminPassengerDetailResponse, string>({
      query: (id) => ({ url: `/admin/passengers/${id}`, scope: 'admin' }),
      providesTags: (_res, _err, id) => [{ type: 'Passenger', id }],
    }),

    saveAdminStaff: builder.mutation<
      unknown,
      { id?: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: id ? `/admin/staff/${id}` : '/admin/staff',
        scope: 'admin',
        method: id ? 'PATCH' : 'POST',
        body,
      }),
      invalidatesTags: ['Staff', 'StaffHistory', 'AdminOverview'],
    }),

    getStaffHistory: builder.query<
      StaffHistoryResponse,
      {
        role?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({ role, search, person, from, to, page = 1, pageSize = 15 }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (role && role !== 'ALL') qs.set('role', role);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return { url: `/admin/history/staff?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: ['StaffHistory'],
    }),

    getCommissionConfig: builder.query<
      { config: CommissionConfig; history?: CommissionHistoryItem[] },
      void
    >({
      query: () => ({ url: '/admin/commission-config', scope: 'admin' }),
      providesTags: ['CommissionConfig'],
    }),

    getMoneySettingsHistory: builder.query<
      MoneySettingsHistoryResponse,
      {
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({ search, person, from, to, page = 1, pageSize = 15 }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return {
          url: `/admin/history/money-settings?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: ['MoneySettingsHistory'],
    }),

    updateCommissionConfig: builder.mutation<
      { config: CommissionConfig; history?: CommissionHistoryItem[] },
      Record<string, unknown>
    >({
      query: (body) => ({
        url: '/admin/commission-config',
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: [
        'CommissionConfig',
        'MoneySettingsHistory',
        'AdminOverview',
        'Transaction',
      ],
    }),

    getSystemSettings: builder.query<
      { settings: SystemSettingsConfig; status: SystemSettingsStatus },
      void
    >({
      query: () => ({ url: '/admin/system-settings', scope: 'admin' }),
      providesTags: ['SystemSettings'],
    }),

    getSystemSettingsHistory: builder.query<
      SystemSettingsHistoryResponse,
      {
        category?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({ category, search, person, from, to, page = 1, pageSize = 15 }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (category && category !== 'ALL') qs.set('category', category);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return {
          url: `/admin/history/system-settings?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: ['SystemSettingsHistory'],
    }),

    updateSystemSettings: builder.mutation<
      { settings: SystemSettingsConfig; status: SystemSettingsStatus },
      Record<string, unknown>
    >({
      query: (body) => ({
        url: '/admin/system-settings',
        scope: 'admin',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['SystemSettings', 'SystemSettingsHistory', 'AdminOverview'],
    }),

    testAddisPayConnection: builder.mutation<
      { reachable: boolean; message: string },
      void
    >({
      query: () => ({
        url: '/admin/system-settings/test-addispay',
        scope: 'admin',
        method: 'POST',
      }),
    }),

    testGeezSmsBalance: builder.mutation<Record<string, unknown>, void>({
      query: () => ({ url: '/admin/sms/balance', scope: 'admin' }),
    }),

    getAdminAuditLogs: builder.query<
      AdminAuditLogsResponse,
      {
        date?: string;
        from?: string;
        to?: string;
        actorType?: string;
        status?: string;
        search?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({
        date,
        from,
        to,
        actorType,
        status,
        search,
        page = 1,
        pageSize = 20,
      }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (date) qs.set('date', date);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        if (actorType && actorType !== 'ALL') qs.set('actorType', actorType);
        if (status && status !== 'ALL') qs.set('status', status);
        if (search?.trim()) qs.set('search', search.trim());
        return { url: `/admin/audit-logs?${qs.toString()}`, scope: 'admin' };
      },
      providesTags: ['AuditLog'],
    }),

    getAdminCampaignOverview: builder.query<AdminCampaignOverview, void>({
      query: () => ({ url: '/admin/campaigns/overview', scope: 'admin' }),
      providesTags: ['Campaign'],
    }),

    getAdminCampaigns: builder.query<{ campaigns: AdminCampaignItem[] }, void>({
      query: () => ({ url: '/admin/campaigns', scope: 'admin' }),
      providesTags: ['Campaign'],
    }),

    getCampaignsHistory: builder.query<
      CampaignsHistoryResponse,
      {
        campaignId?: string;
        eventType?: string;
        search?: string;
        person?: string;
        from?: string;
        to?: string;
        page?: number;
        pageSize?: number;
      }
    >({
      query: ({
        campaignId,
        eventType,
        search,
        person,
        from,
        to,
        page = 1,
        pageSize = 15,
      }) => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (campaignId && campaignId !== 'ALL') qs.set('campaignId', campaignId);
        if (eventType && eventType !== 'ALL') qs.set('eventType', eventType);
        if (search?.trim()) qs.set('search', search.trim());
        if (person && person !== 'ALL') qs.set('person', person);
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        return {
          url: `/admin/history/campaigns?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: ['CampaignsHistory'],
    }),

    getAdminCampaignEntries: builder.query<
      { entries: AdminCampaignEntryItem[]; pagination: { totalPages: number } },
      {
        campaignId: string;
        participantType?: string;
        status?: string;
        search?: string;
        page: number;
      }
    >({
      query: ({ campaignId, participantType, status, search, page }) => {
        const qs = new URLSearchParams({
          page: String(page),
          limit: '25',
        });
        if (participantType && participantType !== 'ALL') {
          qs.set('participantType', participantType);
        }
        if (status && status !== 'ALL') qs.set('status', status);
        if (search?.trim()) qs.set('search', search.trim());
        return {
          url: `/admin/campaigns/${campaignId}/entries?${qs.toString()}`,
          scope: 'admin',
        };
      },
      providesTags: ['CampaignEntries'],
    }),

    getAdminCampaignReport: builder.query<CampaignReportData, string>({
      query: (campaignId) => ({
        url: `/admin/campaigns/${campaignId}/reports`,
        scope: 'admin',
      }),
      providesTags: (_res, _err, campaignId) => [
        { type: 'CampaignReport', id: campaignId },
      ],
    }),

    saveAdminCampaign: builder.mutation<
      { campaign: AdminCampaignItem },
      { id?: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: id ? `/admin/campaigns/${id}` : '/admin/campaigns',
        scope: 'admin',
        method: id ? 'PATCH' : 'POST',
        body,
      }),
      invalidatesTags: [
        'Campaign',
        'CampaignReport',
        'CampaignsHistory',
        'AdminOverview',
        'PublicCampaign',
      ],
    }),

    runCampaignAction: builder.mutation<
      unknown,
      { url: string; method?: 'POST' | 'PATCH'; body?: unknown }
    >({
      query: ({ url, method = 'POST', body }) => ({
        url,
        scope: 'admin',
        method,
        ...(body !== undefined ? { body } : {}),
      }),
      invalidatesTags: [
        'Campaign',
        'CampaignEntries',
        'CampaignReport',
        'CampaignsHistory',
        'AdminOverview',
        'PublicCampaign',
      ],
    }),

    getAdminCampaignBanners: builder.query<
      { banners: AdminCampaignBannerItem[] },
      void
    >({
      query: () => ({ url: '/admin/campaigns/banners', scope: 'admin' }),
      providesTags: ['CampaignBanner'],
    }),

    saveAdminCampaignBanner: builder.mutation<
      unknown,
      { id?: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: id ? `/admin/campaigns/banners/${id}` : '/admin/campaigns/banners',
        scope: 'admin',
        method: id ? 'PATCH' : 'POST',
        body,
      }),
      invalidatesTags: ['CampaignBanner', 'PublicBanners'],
    }),

    deleteAdminCampaignBanner: builder.mutation<unknown, string>({
      query: (id) => ({
        url: `/admin/campaigns/banners/${id}`,
        scope: 'admin',
        method: 'DELETE',
      }),
      invalidatesTags: ['CampaignBanner', 'PublicBanners'],
    }),

    approveAdminCampaign: builder.mutation<
      unknown,
      { campaignId: string; body: Record<string, unknown> }
    >({
      query: ({ campaignId, body }) => ({
        url: `/admin/campaigns/${campaignId}/approve`,
        scope: 'admin',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Campaign', 'CampaignsHistory', 'AdminOverview', 'PublicCampaign'],
    }),
  }),
});

export const {
  useGetPublicBannersQuery,
  useGetActiveCampaignQuery,
  useGetPassengerMeQuery,
  useLazyGetPassengerMeQuery,
  useUpdatePassengerMeMutation,
  useGetPassengerEntriesQuery,
  useGetPassengerRefundHistoryQuery,
  useLookupDriverQuery,
  useLazyLookupDriverQuery,
  useRequestPassengerOtpMutation,
  useVerifyPassengerOtpMutation,
  useGetAdminMeQuery,
  useUpdateAdminProfileMutation,
  useUpdateAdminPasswordMutation,
  useGetAdminOverviewQuery,
  useLazyGetAdminOverviewQuery,
  useGetAdminTransactionsQuery,
  useGetWithdrawalsHistoryQuery,
  useUpdateTransactionStatusMutation,
  useGetAdminRefundRequestsQuery,
  useGetRefundsHistoryQuery,
  useCreateRefundRequestMutation,
  useApproveRefundRequestMutation,
  useRejectRefundRequestMutation,
  useCompleteRefundRequestMutation,
  useGetAdminDriversQuery,
  useGetAdminDriverDetailQuery,
  useGetDriversHistoryQuery,
  useGetRoutesHistoryQuery,
  usePatchAdminDriverMutation,
  usePatchAdminDriverStatusMutation,
  useFinishAdminTripMutation,
  useGetAdminStaffQuery,
  useGetAdminPassengersQuery,
  useGetAdminPassengerDetailQuery,
  useLazyGetAdminPassengerDetailQuery,
  useSaveAdminStaffMutation,
  useGetStaffHistoryQuery,
  useGetMoneySettingsHistoryQuery,
  useGetCommissionConfigQuery,
  useUpdateCommissionConfigMutation,
  useGetSystemSettingsQuery,
  useGetSystemSettingsHistoryQuery,
  useUpdateSystemSettingsMutation,
  useTestAddisPayConnectionMutation,
  useTestGeezSmsBalanceMutation,
  useGetAdminAuditLogsQuery,
  useGetAdminCampaignOverviewQuery,
  useGetAdminCampaignsQuery,
  useGetCampaignsHistoryQuery,
  useGetAdminCampaignEntriesQuery,
  useGetAdminCampaignReportQuery,
  useSaveAdminCampaignMutation,
  useRunCampaignActionMutation,
  useGetAdminCampaignBannersQuery,
  useSaveAdminCampaignBannerMutation,
  useDeleteAdminCampaignBannerMutation,
  useApproveAdminCampaignMutation,
} = tarifpayApi;
