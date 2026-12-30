import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// The signed-in connection to Supabase. The database decides what each person may read.
final supabaseProvider = Provider<SupabaseClient>((ref) => Supabase.instance.client);
