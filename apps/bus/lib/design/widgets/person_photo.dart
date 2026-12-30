import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../data/backend.dart';
import '../../data/file_store.dart';
import '../theme.dart';
import 'skeleton.dart';
import 'status.dart';

/// Private photos, downloaded as the signed-in person and kept on the phone so they show without
/// signal. Photos are never public, never change once uploaded, and are
/// deleted from the phone on sign-out.
class PhotoFiles {
  PhotoFiles(this._ref);
  final Ref _ref;
  static const prefix = 'photo.';

  Future<Uint8List> load(String path) async {
    final files = _ref.read(fileStoreProvider);
    final name = '$prefix${path.replaceAll('/', '_')}';
    final saved = await files.readBytes(name);
    if (saved != null) return saved;
    final bytes = await _ref.read(supabaseProvider).storage.from('student-photos').download(path);
    await files.writeBytes(name, bytes);
    return bytes;
  }
}

final photoFilesProvider = Provider<PhotoFiles>(PhotoFiles.new);
final storageImageProvider = FutureProvider.family<Uint8List?, String>((ref, path) => ref.read(photoFilesProvider).load(path));

/// A child's or crew member's photo in a soft rounded square with an optional status ring.
/// Falls back to initials when there is no photo.
class PersonPhoto extends ConsumerWidget {
  const PersonPhoto({super.key, required this.name, this.path, this.image, this.tone, this.size = 56});

  final String name;
  final String? path;

  /// Overrides [path]; used by previews and tests.
  final ImageProvider? image;
  final SrTone? tone;
  final double size;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final radius = BorderRadius.circular(size * 0.26);
    Widget child;
    if (image != null) {
      child = Image(image: image!, fit: BoxFit.cover, semanticLabel: name);
    } else if (path != null) {
      child = ref.watch(storageImageProvider(path!)).when(
            data: (bytes) => bytes == null ? _Initials(name: name, size: size) : Image.memory(bytes, fit: BoxFit.cover, semanticLabel: name, gaplessPlayback: true, cacheWidth: (size * MediaQuery.devicePixelRatioOf(context)).round()),
            loading: () => Skeleton(width: size, height: size, radius: radius),
            error: (_, _) => _Initials(name: name, size: size),
          );
    } else {
      child = _Initials(name: name, size: size);
    }

    final photo = ClipRRect(borderRadius: radius, child: SizedBox.square(dimension: size, child: child));
    if (tone == null) return photo;
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(size * 0.26 + 4),
        border: Border.all(color: tone!.color(context), width: 3),
      ),
      child: photo,
    );
  }
}

class _Initials extends StatelessWidget {
  const _Initials({required this.name, required this.size});
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final initials = name.trim().split(RegExp(r'\s+')).take(2).map((p) => p.isEmpty ? '' : p[0].toUpperCase()).join();
    return Container(
      color: context.sr.primaryTint,
      alignment: Alignment.center,
      child: Text(
        initials,
        semanticsLabel: name,
        style: TextStyle(fontSize: size * 0.32, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.onPrimaryContainer),
      ),
    );
  }
}
