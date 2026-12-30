import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/backend.dart';
import '../data/file_store.dart';
import '../data/local_cache.dart';
import '../design/widgets/person_photo.dart' show PhotoFiles;
import 'auth_repository.dart';
import 'claims.dart';

final authRepositoryProvider = Provider<AuthRepository>((ref) => SupabaseAuthRepository(ref.watch(supabaseProvider)));

/// `failed`: signed in, but the roles could not be read and none are saved on this phone.
enum SessionStatus { loading, signedOut, syncing, ready, failed }

class SessionState {
  const SessionState({required this.status, this.user, this.choices = const [], this.active});
  const SessionState.loading() : this(status: SessionStatus.loading);
  const SessionState.signedOut() : this(status: SessionStatus.signedOut);

  final SessionStatus status;
  final SignedInUser? user;
  final List<RoleChoice> choices;
  final RoleChoice? active;

  SessionState copyWith({RoleChoice? active}) =>
      SessionState(status: status, user: user, choices: choices, active: active ?? this.active);
}

/// Tracks who is signed in, on which bus, and for which school they are working now.
class SessionController extends Notifier<SessionState> {
  StreamSubscription<SignedInUser?>? _sub;

  AuthRepository get _repo => ref.read(authRepositoryProvider);
  LocalCache get _cache => ref.read(localCacheProvider);
  static String _roleKey(String uid) => 'sr.activeRole.$uid';

  @override
  SessionState build() {
    _sub = ref.watch(authRepositoryProvider).userChanges().listen(_onUser);
    ref.onDispose(() => _sub?.cancel());
    return const SessionState.loading();
  }

  Future<void> _onUser(SignedInUser? user) async {
    if (user == null) {
      state = const SessionState.signedOut();
      await _cache.clear();
      await ref.read(fileStoreProvider).deleteWhere((name) => name.startsWith(PhotoFiles.prefix));
      return;
    }
    // Open straight away with the roles saved last time, so a bus with no signal can still start.
    final saved = _cache.read('access');
    if (saved != null && saved['uid'] == user.uid) {
      _ready(user, Map<String, dynamic>.from(saved['access'] as Map));
    } else {
      state = SessionState(status: SessionStatus.syncing, user: user);
    }
    // Then check with the server, which is what adds or removes roles.
    try {
      final access = await _repo.access();
      if (state.user?.uid != user.uid) return; // signed out while waiting
      await _cache.write('access', {'uid': user.uid, 'access': access});
      _ready(user, access);
    } catch (_) {
      if (state.user?.uid == user.uid && state.status == SessionStatus.syncing) {
        state = SessionState(status: SessionStatus.failed, user: user);
      }
    }
  }

  void _ready(SignedInUser user, Map<String, dynamic> access) {
    final choices = roleChoices(access);
    state = SessionState(status: SessionStatus.ready, user: user, choices: choices, active: _restore(user.uid, choices));
  }

  /// Reads the roles again after a failure.
  Future<void> retry() async => _onUser(state.user);

  /// The server refused something this person could do before: they were signed out from the
  /// office, or lost their job on the bus. Find out which, and stop showing what they may no longer see.
  Future<void> refused() async {
    await _repo.recheck();
    if (state.user != null) await _onUser(state.user);
  }

  RoleChoice? _restore(String uid, List<RoleChoice> choices) {
    if (choices.length == 1) return choices.first;
    final raw = ref.read(sharedPreferencesProvider).getString(_roleKey(uid));
    if (raw == null) return null;
    final saved = RoleChoice.fromJson(Map<String, Object?>.from(jsonDecode(raw) as Map));
    if (saved == null) return null;
    for (final c in choices) {
      if (c.sameAs(saved)) return c;
    }
    return null;
  }

  void choose(RoleChoice choice) {
    final uid = state.user?.uid;
    if (uid != null) ref.read(sharedPreferencesProvider).setString(_roleKey(uid), jsonEncode(choice.toJson()));
    state = state.copyWith(active: choice);
  }

  /// Back to the role picker without signing out.
  void clearActiveRole() {
    final uid = state.user?.uid;
    if (uid != null) ref.read(sharedPreferencesProvider).remove(_roleKey(uid));
    state = SessionState(status: state.status, user: state.user, choices: state.choices);
  }

  Future<void> signOut() async {
    await _repo.signOut();
  }
}

final sessionProvider = NotifierProvider<SessionController, SessionState>(SessionController.new);
