import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/session.dart';
import '../data/file_store.dart';
import '../data/local_cache.dart';
import '../util/time.dart';
import '../util/uuid.dart';
import 'backend.dart';
import 'location.dart';
import 'logic.dart';
import 'models.dart';

final clockProvider = Provider<DateTime Function()>((ref) => () => DateTime.now().toUtc());

/// Text of the Android notification shown while location is shared; set by the app from its strings.
typedef SharingNotice = ({String title, String text});

class TripsState {
  const TripsState({this.loaded = false, this.records = const [], this.fix, this.recentFixes = const [], this.locationProblem, this.online = true, this.storageProblem = false});
  final bool loaded;
  final List<TripRecord> records;

  /// The latest reading, and the last few minutes of them for the average speed.
  final Fix? fix;
  final List<Fix> recentFixes;
  final LocationProblem? locationProblem;

  /// Whether the last attempt to reach the server worked.
  final bool online;

  /// The phone could not save (storage full). Nothing is lost while the app stays open.
  final bool storageProblem;

  TripRecord? get active {
    for (final r in records) {
      if (r.active) return r;
    }
    return null;
  }

  int get waiting => records.fold(0, (n, r) => n + r.waiting);
  bool get refused => records.any((r) => r.refused && r.waiting > 0);
  TripRecord? record(String? busId, TripType type, String date) {
    for (final r in records) {
      if (r.busId == busId && r.type == type && r.date == date) return r;
    }
    return null;
  }

  TripsState copyWith({bool? loaded, List<TripRecord>? records, Fix? fix, List<Fix>? recentFixes, LocationProblem? Function()? locationProblem, bool? online, bool? storageProblem}) => TripsState(
        loaded: loaded ?? this.loaded,
        records: records ?? this.records,
        fix: fix ?? this.fix,
        recentFixes: recentFixes ?? this.recentFixes,
        locationProblem: locationProblem == null ? this.locationProblem : locationProblem(),
        online: online ?? this.online,
        storageProblem: storageProblem ?? this.storageProblem,
      );
}

/// What happened when the crew tapped a child.
class TapOutcome {
  const TapOutcome(this.result, {this.event, this.needsConfirm = false});
  final TapResult result;

  /// The event that was recorded, if any.
  final TripEvent? event;

  /// Getting off somewhere unexpected: ask, then tap again with `confirmed: true`.
  final bool needsConfirm;
}

/// Runs the trips on this phone. Everything is saved here first and sent when there is signal, so
/// a trip works the same with none at all.
class TripController extends Notifier<TripsState> {
  String? _uid;
  SharingNotice _notice = (title: 'ShuleRide', text: '');
  final _points = <String, List<Fix>>{};
  final _plans = <String, CrewDay>{};
  StreamSubscription<Fix>? _location;
  Timer? _timer;
  Timer? _sendTimer;
  Fix? _lastKept;
  bool _syncing = false;
  bool _disposed = false;
  int _failures = 0;
  DateTime? _retryAt;
  Future<void> _saving = Future.value();

  DateTime get _now => ref.read(clockProvider)();
  FileStore get _files => ref.read(fileStoreProvider);
  LocalCache get _cache => ref.read(localCacheProvider);

  @override
  TripsState build() {
    ref.onDispose(() {
      _disposed = true;
      _timer?.cancel();
      _sendTimer?.cancel();
      _location?.cancel();
    });
    final uid = ref.watch(sessionProvider.select((s) => s.user?.uid));
    _disposed = false;
    _timer?.cancel();
    _sendTimer?.cancel();
    _lastKept = null;
    _stopSharing();
    _points.clear();
    _plans.clear();
    _uid = uid;
    _failures = 0;
    _retryAt = null;
    if (uid != null) unawaited(_load(uid));
    return const TripsState();
  }

  /// Completes when everything recorded so far is safely on the phone's storage.
  @visibleForTesting
  Future<void> get saved => _saving;

  // ---------- storage ----------

  Future<Object?> _read(String name) async {
    final text = await _files.read(name);
    if (text == null) return null;
    try {
      return jsonDecode(text);
    } on FormatException {
      await _files.write('$name.bad', text); // keep it for support rather than lose it
      return null;
    }
  }

