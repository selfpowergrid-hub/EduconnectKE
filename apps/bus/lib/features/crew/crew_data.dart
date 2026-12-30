import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/session.dart';
import '../../data/local_cache.dart';
import '../../design/widgets/person_photo.dart';
import '../../trip/backend.dart';
import '../../trip/models.dart';
import '../../trip/trip_controller.dart';

/// The crew member's bus, children and trips. Opens at once from the copy on the phone, then asks
/// the server for the newest, so the app works before dawn at a stage with no signal.
class CrewDayController extends AsyncNotifier<CrewDay> {
  @override
  Future<CrewDay> build() async {
    final staffId = ref.watch(sessionProvider.select((s) => s.active?.refId));
    if (staffId == null) throw StateError('no crew role');
    final saved = ref.read(localCacheProvider).read('crewDay.$staffId');
    if (saved == null) return _load(staffId);
    unawaited(Future(refresh));
    return CrewDay.fromJson(saved);
  }

  Future<CrewDay> _load(String staffId) async {
    final raw = await ref.read(tripBackendProvider).crewDay(staffId).timeout(const Duration(seconds: 15));
    final day = CrewDay.fromJson(raw);
    if (!ref.mounted) return day;
    await ref.read(localCacheProvider).write('crewDay.$staffId', raw);
    if (ref.mounted) {
      ref.read(tripsProvider.notifier).observe(day);
      unawaited(_savePhotos(day));
    }
    return day;
  }

  /// Keeps what is on screen when there is no signal.
  Future<void> refresh() async {
    if (!ref.mounted) return;
    final staffId = ref.read(sessionProvider).active?.refId;
    if (staffId == null) return;
    try {
      final day = await _load(staffId);
      if (ref.mounted) state = AsyncData(day);
    } on TripRefused {
      await ref.read(sessionProvider.notifier).refused();
    } catch (_) {
      if (ref.mounted && !state.hasValue) rethrow;
    }
  }

  /// Saves every photo on the phone, a few at a time, so the faces show without signal.
  Future<void> _savePhotos(CrewDay day) async {
    final paths = [for (final s in day.students ?? const <Student>[]) ?s.photoPath];
    for (var i = 0; i < paths.length; i += 4) {
      if (!ref.mounted) return;
      try {
        await Future.wait([for (final p in paths.skip(i).take(4)) ref.read(photoFilesProvider).load(p)]);
      } catch (_) {
        return; // no signal: tried again at the next refresh
      }
    }
  }
}

final crewDayProvider = AsyncNotifierProvider<CrewDayController, CrewDay>(CrewDayController.new);
