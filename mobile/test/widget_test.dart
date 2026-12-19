import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

import 'package:lekfel_driver/app.dart';
import 'package:lekfel_driver/core/api/api_client.dart';
import 'package:lekfel_driver/core/state/app_controller.dart';

Map<String, dynamic> _mockBootstrap({bool seat1Paid = false}) => {
      'token': 'test-jwt',
      'driver': {
        'id': 'drv_1',
        'driverCode': '482913',
        'fullName': 'Lealem Meseret',
        'phone': '911000000',
        'carModel': 'Meter Taxi',
        'plateNumber': '1AA17717',
        'isVerified': true,
        'paymentMode': 'ADVANCED',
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
        'seatCount': 5,
        'seats': [seat1Paid, false, false, false, false],
        'totalPaid': seat1Paid ? 50 : 0,
        'ridersCount': seat1Paid ? 1 : 0,
      },
      'transactions': seat1Paid
          ? [
              {
                'id': 'tx_1',
                'type': 'FARE',
                'status': 'COMPLETED',
                'amount': 50,
                'seatNumber': 1,
                'createdAt': '2026-12-19T18:00:00.000Z',
              },
            ]
          : [],
    };

void main() {
  testWidgets(
    'Onboarding permissions flow -> bilingual toggle -> login -> dashboard seat pay',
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
            'date': '2026-12-19',
            'deposits': 0,
            'target': 50,
            'leaderboard': [],
          });
        }
        if (path.endsWith('/trips/active/pay')) {
          final boot = _mockBootstrap(seat1Paid: true);
          return jsonOk({
            'driver': boot['driver'],
            'activeTrip': boot['activeTrip'],
            'transaction': (boot['transactions'] as List).first,
          }, 201);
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

      // Permissions screen renders & bilingual switch works
      expect(find.text('App permissions'), findsOneWidget);
      await tester.tap(find.text('🇬🇧 EN'));
      await tester.pumpAndSettle();
      expect(find.text('የመተግበሪያ ፈቃዶች'), findsOneWidget);
      await tester.tap(find.text('🇪🇹 አማ'));
      await tester.pumpAndSettle();

      // Continue to Login screen
      await tester.ensureVisible(find.text('Continue'));
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(find.text('Sign in to your driver account'), findsOneWidget);

      // Login with phone + 6-digit PIN
      await tester.enterText(find.byType(TextField).at(0), '911000000');
      await tester.enterText(find.byType(TextField).at(1), '123456');
      await tester.tap(find.text('Login'));
      await tester.pumpAndSettle();

      expect(
        controller.isAuthenticated,
        isTrue,
        reason: 'Login failed with toast: ${controller.toast?.text}',
      );

      // Welcome performance sheet opens automatically on login
      expect(find.text('Your performance'), findsOneWidget);
      await tester.ensureVisible(find.text('CONTINUE'));
      await tester.tap(find.text('CONTINUE'));
      await tester.pumpAndSettle();

      // Dashboard shows route, seats 1..5, and records seat 1 payment
      expect(find.text('Dashboard'), findsOneWidget);
      expect(find.text('50 Birr'), findsOneWidget);
      expect(find.text('0 Birr'), findsOneWidget);
      await tester.ensureVisible(find.text('1'));
      await tester.tap(find.text('1'));
      await tester.pumpAndSettle();
      expect(find.text('50 Birr'), findsNWidgets(2));
      expect(find.text('1'), findsWidgets);

      // Wait out toast timer
      await tester.pump(const Duration(seconds: 3));
    },
  );
}
