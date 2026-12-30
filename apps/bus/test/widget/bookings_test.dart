import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shuleride/app/app.dart';
import 'package:shuleride/app/update.dart';
import 'package:shuleride/auth/session.dart';
import 'package:shuleride/data/file_store.dart';
import 'package:shuleride/data/local_cache.dart';
import 'package:shuleride/design/widgets/person_photo.dart';
import 'package:shuleride/features/common/phone_services.dart';
import 'package:shuleride/trip/backend.dart';
import 'package:shuleride/trip/location.dart';
import 'package:shuleride/trip/models.dart';
import 'package:shuleride/trip/trip_controller.dart';

import '../support/fakes.dart';
import '../support/trip_fakes.dart';

Json booking(String what, String starts, String ends, {String? driver, bool mine = false, int? people, String? contact}) => {
      'id': what, 'what': what, 'place': 'Sample stadium', 'starts': starts, 'ends': ends, 'people': people, 'contact': contact, 'note': null, //
      'bus': 'Bus 1', 'plate': 'KDA 214T', 'driver': driver, 'isMine': mine,
    };

void main() {
  late FakePhoneServices phone;

  Future<void> start(WidgetTester tester, FakeTripServer server, {bool newer = false, Map<String, Object> saved = const {}, String role = 'driver'}) async {
    SharedPreferences.setMockInitialValues(saved);
    phone = FakePhoneServices();
    // Tall enough for the whole page.
    tester.view.physicalSize = const Size(1200, 5000);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(overrides: [
      authRepositoryProvider.overrideWithValue(FakeAuthRepository({'john@school.example': crewOf(role)}, signedInAs: 'john@school.example')),
      sharedPreferencesProvider.overrideWithValue(await SharedPreferences.getInstance()),
      fileStoreProvider.overrideWithValue(MemoryFiles()),
      tripBackendProvider.overrideWithValue(server),
      locationSourceProvider.overrideWithValue(FakeLocation()),
      phoneServicesProvider.overrideWithValue(phone),
      clockProvider.overrideWithValue(() => DateTime.utc(2026, 12, 15, 3)),
      storageImageProvider.overrideWith((ref, path) async => null),
      newerVersionProvider.overrideWith((ref) async => newer),
    ], child: const ShuleRideApp()));
    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  testWidgets('the driver sees where the bus goes beside the school run', (tester) async {
    final server = FakeTripServer(demoDay(role: 'driver'))
      ..booked = [
        booking('Yesterday', '2026-12-14T08:00', '2026-12-14T09:00'),
        booking('Netball against Example School', '2026-12-16T08:30', '2026-12-16T13:00', mine: true, people: 11, contact: 'Mary Achieng, 0700 555 310'),
        booking('Choir festival', '2026-12-18T07:00', '2026-12-19T18:00', people: 1),
        booking('Teachers to the county', '2026-12-20T07:00', '2026-12-20T18:00', driver: 'David Mutua'),
      ];
    await start(tester, server);
    expect(find.text('Matches and outings'), findsOneWidget);
    expect(find.text('Yesterday'), findsNothing);
    expect(find.text('Wed 16 Dec, 8:30 am – 1:00 pm'), findsOneWidget);
    expect(find.text('You drive'), findsOneWidget);
    expect(find.text('11 people'), findsOneWidget);
    expect(find.text('With Mary Achieng, 0700 555 310'), findsOneWidget);
    expect(find.text('Fri 18 Dec, 7:00 am – Sat 19 Dec, 6:00 pm'), findsOneWidget);
    expect(find.text('No driver chosen yet'), findsOneWidget);
    expect(find.text('David Mutua drives'), findsOneWidget);
    expect(find.text('Morning trip'), findsOneWidget);
  });

  testWidgets('a server without bookings shows the school run all the same', (tester) async {
    await start(tester, FakeTripServer(demoDay(role: 'driver'))..booked = null);
    expect(find.text('Morning trip'), findsOneWidget);
    expect(find.text('Matches and outings'), findsNothing);
    expect(find.text('A new version is ready'), findsNothing);
  });

  testWidgets('a newer version is offered, and opens the page to get it', (tester) async {
    await start(tester, FakeTripServer(demoDay(role: 'driver')), newer: true);
    await tester.tap(find.text('Get it'));
    expect(phone.pages, [updatePage]);
  });

  testWidgets('no newer version is offered during a trip', (tester) async {
    await start(tester, FakeTripServer(demoDay(role: 'driver')), newer: true);
    await tester.tap(find.text('Start trip').first);
    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    await tester.tap(find.text('Start trip').last);
    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    await tester.binding.handlePopRoute();
    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(find.text('On trip'), findsOneWidget);
    expect(find.text('A new version is ready'), findsNothing);
    // What the trip still has running ends with the page.
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(minutes: 1));
  });

  test('what is newer', () {
    expect(isNewer('{"version":"1.0.1","build":2,"file":"https://x.example/a.apk"}', 1), true);
    expect(isNewer('{"version":"1.0.1","build":2,"file":""}', 1), false);
    expect(isNewer('{"version":"1.0.0","build":1,"file":"https://x.example/a.apk"}', 1), false);
    expect(isNewer('[]', 1), false);
  });
}
