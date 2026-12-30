import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shuleride/app/app.dart';
import 'package:shuleride/auth/session.dart';
import 'package:shuleride/data/file_store.dart';
import 'package:shuleride/data/local_cache.dart';
import 'package:shuleride/design/widgets/hold_to_confirm.dart';
import 'package:shuleride/design/widgets/person_photo.dart';
import 'package:shuleride/features/common/phone_services.dart';
import 'package:shuleride/l10n/app_localizations.dart';
import 'package:shuleride/features/crew/finish_trip_screen.dart';
import 'package:shuleride/features/crew/trip_screen.dart';
import 'package:shuleride/trip/backend.dart';
import 'package:shuleride/trip/location.dart';
import 'package:shuleride/trip/models.dart';
import 'package:shuleride/trip/trip_controller.dart';

import '../support/fakes.dart';
import '../support/trip_fakes.dart';

const who = 'mercy@school.example';

class CrewApp {
  CrewApp(this.tester, this.server, this.role);
  final WidgetTester tester;
  final FakeTripServer server;
  final String role;
  final location = FakeLocation();
  final services = FakePhoneServices();
  DateTime now = DateTime.utc(2026, 12, 15, 3, 30); // 6:30 am in Nairobi

  Future<void> start() async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(ProviderScope(overrides: [
      authRepositoryProvider.overrideWithValue(FakeAuthRepository({who: crewOf(role)}, signedInAs: who)),
      sharedPreferencesProvider.overrideWithValue(await SharedPreferences.getInstance()),
      fileStoreProvider.overrideWithValue(MemoryFiles()),
      tripBackendProvider.overrideWithValue(server),
      locationSourceProvider.overrideWithValue(location),
      phoneServicesProvider.overrideWithValue(services),
      clockProvider.overrideWithValue(() => now),
      storageImageProvider.overrideWith((ref, path) async => null),
    ], child: const ShuleRideApp()));
    await settle();
  }

  /// The pulsing stop dot never rests, so pumpAndSettle would wait for ever on the trip screen.
  Future<void> settle() async {
    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  Future<void> tap(String text) async {
    final f = find.text(text);
    for (var i = 0; i < 20 && f.evaluate().isEmpty; i++) {
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -150)); // below the fold
      await settle();
    }
    await tester.ensureVisible(f.first);
    await settle();
    await tester.tap(f.first);
    await settle();
  }

  Future<void> child(String name) => tap(name);
  Future<void> hold(String label) async {
    final g = await tester.startGesture(tester.getCenter(find.widgetWithText(HoldToConfirm, label)));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 1600));
    await g.up();
    await settle();
  }

  void wait(Duration d) => now = now.add(d);
}

Future<CrewApp> open(WidgetTester tester, FakeTripServer server, {String role = 'assistant', bool locked = true}) async {
  tester.view.physicalSize = const Size(412, 915);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final app = CrewApp(tester, server, role);
  app.services.locked = locked;
  await app.start();
  return app;
}

