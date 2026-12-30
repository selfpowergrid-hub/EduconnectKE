import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shuleride/auth/session.dart';
import 'package:shuleride/data/file_store.dart';
import 'package:shuleride/data/local_cache.dart';
import 'package:shuleride/trip/backend.dart';
import 'package:shuleride/trip/location.dart';
import 'package:shuleride/trip/logic.dart';
import 'package:shuleride/trip/models.dart';
import 'package:shuleride/trip/trip_controller.dart';

import '../support/fakes.dart';
import '../support/trip_fakes.dart';

const who = 'mercy@school.example';

/// One phone. [restart] kills the app and opens it again with the same storage.
class Phone {
  Phone(this.server, {this.role = 'assistant'});
  final FakeTripServer server;
  final String role;
  final files = MemoryFiles();
  final location = FakeLocation();
  DateTime now = DateTime.utc(2026, 12, 15, 3, 30);
  late ProviderContainer container;
  late FakeAuthRepository auth;

  Future<void> restart({bool first = false}) async {
    if (!first) container.dispose(); // no goodbye: like a flat battery
    auth = FakeAuthRepository({who: crewOf(role)}, signedInAs: who);
    container = ProviderContainer(overrides: [
      authRepositoryProvider.overrideWithValue(auth),
      sharedPreferencesProvider.overrideWithValue(await SharedPreferences.getInstance()),
      fileStoreProvider.overrideWithValue(files),
      tripBackendProvider.overrideWithValue(server),
      locationSourceProvider.overrideWithValue(location),
      clockProvider.overrideWithValue(() => now),
    ]);
    container.listen(sessionProvider, (_, _) {});
    container.listen(tripsProvider, (_, _) {});
    await pumpEventQueue();
  }

  TripController get trips => container.read(tripsProvider.notifier);
  TripsState get state => container.read(tripsProvider);
  TripRecord get trip => state.records.last;
  CrewDay get day => CrewDay.fromJson(server.day);
  Student child(int n) => day.students![n - 1];
  Map<String, ChildStatus> get statuses => childStatuses(trip);
  void wait(Duration d) => now = now.add(d);

  Future<void> sync() async {
    wait(const Duration(minutes: 1)); // past any retry delay
    await trips.syncNow();
    await pumpEventQueue();
  }
}

