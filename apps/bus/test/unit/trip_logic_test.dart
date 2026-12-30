import 'package:flutter_test/flutter_test.dart';
import 'package:shuleride/trip/logic.dart';
import 'package:shuleride/trip/models.dart';

import '../support/trip_fakes.dart';

final day = CrewDay.fromJson(demoDay());
final children = day.students!;
final morning = placesFor(day, TripType.morning);
final afternoon = placesFor(day, TripType.afternoon);
final t0 = DateTime.utc(2026, 12, 15, 3, 30);
int _id = 0;

TripEvent ev(String child, EventType type, int seq, {String? undoes, DateTime? at}) =>
    TripEvent(id: 'e${_id++}', studentId: child, type: type, method: EventMethod.photoTap, at: at ?? t0, seq: seq, undoes: undoes);
TripRecord trip({List<TripEvent> events = const [], Set<String> absent = const {}, DateTime? endedAt, int sentRevision = 0}) => TripRecord(
      busId: 'bus-1',
      type: TripType.morning,
      date: '2026-12-15',
      startedAt: t0,
      sharing: true,
      rosterIds: [for (final c in children) c.id],
      reportedAbsent: absent,
      events: events,
      endedAt: endedAt,
      emptyBusCheckAt: endedAt,
      sentRevision: sentRevision,
    );
Fix fix(GeoPoint p, {double accuracy = 10, double speed = 8, DateTime? at}) => Fix(point: p, at: at ?? t0, accuracy: accuracy, speed: speed);

