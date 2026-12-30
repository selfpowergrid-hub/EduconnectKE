import 'dart:async';

import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shuleride/auth/auth_repository.dart';
import 'package:shuleride/auth/session.dart';
import 'package:shuleride/data/file_store.dart';
import 'package:shuleride/data/local_cache.dart';
import 'package:shuleride/design/widgets/person_photo.dart';
import 'package:shuleride/features/common/phone_services.dart';
import 'package:shuleride/trip/backend.dart';
import 'package:shuleride/trip/location.dart';
import 'package:shuleride/trip/trip_controller.dart' show clockProvider;

import 'trip_fakes.dart';

/// In-memory accounts: everyone in [accounts] signs in with the password "sample-pass".
class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository(this.accounts, {String? signedInAs}) {
    if (signedInAs != null) _current = SignedInUser(uid: 'uid-$signedInAs', email: signedInAs);
  }

  /// email or phone → what access() returns.
  final Map<String, Map<String, dynamic>> accounts;
  final _users = StreamController<SignedInUser?>.broadcast();
  SignedInUser? _current;
  int accessCalls = 0;

  /// The school took their access away.
  bool sessionEnded = false;
  bool online = true;

  @override
  Stream<SignedInUser?> userChanges() async* {
    yield _current;
    yield* _users.stream;
  }

  @override
  Future<void> signIn(String who, String password) async {
    if (!online) throw const AuthFailure(AuthErrorKind.network);
    if (password != 'sample-pass') throw const AuthFailure(AuthErrorKind.wrong);
    _current = SignedInUser(uid: 'uid-$who', email: who);
    _users.add(_current);
  }

  @override
  Future<Map<String, dynamic>> access() async {
    accessCalls++;
    if (!online) throw const AuthFailure(AuthErrorKind.network);
    return accounts[_current?.email] ?? {'jobs': <dynamic>[]};
  }

  @override
  Future<void> recheck() async {
    if (online && sessionEnded) await signOut();
  }

  @override
  Future<void> signOut() async {
    _current = null;
    _users.add(null);
  }
}

/// What get_transport_jobs() returns, for one school.
Map<String, dynamic> crewOf(String job, {String school = 'school-1', String name = 'Mwanga Academy', String staff = 'staff-1'}) => {
      'jobs': [
        {'staff_id': staff, 'name': 'Mercy Sample', 'job': job, 'school_id': school, 'school': name},
      ],
    };

Future<List<Override>> testOverrides(FakeAuthRepository repo) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  return [
    authRepositoryProvider.overrideWithValue(repo),
    sharedPreferencesProvider.overrideWithValue(prefs),
    fileStoreProvider.overrideWithValue(MemoryFiles()),
    tripBackendProvider.overrideWithValue(FakeTripServer(demoDay(perStop: 10))),
    locationSourceProvider.overrideWithValue(FakeLocation()),
    phoneServicesProvider.overrideWithValue(FakePhoneServices()),
    clockProvider.overrideWithValue(() => DateTime.utc(2026, 12, 15, 3)),
    storageImageProvider.overrideWith((ref, path) async => null),
  ];
}
