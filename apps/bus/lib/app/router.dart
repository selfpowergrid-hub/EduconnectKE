import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../auth/session.dart';
import '../features/common/info_screens.dart';
import '../features/crew/crew_home_screen.dart';
import '../features/crew/finish_trip_screen.dart';
import '../features/crew/start_trip_screen.dart';
import '../features/crew/trip_screen.dart';
import '../features/login/sign_in_screen.dart';
import '../features/role/choose_role_screen.dart';
import '../trip/models.dart';
import 'routes.dart';

/// Bridges Riverpod session changes to go_router's refreshListenable.
class _SessionListenable extends ChangeNotifier {
  _SessionListenable(Ref ref) {
    ref.listen(sessionProvider, (_, _) => notifyListeners());
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = _SessionListenable(ref);
  ref.onDispose(refresh.dispose);
  return GoRouter(
    initialLocation: Routes.splash,
    refreshListenable: refresh,
    redirect: (context, state) => Routes.redirect(ref.read(sessionProvider), state.matchedLocation),
    routes: [
      GoRoute(path: Routes.splash, builder: (_, _) => const SplashScreen()),
      GoRoute(path: Routes.login, builder: (_, _) => const SignInScreen()),
      GoRoute(path: Routes.chooseRole, builder: (_, _) => const ChooseRoleScreen()),
      GoRoute(path: Routes.notRegistered, builder: (_, _) => const NotRegisteredScreen()),
      GoRoute(path: Routes.accessError, builder: (_, _) => const AccessErrorScreen()),
      GoRoute(
        path: Routes.crew,
        builder: (_, _) => const CrewHomeScreen(),
        routes: [
          GoRoute(path: 'start/morning', builder: (_, _) => const StartTripScreen(type: TripType.morning)),
          GoRoute(path: 'start/afternoon', builder: (_, _) => const StartTripScreen(type: TripType.afternoon)),
          GoRoute(path: 'trip', builder: (_, _) => const TripScreen(), routes: [
            GoRoute(path: 'finish', builder: (_, _) => const FinishTripScreen()),
          ]),
        ],
      ),
    ],
  );
});