void main() {
  test('morning ends at school; afternoon starts there and follows the afternoon times', () {
    expect([for (final p in morning) p.name], ['Kapsoya stage', 'Munyaka shops', 'Hill School gate', 'Mwanga Academy']);
    expect([for (final p in afternoon) p.name], ['Mwanga Academy', 'Hill School gate', 'Munyaka shops', 'Kapsoya stage']);
    expect([for (final p in morning) isBoardingPlace(TripType.morning, p)], [true, true, true, false]);
    expect([for (final p in afternoon) isBoardingPlace(TripType.afternoon, p)], [true, false, false, false]);
  });

  group('a child\'s status comes from the events', () {
    ChildStatus of(List<TripEvent> e, {Set<String> absent = const {}}) => childStatuses(trip(events: e, absent: absent))['child-1']!;
    test('expected, on board, off', () {
      final on = ev('child-1', EventType.boarded, 1), off = ev('child-1', EventType.alighted, 2);
      expect(of([]), ChildStatus.expected);
      expect(of([on]), ChildStatus.onBoard);
      expect(of([on, off]), ChildStatus.dropped);
    });
    test('an undo goes back one step', () {
      final on = ev('child-1', EventType.boarded, 1), off = ev('child-1', EventType.alighted, 2);
      final undoOff = ev('child-1', EventType.undo, 3, undoes: off.id);
      expect(of([on, off, undoOff]), ChildStatus.onBoard);
      expect(of([on, off, undoOff, ev('child-1', EventType.undo, 4, undoes: on.id)]), ChildStatus.expected);
    });
    test('reported absent, but turned up', () {
      expect(of([], absent: {'child-1'}), ChildStatus.absent);
      expect(of([ev('child-1', EventType.boarded, 1)], absent: {'child-1'}), ChildStatus.onBoard);
    });
    test('the order is right even if the phone clock jumps back', () {
      expect(of([ev('child-1', EventType.boarded, 1, at: t0.add(const Duration(hours: 1))), ev('child-1', EventType.alighted, 2)]), ChildStatus.dropped);
    });
    test('a child recorded on the bus but no longer on the list still counts', () {
      expect(childStatuses(trip(events: [ev('moved', EventType.boarded, 1)]))['moved'], ChildStatus.onBoard);
    });
  });

  group('tapping a photo', () {
    final on = ev('child-1', EventType.boarded, 1);
    test('boards, then a minute later marks off; nothing after that', () {
      expect(tapResult(ChildStatus.expected, null, t0), TapResult.board);
      expect(tapResult(ChildStatus.onBoard, on, t0.add(const Duration(seconds: 59))), TapResult.tooSoon);
      expect(tapResult(ChildStatus.onBoard, on, t0.add(const Duration(seconds: 60))), TapResult.alight);
      expect(tapResult(ChildStatus.dropped, on, t0.add(const Duration(hours: 1))), TapResult.alreadyOff);
    });
    test('an absent child who turns up can board', () => expect(tapResult(ChildStatus.absent, null, t0), TapResult.board));
  });

  group('getting off in the wrong place', () {
    bool far(TripType type, GeoPoint? at, {int place = 0, double accuracy = 10, Duration age = Duration.zero, Student? student}) => isFarDropoff(
          type: type,
          places: placesFor(day, type),
          placeIndex: place,
          student: student ?? children[0],
          fix: at == null ? null : fix(at, accuracy: accuracy, at: t0.subtract(age)),
          now: t0,
        );
    test('morning: anywhere but school', () {
      expect(far(TripType.morning, school), isFalse);
      expect(far(TripType.morning, stopB), isTrue);
    });
    test('afternoon: more than 300 m from the child\'s own stop', () {
      expect(far(TripType.afternoon, stopA), isFalse);
      expect(far(TripType.afternoon, const GeoPoint(0.5, 35.2725)), isFalse); // ~280 m
      expect(far(TripType.afternoon, const GeoPoint(0.5, 35.2730)), isTrue); // ~330 m
    });
    test('without a good, recent location it goes by the stop on screen', () {
      expect(far(TripType.afternoon, null, place: 3), isFalse);
      expect(far(TripType.afternoon, null, place: 2), isTrue);
      expect(far(TripType.afternoon, stopB, accuracy: 900, place: 3), isFalse);
      expect(far(TripType.afternoon, stopB, age: const Duration(minutes: 10), place: 3), isFalse);
      expect(far(TripType.morning, null, place: 1), isTrue);
    });
    test('a child with no stop cannot be checked', () {
      expect(far(TripType.afternoon, stopB, student: const Student(id: 'x', name: 'X')), isFalse);
    });
  });

  group('who is shown, and who is unaccounted for', () {
    const lost = Student(id: 'lost', name: 'No Stop');
    List<String> ids(List<Student> s) => [for (final c in s) c.id];
    test('each stop shows its own children, and anyone without a stop', () {
      expect(ids(studentsAt(TripType.morning, morning, 0, [...children, lost], const {})), ['child-1', 'child-2', 'lost']);
      expect(ids(studentsAt(TripType.afternoon, afternoon, 1, [...children, lost], const {})), ['child-5', 'child-6', 'lost']);
    });
    test('school shows everyone in the afternoon, and everyone who rode in the morning', () {
      expect(studentsAt(TripType.afternoon, afternoon, 0, children, const {}), hasLength(6));
      const status = {'child-1': ChildStatus.onBoard, 'child-2': ChildStatus.dropped, 'child-3': ChildStatus.absent};
      expect(ids(studentsAt(TripType.morning, morning, 3, children, status)), ['child-1', 'child-2']);
    });
    test('leaving a pick-up stop asks about children who are neither on board nor absent', () {
      final status = {...childStatuses(trip()), 'child-1': ChildStatus.onBoard};
      expect(ids(unaccountedAt(TripType.morning, morning, 0, children, status)), ['child-2']);
      expect(unaccountedAt(TripType.morning, morning, 0, children, {...status, 'child-2': ChildStatus.absent}), isEmpty);
    });
    test('leaving a drop-off stop asks about children who should have got off', () {
      final status = {for (final c in children) c.id: ChildStatus.onBoard};
      expect(ids(unaccountedAt(TripType.afternoon, afternoon, 3, children, status)), ['child-1', 'child-2']);
    });
  });

  group('moving along the route by location', () {
    test('arrives within the stop\'s radius and moves on when the bus leaves', () {
      var p = advance(morning, 0, false, fix(const GeoPoint(0.5, 35.265)));
      expect((p.placeIndex, p.arrived, p.left), (0, false, null));
      p = advance(morning, 0, false, fix(stopA));
      expect((p.placeIndex, p.arrived, p.left), (0, true, null));
      p = advance(morning, 0, true, fix(const GeoPoint(0.5, 35.2717))); // ~190 m: still at the edge
      expect((p.placeIndex, p.arrived), (0, true));
      p = advance(morning, 0, true, fix(const GeoPoint(0.5, 35.273)));
      expect((p.placeIndex, p.arrived, p.left), (1, false, 0));
    });
    test('reaching the next stop without ever being seen at this one still checks this one', () {
      final p = advance(morning, 0, false, fix(stopB));
      expect((p.placeIndex, p.arrived, p.left), (1, true, 0));
    });
    test('passing a later stop early, or a vague reading, changes nothing', () {
      expect(advance(morning, 0, false, fix(school)).placeIndex, 0);
      expect(advance(morning, 0, true, fix(stopB, accuracy: 800)).placeIndex, 0);
    });
    test('stays at the last place', () => expect(advance(morning, 3, true, fix(stopA)).placeIndex, 3));
  });

  test('time to the next stop uses the recent speed, and is empty without a recent location', () {
    expect(etaMinutes(morning[1], [fix(stopA, speed: 6), fix(stopA, speed: 10)], t0), 2); // 1.1 km at 8 m/s
    expect(etaMinutes(morning[1], [fix(stopA, at: t0.subtract(const Duration(minutes: 5)))], t0), isNull);
    expect(etaMinutes(morning[1], const [], t0), isNull);
  });

  test('keeps a point every 10 s while moving and every 60 s when stopped', () {
    Fix at(int s, {double speed = 8}) => fix(stopA, speed: speed, at: t0.add(Duration(seconds: s)));
    expect(shouldKeepFix(null, at(0)), isTrue);
    expect(shouldKeepFix(at(0), at(5)), isFalse);
    expect(shouldKeepFix(at(0), at(10)), isTrue);
    expect(shouldKeepFix(at(0), at(30, speed: 0)), isFalse);
    expect(shouldKeepFix(at(0), at(60, speed: 0)), isTrue);
  });

  test('the headcount must agree before everyone is marked', () {
    expect(checkHeadcount(typed: 30, onBoard: 4, notMarked: 26), HeadcountResult.boardEveryone);
    expect(checkHeadcount(typed: 28, onBoard: 4, notMarked: 26), HeadcountResult.differs);
    expect(checkHeadcount(typed: 28, onBoard: 28, notMarked: 2), HeadcountResult.agrees);
  });

  test('a trip cannot end with a child on board, or without the walk-through', () {
    expect(canEndTrip(onBoard: 1, walkedThrough: true), isFalse);
    expect(canEndTrip(onBoard: 0, walkedThrough: false), isFalse);
    expect(canEndTrip(onBoard: 0, walkedThrough: true), isTrue);
  });

  group('what is sent', () {
    test('an event waits out its undo window, unless the trip is over', () {
      final e = ev('child-1', EventType.boarded, 1);
      expect(nextBatch(trip(events: [e], sentRevision: 1), const [], t0.add(const Duration(seconds: 4))), isNull);
      expect(nextBatch(trip(events: [e], sentRevision: 1), const [], t0.add(const Duration(seconds: 5)))!.events, {e.id});
      expect(nextBatch(trip(events: [e], endedAt: t0), const [], t0)!.events, {e.id});
    });
    test('the end of a long trip goes only with its last events, so no false alarm is raised', () {
      final events = [for (var i = 0; i < 250; i++) ev('child-1', EventType.boarded, i)];
      final r = trip(events: events, endedAt: t0);
      final first = nextBatch(r, const [], t0)!;
      expect((first.events.length, first.payload['endedAt'], first.revision), (200, null, null));
      final rest = r.copyWith(events: [for (final e in events) first.events.contains(e.id) ? e.markSent() : e]);
      final second = nextBatch(rest, const [], t0)!;
      expect((second.events.length, second.payload['endedAt'] != null, second.revision), (50, true, 1));
    });
    test('nothing to send means no call', () => expect(nextBatch(trip(sentRevision: 1), const [], t0), isNull));
  });

  group('places the school has not put on the map', () {
    final json = demoDay();
    json['school'] = {'name': 'Mwanga Academy', 'phone': null, 'latitude': null, 'longitude': null, 'morningStart': null, 'afternoonStart': null};
    for (final s in (json['route'] as Map)['stops'] as List) {
      if ((s as Map)['id'] == 'stop-b') continue; // only this one is known
      s['latitude'] = s['longitude'] = s['morning'] = s['afternoon'] = null;
    }
    final day = CrewDay.fromJson(json);
    final out = placesFor(day, TripType.morning);
    final back = placesFor(day, TripType.afternoon);
    Fix at(GeoPoint p) => Fix(point: p, at: t0, accuracy: 10);

    test('the day still opens, and the way home is the way out turned round', () {
      expect([for (final p in back) p.stopId], [null, 'stop-c', 'stop-b', 'stop-a']);
      expect(day.schoolPhone, '');
    });
    test('the location moves the trip only at stops that are known', () {
      expect(advance(out, 0, false, at(stopA)).placeIndex, 0);
      expect(advance(out, 0, true, at(school)).placeIndex, 0); // the crew say that they go on
      expect(advance(out, 0, true, at(stopB)).placeIndex, 1);
      expect(advance(out, 1, true, at(stopC)).placeIndex, 2);
    });
    test('getting off goes by the stop on the screen', () {
      final child = day.students!.first; // stop A
      bool far(int index) => isFarDropoff(type: TripType.afternoon, places: back, placeIndex: index, student: child, fix: at(stopC), now: t0);
      expect(far(3), isFalse);
      expect(far(1), isTrue);
    });
    test('no guess at the minutes', () => expect(etaMinutes(out.last, [at(stopA)], t0), isNull));
  });

  test('a trip is the same after being saved and read back', () {
    final r = trip(events: [ev('child-1', EventType.boarded, 1).markSent(), ev('child-2', EventType.markedAbsent, 2)], absent: {'child-3'})
        .copyWith(emergencies: [Emergency(id: 'm', at: t0, point: stopA)], askAbout: () => 2, headcount: 5);
    expect(TripRecord.fromJson(r.toJson()).toJson(), r.toJson());
  });
}
