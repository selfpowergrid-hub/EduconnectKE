import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/language.dart';
import '../../auth/session.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/trip_controller.dart';

/// App bar menu: language, switch role (when the number has several) and sign out.
class AccountMenu extends ConsumerWidget {
  const AccountMenu({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final session = ref.watch(sessionProvider);
    return PopupMenuButton<String>(
      tooltip: l.menu,
      icon: const Icon(LucideIcons.ellipsisVertical),
      onSelected: (v) {
        if (v == 'language') {
          showLanguageSheet(context);
          return;
        }
        // Signing out or changing role now would leave a trip without anyone to end or send it.
        final trips = ref.read(tripsProvider);
        {
          if (trips.active != null || trips.waiting > 0) {
            showDialog<void>(
              context: context,
              builder: (context) => AlertDialog(
                title: Text(l.signOutBlockedTitle),
                content: Text(trips.active != null ? l.signOutBlockedTrip : l.signOutBlockedWaiting(trips.waiting)),
                actions: [FilledButton(onPressed: () => Navigator.pop(context), child: Text(l.ok))],
              ),
            );
            return;
          }
        }
        if (v == 'switch') ref.read(sessionProvider.notifier).clearActiveRole();
        if (v == 'signOut') ref.read(sessionProvider.notifier).signOut();
      },
      itemBuilder: (_) => [
        if (session.choices.length > 1)
          PopupMenuItem(value: 'switch', child: ListTile(leading: const Icon(LucideIcons.repeat), title: Text(l.switchRole))),
        PopupMenuItem(value: 'language', child: ListTile(leading: const Icon(LucideIcons.languages), title: Text(l.language))),
        PopupMenuItem(value: 'signOut', child: ListTile(leading: const Icon(LucideIcons.logOut), title: Text(l.signOut))),
      ],
    );
  }
}