Future<Phone> open(FakeTripServer server, {String role = 'assistant'}) async {
  final p = Phone(server, role: role);
  await p.restart(first: true);
  addTearDown(() => p.container.dispose());
  return p;
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('SPEC: a full trip of 30 taps in airplane mode syncs without duplicates', () async {
    final server = FakeTripServer(demoDay(perStop: 5))..online = false;
    final p = await open(server);
    await p.trips.start(p.day, TripType.morning);
    for (var n = 1; n <= 15; n++) {
      p.wait(const Duration(seconds: 20));
      p.location.move(0.5, 35.27 + n / 500, p.now);
      expect(p.trips.tap(p.trip, p.day, p.child(n)).result, TapResult.board);
      if (n == 7) {
        // The battery dies mid-trip, straight after a tap.
        await p.trips.saved;
        await p.restart();
        expect(p.statuses.values.where((s) => s == ChildStatus.onBoard), hasLength(7));
      }
    }
    for (var n = 1; n <= 15; n++) {
      p.wait(const Duration(seconds: 70));
      p.location.move(school.latitude, school.longitude, p.now);
      expect(p.trips.tap(p.trip, p.day, p.child(n)).event!.type, EventType.alighted);
    }
    expect(p.trips.end(p.trip, walkedThrough: true), isTrue);
    await p.sync();
    expect(server.events, isEmpty);
    expect(p.state.waiting, 31); // 30 taps, and the trip itself
    expect(p.state.online, isFalse);

    // Back online, on a bad line: the server saves everything but its answer is lost, twice.
    server
      ..online = true
      ..loseReplies = true;
    await p.sync();
    await p.trips.saved;
    await p.restart();
    await p.sync();
    expect(p.state.waiting, 31);
    server.loseReplies = false;
    await p.sync();
    expect(p.state.waiting, 0);
    expect(server.events, hasLength(30));
    expect({for (final e in server.events.values) (e['studentId'], e['type'])}, hasLength(30));
    expect([for (final e in server.events.values) e['seq']], List.generate(30, (i) => i + 1));
    expect(server.endedAt, isNotNull);
    final calls = server.calls.length;
    await p.sync();
    expect(server.calls, hasLength(calls)); // nothing left to send
  });

  group('undo', () {
    test('within 5 seconds the tap disappears and is never sent', () async {
      final p = await open(FakeTripServer(demoDay()));
      await p.trips.start(p.day, TripType.morning);
      final e = p.trips.tap(p.trip, p.day, p.child(1)).event!;
      await p.trips.syncNow();
      p.wait(const Duration(seconds: 3));
      p.trips.undo(p.trip, e.id);
      await p.sync();
      expect(p.trip.events, isEmpty);
      expect(p.server.events, isEmpty);
    });
    test('later, the mistake and its undo are both kept', () async {
      final p = await open(FakeTripServer(demoDay()));
      await p.trips.start(p.day, TripType.morning);
      final e = p.trips.tap(p.trip, p.day, p.child(1)).event!;
      await p.sync();
      p.trips.undo(p.trip, e.id);
      p.trips.undo(p.trip, e.id); // pressing twice does nothing more
      await p.sync();
      expect([for (final x in p.server.events.values) x['type']], ['boarded', 'undo']);
      expect(p.statuses['child-1'], ChildStatus.expected);
    });
  });

  test('a double tap is ignored', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.morning);
    p.trips.tap(p.trip, p.day, p.child(1));
    p.wait(const Duration(seconds: 30));
    expect(p.trips.tap(p.trip, p.day, p.child(1)).result, TapResult.tooSoon);
    expect(p.trip.events, hasLength(1));
  });

  test('getting off away from school needs a confirmation', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.morning);
    p.trips.tap(p.trip, p.day, p.child(1));
    p.wait(const Duration(minutes: 5));
    p.location.move(stopB.latitude, stopB.longitude, p.now);
    expect(p.trips.tap(p.trip, p.day, p.child(1)).needsConfirm, isTrue);
    expect(p.statuses['child-1'], ChildStatus.onBoard);
    p.trips.tap(p.trip, p.day, p.child(1), confirmed: true);
    expect(p.statuses['child-1'], ChildStatus.dropped);
  });

  test('when the bus leaves a stop, children not marked must be answered for', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.morning);
    p.location.move(stopA.latitude, stopA.longitude, p.now);
    expect((p.trip.placeIndex, p.trip.arrived), (0, true));
    p.trips.tap(p.trip, p.day, p.child(1));
    p.wait(const Duration(minutes: 1));
    p.location.move(0.5, 35.2735, p.now);
    expect((p.trip.placeIndex, p.trip.askAbout), (1, 0));
    await p.trips.saved;
    await p.restart();
    expect(p.trip.askAbout, 0); // still asked after a restart
    p.trips.backToStop(p.trip, 0);
    expect((p.trip.placeIndex, p.trip.askAbout), (0, null));
    p.trips.markAbsent(p.trip, p.child(2));
    p.trips.leaveStop(p.trip, p.day);
    expect((p.trip.placeIndex, p.trip.askAbout), (1, null));
  });

  test('afternoon: the headcount boards everyone only when it agrees', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.afternoon);
    expect(p.trips.confirmHeadcount(p.trip, p.day.students!, 5), HeadcountResult.differs);
    expect(p.trip.events, isEmpty);
    expect(p.trips.confirmHeadcount(p.trip, p.day.students!, 6), HeadcountResult.boardEveryone);
    expect(p.statuses.values.toSet(), {ChildStatus.onBoard});
    expect([for (final e in p.trip.events) e.seq], [1, 2, 3, 4, 5, 6]);
    await p.sync();
    expect(p.server.calls.last['headcount'], 6);
    expect({for (final e in p.server.events.values) e['method']}, {'bulk'});
  });

  test('the trip does not end while a child is on board, or without the walk-through', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.morning);
    p.trips.tap(p.trip, p.day, p.child(1));
    expect(p.trips.end(p.trip, walkedThrough: true), isFalse);
    p.trips.tap(p.trip, p.day, p.child(1), confirmed: true, method: EventMethod.manual);
    expect(p.trips.end(p.trip, walkedThrough: false), isFalse);
    expect(p.trip.active, isTrue);
    expect(p.trips.end(p.trip, walkedThrough: true), isTrue);
  });

  test('location is shared from start to end and not a moment longer', () async {
    final p = await open(FakeTripServer(demoDay()));
    expect(p.location.sharing, isFalse);
    await p.trips.start(p.day, TripType.afternoon);
    expect(p.location.sharing, isTrue);
    p.location.move(0.5, 35.3, p.now);
    await p.sync();
    expect(p.server.points, hasLength(1));
    await p.trips.saved;
    await p.restart();
    expect(p.location.sharing, isTrue); // carries on after a restart
    expect(p.trips.end(p.trip, walkedThrough: false), isFalse); // afternoon trips need the walk too
    expect(p.location.sharing, isTrue);
    p.trips.end(p.trip, walkedThrough: true);
    expect(p.location.sharing, isFalse);
  });

  test('sharing carries on by itself after GPS drops out', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.morning);
    p.location.loseSignal();
    expect((p.state.locationProblem, p.location.sharing), (LocationProblem.off, true));
    p.wait(const Duration(seconds: 30));
    p.location.move(0.5, 35.3, p.now);
    expect(p.state.locationProblem, isNull);
    expect(p.state.fix!.at, p.now);
  });

  test('without location permission the trip still runs and says so', () async {
    final p = await open(FakeTripServer(demoDay()));
    p.location.problem = LocationProblem.denied;
    await p.trips.start(p.day, TripType.morning);
    expect(p.state.locationProblem, LocationProblem.denied);
    expect(p.trips.tap(p.trip, p.day, p.child(1)).event, isNotNull);
    p.location.problem = null;
    await p.trips.shareLocation();
    expect((p.state.locationProblem, p.location.sharing), (null, true));
  });

  test('an emergency is kept until it is sent, and sent once', () async {
    final p = await open(FakeTripServer(demoDay())..online = false);
    await p.trips.start(p.day, TripType.morning);
    p.trips.raiseEmergency(p.trip);
    await p.trips.saved;
    await p.restart();
    expect(p.trip.emergencies.single.sent, isFalse);
    p.server.online = true;
    await p.sync();
    await p.sync();
    expect(p.server.emergencies, hasLength(1));
    expect(p.trip.emergencies.single.sent, isTrue);
  });

  test('signing out never loses unsent taps, and nobody else sees them', () async {
    final p = await open(FakeTripServer(demoDay())..online = false);
    await p.trips.start(p.day, TripType.morning);
    p.trips.tap(p.trip, p.day, p.child(1));
    await p.trips.saved;
    await p.auth.signOut();
    await pumpEventQueue();
    expect(p.state.records, isEmpty);
    expect(await p.files.read('trips.uid-$who'), allOf(contains('child-1'), isNot(contains('Amani')))); // ids only, no names
    await p.restart();
    p.server.online = true;
    await p.sync();
    expect(p.server.events, hasLength(1));
  });

  test('a refused trip is kept and tried again later', () async {
    final p = await open(FakeTripServer(demoDay())..refuse = true);
    await p.trips.start(p.day, TripType.morning);
    await p.sync();
    expect((p.state.refused, p.state.waiting), (true, 1));
    p.server.refuse = false;
    await p.sync();
    expect((p.state.refused, p.state.waiting), (false, 0));
  });

  test('a full phone warns, and saves again once there is space', () async {
    final p = await open(FakeTripServer(demoDay()));
    await p.trips.start(p.day, TripType.morning);
    p.files.full = true;
    p.trips.tap(p.trip, p.day, p.child(1));
    await p.trips.saved;
    expect(p.state.storageProblem, isTrue);
    p.files.full = false;
    p.trips.tap(p.trip, p.day, p.child(2));
    await p.trips.saved;
    expect(p.state.storageProblem, isFalse);
  });

  group('two crew members', () {
    Json running({List<Json>? events}) => {'status': 'active', 'startedAt': '2026-12-15T03:20:00Z', 'events': ?events};
    test('joining a trip the driver started brings its events and does not share location twice', () async {
      final boarded = {'id': 'x', 'studentId': 'child-1', 'type': 'boarded', 'method': 'photoTap', 'deviceTime': '2026-12-15T03:25:00Z', 'seq': 1, 'undoes': null};
      final p = await open(FakeTripServer(demoDay(morning: running(events: [boarded]))));
      await p.trips.join(p.day, p.day.trips.first);
      expect(p.statuses['child-1'], ChildStatus.onBoard);
      expect((p.location.sharing, p.state.waiting, p.trip.placeIndex), (false, 0, 0));
      p.trips.tap(p.trip, p.day, p.child(2));
      expect(p.trip.events.last.seq, 2);
    });
    test('a trip ended on the other phone closes here, unless a child here is still on board', () async {
      final p = await open(FakeTripServer(demoDay(morning: running(events: []))));
      await p.trips.join(p.day, p.day.trips.first);
      p.trips.tap(p.trip, p.day, p.child(1));
      p.server.endedAt = '2026-12-15T04:00:00Z';
      await p.sync();
      expect(p.trip.active, isTrue);
      p.trips.tap(p.trip, p.day, p.child(1), confirmed: true, method: EventMethod.manual);
      await p.sync();
      expect(p.trip.active, isFalse);
    });
    test('a driver cannot end a trip while the server still counts a child on board', () async {
      final p = await open(FakeTripServer(demoDay(role: 'driver'))..onBoardForDriver = 2, role: 'driver');
      await p.trips.start(p.day, TripType.morning);
      await p.sync();
      expect(p.trips.end(p.trip, walkedThrough: true), isFalse);
      p.server.onBoardForDriver = 0;
      p.location.move(0.5, 35.3, p.now);
      await p.sync();
      expect(p.trips.end(p.trip, walkedThrough: true), isTrue);
    });
  });
}
