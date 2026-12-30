import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Safety confirmations use hold-to-confirm: [onConfirmed] fires only after a continuous press of
/// [duration], so a stray tap can never confirm "the bus is empty".
class HoldToConfirm extends StatefulWidget {
  const HoldToConfirm({
    super.key,
    required this.label,
    required this.doneLabel,
    required this.onConfirmed,
    this.duration = const Duration(milliseconds: 1500),
    this.enabled = true,
    this.color,
  });
  final String label;
  final String doneLabel;
  final VoidCallback onConfirmed;
  final Duration duration;
  final bool enabled;

  /// Defaults to the primary colour; red for an emergency.
  final Color? color;

  @override
  State<HoldToConfirm> createState() => _HoldToConfirmState();
}

class _HoldToConfirmState extends State<HoldToConfirm> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: widget.duration)
    ..addStatusListener((s) {
      if (s == AnimationStatus.completed && !_done) {
        setState(() => _done = true);
        HapticFeedback.heavyImpact();
        widget.onConfirmed();
      }
    });
  bool _done = false;

  void _start() {
    if (!_done && widget.enabled) _c.forward();
  }

  void _cancel() {
    if (!_done) _c.reverse();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = context.sr;
    final main = widget.enabled ? widget.color ?? p.primary : p.idle;
    return Semantics(
      button: true,
      enabled: widget.enabled,
      excludeSemantics: true,
      label: _done ? widget.doneLabel : widget.label,
      // Raw pointer events: the hold starts the instant a finger lands and stops the instant it lifts.
      child: Listener(
        onPointerDown: (_) => _start(),
        onPointerUp: (_) => _cancel(),
        onPointerCancel: (_) => _cancel(),
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) => Container(
            height: 64,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: _done ? p.successInk : (widget.enabled ? p.surface : p.surfaceMuted),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: _done ? p.successInk : (widget.enabled ? main : p.border), width: 2),
            ),
            child: Stack(children: [
              FractionallySizedBox(widthFactor: _c.value, child: Container(color: main.withValues(alpha: 0.16))),
              Center(
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  if (_done) ...[Icon(LucideIcons.check, color: p.onPrimary), const SizedBox(width: 8)],
                  Flexible(
                    child: Text(
                      _done ? widget.doneLabel : widget.label,
                      textAlign: TextAlign.center,
                      style: context.text.labelLarge?.copyWith(color: _done ? p.onPrimary : (widget.enabled ? main : p.textSecondary)),
                    ),
                  ),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
