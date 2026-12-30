import 'dart:math' as math;

import 'models.dart';

/// Trip and safety rules. Pure functions, so every rule is unit-tested without a phone or a server.
/// The server has the same rules in supabase/migrations/20270113100000_transport_trips.sql.
abstract final class TripRules {
  static const doubleTap = Duration(seconds: 60);
  static const undoWindow = Duration(seconds: 5);
  static const farDropoffMeters = 300.0;
  static const movingInterval = Duration(seconds: 10);
  static const stoppedInterval = Duration(seconds: 60);

  /// A location older than this no longer says where a child got off.
  static const freshFix = Duration(minutes: 2);

  /// Readings vaguer than this do not move the trip along its stops.
  static const maxAccuracyMeters = 100.0;

  /// Time for everyone to get off at school before the crew are warned. The server tells the school
  /// after the same time.
  static const atSchoolGrace = Duration(minutes: 5);
}

double distanceMeters(GeoPoint a, GeoPoint b) {
  double rad(double d) => d * math.pi / 180;
  final h = math.pow(math.sin(rad(b.latitude - a.latitude) / 2), 2) +
      math.cos(rad(a.latitude)) * math.cos(rad(b.latitude)) * math.pow(math.sin(rad(b.longitude - a.longitude) / 2), 2);
  return 2 * 6371000 * math.asin(math.min(1, math.sqrt(h)));
}

/// Where the bus stops, in order. Morning: the stops, then school. Afternoon: school, then the stops.
List<Place> placesFor(CrewDay day, TripType type) {
  Place place(RouteStop s, String? time) => Place(stopId: s.id, name: s.name, point: s.point, radius: s.radius, time: time);
  if (type == TripType.morning) {
    return [
      for (final s in day.stops) place(s, s.morning),
      Place(name: day.schoolName, point: day.schoolPoint, time: day.morningStart),
    ];
  }
  // The morning order reversed, unless the planned times say otherwise. They decide only when every
  // stop has one.
  final timed = day.stops.every((s) => s.afternoon != null);
  final order = [for (var i = day.stops.length - 1; i >= 0; i--) (i, day.stops[i])]
    ..sort((a, b) {
      final byTime = timed ? a.$2.afternoon!.compareTo(b.$2.afternoon!) : 0;
      return byTime != 0 ? byTime : b.$1.compareTo(a.$1);
    });
  return [
    Place(name: day.schoolName, point: day.schoolPoint, time: day.afternoonStart),
    for (final (_, s) in order) place(s, s.afternoon),
  ];
}

// ---------- each child's status ----------

int _compareEvents(TripEvent a, TripEvent b) {
  final bySeq = a.seq.compareTo(b.seq);
  if (bySeq != 0) return bySeq;
  final byTime = a.at.compareTo(b.at);
  return byTime != 0 ? byTime : a.id.compareTo(b.id);
}

/// The latest event for each child that has not been undone. Same rule as `transport_work_out`
/// in the database, so phone and server always agree.
Map<String, TripEvent> latestEvents(Iterable<TripEvent> events) {
  final undone = {for (final e in events) if (e.type == EventType.undo) e.undoes};
  final latest = <String, TripEvent>{};
  for (final e in events) {
    if (e.type == EventType.undo || undone.contains(e.id)) continue;
    final known = latest[e.studentId];
    if (known == null || _compareEvents(known, e) < 0) latest[e.studentId] = e;
  }
  return latest;
}

Map<String, ChildStatus> childStatuses(TripRecord r) {
  final latest = latestEvents(r.events);
  return {
    for (final id in {...r.rosterIds, ...latest.keys})
      id: switch (latest[id]?.type) {
        EventType.boarded => ChildStatus.onBoard,
        EventType.alighted => ChildStatus.dropped,
        EventType.markedAbsent => ChildStatus.absent,
        _ => r.reportedAbsent.contains(id) ? ChildStatus.absent : ChildStatus.expected,
      },
  };
}

// ---------- tapping ----------

enum TapResult { board, alight, tooSoon, alreadyOff }

/// What a tap on a child's photo means: not on board → boarded → off. A second tap within a minute
/// is a double tap and does nothing.
TapResult tapResult(ChildStatus status, TripEvent? latest, DateTime now) {
  switch (status) {
    case ChildStatus.expected || ChildStatus.absent:
      return TapResult.board;
    case ChildStatus.dropped:
      return TapResult.alreadyOff;
    case ChildStatus.onBoard:
      final tooSoon = latest != null && now.difference(latest.at).abs() < TripRules.doubleTap;
      return tooSoon ? TapResult.tooSoon : TapResult.alight;
  }
}

