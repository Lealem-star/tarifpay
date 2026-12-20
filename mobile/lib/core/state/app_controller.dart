import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../l10n/app_strings.dart';
import '../models/driver_models.dart';

enum AuthScreenStep { permissions, login, signup, verify }

class ToastMessage {
  const ToastMessage({required this.text, required this.isSuccess});

  final String text;
  final bool isSuccess;
}

class AppController extends ChangeNotifier {
  AppController({ApiClient? apiClient, this.enablePersistence = true})
      : _api = apiClient ?? ApiClient();

  static const _tokenKey = 'lekfel_jwt_token';
  static const _seenPermsKey = 'lekfel_seen_permissions';
  static const _apiUrlKey = 'tarifpay_api_base_url';

  final ApiClient _api;
  final bool enablePersistence;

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

  bool get isInitializing => _initializing;
  bool get isBusy => _busy;
  bool get isAuthenticated => _driver != null;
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
      final seenPerms = prefs.getBool(_seenPermsKey) ?? false;
      final token = prefs.getString(_tokenKey);

      if (token != null && token.isNotEmpty) {
        _api.setToken(token);
        try {
          final res = await _api.get('/driver/me');
          _applyBootstrap(res);
          _initializing = false;
          notifyListeners();
          return;
        } catch (_) {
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

  void turnUpVolume() {
    _volumePercent = 85;
    notifyListeners();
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
    required String plateNumber,
    String? agentCode,
  }) async {
    return _runBusy(() async {
      final res = await _api.post('/auth/signup', body: {
        'fullName': fullName,
        'phone': phone,
        'pin': pin,
        'carModel': carModel,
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
      _applyBootstrap(res);
      notifyListeners();
    } catch (_) {
      // Keep current state if offline or transient network error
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
      return true;
    });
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

  Future<bool> withdraw(double amount) async {
    return _runBusy(() async {
      final res = await _api.post('/wallet/withdraw', body: {'amount': amount});
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      final tx = TransactionModel.fromJson(res['transaction'] as Map<String, dynamic>);
      _transactions = [tx, ..._transactions];
      notifyListeners();
      showToast('Withdrawal requested', isSuccess: true);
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
    required String plateNumber,
  }) async {
    return _runBusy(() async {
      final res = await _api.patch('/driver/profile', body: {
        'fullName': fullName,
        'carModel': carModel,
        'plateNumber': plateNumber,
      });
      _driver = DriverModel.fromJson(res['driver'] as Map<String, dynamic>);
      notifyListeners();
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
    _api.setToken(null);
    _driver = null;
    _routes = const [];
    _activeTrip = null;
    _transactions = const [];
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
    _api.setToken(token);
    if (enablePersistence) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, token);
    }
    _applyBootstrap(res);
    _tabIndex = 0;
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
