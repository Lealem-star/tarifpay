import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/sse_client.dart';
import '../l10n/app_strings.dart';
import '../models/driver_models.dart';
import '../services/voice_service.dart';
import '../utils/formatters.dart';

enum AuthScreenStep { permissions, login, signup, verify }

class ToastMessage {
  const ToastMessage({required this.text, required this.isSuccess});

  final String text;
  final bool isSuccess;
}

class NextStopAlert {
  const NextStopAlert({
    required this.message,
    this.seatNumber,
    required this.receivedAt,
  });

  final String message;
  final int? seatNumber;
  final DateTime receivedAt;
}

class AppController extends ChangeNotifier {
  AppController({
    ApiClient? apiClient,
    VoiceAnnouncer? voiceAnnouncer,
    this.enablePersistence = true,
    this.enableRealtime = true,
  })  : _api = apiClient ?? ApiClient(),
        _voice = voiceAnnouncer ??
            (enableRealtime
                ? FlutterTtsVoiceService()
                : const NoopVoiceAnnouncer());

  static const _tokenKey = 'lekfel_jwt_token';
  static const _seenPermsKey = 'lekfel_seen_permissions';
  static const _apiUrlKey = 'tarifpay_api_base_url';
  static const _volumeCheckedKey = 'tarifpay_volume_checked';

  final ApiClient _api;
  final VoiceAnnouncer _voice;
  final bool enablePersistence;
  final bool enableRealtime;

  bool _initializing = true;
  bool _busy = false;
  AuthScreenStep _authStep = AuthScreenStep.permissions;
  int _tabIndex = 0;

  AppLanguage _language = AppLanguage.en;
  ThemeMode _themeMode = ThemeMode.light;

  DriverModel? _driver;
  List<RouteModel> _routes = const [];
  TripModel? _activeTrip;
  List<TransactionModel> _transactions = const [];

  bool _showBalance = true;
  int _volumePercent = 13;
  String? _pendingPhone;
  String? _devOtpHint;
  bool _shouldShowWelcomePerf = false;

  ToastMessage? _toast;
  int _toastCounter = 0;

  String? _authToken;
  DriverSseConnection? _sse;
  bool _realtimeConnected = false;
  NextStopAlert? _nextStopAlert;
  Timer? _nextStopTimer;
  final Set<String> _knownTxIds = {};
  DateTime? _lastKnownNextStopAt;

  bool get isInitializing => _initializing;
  bool get isBusy => _busy;
  bool get isAuthenticated => _driver != null;
  bool get isRealtimeConnected => _realtimeConnected;
  NextStopAlert? get activeNextStopAlert => _nextStopAlert;
  String get apiBaseUrl => _api.baseUrl;
  AuthScreenStep get authStep => _authStep;
  int get tabIndex => _tabIndex;
  AppLanguage get language => _language;
  ThemeMode get themeMode => _themeMode;

  DriverModel? get driver => _driver;
  List<RouteModel> get routes => _routes;
  TripModel? get activeTrip => _activeTrip;
  List<TransactionModel> get transactions => _transactions;

  bool get showBalance => _showBalance;
  int get volumePercent => _volumePercent;
  String? get pendingPhone => _pendingPhone;
  String? get devOtpHint => _devOtpHint;
  ToastMessage? get toast => _toast;

  RouteModel? get activeRoute {
    if (_routes.isEmpty) return null;
    final id = _driver?.activeRouteId;
    if (id != null) {
      for (final r in _routes) {
        if (r.id == id) return r;
      }
    }
    return _routes.first;
  }

  String tr(String key) => AppStrings.get(_language, key);

  bool consumeWelcomePerfPrompt() {
    if (_shouldShowWelcomePerf) {
      _shouldShowWelcomePerf = false;
      return true;
    }
    return false;
  }

  void showToast(String text, {bool isSuccess = false}) {
    _toastCounter++;
    final current = _toastCounter;
    _toast = ToastMessage(text: text, isSuccess: isSuccess);
    notifyListeners();
    Future.delayed(const Duration(milliseconds: 2800), () {
      if (_toastCounter == current && _toast != null) {
        _toast = null;
        notifyListeners();
      }
    });
  }

