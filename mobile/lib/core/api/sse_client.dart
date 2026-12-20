import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

class SseEvent {
  const SseEvent({required this.event, required this.data});

  final String event;
  final Map<String, dynamic> data;
}

class DriverSseConnection {
  DriverSseConnection({
    required this.baseUrl,
    required this.token,
    required this.onEvent,
    this.onConnectionChanged,
    http.Client? client,
  }) : _client = client ?? http.Client();

  final String baseUrl;
  final String token;
  final void Function(SseEvent event) onEvent;
  final void Function(bool connected)? onConnectionChanged;
  final http.Client _client;

  bool _closed = false;
  StreamSubscription<String>? _sub;
  Timer? _reconnectTimer;
  int _retryAttempt = 0;

  void start() {
    if (_closed) return;
    unawaited(_connect());
  }

  Future<void> _connect() async {
    if (_closed) return;

    try {
      final request = http.Request('GET', Uri.parse('$baseUrl/driver/events'))
        ..headers['Authorization'] = 'Bearer $token'
        ..headers['Accept'] = 'text/event-stream';

      final response = await _client.send(request).timeout(
            const Duration(seconds: 20),
          );

      if (response.statusCode < 200 || response.statusCode >= 300) {
        _scheduleReconnect();
        return;
      }

      _retryAttempt = 0;
      onConnectionChanged?.call(true);

      var currentEvent = 'message';
      final dataLines = <String>[];

      _sub = response.stream
          .transform(utf8.decoder)
          .transform(const LineSplitter())
          .listen(
        (line) {
          if (line.isEmpty) {
            if (dataLines.isNotEmpty) {
              final raw = dataLines.join('\n');
              dataLines.clear();
              try {
                final decoded = jsonDecode(raw);
                if (decoded is Map<String, dynamic>) {
                  onEvent(SseEvent(event: currentEvent, data: decoded));
                }
              } catch (_) {
                // Ignore malformed event data
              }
            }
            currentEvent = 'message';
            return;
          }

          if (line.startsWith(':')) return;
          if (line.startsWith('event:')) {
            currentEvent = line.substring(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.add(line.substring(5).trim());
          }
        },
        onError: (_) {
          onConnectionChanged?.call(false);
          _scheduleReconnect();
        },
        onDone: () {
          onConnectionChanged?.call(false);
          _scheduleReconnect();
        },
        cancelOnError: true,
      );
    } catch (_) {
      onConnectionChanged?.call(false);
      _scheduleReconnect();
    }
  }

  void _scheduleReconnect() {
    if (_closed) return;
    _reconnectTimer?.cancel();
    final delays = [2, 5, 10, 15];
    final delaySec = delays[_retryAttempt.clamp(0, delays.length - 1)];
    _retryAttempt++;
    _reconnectTimer = Timer(Duration(seconds: delaySec), () {
      if (!_closed) unawaited(_connect());
    });
  }

  void close() {
    _closed = true;
    _reconnectTimer?.cancel();
    _sub?.cancel();
    _client.close();
  }
}
