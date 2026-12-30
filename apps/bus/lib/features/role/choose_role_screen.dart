import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../auth/session.dart';
import '../../design/theme.dart';
import '../../l10n/app_localizations.dart';
import '../common/labels.dart';

/// Someone can be in the crew of two schools.
class ChooseRoleScreen extends ConsumerWidget {
  const ChooseRoleScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final session = ref.watch(sessionProvider);
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Text(l.chooseRoleTitle, style: context.text.headlineMedium),
            const SizedBox(height: 8),
            Text(l.chooseRoleSubtitle, style: context.text.bodyMedium?.copyWith(color: context.sr.textSecondary)),
            const SizedBox(height: 24),
            for (final c in session.choices)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => ref.read(sessionProvider.notifier).choose(c),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Row(children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(color: context.sr.primaryTint, borderRadius: BorderRadius.circular(12)),
                          child: Icon(LucideIcons.bus, color: Theme.of(context).colorScheme.onPrimaryContainer),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(c.role.label(l), style: context.text.titleMedium),
                            if (c.schoolName != null) Text(c.schoolName!, style: context.text.bodySmall),
                          ]),
                        ),
                        Icon(LucideIcons.chevronRight, color: context.sr.textSecondary),
                      ]),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
