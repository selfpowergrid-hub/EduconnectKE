import '../auth/claims.dart';

enum TripType { morning, afternoon }

enum TripStatus { scheduled, active, completed, alert }

enum ChildStatus { expected, onBoard, dropped, absent }

enum EventType { boarded, alighted, markedAbsent, undo }

enum EventMethod { photoTap, bulk, manual }

typedef Json = Map<String, dynamic>;

List<Json> _list(Object? v) => [for (final e in (v as List?) ?? const []) Json.from(e as Map)];
GeoPoint? _point(Json j) => j['latitude'] == null ? null : GeoPoint((j['latitude'] as num).toDouble(), (j['longitude'] as num).toDouble());
DateTime? _time(Object? v) => v == null ? null : DateTime.parse(v as String).toUtc();

class GeoPoint {
  const GeoPoint(this.latitude, this.longitude);
  final double latitude;
  final double longitude;
}

/// One GPS reading.
class Fix {
  const Fix({required this.point, required this.at, this.speed = 0, this.heading = 0, this.accuracy = 0});
  final GeoPoint point;
  final DateTime at;

  /// Metres per second.
  final double speed;
  final double heading;
  final double accuracy;

  Json toJson() => {
        'latitude': point.latitude,
        'longitude': point.longitude,
        'speed': speed,
        'heading': heading,
        'accuracy': accuracy,
        'at': at.toUtc().toIso8601String(),
      };

  factory Fix.fromJson(Json j) => Fix(
        point: GeoPoint((j['latitude'] as num).toDouble(), (j['longitude'] as num).toDouble()),
        speed: (j['speed'] as num).toDouble(),
        heading: (j['heading'] as num).toDouble(),
        accuracy: (j['accuracy'] as num).toDouble(),
        at: _time(j['at'])!,
      );
}

/// Somewhere the bus stops on a trip: a stop on the route, or the school ([stopId] is null).
class Place {
  const Place({required this.name, this.point, this.stopId, this.radius = 150, this.time});
  final String? stopId;
  final String name;

  /// Null until the school has said where it is. Then the crew say themselves that they go on.
  final GeoPoint? point;
  final double radius;

  /// Planned time, "06:40".
  final String? time;
  bool get isSchool => stopId == null;
}

class Contact {
  const Contact({required this.name, required this.phone, this.altPhone, this.relationship});
  final String name;
  final String phone;
  final String? altPhone;
  final String? relationship;
}

class Student {
  const Student({
    required this.id,
    required this.name,
    this.preferredName,
    this.className = '',
    this.photoPath,
    this.pickupStopId,
    this.dropoffStopId,
    this.specialNeeds,
    this.note,
    this.collectBy,
    this.collectPhone,
    this.contacts = const [],
  });
  final String id;
  final String name;
  final String? preferredName;
  final String className;
  final String? photoPath;
  final String? pickupStopId;
  final String? dropoffStopId;
  final String? specialNeeds;

  /// Such as "With an older sister".
  final String? note;

  /// Who may collect them at the stop.
  final String? collectBy;
  final String? collectPhone;
  final List<Contact> contacts;

  String get shortName => preferredName ?? name.split(' ').first;
  bool get hasMedicalInfo => specialNeeds != null && specialNeeds!.trim().isNotEmpty;

  factory Student.fromJson(Json j) => Student(
        id: j['id'] as String,
        name: j['name'] as String,
        preferredName: j['preferredName'] as String?,
        className: [j['className'], j['stream']].whereType<String>().join(' '),
        photoPath: j['photo'] as String?,
        pickupStopId: j['pickupStopId'] as String?,
        dropoffStopId: j['dropoffStopId'] as String?,
        specialNeeds: j['specialNeeds'] as String?,
        note: j['note'] as String?,
        collectBy: j['collectBy'] as String?,
        collectPhone: j['collectPhone'] as String?,
        contacts: [
          for (final c in _list(j['contacts']))
            Contact(name: c['name'] as String, phone: c['phone'] as String, altPhone: c['altPhone'] as String?, relationship: c['relationship'] as String?),
        ],
      );
}

/// A trip as the server last described it.
class ServerTrip {
  const ServerTrip({
    required this.type,
    required this.date,
    this.status = TripStatus.scheduled,
    this.startedAt,
    this.endedAt,
    this.startedByMe = false,
    this.headcount,
    this.emptyBusCheckAt,
    this.expected = 0,
    this.absent = 0,
    this.onBoard = 0,
    this.studentIds,
    this.reportedAbsent = const {},
    this.events = const [],
  });
  final TripType type;
  final String date;
  final TripStatus status;
  final DateTime? startedAt;
  final DateTime? endedAt;
  final bool startedByMe;
  final int? headcount;
  final DateTime? emptyBusCheckAt;
  final int expected;
  final int absent;
  final int onBoard;

