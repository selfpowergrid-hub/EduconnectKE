import '../auth/session.dart';

abstract final class Routes {
  static const splash = '/splash';
  static const login = '/login';
  static const chooseRole = '/choose-role';
  static const notRegistered = '/not-registered';
  static const accessError = '/access-error';
  static const crew = '/crew';
  static const trip = '/crew/trip';
  static const finishTrip = '/crew/trip/finish';
  static String startTrip(String type) => '/crew/start/$type';

  /// Where the app should be for this session, or null to stay at [location]. Pure, so it is unit-tested.
  static String? redirect(SessionState s, String location) {
    switch (s.status) {
      case SessionStatus.loading:
        return location == splash ? null : splash;
      case SessionStatus.syncing:
        return location == login || location == splash ? null : splash;
      case SessionStatus.signedOut:
        return location == login ? null : login;
      case SessionStatus.failed:
        return location == accessError ? null : accessError;
      case SessionStatus.ready:
        if (s.choices.isEmpty) return location == notRegistered ? null : notRegistered;
        if (s.active == null) return location == chooseRole ? null : chooseRole;
        return location == crew || location.startsWith('$crew/') ? null : crew;
    }
  }
}
