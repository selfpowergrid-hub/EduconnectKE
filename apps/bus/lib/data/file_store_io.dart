import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:path_provider/path_provider.dart';

import 'file_store.dart';

Future<FileStore> openFileStore() async => IoFileStore(Directory('${(await getApplicationSupportDirectory()).path}/shuleride'));

class IoFileStore implements FileStore {
  IoFileStore(this.dir);
  final Directory dir;

  File _file(String name) => File('${dir.path}/${name.replaceAll(RegExp(r'[^\w.-]'), '_')}');

  @override
  Future<Uint8List?> readBytes(String name) async {
    final f = _file(name);
    return await f.exists() ? f.readAsBytes() : null;
  }

  @override
  Future<void> writeBytes(String name, Uint8List bytes) async {
    await dir.create(recursive: true);
    final f = _file(name);
    final tmp = File('${f.path}.tmp');
    await tmp.writeAsBytes(bytes, flush: true);
    await tmp.rename(f.path); // replaces the old file in one step
  }

  @override
  Future<String?> read(String name) async {
    final bytes = await readBytes(name);
    return bytes == null ? null : utf8.decode(bytes);
  }

  @override
  Future<void> write(String name, String text) => writeBytes(name, utf8.encode(text));

  @override
  Future<void> deleteWhere(bool Function(String name) test) async {
    if (!await dir.exists()) return;
    await for (final f in dir.list()) {
      if (f is File && test(f.uri.pathSegments.last)) await f.delete();
    }
  }
}
