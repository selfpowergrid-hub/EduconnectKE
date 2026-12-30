/// Set when the app is built, from env.json (see README.md):
///
///   flutter run --dart-define-from-file=env.json
abstract final class Env {
  static const supabaseUrl = String.fromEnvironment('SUPABASE_URL');

  /// Public by design: it opens nothing until someone signs in.
  static const supabaseKey = String.fromEnvironment('SUPABASE_ANON_KEY');

  /// The full privacy text, a page of a website. No link is shown when empty.
  static const privacyUrl = String.fromEnvironment('PRIVACY_URL');
}
