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
  CommissionConfig,
  CommissionHistoryItem,
  DriverDetailResponse,
  DriverLookupResponse,
  DriversSummaryStats,
  DriverSummary,
  OverviewResponse,
  PassengerEntriesResponse,
  PassengerMeResponse,
  PassengerProfile,
  PublicBannerItem,
  SystemSettingsConfig,
  SystemSettingsStatus,
  TransactionCommissionSummary,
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
  'PassengerMe',
  'PassengerEntries',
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
      invalidatesTags: ['Transaction', 'AdminOverview', 'Driver', 'DriverDetail'],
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
      invalidatesTags: ['Refund', 'AdminOverview'],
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
      invalidatesTags: ['Refund', 'AdminOverview'],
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
      invalidatesTags: ['Refund', 'AdminOverview'],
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
      invalidatesTags: ['Staff', 'AdminOverview'],
    }),

    getCommissionConfig: builder.query<
      { config: CommissionConfig; history?: CommissionHistoryItem[] },
      void
    >({
      query: () => ({ url: '/admin/commission-config', scope: 'admin' }),
      providesTags: ['CommissionConfig'],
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
      invalidatesTags: ['CommissionConfig', 'AdminOverview', 'Transaction'],
    }),

    getSystemSettings: builder.query<
      { settings: SystemSettingsConfig; status: SystemSettingsStatus },
      void
    >({
      query: () => ({ url: '/admin/system-settings', scope: 'admin' }),
      providesTags: ['SystemSettings'],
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
      invalidatesTags: ['SystemSettings'],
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
      invalidatesTags: ['Campaign', 'CampaignReport', 'AdminOverview', 'PublicCampaign'],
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
      invalidatesTags: ['Campaign', 'AdminOverview', 'PublicCampaign'],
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
  useUpdateTransactionStatusMutation,
  useGetAdminRefundRequestsQuery,
  useCreateRefundRequestMutation,
  useApproveRefundRequestMutation,
  useRejectRefundRequestMutation,
  useCompleteRefundRequestMutation,
  useGetAdminDriversQuery,
  useGetAdminDriverDetailQuery,
  usePatchAdminDriverMutation,
  usePatchAdminDriverStatusMutation,
  useFinishAdminTripMutation,
  useGetAdminStaffQuery,
  useGetAdminPassengersQuery,
  useGetAdminPassengerDetailQuery,
  useLazyGetAdminPassengerDetailQuery,
  useSaveAdminStaffMutation,
  useGetCommissionConfigQuery,
  useUpdateCommissionConfigMutation,
  useGetSystemSettingsQuery,
  useUpdateSystemSettingsMutation,
  useTestAddisPayConnectionMutation,
  useTestGeezSmsBalanceMutation,
  useGetAdminAuditLogsQuery,
  useGetAdminCampaignOverviewQuery,
  useGetAdminCampaignsQuery,
  useGetAdminCampaignEntriesQuery,
  useGetAdminCampaignReportQuery,
  useSaveAdminCampaignMutation,
  useRunCampaignActionMutation,
  useGetAdminCampaignBannersQuery,
  useSaveAdminCampaignBannerMutation,
  useDeleteAdminCampaignBannerMutation,
  useApproveAdminCampaignMutation,
} = tarifpayApi;
