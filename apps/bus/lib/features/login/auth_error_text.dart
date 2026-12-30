import '../../auth/auth_repository.dart';
import '../../l10n/app_localizations.dart';

extension AuthErrorText on AuthErrorKind {
  String message(AppLocalizations l) => switch (this) {
        AuthErrorKind.incomplete => l.errorIncomplete,
        AuthErrorKind.wrong => l.errorWrongSignIn,
        AuthErrorKind.tooManyRequests => l.errorTooManyRequests,
        AuthErrorKind.network => l.errorNetwork,
        AuthErrorKind.generic => l.errorGeneric,
      };
}