  Future<void> _load(String uid) async {
    final records = [for (final j in (await _read('trips.$uid') as List?) ?? const []) TripRecord.fromJson(Json.from(j as Map))];
    final points = Map<String, dynamic>.from((await _read('points.$uid') as Map?) ?? const {});
    if (_disposed || _uid != uid) return;
    for (final e in points.entries) {
      _points[e.key] = [for (final p in e.value as List) Fix.fromJson(Json.from(p as Map))];
    }
    for (final r in records) {
      final plan = _cache.read('plan.${r.key}');
      if (plan != null) _plans[r.key] = CrewDay.fromJson(plan);
    }
    // Finished and fully sent trips are kept for the rest of the day, then forgotten.
    final today = nairobiDate(_now);
    final keep = [for (final r in records) if (r.active || r.waiting > 0 || (_points[r.key]?.isNotEmpty ?? false) || r.date == today) r];
    state = state.copyWith(loaded: true, records: keep);
    if (keep.length != records.length) _save();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) => unawaited(_tick()));
    if (state.active?.sharing ?? false) unawaited(shareLocation());
    unawaited(syncNow());
  }

  /// Writes follow one another, and each writes the newest state, so the file never goes backwards.
  void _save({bool pointsOnly = false}) {
    final uid = _uid;
    if (uid == null) return;
    _saving = _saving.then((_) async {
      if (_disposed || _uid != uid) return;
      try {
        if (!pointsOnly) await _files.write('trips.$uid', jsonEncode([for (final r in state.records) r.toJson()]));
        await _files.write('points.$uid', jsonEncode({for (final e in _points.entries) e.key: [for (final f in e.value) f.toJson()]}));
        if (!_disposed && state.storageProblem) state = state.copyWith(storageProblem: false);
      } catch (_) {
        if (!_disposed) state = state.copyWith(storageProblem: true);
      }
    });
  }

  void _put(TripRecord r) {
    final i = state.records.indexWhere((x) => x.key == r.key);
    state = state.copyWith(records: i < 0 ? [...state.records, r] : ([...state.records]..[i] = r));
    _save();
  }

  TripRecord _header(TripRecord r) => r.copyWith(revision: r.revision + 1);

  // ---------- the plan: who and where, as it was when the trip started ----------

  /// The children, stops and phone numbers for a trip on this phone. [today] is used when the saved
  /// copy is gone (after a sign-out).
  CrewDay? planFor(TripRecord r, [CrewDay? today]) => _plans[r.key] ?? (today?.busId == r.busId ? today : null);

  void _keepPlan(TripRecord r, CrewDay day) {
    _plans[r.key] = day;
    unawaited(_cache.write('plan.${r.key}', day.raw));
  }

  // ---------- starting ----------

  void setNotice(SharingNotice notice) => _notice = notice;

  Future<void> start(CrewDay day, TripType type) async {
    if (state.active != null || day.busId == null) return;
    final now = _now;
    final date = nairobiDate(now);
    if (state.record(day.busId, type, date) != null) return;
    final known = day.trip(type, date);
    final r = TripRecord(
      busId: day.busId!,
      type: type,
      date: date,
      startedAt: now,
      sharing: true,
      rosterIds: known?.studentIds ?? [for (final s in day.students ?? const <Student>[]) s.id],
      reportedAbsent: known?.reportedAbsent ?? const {},
      arrived: type == TripType.afternoon, // it starts at school
    );
    _lastKept = null;
    _keepPlan(r, day);
    _put(r);
    unawaited(syncNow());
    await shareLocation();
  }

  /// Continues a trip the server already has: started by the other crew member, or by this person
  /// before the app was reinstalled.
  Future<void> join(CrewDay day, ServerTrip t) async {
    if (state.active != null || day.busId == null || t.startedAt == null || t.endedAt != null) return;
    final places = placesFor(day, t.type);
    var r = TripRecord(
      busId: day.busId!,
      type: t.type,
      date: t.date,
      startedAt: t.startedAt!,
      sharing: t.startedByMe,
      rosterIds: t.studentIds ?? const [],
      reportedAbsent: t.reportedAbsent,
      events: t.events,
      headcount: t.headcount,
      emptyBusCheckAt: t.emptyBusCheckAt,
      onBoardOnServer: t.onBoard,
      sentRevision: 1,
      arrived: t.type == TripType.afternoon,
    );
    // Pick up at the first stop that still has children to deal with.
    final status = childStatuses(r);
    var i = 0;
    while (i < places.length - 1 && t.events.isNotEmpty && unaccountedAt(t.type, places, i, day.students ?? const [], status).isEmpty) {
      i++;
    }
    r = r.copyWith(placeIndex: i, arrived: i == 0 && r.arrived);
    _keepPlan(r, day);
    _put(r);
    if (r.sharing) await shareLocation();
  }

  // ---------- children ----------

  int _nextSeq(TripRecord r) => r.events.fold(0, (m, e) => e.seq > m ? e.seq : m) + 1;

  TripEvent _event(TripRecord r, String studentId, EventType type, EventMethod method, {String? undoes}) {
    final now = _now;
    final fix = state.fix;
    final fresh = fix != null && now.difference(fix.at).abs() <= TripRules.freshFix;
    final plan = planFor(r);
    final places = plan == null ? const <Place>[] : placesFor(plan, r.type);
    return TripEvent(
      id: newUuid(),
      studentId: studentId,
      type: type,
      method: method,
      at: now,
      seq: _nextSeq(r),
      point: fresh ? fix.point : null,
      stopId: r.placeIndex < places.length ? places[r.placeIndex].stopId : null,
      undoes: undoes,
    );
  }

  void _add(TripRecord r, List<TripEvent> events) {
    _put(r.copyWith(events: [...r.events, ...events]));
    // Send as soon as these can no longer be undone with one tap.
    _sendTimer?.cancel();
    _sendTimer = Timer(TripRules.undoWindow + const Duration(milliseconds: 100), () => unawaited(syncNow()));
  }

  /// A tap on a child's photo.
  TapOutcome tap(TripRecord trip, CrewDay plan, Student student, {bool confirmed = false, EventMethod method = EventMethod.photoTap}) {
    final r = _current(trip);
    final status = childStatuses(r)[student.id] ?? ChildStatus.expected;
    // Marking a child off by hand (method manual) answers a question, so it is never a double tap.
    var result = tapResult(status, latestEvents(r.events)[student.id], _now);
    if (result == TapResult.tooSoon && method == EventMethod.manual) result = TapResult.alight;
    if (!r.active || result == TapResult.tooSoon || result == TapResult.alreadyOff) return TapOutcome(result);
    if (result == TapResult.alight && !confirmed) {
      final far = isFarDropoff(type: r.type, places: placesFor(plan, r.type), placeIndex: r.placeIndex, student: student, fix: state.fix, now: _now);
      if (far) return TapOutcome(result, needsConfirm: true);
    }
    final event = _event(r, student.id, result == TapResult.board ? EventType.boarded : EventType.alighted, method);
    _add(r, [event]);
    return TapOutcome(result, event: event);
  }

  TripEvent? markAbsent(TripRecord trip, Student student) {
    final r = _current(trip);
    final status = childStatuses(r)[student.id];
    if (!r.active || status == ChildStatus.onBoard || status == ChildStatus.absent) return null;
    final event = _event(r, student.id, EventType.markedAbsent, EventMethod.manual);
    _add(r, [event]);
    return event;
  }

  /// Within a few seconds the event simply disappears. Later, or once it may have reached the
  /// server, an undo is recorded instead, so the history stays complete.
  void undo(TripRecord trip, String eventId) {
    final r = _current(trip);
    final i = r.events.indexWhere((e) => e.id == eventId);
    if (i < 0 || !r.active || r.events[i].type == EventType.undo || r.events.any((e) => e.undoes == eventId)) return;
    final e = r.events[i];
    if (!readyToSend(e, r, _now) && !e.sent) {
      _put(r.copyWith(events: [...r.events]..removeAt(i)));
    } else {
      _add(r, [_event(r, e.studentId, EventType.undo, EventMethod.manual, undoes: eventId)]);
    }
  }

  /// "Mark all boarded": allowed only when the typed headcount says everyone is there.
  HeadcountResult confirmHeadcount(TripRecord trip, List<Student> students, int typed) {
    final r = _current(trip);
    final status = childStatuses(r);
    final waiting = [for (final s in students) if (status[s.id] == ChildStatus.expected) s];
    final onBoard = status.values.where((s) => s == ChildStatus.onBoard).length;
    final result = checkHeadcount(typed: typed, onBoard: onBoard, notMarked: waiting.length);
    if (result == HeadcountResult.differs) return result;
    var seq = _nextSeq(r);
    final events = [
      if (result == HeadcountResult.boardEveryone)
        for (final s in waiting)
          () {
            final e = _event(r, s.id, EventType.boarded, EventMethod.bulk);
            return TripEvent(id: e.id, studentId: e.studentId, type: e.type, method: e.method, at: e.at, seq: seq++, point: e.point, stopId: e.stopId);
          }(),
    ];
    _add(_header(r).copyWith(headcount: typed), events);
    return result;
  }

  // ---------- moving along the route ----------

  /// The crew say the bus is leaving this stop. Children unaccounted for must be answered first.
  void leaveStop(TripRecord trip, CrewDay plan) {
    final r = _current(trip);
    final places = placesFor(plan, r.type);
    if (r.placeIndex < places.length - 1) _moveTo(r, plan, r.placeIndex + 1, false, left: r.placeIndex);
  }

  void backToStop(TripRecord trip, int index) => _put(_current(trip).copyWith(placeIndex: index, arrived: false, arrivedAt: () => null, askAbout: () => null));
  void doneAsking(TripRecord trip) => _put(_current(trip).copyWith(askAbout: () => null));

  void _moveTo(TripRecord r, CrewDay plan, int index, bool arrived, {int? left}) {
    final ask = left != null && unaccountedAt(r.type, placesFor(plan, r.type), left, plan.students ?? const [], childStatuses(r)).isNotEmpty;
    // An unanswered question stays until it is answered.
    _put(r.copyWith(placeIndex: index, arrived: arrived, arrivedAt: () => arrived ? _now : null, askAbout: () => r.askAbout ?? (ask ? left : null)));
  }

  // ---------- location ----------

  /// [again] starts over even if it seems to be running: the crew pressed "Turn on".
  Future<void> shareLocation({bool again = false}) async {
    if (again) _stopSharing();
    if (_location != null) return;
    final source = ref.read(locationSourceProvider);
    LocationProblem? problem;
    try {
      problem = await source.prepare();
    } catch (_) {
      problem = LocationProblem.off;
    }
    if (_disposed || _location != null || !(state.active?.sharing ?? false)) return;
    state = state.copyWith(locationProblem: () => problem);
    if (problem != null) return; // the trip goes on; the crew see a banner
    void lost() {
      if (!_disposed) state = state.copyWith(locationProblem: () => LocationProblem.off);
    }

    // After an error (no GPS, location turned off) it keeps listening, and the next reading clears
    // the warning. Stopping would end Android's background service, which may not be started again
    // while the phone is locked.
    _location = source.watch(title: _notice.title, text: _notice.text).listen(_onFix, onError: (Object _) => lost(), onDone: () {
      _stopSharing();
      lost();
    });
  }

  /// Tries again by itself when sharing could not start. After a plain "no" to the permission it
  /// does not, because that would ask again every few seconds.
  void _resumeSharing() {
    final problem = state.locationProblem;
    if (_location == null && (state.active?.sharing ?? false) && (problem == LocationProblem.off || problem == LocationProblem.blocked)) {
      unawaited(shareLocation());
    }
  }

  void _stopSharing() {
    unawaited(_location?.cancel());
    _location = null;
  }

  void _onFix(Fix fix) {
    final r = state.active;
    if (r == null || !r.sharing) return _stopSharing();
    final since = fix.at.subtract(const Duration(minutes: 3));
    state = state.copyWith(fix: fix, recentFixes: [...state.recentFixes.where((f) => f.at.isAfter(since)), fix], locationProblem: () => null);
    final list = _points[r.key] ??= [];
    if (shouldKeepFix(_lastKept, fix)) {
      _lastKept = fix;
      list.add(fix);
      _save(pointsOnly: true);
      unawaited(syncNow());
    }
    final plan = planFor(r);
    if (plan == null) return;
    final p = advance(placesFor(plan, r.type), r.placeIndex, r.arrived, fix);
    if (p.placeIndex != r.placeIndex) {
      _moveTo(r, plan, p.placeIndex, p.arrived, left: p.left);
    } else if (p.arrived != r.arrived) {
      _put(r.copyWith(arrived: p.arrived, arrivedAt: () => p.arrived ? _now : null));
    }
  }

  // ---------- emergency, checks and end ----------

  void raiseEmergency(TripRecord trip) {
    final r = _current(trip);
    final fix = state.fix;
    final e = Emergency(id: newUuid(), at: _now, point: fix?.point);
    _put(r.copyWith(emergencies: [...r.emergencies, e]));
    _retryAt = null; // do not wait for the next retry
    unawaited(syncNow());
  }

  /// Returns false, and changes nothing, while anyone is still on board or a check is missing.
  bool end(TripRecord trip, {required bool walkedThrough}) {
    final r = _current(trip);
    final onBoard = planFor(r)?.recordsChildren == false ? r.onBoardOnServer : childStatuses(r).values.where((s) => s == ChildStatus.onBoard).length;
    if (!r.active || !canEndTrip(onBoard: onBoard, walkedThrough: walkedThrough)) return false;
    final now = _now;
    _put(_header(r).copyWith(endedAt: now, emptyBusCheckAt: now, askAbout: () => null));
    _stopSharing();
    _retryAt = null;
    unawaited(syncNow());
    return true;
  }

  /// The newest version of a trip a screen is holding.
  TripRecord _current(TripRecord r) => state.records.firstWhere((x) => x.key == r.key, orElse: () => r);

  // ---------- sending ----------

  Future<void> _tick() async {
    _resumeSharing();
    if (state.waiting > 0 || _points.values.any((p) => p.isNotEmpty)) await syncNow();
  }

  /// Sends whatever the server does not have yet. Safe to call at any time.
  Future<void> syncNow() async {
    final uid = _uid;
    final retryAt = _retryAt;
    if (uid == null || _syncing || _disposed || !state.loaded || (retryAt != null && _now.isBefore(retryAt))) return;
    _syncing = true;
    try {
      for (final key in [for (final r in state.records) r.key]) {
        if (!await _sendTrip(uid, key)) return;
      }
    } finally {
      _syncing = false;
    }
  }

  /// Returns false when there is no signal, so the other trips are not tried either.
  Future<bool> _sendTrip(String uid, String key) async {
    while (true) {
      final r = state.records.firstWhere((x) => x.key == key);
      final points = _points[key] ?? const <Fix>[];
      final plan = planFor(r);
      final places = plan == null ? const <Place>[] : placesFor(plan, r.type);
      final next = r.placeIndex < places.length ? places[r.placeIndex] : null;
      final batch = nextBatch(r, points, _now, nextStopId: next?.stopId, eta: next == null || r.arrived ? null : etaMinutes(next, state.recentFixes, _now));
      if (batch == null) return true;
      final Json reply;
      try {
        reply = await ref.read(tripBackendProvider).syncTrip(batch.payload).timeout(const Duration(seconds: 20));
      } on TripRefused {
        if (_gone(uid)) return false;
        _put(_current(r).copyWith(refused: true));
        _retryAt = _now.add(const Duration(minutes: 1));
        return true;
      } catch (_) {
        if (_gone(uid)) return false;
        _failures++;
        _retryAt = _now.add(Duration(seconds: _failures > 5 ? 30 : _failures * 5));
        if (state.online) state = state.copyWith(online: false);
        return false;
      }
      if (_gone(uid)) return false;
      _failures = 0;
      _retryAt = null;
      _points[key]?.removeRange(0, batch.points);
      final now = _current(r); // the crew may have tapped more children meanwhile
      state = state.copyWith(online: true);
      _put(now.copyWith(
        events: [for (final e in now.events) batch.events.contains(e.id) ? e.markSent() : e],
        emergencies: [for (final e in now.emergencies) batch.emergencies.contains(e.id) ? e.markSent() : e],
        sentRevision: batch.revision ?? now.sentRevision,
        onBoardOnServer: reply['onBoard'] as int?,
        refused: false,
      ));
      _closeIfEndedElsewhere(key, reply);
    }
  }

  /// News from the server about trips this phone has open: the count for drivers, and trips ended on
  /// the other phone.
  void observe(CrewDay day) {
    for (final r in [...state.records]) {
      final t = r.active && r.busId == day.busId ? day.trip(r.type, r.date) : null;
      if (t == null || t.startedAt == null) continue;
      if (t.onBoard != r.onBoardOnServer) _put(_current(r).copyWith(onBoardOnServer: t.onBoard));
      _closeIfEndedElsewhere(r.key, {'endedAt': t.endedAt?.toIso8601String()});
    }
  }

  /// The other crew member ended the trip. Close it here too, unless this phone knows of a child
  /// still on board: then it stays open until someone has answered for them.
  void _closeIfEndedElsewhere(String key, Json reply) {
    final r = state.records.firstWhere((x) => x.key == key);
    final endedAt = reply['endedAt'] as String?;
    if (!r.active || endedAt == null || childStatuses(r).containsValue(ChildStatus.onBoard)) return;
    _put(r.copyWith(endedAt: DateTime.parse(endedAt).toUtc(), askAbout: () => null));
    _stopSharing();
  }

  bool _gone(String uid) => _disposed || _uid != uid;
}

final tripsProvider = NotifierProvider<TripController, TripsState>(TripController.new);
