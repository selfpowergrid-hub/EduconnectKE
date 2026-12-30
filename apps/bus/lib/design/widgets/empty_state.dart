import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'illustrations.dart';

/// Friendly empty state: illustration, one sentence, one clear next action.
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.title, this.body, this.action, this.illustration});
  final String title;
  final String? body;
  final Widget? action;
  final Widget? illustration;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          illustration ?? const BusIllustration(width: 150),
          const SizedBox(height: 20),
          Text(title, textAlign: TextAlign.center, style: context.text.titleLarge),
          if (body != null) ...[
            const SizedBox(height: 8),
            Text(body!, textAlign: TextAlign.center, style: context.text.bodyMedium?.copyWith(color: context.sr.textSecondary)),
          ],
          if (action != null) ...[const SizedBox(height: 20), action!],
        ],
      ),
    );
  }
}
