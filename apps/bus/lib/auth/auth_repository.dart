import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

class SignedInUser {
  const SignedInUser({required this.uid, this.email});
  final String uid;
  final String? email;
}

/// What went wrong, each with one plain sentence on the screen.
enum AuthErrorKind { incomplete, wrong, tooManyRequests, network, generic }

class AuthFailure implements Exception {
  const AuthFailure(this.kind);
  final AuthErrorKind kind;

  static AuthFailure from(Object e) {
    if (e is AuthFailure) return e;
    if (e is AuthRetryableFetchException || e is TimeoutException) return const AuthFailure(AuthErrorKind.network);
    final status = switch (e) {
      AuthException(:final statusCode) => int.tryParse(statusCode ?? ''),
      FunctionException(:final status) => status,
      _ => null,
    };
    if (status == 429) return const AuthFailure(AuthErrorKind.tooManyRequests);
    if (status == 400 || status == 401) return const AuthFailure(AuthErrorKind.wrong);
    if (e is AuthException || e is FunctionException) return const AuthFailure(AuthErrorKind.generic);
    return AuthFailure('$e'.contains(RegExp('SocketException|ClientException|Failed host lookup')) ? AuthErrorKind.network : AuthErrorKind.generic);
  }
}

abstract class AuthRepository {
  /// The signed-in person, starting with the saved sign-in. Works without signal.
  Stream<SignedInUser?> userChanges();

  /// With the email address or phone number, and the password, of their sign-in for the school.
  Future<void> signIn(String who, String password);

  /// What they do on which bus: `{'jobs': [...]}`, read from the server.
  Future<Map<String, dynamic>> access();

  /// Asks the server whether this sign-in still counts. If the school has ended it, [userChanges]
  /// says so. No signal changes nothing.
  Future<void> recheck();
  Future<void> signOut();
}

class SupabaseAuthRepository implements AuthRepository {
  SupabaseAuthRepository(this._client);
  final SupabaseClient _client;
  static const _timeout = Duration(seconds: 20);

  @override
  Stream<SignedInUser?> userChanges() => _client.auth.onAuthStateChange
      .map((s) => s.session?.user)
      // A failed token refresh (no signal) is not a sign-out: it is retried, and the person stays in.
      .handleError((Object _) {})
      .map((u) => u == null ? null : SignedInUser(uid: u.id, email: u.email))
      .distinct((a, b) => a?.uid == b?.uid); // token refreshes are not new sign-ins

  @override
  Future<void> signIn(String who, String password) async {
    try {
      if (who.contains('@')) {
        await _client.auth.signInWithPassword(email: who, password: password).timeout(_timeout);
        return;
      }
      // Only the server knows whose number it is (supabase/functions/staff-sign-in).
      final answer = await _client.functions.invoke('staff-sign-in', body: {'action': 'sign-in', 'phone': who, 'password': password}).timeout(_timeout);
      final token = answer.data is Map ? (answer.data as Map)['refresh_token'] as String? : null;
      if (token == null) throw const AuthFailure(AuthErrorKind.generic);
      await _client.auth.setSession(token).timeout(_timeout);
    } catch (e) {
      throw AuthFailure.from(e);
    }
  }

  @override
  Future<Map<String, dynamic>> access() async => {'jobs': await _client.rpc<dynamic>('get_transport_jobs').timeout(_timeout) as List};

  @override
  Future<void> recheck() async {
    try {
      await _client.auth.refreshSession().timeout(_timeout);
    } catch (_) {
      // Refused: the library has already signed out and told [userChanges]. No signal: tried again later.
    }
  }

  @override
  Future<void> signOut() async {
    try {
      await _client.auth.signOut(scope: SignOutScope.local);
    } catch (_) {
      // No signal: the phone has already forgotten the sign-in, which is what matters here.
    }
  }
}
