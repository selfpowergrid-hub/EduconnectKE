import '../../auth/claims.dart';
import '../../l10n/app_localizations.dart';
import '../../util/time.dart';

extension RoleLabel on AppRole {
  String label(AppLocalizations l) => switch (this) {
        AppRole.assistant => l.roleAssistant,
        AppRole.driver => l.roleDriver,
      };
}

String greeting(AppLocalizations l, DateTime now, String name) => switch (dayPartOf(now)) {
      DayPart.morning => l.greetingMorning(name),
      DayPart.afternoon => l.greetingAfternoon(name),
      DayPart.evening => l.greetingEvening(name),
    };
