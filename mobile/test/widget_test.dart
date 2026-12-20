import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

import 'package:lekfel_driver/app.dart';
import 'package:lekfel_driver/core/api/api_client.dart';
import 'package:lekfel_driver/core/state/app_controller.dart';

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
    'Onboarding -> login -> read-only dashboard without custom fare input and with +251934551781',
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
          return jsonOk(_mockBootstrap(seat1Paid: true));
        }
        if (path.endsWith('/driver/performance')) {
          return jsonOk({
            'period': 'day',
            'date': '2026-12-20',
            'deposits': 1,
            'target': 50,
            'leaderboard': [],
          });
        }
        return jsonOk({'ok': true});
      });

      final controller = AppController(
        apiClient: ApiClient(httpClient: mockClient, baseUrl: 'http://localhost/api/v1'),
        enablePersistence: false,
      );

      tester.view.physicalSize = const Size(430, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(LekfelDriverApp(controller: controller));
      await tester.pumpAndSettle();

      // Permissions screen -> bilingual toggle
      expect(find.text('App permissions'), findsOneWidget);
      await tester.tap(find.text('🇬🇧 EN'));
      await tester.pumpAndSettle();
      expect(find.text('የመተግበሪያ ፈቃዶች'), findsOneWidget);
      await tester.tap(find.text('🇪🇹 አማ'));
      await tester.pumpAndSettle();

      // Continue to Login
      await tester.ensureVisible(find.text('Continue'));
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Login
      await tester.enterText(find.byType(TextField).at(0), '934551781');
      await tester.enterText(find.byType(TextField).at(1), '123456');
      await tester.tap(find.text('Login'));
      await tester.pumpAndSettle();

      // Dismiss welcome performance sheet
      expect(find.text('Your performance'), findsOneWidget);
      await tester.ensureVisible(find.text('CONTINUE'));
      await tester.tap(find.text('CONTINUE'));
      await tester.pumpAndSettle();

      // Dashboard has no custom fare / Pay field and displays updated support phone
      expect(find.text('Dashboard'), findsOneWidget);
      expect(find.text('Pay'), findsNothing);
      expect(find.text('Custom fare (Birr)'), findsNothing);
      expect(find.text('50 Birr'), findsNWidgets(2));
      await tester.scrollUntilVisible(
        find.text('+251934551781'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('+251934551781'), findsOneWidget);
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
        enablePersistence: false,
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

      expect(find.text('Bajaj (Tripod) · 3 seats · Updates automatically when passengers pay on Telebirr.'), findsOneWidget);
      expect(find.text('1'), findsWidgets);
      expect(find.text('2'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);
      expect(find.text('4'), findsNothing);
    },
  );
}
