import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/app.dart';
import 'config/env.dart';
import 'data/file_store.dart';
import 'data/local_cache.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (Env.supabaseUrl.isEmpty) {
    throw StateError('Build with --dart-define-from-file=env.json. README.md says what is in it.');
  }
  await Supabase.initialize(url: Env.supabaseUrl, publishableKey: Env.supabaseKey);
  final prefs = await SharedPreferences.getInstance();
  final files = await openFileStore();
  final container = ProviderContainer(
    overrides: [sharedPreferencesProvider.overrideWithValue(prefs), fileStoreProvider.overrideWithValue(files)],
  );
  runApp(UncontrolledProviderScope(container: container, child: const ShuleRideApp()));
}
