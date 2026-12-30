import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../util/phone.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/logic.dart' show TripRules;
import 'phone_services.dart';

void showMessage(BuildContext context, String text, {String? actionLabel, VoidCallback? onAction, Duration duration = TripRules.undoWindow}) {
  ScaffoldMessenger.of(context)
    ..clearSnackBars()
    ..showSnackBar(SnackBar(
      content: Text(text),
      duration: duration,
      persist: false, // an Undo button must not keep the message up for ever
      action: actionLabel == null ? null : SnackBarAction(label: actionLabel, onPressed: onAction!),
    ));
}

/// Calls a number, or shows it when the phone cannot (a tablet, or the web build).
Future<void> callNumber(BuildContext context, WidgetRef ref, String phone) async {
  final l = AppLocalizations.of(context);
  final ok = await ref.read(phoneServicesProvider).call(phone);
  if (!ok && context.mounted) showMessage(context, l.callFailed(formatKenyanPhone(phone)));
}