/// The stop where this child gets on (morning) or off (afternoon), if it is on this route.
String? homeStopId(Student s, TripType type, List<Place> places) {
  final id = type == TripType.morning ? s.pickupStopId : s.dropoffStopId;
  return places.any((p) => p.stopId != null && p.stopId == id) ? id : null;
}

/// True when a child is getting off somewhere other than where they should, so the assistant must
/// confirm. Uses the phone's location, or the current stop when there is none.
bool isFarDropoff({
  required TripType type,
  required List<Place> places,
  required int placeIndex,
  required Student student,
  required Fix? fix,
  required DateTime now,
}) {
  final stopId = type == TripType.morning ? null : homeStopId(student, type, places);
  if (type == TripType.afternoon && stopId == null) return false; // no stop to compare with
  final should = places.firstWhere((p) => p.stopId == stopId);
  final there = should.point;
  if (there != null && fix != null && now.difference(fix.at).abs() <= TripRules.freshFix && fix.accuracy <= TripRules.maxAccuracyMeters) {
    return distanceMeters(fix.point, there) > TripRules.farDropoffMeters;
  }
  return places[placeIndex].stopId != stopId;
}

// ---------- which children to show, and who is unaccounted for ----------

/// Children get on here (otherwise they get off here).
bool isBoardingPlace(TripType type, Place p) => (type == TripType.morning) != p.isSchool;

/// The children to show at a stop. A child with no stop is shown at every stop, so none is missed.
List<Student> studentsAt(TripType type, List<Place> places, int index, List<Student> all, Map<String, ChildStatus> status) {
  final place = places[index];
  if (place.isSchool) {
    if (type == TripType.afternoon) return all;
    return [for (final s in all) if (status[s.id] == ChildStatus.onBoard || status[s.id] == ChildStatus.dropped) s];
  }
  return [
    for (final s in all)
      if (homeStopId(s, type, places) case final stop when stop == null || stop == place.stopId) s,
  ];
}

/// Children the crew must answer for when the bus leaves a place: not on the bus where they should
/// have boarded, or still on it where they should have got off.
List<Student> unaccountedAt(TripType type, List<Place> places, int index, List<Student> all, Map<String, ChildStatus> status) {
  final place = places[index];
  if (isBoardingPlace(type, place)) {
    return [
      for (final s in all)
        if (status[s.id] == ChildStatus.expected && (place.isSchool || homeStopId(s, type, places) == place.stopId)) s,
    ];
  }
  if (place.isSchool) return const []; // the end-of-trip check covers school arrival
  return [for (final s in all) if (status[s.id] == ChildStatus.onBoard && homeStopId(s, type, places) == place.stopId) s];
}

// ---------- moving along the route ----------

class Progress {
  const Progress(this.placeIndex, this.arrived, {this.left});
  final int placeIndex;
  final bool arrived;

  /// The place the bus has just left, if any.
  final int? left;
}

/// Moves the trip along by location. Only ever one stop at a time: routes double back, so being near
/// a later stop does not mean the ones before it are done.
Progress advance(List<Place> places, int index, bool arrived, Fix fix) {
  final same = Progress(index, arrived);
  if (fix.accuracy > TripRules.maxAccuracyMeters) return same;
  // Metres to a place, or null while nobody has said where it is.
  double? to(Place p) => p.point == null ? null : distanceMeters(fix.point, p.point!);
  final here = to(places[index]);
  if (here != null && here <= places[index].radius) return Progress(index, true);
  if (index == places.length - 1) return same;
  final next = places[index + 1];
  final ahead = to(next);
  if (ahead != null && ahead <= next.radius) return Progress(index + 1, true, left: index);
  if (arrived && here != null && here > places[index].radius * 1.5) return Progress(index + 1, false, left: index);
  return same;
}

/// In the morning: children are still marked on board well after the bus reached school.
bool leftAtSchool(TripRecord r, {required int places, required int onBoard, required DateTime now}) {
  final since = r.arrivedAt;
  return r.type == TripType.morning &&
      r.active &&
      r.arrived &&
      r.placeIndex == places - 1 &&
      onBoard > 0 &&
      since != null &&
      now.difference(since) >= TripRules.atSchoolGrace;
}