  /// Null for drivers.
  final List<String>? studentIds;
  final Set<String> reportedAbsent;
  final List<TripEvent> events;

  factory ServerTrip.fromJson(Json j) {
    final counts = Json.from(j['counts'] as Map);
    final students = j['students'] == null ? null : _list(j['students']);
    return ServerTrip(
      type: TripType.values.byName(j['type'] as String),
      date: j['date'] as String,
      status: TripStatus.values.byName(j['status'] as String),
      startedAt: _time(j['startedAt']),
      endedAt: _time(j['endedAt']),
      startedByMe: j['startedByMe'] == true,
      headcount: j['headcount'] as int?,
      emptyBusCheckAt: _time(j['emptyBusCheckAt']),
      expected: counts['expected'] as int,
      absent: counts['absent'] as int,
      onBoard: counts['onBoard'] as int,
      studentIds: students == null ? null : [for (final s in students) s['id'] as String],
      reportedAbsent: {for (final s in students ?? const <Json>[]) if (s['reportedAbsent'] == true) s['id'] as String},
      events: [for (final e in _list(j['events'])) TripEvent.fromJson({...e, 'sent': true})],
    );
  }
}

/// A bus booked for a match or an outing. Times are those of the clock at school: '2026-07-22T07:30'.
class Booking {
  const Booking({required this.what, required this.starts, required this.ends, required this.bus, this.place, this.people, this.contact, this.note, this.driver, this.isMine = false});
  final String what;
  final String starts;
  final String ends;
  final String bus;
  final String? place;
  final int? people;

  /// Who goes along, with a phone number.
  final String? contact;
  final String? note;
  final String? driver;

  /// The person who is signed in drives it.
  final bool isMine;

  factory Booking.fromJson(Json j) => Booking(
        what: j['what'] as String,
        starts: j['starts'] as String,
        ends: j['ends'] as String,
        bus: '${j['bus']} · ${j['plate']}',
        place: j['place'] as String?,
        people: j['people'] as int?,
        contact: j['contact'] as String?,
        note: j['note'] as String?,
        driver: j['driver'] as String?,
        isMine: j['isMine'] == true,
      );
}

/// Everything the crew app knows about the day, from `get_transport_crew_day()`. Kept on the phone so a whole
/// trip can run without signal.
class CrewDay {
  const CrewDay({
    required this.date,
    required this.staffName,
    required this.role,
    this.staffPhotoPath,
    this.schoolName = '',
    this.schoolPhone = '',
    this.schoolPoint,
    this.morningStart,
    this.afternoonStart,
    this.busId,
    this.busName,
    this.plateNumber,
    this.routeName,
    this.stops = const [],
    this.trips = const [],
    this.students,
    this.bookings = const [],
    this.raw = const {},
  });

  final String date;
  final String staffName;
  final AppRole role;
  final String? staffPhotoPath;
  final String schoolName;
  final String schoolPhone;
  final GeoPoint? schoolPoint;
  final String? morningStart;
  final String? afternoonStart;
  final String? busId;
  final String? busName;
  final String? plateNumber;
  final String? routeName;

  /// In morning order, with both planned times.
  final List<RouteStop> stops;
  final List<ServerTrip> trips;

  /// Null for drivers, who get no student details.
  final List<Student>? students;

  /// Where the bus goes beside the school run. The next one first.
  final List<Booking> bookings;
  final Json raw;

  bool get hasBus => busId != null;
  bool get recordsChildren => students != null;

  ServerTrip? trip(TripType type, String date) {
    for (final t in trips) {
      if (t.type == type && t.date == date) return t;
    }
    return null;
  }

