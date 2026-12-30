import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/language.dart';
import '../../auth/auth_repository.dart';
import '../../auth/session.dart';
import '../../design/theme.dart';
import '../../design/widgets/illustrations.dart';
import '../../design/widgets/primary_action_bar.dart';
import '../../l10n/app_localizations.dart';
import '../common/info_screens.dart' show PrivacyPolicyLink;
import 'auth_error_text.dart';

/// The same email address or phone number, and password, as on the website of the school.
class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});

  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  final _who = TextEditingController();
  final _password = TextEditingController();
  AuthErrorKind? _error;
  bool _busy = false;
  bool _hidden = true;

  @override
  void dispose() {
    _who.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    final who = _who.text.trim();
    if (who.isEmpty || _password.text.isEmpty) {
      setState(() => _error = AuthErrorKind.incomplete);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authRepositoryProvider).signIn(who, _password.text);
      // The session finds out what they do; the router moves on when it knows.
    } on AuthFailure catch (e) {
      if (mounted) setState(() => _error = e.kind);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final busy = _busy || ref.watch(sessionProvider).status == SessionStatus.syncing;
    return Scaffold(
      body: SafeArea(
        child: AutofillGroup(
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              // Two lines when large text needs them.
              Wrap(alignment: WrapAlignment.spaceBetween, crossAxisAlignment: WrapCrossAlignment.center, runSpacing: 8, children: [
                Row(mainAxisSize: MainAxisSize.min, children: [
                  const LogoMark(),
                  const SizedBox(width: 12),
                  Flexible(child: Text(l.appName, style: context.text.titleLarge)),
                ]),
                TextButton.icon(
                  onPressed: () => showLanguageSheet(context),
                  icon: const Icon(LucideIcons.languages, size: 20),
                  label: Text(ref.watch(languageProvider) == 'sw' ? l.kiswahili : l.english, semanticsLabel: l.language),
                ),
              ]),
              const SizedBox(height: 40),
              Text(l.loginTitle, style: context.text.headlineMedium),
              const SizedBox(height: 8),
              Text(l.loginSubtitle, style: context.text.bodyMedium?.copyWith(color: context.sr.textSecondary)),
              const SizedBox(height: 28),
              TextField(
                key: const Key('who'),
                controller: _who,
                enabled: !busy,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.username],
                autocorrect: false,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(labelText: l.whoLabel),
              ),
              const SizedBox(height: 16),
              TextField(
                key: const Key('password'),
                controller: _password,
                enabled: !busy,
                obscureText: _hidden,
                autofillHints: const [AutofillHints.password],
                decoration: InputDecoration(
                  labelText: l.passwordLabel,
                  suffixIcon: IconButton(
                    tooltip: _hidden ? l.showPassword : l.hidePassword,
                    onPressed: () => setState(() => _hidden = !_hidden),
                    icon: Icon(_hidden ? LucideIcons.eye : LucideIcons.eyeOff),
                  ),
                ),
                onSubmitted: (_) => _signIn(),
              ),
              if (_error != null) ...[
                const SizedBox(height: 16),
                Semantics(liveRegion: true, child: Text(_error!.message(l), style: context.text.bodyMedium?.copyWith(color: context.sr.alertInk, fontWeight: FontWeight.w600))),
              ],
              const SizedBox(height: 24),
              Text(l.forgotPassword, style: context.text.bodySmall),
              const SizedBox(height: 12),
              Text(l.privacyNote, style: context.text.labelSmall),
              const PrivacyPolicyLink(),
            ],
          ),
        ),
      ),
      bottomNavigationBar: PrimaryActionBar(
        child: FilledButton(key: const Key('signIn'), onPressed: busy ? null : _signIn, child: Text(busy ? l.checking : l.signIn)),
      ),
    );
  }
}
