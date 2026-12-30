import 'dart:convert';
import 'dart:typed_data';

import 'package:shared_preferences/shared_preferences.dart';

import 'file_store.dart';

/// The web build is only for tests and demos, so browser storage is enough.
Future<FileStore> openFileStore() async => _WebFileStore(await SharedPreferences.getInstance());

class _WebFileStore implements FileStore {
  _WebFileStore(this._prefs);
  final SharedPreferences _prefs;
  static const _prefix = 'sr.file.';

  @override
  Future<String?> read(String name) async => _prefs.getString('$_prefix$name');
  @override
  Future<void> write(String name, String text) => _prefs.setString('$_prefix$name', text);
  @override
  Future<Uint8List?> readBytes(String name) async {
    final text = await read(name);
    return text == null ? null : base64Decode(text);
  }

  @override
  Future<void> writeBytes(String name, Uint8List bytes) => write(name, base64Encode(bytes));
  @override
  Future<void> deleteWhere(bool Function(String name) test) async {
    for (final k in _prefs.getKeys().where((k) => k.startsWith(_prefix) && test(k.substring(_prefix.length))).toList()) {
      await _prefs.remove(k);
    }
  }
}
