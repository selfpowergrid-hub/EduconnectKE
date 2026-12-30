import 'dart:math' as math;

import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import '../tokens.dart';
import 'person_photo.dart';
import 'status.dart';

/// The crew app's main control: a large photo card (min 96 dp) that flips to a green tick with the
/// child's name when tapped. Long-press opens more options. Sound and vibration are up to the screen,
/// because only it knows whether the tap counted.
class StudentPhotoCard extends StatelessWidget {
  const StudentPhotoCard({
    super.key,
    required this.name,
    required this.checked,
    required this.onTap,
    this.photoPath,
    this.image,
    this.checkedLabel,
    this.onLongPress,
    this.caption,
    this.tone,
    this.dimmed = false,
    this.flag,
    this.size = 112,
  }) : assert(size >= SrTokens.crewPhotoCard);

  final String name;
  final bool checked;
  final String? photoPath;
  final ImageProvider? image;
  final String? checkedLabel;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;
  final double size;

  /// Status in words under the name, with its ring colour on the photo.
  final String? caption;
  final SrTone? tone;
  final bool dimmed;

  /// Screen-reader text for a small medical marker on the photo.
  final String? flag;

  @override
  Widget build(BuildContext context) {
    final p = context.sr;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final words = caption ?? (checked ? checkedLabel : null);
    return Semantics(
      button: true,
      selected: checked,
      label: [name, ?words, ?flag].join(', '),
      excludeSemantics: true,
      onTap: onTap,
      onLongPress: onLongPress,
      child: GestureDetector(
        onTap: onTap,
        onLongPress: onLongPress,
        child: SizedBox(
          width: size,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            AnimatedSwitcher(
              duration: reduceMotion ? Duration.zero : SrTokens.motionSlow,
              switchInCurve: Curves.easeOut,
              transitionBuilder: (child, anim) => AnimatedBuilder(
                animation: anim,
                child: child,
                builder: (context, c) => Transform(
                  alignment: Alignment.center,
                  transform: Matrix4.rotationY((1 - anim.value) * math.pi / 2),
                  child: c,
                ),
              ),
              child: checked
                  ? Container(
                      key: const ValueKey('checked'),
                      width: size,
                      height: size,
                      decoration: BoxDecoration(color: p.success, borderRadius: BorderRadius.circular(size * 0.26)),
                      child: Icon(LucideIcons.check, color: p.onPrimary, size: 48),
                    )
                  : Stack(key: const ValueKey('photo'), children: [
                      Opacity(
                        opacity: dimmed ? 0.4 : 1,
                        // A ring adds 6 on each side, so the photo shrinks to keep the card's size.
                        child: PersonPhoto(name: name, path: photoPath, image: image, tone: tone, size: tone == null ? size : size - 12),
                      ),
                      if (flag != null)
                        Positioned(
                          right: 6,
                          top: 6,
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: BoxDecoration(color: p.surface, shape: BoxShape.circle),
                            child: Icon(LucideIcons.heartPulse, size: 16, color: p.delayed),
                          ),
                        ),
                    ]),
            ),
            const SizedBox(height: 8),
            Text(
              name,
              maxLines: 2,
              textAlign: TextAlign.center,
              overflow: TextOverflow.ellipsis,
              style: context.text.labelMedium?.copyWith(color: checked ? p.successInk : p.text),
            ),
            if (caption != null) Text(caption!, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.labelSmall?.copyWith(color: p.textSecondary)),
          ]),
        ),
      ),
    );
  }
}
