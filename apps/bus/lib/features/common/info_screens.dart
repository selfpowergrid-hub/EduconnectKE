import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/language.dart';
import '../../auth/session.dart';
import '../../config/env.dart';
import '../../design/theme.dart';
import '../../design/widgets/empty_state.dart';
import '../../design/widgets/illustrations.dart';
import '../../design/widgets/primary_action_bar.dart';
import '../../design/widgets/skeleton.dart';
import '../../l10n/app_localizations.dart';
import 'phone_services.dart';

/// Opens the full privacy policy in the browser. Nothing until its address is set (PRIVACY_URL).
class PrivacyPolicyLink extends ConsumerWidget {
  const PrivacyPolicyLink({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (Env.privacyUrl.isEmpty) return const SizedBox.shrink();
    final page = Uri.parse(Env.privacyUrl).replace(queryParameters: {'lang': ref.watch(languageProvider)});
    return Align(
      alignment: Alignment.centerLeft,
      child: TextButton.icon(
        onPressed: () => ref.read(phoneServicesProvider).openPage('$page'),
        icon: const Icon(LucideIcons.externalLink, size: 18),
        label: Text(AppLocalizations.of(context).privacyFull),
      ),
    );
  }
}

/// Shown while sign-in state and roles resolve: logo and skeleton, never a blank screen.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const LogoMark(),
            const SizedBox(height: 40),
            const Skeleton(width: 220, height: 28),
            const SizedBox(height: 24),
            const SkeletonList(count: 3),
          ]),
        ),
      ),
    );
  }
}

class _IconBadge extends StatelessWidget {
  const _IconBadge(this.icon);
  final IconData icon;

  @override
  Widget build(BuildContext context) => Container(
        width: 72,
        height: 72,
        decoration: BoxDecoration(color: context.sr.primaryTint, borderRadius: BorderRadius.circular(20)),
        child: Icon(icon, size: 34, color: Theme.of(context).colorScheme.onPrimaryContainer),
      );
}

class NotRegisteredScreen extends ConsumerWidget {
  const NotRegisteredScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final who = ref.watch(sessionProvider).user?.email;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: EmptyState(
            illustration: const _IconBadge(LucideIcons.userX),
            title: l.notRegisteredTitle,
            body: l.notRegisteredBody(who ?? ''),
          ),
        ),
      ),
      bottomNavigationBar: PrimaryActionBar(
        child: OutlinedButton(onPressed: () => ref.read(sessionProvider.notifier).signOut(), child: Text(l.signOut)),
      ),
    );
  }
}

/// Signed in, but the person's roles could not be read (usually the first sign-in without signal).
class AccessErrorScreen extends ConsumerWidget {
  const AccessErrorScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final session = ref.read(sessionProvider.notifier);
    return Scaffold(
      body: SafeArea(
        child: Center(child: EmptyState(illustration: const _IconBadge(LucideIcons.cloudOff), title: l.errorAccessTitle, body: l.errorNetwork)),
      ),
      bottomNavigationBar: PrimaryActionBar(
        above: TextButton(onPressed: session.signOut, child: Text(l.signOut)),
        child: FilledButton(onPressed: session.retry, child: Text(l.retry)),
      ),
    );
  }
}
