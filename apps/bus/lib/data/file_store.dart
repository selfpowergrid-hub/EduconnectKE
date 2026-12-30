import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';

export 'file_store_web.dart' if (dart.library.io) 'file_store_io.dart' show openFileStore;

/// Small private files on the phone. A write is all or nothing: if the app is killed or the battery
/// dies part-way, the previous version is still there.
abstract class FileStore {
  Future<String?> read(String name);
  Future<void> write(String name, String text);
  Future<Uint8List?> readBytes(String name);
  Future<void> writeBytes(String name, Uint8List bytes);
  Future<void> deleteWhere(bool Function(String name) test);
}

/// Overridden in main() with the opened store.
final fileStoreProvider = Provider<FileStore>((ref) => throw UnimplementedError());
