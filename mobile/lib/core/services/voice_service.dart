import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../l10n/app_strings.dart';
import '../utils/formatters.dart';

abstract class VoiceAnnouncer {
  Future<void> speakFare({
    required double amount,
    int? seatNumber,
    required AppLanguage language,
  });

  Future<void> speakNextStop({
    int? seatNumber,
    required AppLanguage language,
  });

  Future<void> speakText(String text);

  Future<void> dispose();
}

class NoopVoiceAnnouncer implements VoiceAnnouncer {
  const NoopVoiceAnnouncer();

  @override
  Future<void> speakFare({
    required double amount,
    int? seatNumber,
    required AppLanguage language,
  }) async {}

  @override
  Future<void> speakNextStop({
    int? seatNumber,
    required AppLanguage language,
  }) async {}

  @override
  Future<void> speakText(String text) async {}

  @override
  Future<void> dispose() async {}
}

class FlutterTtsVoiceService implements VoiceAnnouncer {
  FlutterTts? _tts;
  bool? _amharicAvailable;

  Future<FlutterTts?> _ensureInit() async {
    if (kIsWeb) return null;
    if (_tts != null) return _tts;
    try {
      final tts = FlutterTts();
      await tts.awaitSpeakCompletion(false);
      await tts.setVolume(1.0);
      await tts.setSpeechRate(0.48);
      await tts.setPitch(1.0);
      final dynamic amCheck = await tts.isLanguageAvailable('am-ET');
      _amharicAvailable = amCheck == true || amCheck == 1;
      _tts = tts;
      return tts;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> speakFare({
    required double amount,
    int? seatNumber,
    required AppLanguage language,
  }) async {
    final tts = await _ensureInit();
    if (tts == null) return;

    final etb = formatEtb(amount);
    final useAm = language == AppLanguage.am && (_amharicAvailable ?? false);
    final phrase = useAm
        ? (seatNumber != null
            ? 'ወንበር $seatNumber ተከፍሏል. $etb ብር ደርሷል።'
            : '$etb ብር ደርሷል።')
        : (seatNumber != null
            ? 'Seat $seatNumber paid. $etb Birr received.'
            : '$etb Birr received.');

    try {
      await tts.setLanguage(useAm ? 'am-ET' : 'en-US');
      await tts.stop();
      await tts.speak(phrase);
    } catch (_) {
      // Non-fatal if device TTS engine is busy
    }
  }

  @override
  Future<void> speakNextStop({
    int? seatNumber,
    required AppLanguage language,
  }) async {
    final tts = await _ensureInit();
    if (tts == null) return;

    final useAm = _amharicAvailable ?? false;
    final phrase = useAm
        ? 'ጫፍ ወራጅ አለ'
        : (seatNumber != null
            ? 'Next stop requested, seat $seatNumber.'
            : 'Next stop requested.');

    try {
      await tts.setLanguage(useAm ? 'am-ET' : 'en-US');
      await tts.stop();
      await tts.speak(phrase);
    } catch (_) {
      // Non-fatal if device TTS engine is busy
    }
  }

  @override
  Future<void> speakText(String text) async {
    final tts = await _ensureInit();
    if (tts == null) return;
    try {
      await tts.setLanguage('en-US');
      await tts.stop();
      await tts.speak(text);
    } catch (_) {}
  }

  @override
  Future<void> dispose() async {
    try {
      await _tts?.stop();
    } catch (_) {}
  }
}