  factory CrewDay.fromJson(Json j) {
    final staff = Json.from(j['staff'] as Map);
    final school = Json.from(j['school'] as Map);
    final bus = j['bus'] as Map?;
    final route = j['route'] as Map?;
    return CrewDay(
      date: j['date'] as String,
      staffName: staff['name'] as String,
      staffPhotoPath: staff['photo'] as String?,
      role: appRoleFromName(staff['role'] as String)!,
      schoolName: school['name'] as String,
      schoolPhone: school['phone'] as String? ?? '',
      schoolPoint: _point(school),
      morningStart: school['morningStart'] as String?,
      afternoonStart: school['afternoonStart'] as String?,
      busId: bus?['id'] as String?,
      busName: bus?['nickname'] as String?,
      plateNumber: bus?['plate'] as String?,
      routeName: route?['name'] as String?,
      stops: [
        for (final s in _list(route?['stops']))
          RouteStop(
            id: s['id'] as String,
            name: s['name'] as String,
            point: _point(s),
            radius: (s['radius'] as num).toDouble(),
            morning: s['morning'] as String?,
            afternoon: s['afternoon'] as String?,
          ),
      ],
      trips: [for (final t in _list(j['trips'])) ServerTrip.fromJson(t)],
      students: j['students'] == null ? null : [for (final s in _list(j['students'])) Student.fromJson(s)],
      bookings: [for (final b in _list(j['bookings'])) Booking.fromJson(b)],
      raw: j,
    );
  }
}

class RouteStop {
  const RouteStop({required this.id, required this.name, this.point, this.morning, this.afternoon, this.radius = 150});
  final String id;
  final String name;
  final GeoPoint? point;
  final double radius;
  final String? morning;
  final String? afternoon;
}

/// One thing that happened to one child. Never changed once made; a mistake gets an `undo` event.
class TripEvent {
  const TripEvent({
    required this.id,
    required this.studentId,
    required this.type,
    required this.method,
    required this.at,
    required this.seq,
    this.point,
    this.stopId,
    this.undoes,
    this.sent = false,
  });
  final String id;
  final String studentId;
  final EventType type;
  final EventMethod method;
  final DateTime at;

  /// Order within the trip. Phone clocks can jump, so the time alone is not enough.
  final int seq;
  final GeoPoint? point;
  final String? stopId;
  final String? undoes;
  final bool sent;

  TripEvent markSent() =>
      TripEvent(id: id, studentId: studentId, type: type, method: method, at: at, seq: seq, point: point, stopId: stopId, undoes: undoes, sent: true);

  Json toJson() => {
        'id': id,
        'studentId': studentId,
        'type': type.name,
        'method': method.name,
        'latitude': point?.latitude,
        'longitude': point?.longitude,
        'stopId': stopId,
        'deviceTime': at.toUtc().toIso8601String(),
        'seq': seq,
        'undoes': undoes,
      };

  factory TripEvent.fromJson(Json j) => TripEvent(
        id: j['id'] as String,
        studentId: j['studentId'] as String,
        type: EventType.values.byName(j['type'] as String),
        method: EventMethod.values.byName(j['method'] as String),
        point: _point(j),
        stopId: j['stopId'] as String?,
        at: _time(j['deviceTime'])!,
        seq: j['seq'] as int,
        undoes: j['undoes'] as String?,
        sent: j['sent'] == true,
      );
}

class Emergency {
  const Emergency({required this.id, required this.at, this.point, this.sent = false});
  final String id;
  final DateTime at;
  final GeoPoint? point;
  final bool sent;

  Emergency markSent() => Emergency(id: id, at: at, point: point, sent: true);

  Json toJson() => {'id': id, 'latitude': point?.latitude, 'longitude': point?.longitude, 'at': at.toUtc().toIso8601String()};

  factory Emergency.fromJson(Json j) => Emergency(
        id: j['id'] as String,
        at: _time(j['at'])!,
        point: _point(j),
        sent: j['sent'] == true,
      );
}

/// A trip on this phone: what was recorded, and what still has to be sent. It holds ids only, no
/// names, because it outlives a sign-out until everything in it has been sent.
class TripRecord {
  const TripRecord({
    required this.busId,
    required this.type,
    required this.date,
    required this.startedAt,
    required this.sharing,
    this.rosterIds = const [],
    this.reportedAbsent = const {},
    this.placeIndex = 0,
    this.arrived = false,
    this.arrivedAt,
    this.askAbout,
    this.events = const [],
    this.emergencies = const [],
    this.headcount,
    this.emptyBusCheckAt,
    this.endedAt,
    this.onBoardOnServer = 0,
    this.revision = 1,
    this.sentRevision = 0,
    this.refused = false,
  });

  final String busId;
  final TripType type;
  final String date;
  final DateTime startedAt;

  /// This phone sends the bus's location: the phone that started the trip.
  final bool sharing;
  final List<String> rosterIds;
  final Set<String> reportedAbsent;

  /// Index in the trip's places of the stop the bus is at or heading for.
  final int placeIndex;
  final bool arrived;

