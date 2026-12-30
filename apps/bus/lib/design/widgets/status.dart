import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

enum SrTone { success, delayed, alert, idle }

extension SrToneColor on SrTone {
  Color color(BuildContext context) => switch (this) {
        SrTone.success => context.sr.success,
        SrTone.delayed => context.sr.delayed,
        SrTone.alert => context.sr.alert,
        SrTone.idle => context.sr.idle,
      };

  /// For words in this colour: dark enough to read.
  Color ink(BuildContext context) => switch (this) {
        SrTone.success => context.sr.successInk,
        SrTone.delayed => context.sr.delayedInk,
        SrTone.alert => context.sr.alertInk,
        SrTone.idle => context.sr.textSecondary,
      };

  IconData get icon => switch (this) {
        SrTone.success => LucideIcons.circleCheck,
        SrTone.delayed => LucideIcons.clock,
        SrTone.alert => LucideIcons.triangleAlert,
        SrTone.idle => LucideIcons.circleParking,
      };
}

/// Something the reader should know before anything else on the screen.
class NoticeCard extends StatelessWidget {
  const NoticeCard({super.key, required this.icon, required this.title, required this.body});
  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(icon, color: SrTone.delayed.color(context)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: context.text.titleMedium),
                  const SizedBox(height: 4),
                  Text(body, style: context.text.bodyMedium),
                ]),
              ),
            ]),
          ),
        ),
      );
}

/// Status is never colour alone: a pill always has an icon and a plain-words label.
class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.tone, required this.label, this.icon});
  final SrTone tone;
  final String label;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = tone.color(context);
    final fg = tone.ink(context);
    return Container(
      constraints: const BoxConstraints(minHeight: 30),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.13), borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon ?? tone.icon, size: 16, color: fg, semanticLabel: null),
        const SizedBox(width: 6),
        Flexible(child: Text(label, style: context.text.labelMedium?.copyWith(color: fg))),
      ]),
    );
  }
}

/// Small coloured dot with a text label beside it, for compact rows.
class StatusDot extends StatelessWidget {
  const StatusDot({super.key, required this.tone, required this.label});
  final SrTone tone;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 10, height: 10, decoration: BoxDecoration(color: tone.color(context), shape: BoxShape.circle)),
      const SizedBox(width: 8),
      Flexible(child: Text(label, style: context.text.bodySmall)),
    ]);
  }
}
