import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Overridden in main() with the loaded instance.
final sharedPreferencesProvider = Provider<SharedPreferences>((ref) => throw UnimplementedError());
final localCacheProvider = Provider<LocalCache>((ref) => LocalCache(ref.watch(sharedPreferencesProvider)));

/// The last good answer from the server for each screen, so the app still opens without signal.
/// It can hold children's names, so it is wiped on sign-out.
class LocalCache {
  LocalCache(this._prefs);
  final SharedPreferences _prefs;
  static const _prefix = 'sr.cache.';

  Map<String, dynamic>? read(String key) {
    final raw = _prefs.getString('$_prefix$key');
    return raw == null ? null : jsonDecode(raw) as Map<String, dynamic>;
  }

  Future<void> write(String key, Map<String, dynamic> value) => _prefs.setString('$_prefix$key', jsonEncode(value));

  Future<void> clear() async {
    for (final key in _prefs.getKeys().where((k) => k.startsWith(_prefix)).toList()) {
      await _prefs.remove(key);
    }
  }

  /// Reads from the server and remembers the answer. With no signal, or a very slow one, returns
  /// the remembered answer; fails only when there is none.
  Future<Map<String, dynamic>> fetch(String key, Future<Map<String, dynamic>> Function() load, {Duration timeout = const Duration(seconds: 10)}) async {
    try {
      final fresh = await load().timeout(timeout);
      await write(key, fresh);
      return fresh;
    } catch (_) {
      final saved = read(key);
      if (saved == null) rethrow;
      return saved;
    }
  }
}
