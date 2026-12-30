import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shuleride/auth/auth_repository.dart';
import 'package:shuleride/auth/claims.dart';
import 'package:shuleride/auth/session.dart';
import 'package:shuleride/data/file_store.dart';
import 'package:shuleride/data/local_cache.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show AuthException, AuthRetryableFetchException, FunctionException;

import '../support/fakes.dart';
import '../support/trip_fakes.dart';

const who = 'mercy@school.example';

/// Starts the app's session logic, as if the phone was just switched on.
Future<ProviderContainer> start(FakeAuthRepository repo, {MemoryFiles? files}) async {
  final container = ProviderContainer(overrides: [
    authRepositoryProvider.overrideWithValue(repo),
    sharedPreferencesProvider.overrideWithValue(await SharedPreferences.getInstance()),
    fileStoreProvider.overrideWithValue(files ?? MemoryFiles()),
  ]);
  addTearDown(container.dispose);
  container.listen(sessionProvider, (_, _) {});
  await pumpEventQueue();
  return container;
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('signing in without signal', () {
    test('a phone that has signed in before opens with its saved role', () async {
      await start(FakeAuthRepository({who: crewOf('assistant')}, signedInAs: who));
      final offline = FakeAuthRepository({}, signedInAs: who)..online = false;
      final state = (await start(offline)).read(sessionProvider);
      expect(state.status, SessionStatus.ready);
      expect(state.active?.role, AppRole.assistant);
    });

    test('a phone with nothing saved says so, and recovers on retry', () async {
      final repo = FakeAuthRepository({who: crewOf('driver')}, signedInAs: who)..online = false;
      final container = await start(repo);
      expect(container.read(sessionProvider).status, SessionStatus.failed);
      repo.online = true;
      await container.read(sessionProvider.notifier).retry();
      expect(container.read(sessionProvider).active?.role, AppRole.driver);
    });

    test('saved roles belong to one person only', () async {
      await start(FakeAuthRepository({who: crewOf('assistant')}, signedInAs: who));
      final other = FakeAuthRepository({}, signedInAs: 'someone.else@school.example')..online = false;
      expect((await start(other)).read(sessionProvider).status, SessionStatus.failed);
    });
  });

  test('a role removed by the school is gone once the phone is back online', () async {
    await start(FakeAuthRepository({who: crewOf('assistant')}, signedInAs: who));
    final state = (await start(FakeAuthRepository({}, signedInAs: who))).read(sessionProvider);
    expect(state.status, SessionStatus.ready);
    expect(state.choices, isEmpty);
  });

  test('signing out wipes everything saved on the phone', () async {
    final files = MemoryFiles();
    await files.write('photo.schools_child.webp', 'a face');
    final container = await start(FakeAuthRepository({who: crewOf('assistant')}, signedInAs: who), files: files);
    final cache = container.read(localCacheProvider);
    await cache.write('crew.staff-1', {'full_name': 'Mercy'});
    await container.read(sessionProvider.notifier).signOut();
    await pumpEventQueue();
    expect(container.read(sessionProvider).status, SessionStatus.signedOut);
    expect(cache.read('access'), isNull);
    expect(cache.read('crew.staff-1'), isNull);
    expect(files.files, isEmpty);
  });

  group('local cache', () {
    test('uses the server when it answers, and the saved copy when it does not', () async {
      final cache = LocalCache(await SharedPreferences.getInstance());
      expect(await cache.fetch('k', () async => {'n': 1}), {'n': 1});
      expect(await cache.fetch('k', () async => throw Exception('offline')), {'n': 1});
      expect(await cache.fetch('k', () => Future.delayed(const Duration(seconds: 1), () => {'n': 2}), timeout: const Duration(milliseconds: 10)), {'n': 1});
      expect(() => cache.fetch('never seen', () async => throw Exception('offline')), throwsException);
    });
  });

  test('sign-in errors become plain messages', () {
    AuthErrorKind kind(Object e) => AuthFailure.from(e).kind;
    expect(kind(const AuthException('x', statusCode: '400', code: 'invalid_credentials')), AuthErrorKind.wrong);
    expect(kind(const AuthException('x', statusCode: '429', code: 'over_request_rate_limit')), AuthErrorKind.tooManyRequests);
    expect(kind(const FunctionException(status: 401)), AuthErrorKind.wrong);
    expect(kind(const FunctionException(status: 429)), AuthErrorKind.tooManyRequests);
    expect(kind(const FunctionException(status: 500)), AuthErrorKind.generic);
    expect(kind(AuthRetryableFetchException()), AuthErrorKind.network);
    expect(kind(Exception('x')), AuthErrorKind.generic);
  });
}
