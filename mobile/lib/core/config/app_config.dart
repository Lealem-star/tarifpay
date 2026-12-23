import 'package:flutter/foundation.dart';

/// Environment and API configuration for the TarifPay Driver app.
class AppConfig {
  const AppConfig._();

  static const String appName = 'TarifPay';
  static const String productionApiUrl =
      'https://tarifpay.onrender.com/api/v1';
  static const String defaultPassengerPortalUrl =
      'https://tarifpay.vercel.app';

  static String get passengerPortalUrl {
    const defined = String.fromEnvironment('PASSENGER_URL');
    if (defined.isNotEmpty) return defined.replaceAll(RegExp(r'/+$'), '');
    return defaultPassengerPortalUrl;
  }

  /// Override at build/run time with:
  /// `flutter run --dart-define=API_BASE_URL=https://your-service.onrender.com/api/v1`
  static String get apiBaseUrl {
    const defined = String.fromEnvironment('API_BASE_URL');
    if (defined.isNotEmpty) return defined;

    if (kReleaseMode) {
      return productionApiUrl;
    }

    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:4000/api/v1';
    }
    return 'http://localhost:4000/api/v1';
  }
}