void main() {
  testWidgets('a crew phone needs a screen lock, but never in the middle of a trip', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay()), locked: false);
    expect(find.text("Turn on your phone's screen lock"), findsOneWidget);
    expect(find.text('Start trip'), findsNothing);
    await app.tap('Open phone settings');
    expect(app.services.settingsOpened, 1);

    Future<void> comeBack() async {
      for (final s in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused, AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
        tester.binding.handleAppLifecycleStateChanged(s);
      }
      await app.settle();
    }

    app.services.locked = true;
    await comeBack();
    expect(find.text("Turn on your phone's screen lock"), findsNothing);
    await app.tap('Start trip');
    await app.tap('Start trip');
    app.services.locked = false;
    await comeBack();
    await app.child('Amani Kiptoo');
    expect(find.text('1 of 6 on board'), findsOneWidget);
  });

  testWidgets('a school that has put nothing on the map yet can still run a whole trip', (tester) async {
    final day = demoDay(perStop: 1);
    day['school'] = Json.from({'name': 'Mwanga Academy', 'phone': null, 'latitude': null, 'longitude': null, 'morningStart': null, 'afternoonStart': null});
    day['route'] = {
      'name': 'Kapsoya line',
      'stops': [
        for (final s in (day['route'] as Map)['stops'] as List)
          {...s as Map, 'latitude': null, 'longitude': null, 'morning': null, 'afternoon': null},
      ],
    };
    final app = await open(tester, FakeTripServer(day));
    await app.tap('Start trip');
    await app.tap('Start trip');
    for (final name in ['Amani Kiptoo', 'Brian Kiptoo', 'Cynthia Kiptoo']) {
      await app.child(name);
      await tester.tap(find.byType(FilledButton).last);
      await app.settle();
    }
    expect(find.text('3 of 3 on board'), findsOneWidget);
    expect(find.text('Mwanga Academy'), findsOneWidget);
  });

  testWidgets('a phone whose sign-in the school has ended shows nothing more about the children', (tester) async {
    final server = FakeTripServer(demoDay());
    final app = await open(tester, server);
    expect(find.text('Bus 1 · KDA 214T'), findsOneWidget);
    server.refuseDay = true;
    final container = ProviderScope.containerOf(tester.element(find.byType(ShuleRideApp)));
    (container.read(authRepositoryProvider) as FakeAuthRepository).sessionEnded = true;
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 400));
    await app.settle();
    expect(container.read(sessionProvider).status, SessionStatus.signedOut);
    expect(find.text('Bus 1 · KDA 214T'), findsNothing);
    expect(container.read(localCacheProvider).read('crewDay.staff-1'), isNull);
  });

  testWidgets('a morning trip from start to finish', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay(absent: ['child-4'])));
    expect(find.text('Starts 6:35 am'), findsOneWidget);

    // Before the trip
    await app.tap('Start trip');
    expect(find.text('Is this your bus?'), findsOneWidget);
    expect(find.text('5 children expected'), findsOneWidget);
    expect(find.text('Dennis Kiptoo'), findsOneWidget); // reported absent
    expect(app.location.sharing, isFalse);
    await app.tap('Start trip');
    expect(app.location.sharing, isTrue);

    // First stop: its two children only
    expect(find.text('Kapsoya stage'), findsOneWidget);
    expect(find.text('0 of 5 on board'), findsOneWidget);
    expect(find.text('Cynthia Kiptoo'), findsNothing);
    await app.child('Amani Kiptoo');
    expect(find.text('Amani is on the bus'), findsOneWidget);
    expect(find.text('1 of 5 on board'), findsOneWidget);
    expect(app.services.ok, 1);

    // A double tap says why nothing happened
    await app.child('Amani Kiptoo');
    expect(find.textContaining('You just marked Amani'), findsOneWidget);
    expect((find.text('1 of 5 on board').evaluate().length, app.services.problems), (1, 1));

    // Leaving without Brian: it must be answered
    await tester.tap(find.widgetWithText(FilledButton, 'Next stop'));
    await app.settle();
    expect(find.text('1 child is not on the bus'), findsOneWidget);
    await app.tap('Mark absent');
    expect(find.text('1 child is not on the bus'), findsNothing);
    expect(find.text('Munyaka shops'), findsOneWidget);
    expect(find.text('1 of 4 on board'), findsOneWidget);

    await app.child('Cynthia Kiptoo');
    await tester.tap(find.widgetWithText(FilledButton, 'Next stop'));
    await app.settle();
    await app.child('Esther Kiptoo');
    await app.child('Felix Kiptoo');
    await tester.tap(find.widgetWithText(FilledButton, 'Next stop'));
    await app.settle();

    // School: only those who rode
    expect(find.text('Mwanga Academy'), findsOneWidget);
    expect(find.text('Brian Kiptoo'), findsNothing);
    app.wait(const Duration(minutes: 20));
    app.location.move(school.latitude, school.longitude, app.now);
    await app.settle();
    for (final name in ['Amani', 'Cynthia', 'Esther']) {
      await app.child('$name Kiptoo');
    }

    // Felix is still on board, so nothing can be confirmed
    await app.tap('All off at school');
    expect(find.text('1 child is still marked on the bus'), findsOneWidget);
    await app.hold('Hold to end the trip');
    expect(app.server.endedAt, isNull);
    await app.tap('Got off');
    expect(find.text('Everyone is off the bus'), findsOneWidget);
    await app.hold('Hold to end the trip');
    expect(find.text('Trip finished'), findsNothing, reason: 'the walk-through is not confirmed yet');
    await app.tap('I walked to the back of the bus and looked at every seat');

    // A child put back on the list means walking through again
    final container = ProviderScope.containerOf(tester.element(find.byType(FinishTripScreen)));
    final trip = container.read(tripsProvider).active!;
    container.read(tripsProvider.notifier).undo(trip, trip.events.last.id);
    await app.settle();
    await app.tap('Got off');
    await app.hold('Hold to end the trip');
    expect(find.text('Trip finished'), findsNothing);
    await app.tap('I walked to the back of the bus and looked at every seat');
    await app.hold('Hold to end the trip');
    expect(find.text('Trip finished'), findsOneWidget);
    expect(find.textContaining('4 children got to school.'), findsOneWidget);
    expect(app.location.sharing, isFalse);
    await app.settle();
    expect(app.server.endedAt, isNotNull);
    expect(app.server.events, hasLength(9)); // 4 on, 4 off, 1 absent
    expect(find.text('All synced'), findsOneWidget);

    await app.tap('Back to Today');
    expect(find.text('Finished 6:50 am'), findsOneWidget);
  });

  testWidgets('afternoon: a headcount that does not agree names who is missing', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay()));
    await tester.tap(find.widgetWithText(FilledButton, 'Start trip').last);
    await app.settle();
    await app.tap('Start trip');
    expect(find.text('You are at'), findsOneWidget);
    await app.tap('Mark all boarded');
    await tester.enterText(find.byKey(const Key('headcount')), '5');
    await app.settle();
    await app.tap('Confirm');
    expect(find.textContaining('You counted 5'), findsOneWidget);
    expect(find.textContaining('the list has 6: 0 marked on the bus and 6 not marked'), findsOneWidget);
    expect(find.text('Not marked yet'), findsOneWidget);
    await app.tap('Tap the children');
    await app.tap('Mark all boarded');
    await tester.enterText(find.byKey(const Key('headcount')), '6');
    await app.settle();
    await app.tap('Confirm');
    expect(find.text('6 of 6 on board'), findsOneWidget);
    expect(find.text('Headcount agrees: 6'), findsOneWidget);

    // Drop-off in the wrong place is questioned
    await tester.tap(find.widgetWithText(FilledButton, 'Leave school'));
    await app.settle();
    app.wait(const Duration(minutes: 10));
    app.location.move(0.52, 35.3, app.now); // far from everything
    await app.settle();
    await app.child('Esther Kiptoo');
    expect(find.text('Is Esther getting off here?'), findsOneWidget);
    await app.tap('No, still on the bus');
    expect(find.text('6 of 6 on board'), findsOneWidget);
    // and leaving the stop asks about the two who should have got off
    await tester.tap(find.widgetWithText(FilledButton, 'Next stop'));
    await app.settle();
    expect(find.text('2 children are still on the bus'), findsOneWidget);
    await app.tap('Still on the bus');
    expect(find.text('Munyaka shops'), findsOneWidget);
  });

  testWidgets('undo within a few seconds takes the tap back', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay()));
    await app.tap('Start trip');
    await app.tap('Start trip');
    await app.child('Amani Kiptoo');
    await app.tap('Undo');
    expect(find.text('0 of 6 on board'), findsOneWidget);
    await tester.pump(const Duration(seconds: 6));
    expect(find.text('Amani is on the bus'), findsNothing, reason: 'the message goes away by itself');
    expect(app.server.events, isEmpty);
  });

  testWidgets('press and hold shows medical notes, calls a parent and marks absent', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay()));
    await app.tap('Start trip');
    await app.tap('Start trip');
    await tester.longPress(find.text('Amani Kiptoo'));
    await app.settle();
    expect(find.text('Asthma. Inhaler in the front pocket.'), findsOneWidget);
    expect(find.text('Sits near the front'), findsOneWidget);
    expect(find.text('An older brother, 0700 555 019'), findsOneWidget);
    expect(find.textContaining('Inhaler'), findsOneWidget);
    await app.tap('Call Wanjiru Kiptoo · 0700 100 002');
    expect(app.services.calls, ['+254700100002']);
    await app.tap('Mark absent');
    expect(find.text('Amani marked absent'), findsOneWidget);
    expect(find.text('0 of 5 on board'), findsOneWidget);
  });

  testWidgets('an emergency needs a hold, and without signal says to call the school', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay()));
    await app.tap('Start trip');
    await app.tap('Start trip');
    app.server.online = false;
    await app.tap('Emergency');
    await tester.tap(find.byType(HoldToConfirm));
    await app.settle();
    expect(find.text('Send an emergency alert?'), findsOneWidget);
    await app.hold('Hold to send the alert');
    expect(find.textContaining('Call the school now'), findsOneWidget);
    await app.tap('Call the school · 0700 555 000');
    expect(app.services.calls, ['0700 555 000']);
    app.server.online = true;
    app.wait(const Duration(minutes: 1));
    await tester.pump(const Duration(seconds: 5));
    await app.settle();
    expect(find.text('The school has been alerted'), findsOneWidget);
    expect(app.server.emergencies, hasLength(1));
  });

  testWidgets('with no signal the count of waiting taps is shown', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay()));
    await app.tap('Start trip');
    app.server.online = false;
    await app.tap('Start trip');
    await app.child('Amani Kiptoo');
    expect(find.text('2 waiting, no signal'), findsOneWidget);
  });

  testWidgets('a driver sees the count but no child', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay(role: 'driver'))..onBoardForDriver = 3, role: 'driver');
    await app.tap('Start trip');
    expect(find.text('6 children expected'), findsOneWidget);
    await app.tap('Start trip');
    await app.settle();
    expect(find.text('3 children on board'), findsOneWidget);
    expect(find.textContaining('Kiptoo'), findsNothing);
    expect(find.text('This stop'), findsNothing);
  });

  testWidgets('signing out is blocked while a trip runs', (tester) async {
    final app = await open(
      tester,
      FakeTripServer(demoDay(morning: {'status': 'active', 'startedAt': '2026-12-15T03:20:00Z', 'startedByMe': true})),
    );
    expect(find.text('Started 6:20 am'), findsOneWidget);
    expect(find.text('Finish the other trip first.'), findsOneWidget);
    await app.tap('Open trip');
    expect(find.text('Kapsoya stage'), findsOneWidget);
    await tester.pageBack();
    await app.settle();
    await tester.tap(find.byType(PopupMenuButton<String>));
    await app.settle();
    await app.tap('Sign out');
    expect(find.text('A trip is still running. End it first.'), findsOneWidget);
  });

  for (final brightness in Brightness.values) {
    for (final w in [lookupAppLocalizations(const Locale('en')), lookupAppLocalizations(const Locale('sw'))]) {
    testWidgets('nothing overflows on a small phone with text at 200% (${brightness.name}, ${w.localeName})', (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      tester.platformDispatcher.platformBrightnessTestValue = brightness;
      tester.platformDispatcher.localeTestValue = Locale(w.localeName);
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearAllTestValues);
      final app = CrewApp(tester, FakeTripServer(demoDay(absent: ['child-4'])), 'assistant');
      await app.start();
      await app.tap(w.startTrip);
      await app.tap(w.startTrip);
      expect(find.text('Kapsoya stage'), findsOneWidget);
      await app.child('Amani Kiptoo');
      await tester.pump(const Duration(seconds: 6)); // the Undo message goes away
      await app.settle();
      await tester.longPress(find.text('Amani Kiptoo'));
      await app.settle();
      await app.tap(w.undoLast(w.isOnBoard('Amani')));
      final l = tester.element(find.byType(TripScreen));
      final container = ProviderScope.containerOf(l);
      final ctl = container.read(tripsProvider.notifier);
      final day = CrewDay.fromJson(app.server.day);
      ctl.tap(container.read(tripsProvider).active!, day, day.students!.first);
      ctl.leaveStop(container.read(tripsProvider).active!, day);
      await app.settle();
      expect(find.text(w.notBoardedTitle(1)), findsOneWidget);
      await app.tap(w.markAbsent);
      await tester.tap(find.byTooltip(w.emergency));
      await app.settle();
      await app.tap(w.cancel);
      await tester.tap(find.byType(PopupMenuButton<String>));
      await app.settle();
      await app.tap(w.endTrip);
      expect(find.text(w.finishTitle), findsOneWidget);
    });
    }
  }

  testWidgets('five minutes at school with a child on board warns the crew, until the child is off', (tester) async {
    final app = await open(tester, FakeTripServer(demoDay(perStop: 1)));
    await app.tap('Start trip');
    await app.tap('Start trip');
    await app.child('Amani Kiptoo');
    for (final place in [stopA, stopB, stopC, school]) {
      app.wait(const Duration(minutes: 2));
      app.location.move(place.latitude, place.longitude, app.now);
      await app.settle();
      if (find.text('Mark absent').evaluate().isNotEmpty) await app.tap('Mark absent');
    }
    final warning = find.textContaining('1 child is still marked on board');
    app.wait(const Duration(minutes: 4));
    await tester.pump(const Duration(seconds: 20));
    expect(warning, findsNothing);
    final sounds = app.services.problems;
    app.wait(const Duration(minutes: 1));
    await tester.pump(const Duration(seconds: 20));
    expect(warning, findsOneWidget);
    expect(app.services.problems, sounds + 1);
    await tester.pump(const Duration(seconds: 20));
    expect(app.services.problems, sounds + 1); // it does not nag
    await app.child('Amani Kiptoo');
    expect(warning, findsNothing);
  });
}
