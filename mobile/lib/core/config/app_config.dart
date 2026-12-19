import 'package:flutter/foundation.dart';

/// Environment and API configuration for the Lekfel Driver app.
class AppConfig {
  const AppConfig._();

  static const String appName = 'TarifPay';

  /// Override at build/run time with:
  /// `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000/api/v1`
  static String get apiBaseUrl {
    const defined = String.fromEnvironment('API_BASE_URL');
    if (defined.isNotEmpty) return defined;

    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:4000/api/v1';
    }
    return 'http://localhost:4000/api/v1';
  }
}
