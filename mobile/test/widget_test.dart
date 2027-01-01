import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

import 'package:lekfel_driver/app.dart';
import 'package:lekfel_driver/core/api/api_client.dart';
import 'package:lekfel_driver/core/api/sse_client.dart';
import 'package:lekfel_driver/core/l10n/app_strings.dart';
import 'package:lekfel_driver/core/services/voice_service.dart';
import 'package:lekfel_driver/core/state/app_controller.dart';
import 'package:lekfel_driver/core/widgets/lekfel_widgets.dart';

class _SpyVoiceAnnouncer implements VoiceAnnouncer {
  int fareCalls = 0;
  int nextStopCalls = 0;
  double? lastAmount;
  int? lastSeat;

  @override
  Future<void> speakFare({
    required double amount,
    int? seatNumber,
    required AppLanguage language,
  }) async {
    fareCalls++;
    lastAmount = amount;
    lastSeat = seatNumber;
  }

  @override
  Future<void> speakNextStop({
    int? seatNumber,
    required AppLanguage language,
  }) async {
    nextStopCalls++;
    lastSeat = seatNumber;
  }

  @override
  Future<void> speakText(String text) async {}

  @override
  Future<void> dispose() async {}
}

Map<String, dynamic> _mockBootstrap({
  String carModel = 'Meter Taxi',
  int seatCount = 5,
  bool seat1Paid = false,
}) =>
    {
      'token': 'test-jwt',
      'driver': {
        'id': 'drv_1',
        'driverCode': '380058',
        'fullName': 'Lealem Mesereti',
        'phone': '934551781',
        'carModel': carModel,
        'plateNumber': '3AM12345',
        'isVerified': true,
        'paymentMode': 'BASIC',
        'offlinePayments': true,
        'voiceEnabled': true,
        'vibrationEnabled': true,
        'nextStopEnabled': true,
        'theme': 'LIGHT',
        'language': 'EN',
        'balance': seat1Paid ? 50 : 0,
        'totalIncome': seat1Paid ? 50 : 0,
        'totalPassengers': seat1Paid ? 1 : 0,
        'totalTrips': 1,
        'activeRouteId': 'rt_1',
      },
      'routes': [
        {
          'id': 'rt_1',
          'fromName': 'መነሻ',
          'toName': 'መዳረሻ',
          'fare': 50,
          'stops': [],
        },
      ],
      'activeTrip': {
        'id': 'trp_1',
        'routeId': 'rt_1',
        'status': 'ACTIVE',
        'seatCount': seatCount,
        'seats': List<bool>.generate(seatCount, (i) => i == 0 && seat1Paid),
        'totalPaid': seat1Paid ? 50 : 0,
        'ridersCount': seat1Paid ? 1 : 0,
      },
      'transactions': const [],
    };

