import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:shuleride/data/file_store.dart';
import 'package:shuleride/features/common/phone_services.dart';
import 'package:shuleride/trip/backend.dart';
import 'package:shuleride/trip/location.dart';
import 'package:shuleride/trip/models.dart';

/// Survives "restarting" the app, like the phone's storage.
class MemoryFiles implements FileStore {
  final files = <String, Uint8List>{};
  bool full = false;

  @override
  Future<Uint8List?> readBytes(String name) async => files[name];
  @override
  Future<void> writeBytes(String name, Uint8List bytes) async {
    if (full) throw StateError('no space left on device');
    files[name] = bytes;
  }

  @override
  Future<String?> read(String name) async => files[name] == null ? null : utf8.decode(files[name]!);
  @override
  Future<void> write(String name, String text) => writeBytes(name, utf8.encode(text));
  @override
  Future<void> deleteWhere(bool Function(String name) test) async => files.removeWhere((k, _) => test(k));
}

class FakeLocation implements LocationSource {
  LocationProblem? problem;
  final _fixes = StreamController<Fix>.broadcast(sync: true);
  bool get sharing => _fixes.hasListener;
  void move(double lat, double lng, DateTime at, {double speed = 8, double accuracy = 10}) =>
      _fixes.add(Fix(point: GeoPoint(lat, lng), at: at, speed: speed, accuracy: accuracy));

  void loseSignal() => _fixes.addError(Exception('no GPS'));

  @override
  Future<LocationProblem?> prepare() async => problem;
  @override
  Stream<Fix> watch({required String title, required String text}) => _fixes.stream;
  @override
  Future<void> openSettings(LocationProblem problem) async {}
}

class FakePhoneServices implements PhoneServices {
  final calls = <String>[];
  int ok = 0;
  int problems = 0;
  @override
  Future<void> okSound() async => ok++;
  @override
  Future<void> problemSound() async => problems++;
  @override
  Future<bool> call(String phone) async {
    calls.add(phone);
    return true;
  }

  final pages = <String>[];
  bool locked = true;
  int settingsOpened = 0;
  @override
  Future<bool> openPage(String url) async {
    pages.add(url);
    return true;
  }

  @override
  Future<bool> screenLockOn() async => locked;
  @override
  Future<void> openScreenLockSettings() async => settingsOpened++;
}

/// Behaves like sync_transport_trip: keeps each event and point once, however often it is sent.
class FakeTripServer implements TripBackend {
  FakeTripServer(this.day);
  Json day;
  bool online = true;

  /// The server saves the data but the answer never reaches the phone.
  bool loseReplies = false;
  bool refuse = false;
  bool refuseDay = false;

  /// What bookings() gives. Null: the server does not know them.
  List<Json>? booked = [];
  final events = <String, Json>{};
  final points = <String, Json>{};
  final emergencies = <String, Json>{};
  final calls = <Json>[];
  String? endedAt;
  int onBoardForDriver = 0;

  int get _onBoard {
    final undone = {for (final e in events.values) if (e['type'] == 'undo') e['undoes']};
    final latest = <String, Json>{};
    for (final e in events.values.where((e) => e['type'] != 'undo' && !undone.contains(e['id']))) {
      final k = latest[e['studentId']];
      if (k == null || (k['seq'] as int) < (e['seq'] as int)) latest[e['studentId'] as String] = e;
    }
    return latest.values.where((e) => e['type'] == 'boarded').length;
  }

  @override
  Future<Json> crewDay(String staffId) async {
    if (!online) throw TimeoutException('offline');
    if (refuseDay) throw const TripRefused('42501');
    return Json.from(jsonDecode(jsonEncode(day)) as Map);
  }

  @override
  Future<List<dynamic>> bookings(String staffId) async => jsonDecode(jsonEncode(booked ?? (throw Exception('no such function')))) as List;