  /// When the bus got to the place it is at now.
  final DateTime? arrivedAt;

  /// Place the bus has left with children unaccounted for; the crew must answer before going on.
  final int? askAbout;
  final List<TripEvent> events;
  final List<Emergency> emergencies;
  final int? headcount;
  final DateTime? emptyBusCheckAt;
  final DateTime? endedAt;

  /// Drivers have no children's events, so they see the server's count.
  final int onBoardOnServer;

  /// Goes up when the start, headcount, checks or end change; [sentRevision] is what the server has.
  final int revision;
  final int sentRevision;

  /// The server said this person may not send this trip. Kept on the phone and tried again later.
  final bool refused;

  String get key => '$busId|$date|${type.name}';
  bool get active => endedAt == null;
  int get waiting => events.where((e) => !e.sent).length + emergencies.where((e) => !e.sent).length + (revision > sentRevision ? 1 : 0);

  TripRecord copyWith({
    bool? sharing,
    int? placeIndex,
    bool? arrived,
    DateTime? Function()? arrivedAt,
    int? Function()? askAbout,
    List<TripEvent>? events,
    List<Emergency>? emergencies,
    int? headcount,
    DateTime? emptyBusCheckAt,
    DateTime? endedAt,
    int? onBoardOnServer,
    int? revision,
    int? sentRevision,
    bool? refused,
  }) =>
      TripRecord(
        busId: busId,
        type: type,
        date: date,
        startedAt: startedAt,
        rosterIds: rosterIds,
        reportedAbsent: reportedAbsent,
        sharing: sharing ?? this.sharing,
        placeIndex: placeIndex ?? this.placeIndex,
        arrived: arrived ?? this.arrived,
        arrivedAt: arrivedAt == null ? this.arrivedAt : arrivedAt(),
        askAbout: askAbout == null ? this.askAbout : askAbout(),
        events: events ?? this.events,
        emergencies: emergencies ?? this.emergencies,
        headcount: headcount ?? this.headcount,
        emptyBusCheckAt: emptyBusCheckAt ?? this.emptyBusCheckAt,
        endedAt: endedAt ?? this.endedAt,
        onBoardOnServer: onBoardOnServer ?? this.onBoardOnServer,
        revision: revision ?? this.revision,
        sentRevision: sentRevision ?? this.sentRevision,
        refused: refused ?? this.refused,
      );

  Json toJson() => {
        'busId': busId,
        'type': type.name,
        'date': date,
        'startedAt': startedAt.toUtc().toIso8601String(),
        'sharing': sharing,
        'rosterIds': rosterIds,
        'reportedAbsent': reportedAbsent.toList(),
        'placeIndex': placeIndex,
        'arrived': arrived,
        'arrivedAt': arrivedAt?.toUtc().toIso8601String(),
        'askAbout': askAbout,
        'events': [for (final e in events) {...e.toJson(), 'sent': e.sent}],
        'emergencies': [for (final e in emergencies) {...e.toJson(), 'sent': e.sent}],
        'headcount': headcount,
        'emptyBusCheckAt': emptyBusCheckAt?.toUtc().toIso8601String(),
        'endedAt': endedAt?.toUtc().toIso8601String(),
        'onBoardOnServer': onBoardOnServer,
        'revision': revision,
        'sentRevision': sentRevision,
      };

  factory TripRecord.fromJson(Json j) => TripRecord(
        busId: j['busId'] as String,
        type: TripType.values.byName(j['type'] as String),
        date: j['date'] as String,
        startedAt: _time(j['startedAt'])!,
        sharing: j['sharing'] == true,
        rosterIds: [...(j['rosterIds'] as List).cast<String>()],
        reportedAbsent: {...(j['reportedAbsent'] as List).cast<String>()},
        placeIndex: j['placeIndex'] as int,
        arrived: j['arrived'] == true,
        arrivedAt: _time(j['arrivedAt']),
        askAbout: j['askAbout'] as int?,
        events: [for (final e in _list(j['events'])) TripEvent.fromJson(e)],
        emergencies: [for (final e in _list(j['emergencies'])) Emergency.fromJson(e)],
        headcount: j['headcount'] as int?,
        emptyBusCheckAt: _time(j['emptyBusCheckAt']),
        endedAt: _time(j['endedAt']),
        onBoardOnServer: j['onBoardOnServer'] as int? ?? 0,
        revision: j['revision'] as int,
        sentRevision: j['sentRevision'] as int,
      );
}