  void dismissToast() {
    _toast = null;
    notifyListeners();
  }

  Future<void> init() async {
    if (!enablePersistence) {
      _initializing = false;
      notifyListeners();
      return;
    }

    try {
      final prefs = await SharedPreferences.getInstance();
      final savedApiUrl = prefs.getString(_apiUrlKey);
      if (savedApiUrl != null && savedApiUrl.isNotEmpty) {
        _api.setBaseUrl(savedApiUrl);
      }
      final volumeChecked = prefs.getBool(_volumeCheckedKey) ?? false;
      if (volumeChecked) {
        _volumePercent = 85;
      }
      final seenPerms = prefs.getBool(_seenPermsKey) ?? false;
      final token = prefs.getString(_tokenKey);

      if (token != null && token.isNotEmpty) {
        _authToken = token;
        _api.setToken(token);
        try {
          final res = await _api.get('/driver/me');
          _applyBootstrap(res);
          _connectRealtime();
          _initializing = false;
          notifyListeners();
          return;
        } catch (_) {
          _authToken = null;
          await prefs.remove(_tokenKey);
          _api.setToken(null);
        }
      }

      _authStep = seenPerms ? AuthScreenStep.login : AuthScreenStep.permissions;
    } catch (_) {
      _authStep = AuthScreenStep.permissions;
    } finally {
      _initializing = false;
      notifyListeners();
    }
  }

