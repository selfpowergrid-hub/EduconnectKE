// The colours and sizes of the app.
// ignore_for_file: public_member_api_docs

import 'package:flutter/painting.dart';

class SrPalette {
  const SrPalette({
    required this.primary,
    required this.onPrimary,
    required this.primaryTint,
    required this.accent,
    required this.onAccent,
    required this.success,
    required this.delayed,
    required this.alert,
    required this.idle,
    required this.successInk,
    required this.delayedInk,
    required this.alertInk,
    required this.background,
    required this.surface,
    required this.surfaceMuted,
    required this.text,
    required this.textSecondary,
    required this.border,
  });

  final Color primary;
  final Color onPrimary;
  final Color primaryTint;
  final Color accent;
  final Color onAccent;
  final Color success;
  final Color delayed;
  final Color alert;
  final Color idle;
  final Color successInk;
  final Color delayedInk;
  final Color alertInk;
  final Color background;
  final Color surface;
  final Color surfaceMuted;
  final Color text;
  final Color textSecondary;
  final Color border;
}

abstract final class SrTokens {
  static const light = SrPalette(
    primary: Color(0xFF0F6E56),
    onPrimary: Color(0xFFFFFFFF),
    primaryTint: Color(0xFFE1F5EE),
    accent: Color(0xFFEF9F27),
    onAccent: Color(0xFF1F1F1D),
    success: Color(0xFF1D9E75),
    delayed: Color(0xFFBA7517),
    alert: Color(0xFFE24B4A),
    idle: Color(0xFF888780),
    successInk: Color(0xFF0F6E56),
    delayedInk: Color(0xFF8A5410),
    alertInk: Color(0xFFB93230),
    background: Color(0xFFFAFAF7),
    surface: Color(0xFFFFFFFF),
    surfaceMuted: Color(0xFFF3F2EE),
    text: Color(0xFF1F1F1D),
    textSecondary: Color(0xFF5F5E5A),
    border: Color(0xFFE6E4DD),
  );

  static const dark = SrPalette(
    primary: Color(0xFF3FB894),
    onPrimary: Color(0xFF05261D),
    primaryTint: Color(0xFF12352B),
    accent: Color(0xFFF2B04E),
    onAccent: Color(0xFF1F1F1D),
    success: Color(0xFF3FBF8F),
    delayed: Color(0xFFE0A04A),
    alert: Color(0xFFF2726F),
    idle: Color(0xFFA6A59F),
    successInk: Color(0xFF3FBF8F),
    delayedInk: Color(0xFFE0A04A),
    alertInk: Color(0xFFF2726F),
    background: Color(0xFF121211),
    surface: Color(0xFF1C1C1A),
    surfaceMuted: Color(0xFF252523),
    text: Color(0xFFF2F1ED),
    textSecondary: Color(0xFFB4B2AB),
    border: Color(0xFF34332F),
  );

  static const fontFamily = 'Plus Jakarta Sans';
  static const fontSizes = <double>[12, 14, 16, 20, 24, 32];

  static const radiusInput = 8.0;
  static const radiusCard = 12.0;
  static const radiusPill = 999.0;

  static const spaceUnit = 4.0;
  static const screenPadding = 16.0;

  static const minTouchTarget = 48.0;
  static const crewPhotoCard = 96.0;
  static const icon = 24.0;
  static const iconSmall = 20.0;

  static const motionFast = Duration(milliseconds: 150);
  static const motionBase = Duration(milliseconds: 200);
  static const motionSlow = Duration(milliseconds: 250);
}
