/// Set when the app is built, from env.json (see README.md):
///
///   flutter run --dart-define-from-file=env.json
abstract final class Env {
  static const supabaseUrl = String.fromEnvironment('SUPABASE_URL');

  /// Public by design: it opens nothing until someone signs in.
  static const supabaseKey = String.fromEnvironment('SUPABASE_ANON_KEY');

  /// The website of the school's app, such as https://school.example, without a "/" at the end. Its
  /// folder bus-app/ has the privacy text and says which version of this app is the newest. When
  /// empty, neither shows.
  static const siteUrl = String.fromEnvironment('SITE_URL');
  static const privacyUrl = siteUrl == '' ? '' : '$siteUrl/bus-app/privacy.html';

  /// The number after the "+" in the version of pubspec.yaml. tool/release.mjs passes it on.
  static const build = int.fromEnvironment('APP_BUILD');
}