  Future<void> setApiBaseUrl(String url) async {
    final normalized = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (normalized.isEmpty) return;
    _api.setBaseUrl(normalized);
    if (enablePersistence) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_apiUrlKey, normalized);
    }
    notifyListeners();
    showToast('Server URL updated', isSuccess: true);
  }

  Future<void> completePermissions() async {
    _authStep = AuthScreenStep.login;
    notifyListeners();
    if (enablePersistence) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_seenPermsKey, true);
    }
  }

  void goToAuthStep(AuthScreenStep step) {
    _authStep = step;
    notifyListeners();
  }

  void setTab(int index) {
    _tabIndex = index;
    notifyListeners();
  }

  void toggleBalanceVisibility() {
    _showBalance = !_showBalance;
    notifyListeners();
  }

  Future<void> turnUpVolume() async {
    _volumePercent = 85;
    notifyListeners();
    if (enablePersistence) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_volumeCheckedKey, true);
    }
    showToast('Volume set to 85%', isSuccess: true);
  }

  Future<void> toggleLanguage() async {
    final next = _language == AppLanguage.en ? AppLanguage.am : AppLanguage.en;
    _language = next;
    notifyListeners();
    if (_driver != null) {
      await _updateSettingsSilently({'language': next == AppLanguage.am ? 'AM' : 'EN'});
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    _themeMode = mode;
    notifyListeners();
    if (_driver != null) {
      final value = mode == ThemeMode.dark
          ? 'DARK'
          : mode == ThemeMode.light
              ? 'LIGHT'
              : 'SYSTEM';
      await _updateSettingsSilently({'theme': value});
    }
  }

  Future<bool> login({required String phone, required String pin}) async {
    return _runBusy(() async {
      try {
        final res = await _api.post('/auth/login', body: {
          'phone': phone,
          'pin': pin,
        });
        await _persistTokenAndBootstrap(res);
        _shouldShowWelcomePerf = true;
        return true;
      } on ApiException catch (e) {
        if (e.data?['requiresVerification'] == true) {
          _pendingPhone = (e.data?['phone'] as String?) ?? phone;
          _devOtpHint = e.data?['devOtp'] as String?;
          _authStep = AuthScreenStep.verify;
          notifyListeners();
          showToast(
            _devOtpHint != null
                ? 'Verify your phone (dev code: $_devOtpHint)'
                : e.message,
          );
          return false;
        }
        rethrow;
      }
    });
  }

  Future<bool> signup({
    required String fullName,
    required String phone,
    required String pin,
    required String carModel,
    required int seatCount,
    required String plateNumber,
    String? agentCode,
  }) async {
    return _runBusy(() async {
      final res = await _api.post('/auth/signup', body: {
        'fullName': fullName,
        'phone': phone,
        'pin': pin,
        'carModel': carModel,
        'seatCount': seatCount,
        'plateNumber': plateNumber,
        if (agentCode != null && agentCode.trim().isNotEmpty)
          'agentCode': agentCode.trim(),
      });
      _pendingPhone = (res['phone'] as String?) ?? phone;
      _devOtpHint = res['devOtp'] as String?;
      _authStep = AuthScreenStep.verify;
      notifyListeners();
      showToast(
        _devOtpHint != null
            ? 'Code sent (dev code: $_devOtpHint)'
            : 'Verification code sent.',
        isSuccess: true,
      );
      return true;
    });
  }

  Future<bool> resendOtp() async {
    final phone = _pendingPhone;
    if (phone == null) return false;
    return _runBusy(() async {
      final res = await _api.post('/auth/resend-otp', body: {
        'phone': phone,
        'purpose': 'SIGNUP',
      });
      _devOtpHint = res['devOtp'] as String?;
      notifyListeners();
      showToast(
        _devOtpHint != null
            ? 'Code resent (dev code: $_devOtpHint)'
            : 'Verification code resent.',
        isSuccess: true,
      );
      return true;
    });
  }

  Future<bool> verifyOtp({required String code}) async {
    final phone = _pendingPhone;
    if (phone == null) {
      showToast('Missing phone number. Please sign up again.');
      return false;
    }
    return _runBusy(() async {
      final res = await _api.post('/auth/verify', body: {
        'phone': phone,
        'code': code,
      });
      await _persistTokenAndBootstrap(res);
      _devOtpHint = null;
      _shouldShowWelcomePerf = true;
      return true;
    });
  }

  Future<String?> requestPinReset(String phone) async {
    String? devOtp;
    final ok = await _runBusy(() async {
      final res = await _api.post('/auth/forgot-pin', body: {'phone': phone});
      devOtp = res['devOtp'] as String?;
      showToast(
        devOtp != null
            ? 'Reset code sent (dev code: $devOtp)'
            : 'Reset code sent to your phone.',
        isSuccess: true,
      );
      return true;
    });
    return ok ? (devOtp ?? '') : null;
  }

  Future<bool> confirmPinReset({
    required String phone,
    required String code,
    required String newPin,
  }) async {
    return _runBusy(() async {
      await _api.post('/auth/reset-pin', body: {
        'phone': phone,
        'code': code,
        'newPin': newPin,
      });
      showToast('PIN updated. You can now log in.', isSuccess: true);
      return true;
    });
  }

  Future<void> swapActiveRoute() async {
    final route = activeRoute;
    if (route == null) return;
    await _runBusy(() async {
      final res = await _api.post('/routes/${route.id}/swap');
      final updated = RouteModel.fromJson(res['route'] as Map<String, dynamic>);
      _replaceRoute(updated);
      notifyListeners();
      return true;
    });
  }

  Future<bool> updateActiveRouteFare(double fare) async {
    final route = activeRoute;
    if (route == null) return false;
    return _runBusy(() async {
      final res = await _api.patch('/routes/${route.id}', body: {
        'fromName': route.fromName,
        'toName': route.toName,
        'fare': fare,
      });
      final updated = RouteModel.fromJson(res['route'] as Map<String, dynamic>);
      _replaceRoute(updated);
      notifyListeners();
      return true;
    });
  }

  Future<void> refreshSession() async {
    if (_driver == null) return;
    try {
      final res = await _api.get('/driver/me');
      final prevTxIds = Set<String>.from(_knownTxIds);
      final prevStopAt = _lastKnownNextStopAt;

      _applyBootstrap(res);

      // Announce any newly arrived fare transactions not yet seen via SSE
      final newFares = _transactions
          .where((tx) => tx.type == 'FARE' && !prevTxIds.contains(tx.id))
          .toList();
      if (newFares.isNotEmpty) {
        final latest = newFares.first;
        unawaited(_triggerFareNotification(
          amount: latest.amount,
          seatNumber: latest.seatNumber,
        ));
      }

      final nextStopAt = _activeTrip?.lastNextStopAt;
      if (nextStopAt != null &&
          (prevStopAt == null || nextStopAt.isAfter(prevStopAt))) {
        unawaited(_triggerNextStopNotification(
          seatNumber: _activeTrip?.lastNextStopSeat,
          timestamp: nextStopAt,
        ));
      }

      notifyListeners();
    } catch (_) {
      // Keep current state if offline or transient network error
    }
  }

  void dismissNextStopAlert() {
    _nextStopTimer?.cancel();
    _nextStopAlert = null;
    notifyListeners();
  }

  Future<void> testVoiceAnnouncement() async {
    final fare = activeRoute?.fare ?? 50;
    showToast('Test: ${formatEtb(fare)} Birr received', isSuccess: true);
    if (_driver?.vibrationEnabled ?? true) {
      await HapticFeedback.heavyImpact();
    }
    await _voice.speakFare(
      amount: fare,
      language: _language,
    );
  }

  void handleRealtimeEvent(SseEvent event) {
    if (event.event == 'fare_paid') {
      final data = event.data;
      if (data['driver'] is Map<String, dynamic>) {
        _driver = DriverModel.fromJson(data['driver'] as Map<String, dynamic>);
      }
      if (data['activeTrip'] is Map<String, dynamic>) {
        _activeTrip =
            TripModel.fromJson(data['activeTrip'] as Map<String, dynamic>);
      }
      TransactionModel? tx;
      if (data['transaction'] is Map<String, dynamic>) {
        tx = TransactionModel.fromJson(
          data['transaction'] as Map<String, dynamic>,
        );
        if (!_knownTxIds.contains(tx.id)) {
          _knownTxIds.add(tx.id);
          _transactions = [tx, ..._transactions];
        } else {
          notifyListeners();
          return;
        }
      }
      final amount = (data['amount'] as num?)?.toDouble() ?? tx?.amount ?? 0;
      final seatNumber =
          (data['seatNumber'] as num?)?.toInt() ?? tx?.seatNumber;
      notifyListeners();
      unawaited(_triggerFareNotification(amount: amount, seatNumber: seatNumber));
    } else if (event.event == 'next_stop') {
      final seatNumber = (event.data['seatNumber'] as num?)?.toInt();
      final tsStr = event.data['timestamp'] as String?;
      final ts = (tsStr != null ? DateTime.tryParse(tsStr) : null) ??
          DateTime.now();
      unawaited(_triggerNextStopNotification(
        seatNumber: seatNumber,
        timestamp: ts,
      ));
    } else if (event.event == 'trip_updated') {
      if (event.data['activeTrip'] is Map<String, dynamic>) {
        _activeTrip = TripModel.fromJson(
          event.data['activeTrip'] as Map<String, dynamic>,
        );
        notifyListeners();
      }
    }
  }

  Future<void> _triggerFareNotification({
    required double amount,
    int? seatNumber,
  }) async {
    final label = seatNumber != null
        ? 'Seat $seatNumber paid: ${formatEtb(amount)} Birr'
        : 'Payment received: ${formatEtb(amount)} Birr';
    showToast(label, isSuccess: true);

    if (_driver?.vibrationEnabled ?? true) {
      unawaited(HapticFeedback.heavyImpact());
    }
    if (_driver?.voiceEnabled ?? true) {
      await _voice.speakFare(
        amount: amount,
        seatNumber: seatNumber,
        language: _language,
      );
    }
  }

  Future<void> _triggerNextStopNotification({
    int? seatNumber,
    required DateTime timestamp,
  }) async {
    _lastKnownNextStopAt = timestamp;
    _nextStopAlert = NextStopAlert(
      message: 'ጫፍ ወራጅ አለ',
      seatNumber: seatNumber,
      receivedAt: timestamp,
    );
    notifyListeners();

    _nextStopTimer?.cancel();
    _nextStopTimer = Timer(const Duration(seconds: 15), () {
      _nextStopAlert = null;
      notifyListeners();
    });

    if (_driver?.vibrationEnabled ?? true) {
      unawaited(HapticFeedback.heavyImpact());
    }
    if (_driver?.nextStopEnabled ?? true) {
      await _voice.speakNextStop(
        seatNumber: seatNumber,
        language: _language,
      );
    }
  }

  Future<void> startTrip() async {
    await _runBusy(() async {
      final res = await _api.post('/trips/start');
      _activeTrip = TripModel.fromJson(res['activeTrip'] as Map<String, dynamic>);
      notifyListeners();
      return true;
    });
  }

  Future<void> finishTrip() async {
    await _runBusy(() async {
      final res = await _api.post('/trips/active/finish');
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      _activeTrip = null;
      notifyListeners();
      final campaignEntry = res['campaignEntry'] as Map<String, dynamic>?;
      final issuedNumber = campaignEntry?['entryNumber'] as String?;
      if (campaignEntry?['issued'] == true && issuedNumber != null) {
        showToast('Trip finished · Lottery entry $issuedNumber issued!', isSuccess: true);
      }
      return true;
    });
  }

  Future<DriverEntriesResponse> fetchDriverEntries() async {
    final res = await _api.get('/campaigns/driver/entries');
    return DriverEntriesResponse.fromJson(res);
  }

  Future<DriverHistoryResponseModel> fetchSelfHistory({
    required String basePath,
    String? filterParam,
    String? filterValue,
    String? search,
    int page = 1,
    int pageSize = 15,
  }) async {
    final params = <String, String>{
      'page': '$page',
      'pageSize': '$pageSize',
    };
    if (filterParam != null &&
        filterValue != null &&
        filterValue.isNotEmpty &&
        filterValue != 'ALL') {
      params[filterParam] = filterValue;
    }
    if (search != null && search.trim().isNotEmpty) {
      params['search'] = search.trim();
    }
    final qs = Uri(queryParameters: params).query;
    final res = await _api.get('$basePath?$qs');
    return DriverHistoryResponseModel.fromJson(res);
  }

  Future<void> resetTrip() async {
    await _runBusy(() async {
      final res = await _api.post('/trips/active/reset');
      _activeTrip = TripModel.fromJson(res['activeTrip'] as Map<String, dynamic>);
      notifyListeners();
      showToast('Trip reset', isSuccess: true);
      return true;
    });
  }

  Future<bool> paySeat(int seatNumber) async {
    return _runBusy(() async {
      final res = await _api.post('/trips/active/pay', body: {
        'seatNumber': seatNumber,
      });
      _applyPaymentResponse(res);
      final tx = TransactionModel.fromJson(res['transaction'] as Map<String, dynamic>);
      showToast('Seat $seatNumber paid: ${tx.amount.toStringAsFixed(0)} Birr', isSuccess: true);
      return true;
    });
  }

  Future<bool> payCustomAmount(double amount) async {
    return _runBusy(() async {
      final res = await _api.post('/trips/active/pay', body: {
        'amount': amount,
      });
      _applyPaymentResponse(res);
      showToast('Payment received: ${amount.toStringAsFixed(0)} Birr', isSuccess: true);
      return true;
    });
  }

  Future<bool> withdraw({
    required double amount,
    required String pin,
    String? idempotencyKey,
  }) async {
    final key = idempotencyKey ??
        'wd_${DateTime.now().microsecondsSinceEpoch}_${Random().nextInt(999999).toString().padLeft(6, '0')}';
    return _runBusy(() async {
      final res = await _api.post('/wallet/withdraw', body: {
        'amount': amount,
        'pin': pin,
        'idempotencyKey': key,
      });
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      final tx = TransactionModel.fromJson(res['transaction'] as Map<String, dynamic>);
      final alreadyListed = _transactions.any((t) => t.id == tx.id);
      if (!alreadyListed) {
        _transactions = [tx, ..._transactions];
      }
      notifyListeners();
      showToast('Withdrawal requested', isSuccess: true);
      return true;
    });
  }

  Future<String?> requestPayoutAccountOtp(String pin) async {
    String? devOtp;
    final ok = await _runBusy(() async {
      final res = await _api.post('/driver/payout-account/request-otp', body: {
        'pin': pin,
      });
      devOtp = res['devOtp'] as String?;
      showToast('Verification OTP sent to your phone', isSuccess: true);
      return true;
    });
    return ok ? devOtp : null;
  }

  Future<bool> updatePayoutAccount({
    required String payoutAccountType,
    required String payoutAccountNumber,
    required String payoutAccountName,
    required String pin,
    required String otpCode,
  }) async {
    return _runBusy(() async {
      final res = await _api.patch('/driver/payout-account', body: {
        'payoutAccountType': payoutAccountType,
        'payoutAccountNumber': payoutAccountNumber,
        'payoutAccountName': payoutAccountName,
        'pin': pin,
        'otpCode': otpCode,
      });
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      notifyListeners();
      showToast('Payout account saved', isSuccess: true);
      return true;
    });
  }

  Future<bool> addRoute({
    required String fromName,
    required String toName,
    required double fare,
    required List<MidRouteStopModel> stops,
  }) async {
    return _runBusy(() async {
      final res = await _api.post('/routes', body: {
        'fromName': fromName,
        'toName': toName,
        'fare': fare,
        'stops': stops.map((s) => s.toJson()).toList(),
      });
      final created = RouteModel.fromJson(res['route'] as Map<String, dynamic>);
      _routes = [..._routes, created];
      notifyListeners();
      showToast('Route added', isSuccess: true);
      return true;
    });
  }

  Future<void> activateRoute(String routeId) async {
    await _runBusy(() async {
      final res = await _api.post('/routes/$routeId/activate');
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      notifyListeners();
      return true;
    });
  }

  Future<bool> editRoute({
    required String routeId,
    required String fromName,
    required String toName,
    required double fare,
  }) async {
    return _runBusy(() async {
      final res = await _api.patch('/routes/$routeId', body: {
        'fromName': fromName,
        'toName': toName,
        'fare': fare,
      });
      final updated = RouteModel.fromJson(res['route'] as Map<String, dynamic>);
      _replaceRoute(updated);
      notifyListeners();
      return true;
    });
  }

  Future<bool> deleteRoute(String routeId) async {
    return _runBusy(() async {
      final res = await _api.delete('/routes/$routeId');
      _routes = _routes.where((r) => r.id != routeId).toList();
      if (res['driver'] != null) {
        _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      }
      notifyListeners();
      return true;
    });
  }

  Future<bool> updateProfile({
    required String fullName,
    required String carModel,
    required int seatCount,
    required String plateNumber,
  }) async {
    return _runBusy(() async {
      await _api.patch('/driver/profile', body: {
        'fullName': fullName,
        'carModel': carModel,
        'seatCount': seatCount,
        'plateNumber': plateNumber,
      });
      await refreshSession();
      showToast('Profile updated', isSuccess: true);
      return true;
    });
  }

  Future<bool> changePin(String newPin) async {
    return _runBusy(() async {
      await _api.patch('/driver/pin', body: {'newPin': newPin});
      showToast('PIN changed', isSuccess: true);
      return true;
    });
  }

  Future<void> updateSettings(Map<String, dynamic> patch) async {
    await _runBusy(() async {
      final res = await _api.patch('/driver/settings', body: patch);
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      notifyListeners();
      return true;
    });
  }

  Future<PerformanceModel?> fetchPerformance(String period) async {
    try {
      final res = await _api.get('/driver/performance?period=$period');
      return PerformanceModel.fromJson(res);
    } on ApiException catch (e) {
      showToast(e.message);
      return null;
    }
  }

  Future<void> logout() async {
    _disconnectRealtime();
    _authToken = null;
    _api.setToken(null);
    _driver = null;
    _routes = const [];
    _activeTrip = null;
    _transactions = const [];
    _knownTxIds.clear();
    _lastKnownNextStopAt = null;
    _nextStopTimer?.cancel();
    _nextStopAlert = null;
    _tabIndex = 0;
    _authStep = AuthScreenStep.login;
    if (enablePersistence) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
    }
    notifyListeners();
  }

  Future<bool> deleteAccount() async {
    return _runBusy(() async {
      await _api.delete('/driver');
      await logout();
      showToast('Account deleted', isSuccess: true);
      return true;
    });
  }

  Future<void> _updateSettingsSilently(Map<String, dynamic> patch) async {
    try {
      final res = await _api.patch('/driver/settings', body: patch);
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      notifyListeners();
    } catch (_) {
      // Non-blocking preference sync
    }
  }

  Future<void> _persistTokenAndBootstrap(Map<String, dynamic> res) async {
    final token = res['token'] as String;
    _authToken = token;
    _api.setToken(token);
    if (enablePersistence) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, token);
    }
    _applyBootstrap(res);
    _tabIndex = 0;
    _connectRealtime();
  }

  void _connectRealtime() {
    if (!enableRealtime || _authToken == null || _authToken!.isEmpty) return;
    _disconnectRealtime();
    _sse = DriverSseConnection(
      baseUrl: _api.baseUrl,
      token: _authToken!,
      onEvent: handleRealtimeEvent,
      onConnectionChanged: (connected) {
        if (_realtimeConnected != connected) {
          _realtimeConnected = connected;
          notifyListeners();
        }
      },
    )..start();
  }

  void _disconnectRealtime() {
    _sse?.close();
    _sse = null;
    _realtimeConnected = false;
  }

  @override
  void dispose() {
    _disconnectRealtime();
    _nextStopTimer?.cancel();
    unawaited(_voice.dispose());
    super.dispose();
  }

  void _applyBootstrap(Map<String, dynamic> res) {
    final driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
    final routesJson = res['routes'] as List<dynamic>? ?? const [];
    final txJson = res['transactions'] as List<dynamic>? ?? const [];

    _driver = driver;
    _routes = routesJson
        .map((e) => RouteModel.fromJson(e as Map<String, dynamic>))
        .toList();
    _activeTrip = res['activeTrip'] != null
        ? TripModel.fromJson(res['activeTrip'] as Map<String, dynamic>)
        : null;
    _transactions = txJson
        .map((e) => TransactionModel.fromJson(e as Map<String, dynamic>))
        .toList();
    _knownTxIds
      ..clear()
      ..addAll(_transactions.map((tx) => tx.id));
    if (_activeTrip?.lastNextStopAt != null && _lastKnownNextStopAt == null) {
      _lastKnownNextStopAt = _activeTrip!.lastNextStopAt;
    }

    _language = driver.language == 'AM' ? AppLanguage.am : AppLanguage.en;
    _themeMode = switch (driver.theme) {
      'DARK' => ThemeMode.dark,
      'LIGHT' => ThemeMode.light,
      _ => ThemeMode.light,
    };
  }

  void _applyPaymentResponse(Map<String, dynamic> res) {
    _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
    _activeTrip = TripModel.fromJson(res['activeTrip'] as Map<String, dynamic>);
    final tx = TransactionModel.fromJson(res['transaction'] as Map<String, dynamic>);
    _transactions = [tx, ..._transactions];
    notifyListeners();
  }

  void _replaceRoute(RouteModel updated) {
    _routes = _routes.map((r) => r.id == updated.id ? updated : r).toList();
  }

  Future<bool> _runBusy(Future<bool> Function() action) async {
    _busy = true;
    notifyListeners();
    try {
      return await action();
    } on ApiException catch (e) {
      showToast(e.message);
      return false;
    } catch (e) {
      showToast(e.toString());
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }
}
