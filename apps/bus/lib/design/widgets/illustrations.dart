import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import '../tokens.dart';

/// Friendly school bus used in empty states and the parent home card.
class BusIllustration extends StatelessWidget {
  const BusIllustration({super.key, this.width = 120});
  final double width;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: CustomPaint(size: Size(width, width * 0.6), painter: _BusPainter(context.sr)),
    );
  }
}

class _BusPainter extends CustomPainter {
  _BusPainter(this.p);
  final SrPalette p;

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 160;
    canvas.scale(k);
    final fill = Paint();
    RRect rr(double x, double y, double w, double h, double r) => RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r));
    canvas.drawOval(const Rect.fromLTWH(16, 80, 128, 12), fill..color = p.surfaceMuted);
    canvas.drawRRect(rr(22, 22, 112, 52, 14), fill..color = p.accent);
    fill.color = p.primaryTint;
    for (final x in [32.0, 58.0, 84.0]) {
      canvas.drawRRect(rr(x, 31, 20, 16, 4), fill);
    }
    canvas.drawRRect(rr(110, 31, 16, 26, 4), fill);
    canvas.drawRect(const Rect.fromLTWH(22, 56, 112, 5), fill..color = p.primary);
    for (final x in [48.0, 112.0]) {
      canvas.drawCircle(Offset(x, 76), 9, fill..color = p.text);
      canvas.drawCircle(Offset(x, 76), 3.5, fill..color = p.surfaceMuted);
    }
  }

  @override
  bool shouldRepaint(_BusPainter old) => old.p != p;
}

/// ShuleRide mark: rounded bus front in sunrise amber on school green. The same picture as the icon
/// of the app.
class LogoMark extends StatelessWidget {
  const LogoMark({super.key, this.size = 40});
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: CustomPaint(size: Size.square(size), painter: _MarkPainter(context.sr)));
}

class _MarkPainter extends CustomPainter {
  _MarkPainter(this.p);
  final SrPalette p;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 40);
    void box(double x, double y, double w, double h, double r, Color color) =>
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r)), Paint()..color = color);
    box(0, 0, 40, 40, 12, p.primary);
    box(9, 8, 22, 22, 6, p.accent);
    box(12, 11, 16, 8, 2.5, p.primaryTint);
    for (final x in [14.5, 25.5]) {
      canvas.drawCircle(Offset(x, 24.5), 1.8, Paint()..color = p.primary);
      box(x == 14.5 ? 11 : 24, 30, 5, 3.5, 1.5, p.accent);
    }
  }

  @override
  bool shouldRepaint(_MarkPainter old) => old.p != p;
}