/// Minutes to the next stop from the recent average speed; null when there is nothing to go on.
int? etaMinutes(Place next, List<Fix> recent, DateTime now) {
  final there = next.point;
  if (there == null || recent.isEmpty || now.difference(recent.last.at).abs() > TripRules.freshFix) return null;
  final moving = [for (final f in recent) if (f.speed > 1) f.speed];
  final speed = moving.isEmpty ? 6.0 : math.max(3.0, moving.reduce((a, b) => a + b) / moving.length);
  return math.max(1, (distanceMeters(recent.last.point, there) / speed / 60).round());
}

/// Every 10 seconds while moving, every 60 when stopped.
bool shouldKeepFix(Fix? last, Fix fix) {
  if (last == null) return true;
  final gap = fix.at.difference(last.at);
  if (gap.isNegative || gap >= TripRules.stoppedInterval) return true;
  final moved = fix.speed > 1 || distanceMeters(last.point, fix.point) > 20;
  // Half a second of slack: phones report every "10 seconds" a little early.
  return moved && gap >= TripRules.movingInterval - const Duration(milliseconds: 500);
}

// ---------- headcount and end of trip ----------

enum HeadcountResult { boardEveryone, agrees, differs }

/// "Mark all boarded" needs a typed headcount. It may board everyone only if the count says everyone
/// is there; otherwise the children must be tapped one by one.
HeadcountResult checkHeadcount({required int typed, required int onBoard, required int notMarked}) {
  if (typed == onBoard + notMarked) return notMarked == 0 ? HeadcountResult.agrees : HeadcountResult.boardEveryone;
  return typed == onBoard ? HeadcountResult.agrees : HeadcountResult.differs;
}

/// Every trip ends with a walk to the back of the bus; the server refuses to end one without it.
bool canEndTrip({required int onBoard, required bool walkedThrough}) => onBoard == 0 && walkedThrough;

// ---------- sending ----------

/// Events leave the phone once they can no longer be undone with one tap, or the trip is over.
bool readyToSend(TripEvent e, TripRecord r, DateTime now) {
  if (e.sent) return false;
  final age = now.difference(e.at);
  return !r.active || age.isNegative || age >= TripRules.undoWindow;
}

const _maxEvents = 200;
const _maxPoints = 500;

class SyncBatch {
  const SyncBatch(this.payload, this.events, this.emergencies, this.points, this.revision);
  final Json payload;
  final Set<String> events;
  final Set<String> emergencies;
  final int points;

  /// The revision the server will have after this batch, or null if it was left out.
  final int? revision;
}

/// The next piece of a trip to send, or null when there is nothing.
SyncBatch? nextBatch(TripRecord r, List<Fix> points, DateTime now, {String? nextStopId, int? eta}) {
  final ready = [for (final e in r.events) if (readyToSend(e, r, now)) e]..sort(_compareEvents);
  final events = ready.take(_maxEvents).toList();
  final emergencies = [for (final e in r.emergencies) if (!e.sent) e];
  final fixes = points.take(_maxPoints).toList();
  if (events.isEmpty && emergencies.isEmpty && fixes.isEmpty && r.revision <= r.sentRevision) return null;
  // The end goes only with the last events and points. Sent earlier, the server would see a finished
  // trip with children still on board and raise a false alarm.
  final last = events.length == ready.length && fixes.length == points.length;
  final withEnd = r.endedAt == null || last;
  return SyncBatch(
    {
      'busId': r.busId,
      'type': r.type.name,
      'date': r.date,
      'startedAt': r.startedAt.toUtc().toIso8601String(),
      'events': [for (final e in events) e.toJson()],
      'emergencies': [for (final e in emergencies) e.toJson()],
      'points': [for (final f in fixes) f.toJson()],
      'headcount': r.headcount,
      'emptyBusCheckAt': withEnd ? r.emptyBusCheckAt?.toUtc().toIso8601String() : null,
      'endedAt': withEnd ? r.endedAt?.toUtc().toIso8601String() : null,
      'nextStopId': nextStopId,
      'etaMinutes': eta,
    },
    {for (final e in events) e.id},
    {for (final e in emergencies) e.id},
    fixes.length,
    withEnd ? r.revision : null,
  );
}