  @override
  Future<Json> syncTrip(Json data) async {
    if (!online) throw TimeoutException('offline');
    if (refuse) throw const TripRefused('42501');
    final d = Json.from(jsonDecode(jsonEncode(data)) as Map);
    calls.add(d);
    for (final e in d['events'] as List) {
      events.putIfAbsent((e as Map)['id'] as String, () => Json.from(e));
    }
    for (final p in d['points'] as List) {
      points.putIfAbsent((p as Map)['at'] as String, () => Json.from(p));
    }
    for (final e in d['emergencies'] as List) {
      emergencies.putIfAbsent((e as Map)['id'] as String, () => Json.from(e));
    }
    endedAt ??= d['endedAt'] as String?;
    if (loseReplies) throw TimeoutException('no answer');
    return {'status': endedAt == null ? 'active' : 'completed', 'onBoard': _onBoard + onBoardForDriver, 'endedAt': endedAt, 'rejected': <String>[]};
  }
}

const school = GeoPoint(0.5, 35.30);
const stopA = GeoPoint(0.5, 35.27); // ~1.1 km apart
const stopB = GeoPoint(0.5, 35.28);
const stopC = GeoPoint(0.5, 35.29);

/// Bus 1 with three stops and [perStop] children at each, as get_transport_crew_day() returns it.
Json demoDay({
  int perStop = 2,
  String role = 'assistant',
  String date = '2026-12-15',
  Json morning = const {},
  Json afternoon = const {},
  List<String> absent = const [],
}) {
  const names = ['Amani', 'Brian', 'Cynthia', 'Dennis', 'Esther', 'Felix'];
  final assistant = role == 'assistant';
  final children = [
    for (var i = 0; i < perStop * 3; i++)
      {
        'id': 'child-${i + 1}',
        'name': '${names[i % names.length]} Kiptoo${i < names.length ? '' : ' ${i + 1}'}',
        'preferredName': null,
        'className': 'Grade 1',
        'stream': 'East',
        'photo': null,
        'pickupStopId': 'stop-${'abc'[i ~/ perStop]}',
        'dropoffStopId': 'stop-${'abc'[i ~/ perStop]}',
        'specialNeeds': i == 0 ? 'Asthma. Inhaler in the front pocket.' : null,
        'note': i == 0 ? 'Sits near the front' : null,
        'collectBy': i == 0 ? 'An older brother' : null,
        'collectPhone': i == 0 ? '0700 555 019' : null,
        'contacts': [
          {'name': 'Wanjiru Kiptoo', 'phone': '+254700100002', 'altPhone': null, 'relationship': 'Mother'},
        ],
      },
  ];
  Json trip(String type, Json more) {
    final away = type == 'morning' ? absent : const <String>[];
    return {
      'type': type,
      'date': date,
      'status': 'scheduled',
      'startedAt': null,
      'endedAt': null,
      'startedByMe': false,
      'headcount': null,
      'emptyBusCheckAt': null,
      'counts': {'expected': children.length - away.length, 'absent': away.length, 'onBoard': 0},
      'students': assistant ? [for (final c in children) {'id': c['id'], 'reportedAbsent': away.contains(c['id'])}] : null,
      'events': assistant ? <Json>[] : null,
      ...more,
    };
  }

  Json stop(String k, String name, GeoPoint p, String m, String a) =>
      {'id': 'stop-$k', 'name': name, 'latitude': p.latitude, 'longitude': p.longitude, 'order': 0, 'morning': m, 'afternoon': a, 'radius': 150};
  return {
    'date': date,
    'staff': {'name': assistant ? 'Mercy Chebet Langat' : 'John Kiprop', 'photo': null, 'role': role},
    'school': {
      'name': 'Mwanga Academy',
      'phone': '0700 555 000',
      'latitude': school.latitude,
      'longitude': school.longitude,
      'morningStart': '07:30',
      'afternoonStart': '16:15',
    },
    'bus': {'id': 'bus-1', 'nickname': 'Bus 1', 'plate': 'KDA 214T'},
    'route': {
      'name': 'Kapsoya line',
      'stops': [
        stop('a', 'Kapsoya stage', stopA, '06:35', '17:00'),
        stop('b', 'Munyaka shops', stopB, '06:45', '16:50'),
        stop('c', 'Hill School gate', stopC, '06:55', '16:40'),
      ],
    },
    'trips': [trip('morning', morning), trip('afternoon', afternoon)],
    'students': assistant ? children : null,
  };
}
