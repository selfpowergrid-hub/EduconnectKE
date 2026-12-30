import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// One primary action per screen, pinned to the bottom within thumb reach.
class PrimaryActionBar extends StatelessWidget {
  const PrimaryActionBar({super.key, required this.child, this.above});
  final Widget child;
  final Widget? above;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).scaffoldBackgroundColor,
        border: Border(top: BorderSide(color: context.sr.border)),
      ),
      padding: EdgeInsets.fromLTRB(16, 12, 16, 12 + MediaQuery.viewPaddingOf(context).bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (above != null) ...[above!, const SizedBox(height: 8)],
        child,
      ]),
    );
  }
}