void main() {
  testWidgets(
    'Real-time fare_paid and next_stop events update dashboard and trigger voice announcements',
    (WidgetTester tester) async {
      http.Response jsonOk(Map<String, dynamic> body, [int status = 200]) {
        return http.Response.bytes(
          utf8.encode(jsonEncode(body)),
          status,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      }

      final mockClient = MockClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/auth/login')) {
          return jsonOk(_mockBootstrap());
        }
        if (path.endsWith('/driver/performance')) {
          return jsonOk({
            'period': 'day',
            'date': '2026-12-20',
            'deposits': 0,
            'target': 50,
            'leaderboard': [],
          });
        }
        return jsonOk({'ok': true});
      });

      final spyVoice = _SpyVoiceAnnouncer();
      final controller = AppController(
        apiClient: ApiClient(httpClient: mockClient, baseUrl: 'http://localhost/api/v1'),
        voiceAnnouncer: spyVoice,
        enablePersistence: false,
        enableRealtime: false,
      );

      tester.view.physicalSize = const Size(430, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(LekfelDriverApp(controller: controller));
      await tester.pumpAndSettle();

      // Permissions -> Login -> Dashboard
      await tester.ensureVisible(find.text('Continue'));
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).at(0), '934551781');
      await tester.enterText(find.byType(TextField).at(1), '123456');
      await tester.tap(find.text('Login'));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('CONTINUE'));
      await tester.tap(find.text('CONTINUE'));
      await tester.pumpAndSettle();

      expect(find.byType(TarifPayLogo), findsWidgets);
      expect(find.byIcon(Icons.logout), findsOneWidget);
      expect(find.text('49'), findsNothing);
      expect(find.byIcon(Icons.menu), findsNothing);
      expect(find.text('Pay'), findsNothing);
      expect(find.text('0 Birr'), findsOneWidget);

      // Simulate real-time AddisPay SSE fare_paid event
      final updatedBoot = _mockBootstrap(seat1Paid: true);
      controller.handleRealtimeEvent(
        SseEvent(
          event: 'fare_paid',
          data: {
            'amount': 50,
            'seatNumber': 1,
            'driver': updatedBoot['driver'],
            'activeTrip': updatedBoot['activeTrip'],
            'transaction': {
              'id': 'tx_live_1',
              'type': 'FARE',
              'status': 'COMPLETED',
              'amount': 50,
              'seatNumber': 1,
              'createdAt': '2026-12-20T12:55:00.000Z',
            },
          },
        ),
      );
      await tester.pumpAndSettle();

      expect(spyVoice.fareCalls, 1);
      expect(spyVoice.lastAmount, 50);
      expect(spyVoice.lastSeat, 1);
      expect(find.text('50 Birr'), findsNWidgets(2));

      // Simulate real-time SSE next_stop ("ጫፍ ወራጅ አለ") event
      controller.handleRealtimeEvent(
        const SseEvent(
          event: 'next_stop',
          data: {'seatNumber': 1, 'announcement': 'ጫፍ ወራጅ አለ'},
        ),
      );
      await tester.pumpAndSettle();

      expect(spyVoice.nextStopCalls, 1);
      expect(find.text('ጫፍ ወራጅ አለ'), findsOneWidget);
      expect(find.text('Passenger on Seat 1 requested a stop'), findsOneWidget);

      await tester.scrollUntilVisible(
        find.text('+251934551781'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('+251934551781'), findsOneWidget);

      // Advance past toast & alert timers
      await tester.pump(const Duration(seconds: 16));
    },
  );

  testWidgets(
    'Volume warning persists once turned up and never shows again on next init',
    (WidgetTester tester) async {
      final prefsMock = <String, Object>{};
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
        const MethodChannel('plugins.flutter.io/shared_preferences'),
        (call) async {
          if (call.method == 'getAll') return prefsMock;
          if (call.method == 'setBool') {
            final args = call.arguments as Map;
            prefsMock[args['key'] as String] = args['value'] as bool;
            return true;
          }
          if (call.method == 'setString') {
            final args = call.arguments as Map;
            prefsMock[args['key'] as String] = args['value'] as String;
            return true;
          }
          if (call.method == 'remove') {
            final args = call.arguments as Map;
            prefsMock.remove(args['key']);
            return true;
          }
          return null;
        },
      );

      final c1 = AppController(
        voiceAnnouncer: const NoopVoiceAnnouncer(),
        enableRealtime: false,
      );
      await c1.init();
      expect(c1.volumePercent, 13);
      await c1.turnUpVolume();
      expect(c1.volumePercent, 85);

      final c2 = AppController(
        voiceAnnouncer: const NoopVoiceAnnouncer(),
        enableRealtime: false,
      );
      await c2.init();
      expect(c2.volumePercent, 85);

      await tester.pump(const Duration(seconds: 3));
      c1.dispose();
      c2.dispose();
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
        const MethodChannel('plugins.flutter.io/shared_preferences'),
        null,
      );
    },
  );

  testWidgets(
    'Bajaj (Tripod) car type renders 3 seats on dashboard',
    (WidgetTester tester) async {
      http.Response jsonOk(Map<String, dynamic> body) {
        return http.Response.bytes(
          utf8.encode(jsonEncode(body)),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      }

      final mockClient = MockClient((request) async {
        if (request.url.path.endsWith('/auth/login')) {
          return jsonOk(
            _mockBootstrap(carModel: 'Bajaj (Tripod)', seatCount: 3),
          );
        }
        return jsonOk({
          'period': 'day',
          'date': '2026-12-20',
          'deposits': 0,
          'target': 50,
          'leaderboard': [],
        });
      });

      final controller = AppController(
        apiClient: ApiClient(httpClient: mockClient, baseUrl: 'http://localhost/api/v1'),
        voiceAnnouncer: const NoopVoiceAnnouncer(),
        enablePersistence: false,
        enableRealtime: false,
      );

      tester.view.physicalSize = const Size(430, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(LekfelDriverApp(controller: controller));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Continue'));
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).at(0), '934551781');
      await tester.enterText(find.byType(TextField).at(1), '123456');
      await tester.tap(find.text('Login'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('CONTINUE'));
      await tester.tap(find.text('CONTINUE'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'Bajaj (Tripod) · 3 seats · Updates automatically when passengers pay via AddisPay.',
        ),
        findsOneWidget,
      );
      expect(find.text('1'), findsWidgets);
      expect(find.text('2'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);
      expect(find.text('4'), findsNothing);
    },
  );

  test('ApiClient converts HTML 404 response into clean ApiException without FormatException', () async {
    final mockClient = MockClient(
      (request) async => http.Response(
        '<!DOCTYPE html><html lang="en"><body><pre>Cannot GET /api/v1/campaigns/driver/entries</pre></body></html>',
        404,
        headers: {'content-type': 'text/html; charset=utf-8'},
      ),
    );
    final api = ApiClient(
      httpClient: mockClient,
      baseUrl: 'https://example.test/api/v1',
    );

    await expectLater(
      () => api.get('/campaigns/driver/entries'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.statusCode, 'statusCode', 404)
            .having(
              (e) => e.message,
              'message',
              'This feature is not available on the server yet (HTTP 404).',
            ),
      ),
    );
  });
}
