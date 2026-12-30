import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../data/local_cache.dart';
import '../design/theme.dart';
import '../l10n/app_localizations.dart';

/// "en" or "sw". Follows the phone until the person chooses one here. The choice belongs to the phone,
/// so it stays after signing out.
class LanguageController extends Notifier<String> {
  static const _key = 'sr.language';

  @override
  String build() {
    final chosen = ref.watch(sharedPreferencesProvider).getString(_key);
    if (chosen != null) return chosen;
    return WidgetsBinding.instance.platformDispatcher.locale.languageCode == 'sw' ? 'sw' : 'en';
  }

  void choose(String code) {
    state = code;
    ref.read(sharedPreferencesProvider).setString(_key, code);
  }
}

final languageProvider = NotifierProvider<LanguageController, String>(LanguageController.new);

/// Both languages, each in its own name. For a menu, a card or the sign-in page.
class LanguageTiles extends ConsumerWidget {
  const LanguageTiles({super.key, this.onChosen});
  final VoidCallback? onChosen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final now = ref.watch(languageProvider);
    return Column(mainAxisSize: MainAxisSize.min, children: [
      for (final (code, name) in [('en', l.english), ('sw', l.kiswahili)])
        ListTile(
          title: Text(name),
          selected: now == code,
          selectedColor: context.sr.text,
          trailing: now == code ? Icon(LucideIcons.check, color: context.sr.primary) : null,
          onTap: () {
            ref.read(languageProvider.notifier).choose(code);
            onChosen?.call();
          },
        ),
    ]);
  }
}

Future<void> showLanguageSheet(BuildContext context) => showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(child: LanguageTiles(onChosen: () => Navigator.pop(context))),
    );
