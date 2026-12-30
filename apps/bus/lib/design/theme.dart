import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'tokens.dart';

/// ShuleRide colours that Material's ColorScheme has no slot for (status colours, tint, accent).
/// Read with `context.sr`.
@immutable
class SrColors extends ThemeExtension<SrColors> {
  const SrColors(this.p);
  final SrPalette p;

  @override
  SrColors copyWith({SrPalette? p}) => SrColors(p ?? this.p);

  @override
  SrColors lerp(SrColors? other, double t) => t < 0.5 ? this : (other ?? this);
}

extension SrThemeX on BuildContext {
  SrPalette get sr => Theme.of(this).extension<SrColors>()!.p;
  TextTheme get text => Theme.of(this).textTheme;
}

ThemeData buildTheme(Brightness brightness) {
  final p = brightness == Brightness.dark ? SrTokens.dark : SrTokens.light;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: p.primary,
    onPrimary: p.onPrimary,
    primaryContainer: p.primaryTint,
    onPrimaryContainer: brightness == Brightness.dark ? p.text : const Color(0xFF0B5341),
    secondary: p.accent,
    onSecondary: p.onAccent,
    error: p.alertInk,
    onError: Colors.white,
    surface: p.surface,
    onSurface: p.text,
    onSurfaceVariant: p.textSecondary,
    surfaceContainerHighest: p.surfaceMuted,
    outline: p.border,
    outlineVariant: p.border,
  );

  // Sizes 12/14/16/20/24/32, weights 400 and 600 only. Body text is 16 on mobile.
  TextStyle s(double size, {bool strong = false, Color? color}) => TextStyle(
        fontFamily: SrTokens.fontFamily,
        fontSize: size,
        fontWeight: strong ? FontWeight.w600 : FontWeight.w400,
        height: size >= 24 ? 1.2 : 1.4,
        color: color ?? p.text,
      );
  final text = TextTheme(
    displaySmall: s(32, strong: true),
    headlineMedium: s(24, strong: true),
    titleLarge: s(20, strong: true),
    titleMedium: s(16, strong: true),
    bodyLarge: s(16),
    bodyMedium: s(16),
    bodySmall: s(14, color: p.textSecondary),
    labelLarge: s(16, strong: true),
    labelMedium: s(14, strong: true),
    labelSmall: s(12, color: p.textSecondary),
  );

  final radius = BorderRadius.circular(SrTokens.radiusCard);
  final inputRadius = BorderRadius.circular(SrTokens.radiusInput);
  const minButton = Size(SrTokens.minTouchTarget, 56);

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: p.background,
    fontFamily: SrTokens.fontFamily,
    textTheme: text,
    extensions: [SrColors(p)],
    materialTapTargetSize: MaterialTapTargetSize.padded,
    visualDensity: VisualDensity.standard,
    splashFactory: InkSparkle.splashFactory,
    appBarTheme: AppBarTheme(
      backgroundColor: p.background,
      foregroundColor: p.text,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: s(20, strong: true),
      systemOverlayStyle: brightness == Brightness.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
    ),
    cardTheme: CardThemeData(
      color: p.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: radius, side: BorderSide(color: p.border)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: minButton,
        backgroundColor: p.primary,
        foregroundColor: p.onPrimary,
        disabledBackgroundColor: p.surfaceMuted,
        disabledForegroundColor: p.textSecondary,
        textStyle: s(16, strong: true),
        shape: RoundedRectangleBorder(borderRadius: radius),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: minButton,
        foregroundColor: p.primary,
        side: BorderSide(color: p.border, width: 1.5),
        textStyle: s(16, strong: true),
        shape: RoundedRectangleBorder(borderRadius: radius),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(SrTokens.minTouchTarget, SrTokens.minTouchTarget),
        foregroundColor: p.primary,
        textStyle: s(16, strong: true),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      hintStyle: s(16, color: p.textSecondary),
      border: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: p.border)),
      enabledBorder: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: p.border)),
      focusedBorder: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: p.primary, width: 2)),
      errorBorder: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: p.alert)),
      focusedErrorBorder: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: p.alert, width: 2)),
      errorStyle: s(14, color: p.alertInk),
      errorMaxLines: 3,
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: p.text,
      contentTextStyle: s(16, color: p.background),
      // The message is light in dark mode, where amber would be hard to read.
      actionTextColor: brightness == Brightness.dark ? SrTokens.light.primary : p.accent,
      shape: RoundedRectangleBorder(borderRadius: radius),
    ),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: p.surface, modalBackgroundColor: p.surface, surfaceTintColor: Colors.transparent),
    dialogTheme: DialogThemeData(titleTextStyle: s(20, strong: true), contentTextStyle: s(16), backgroundColor: p.surface),
    // Material would otherwise pick amber, our accent for the bus, for what is selected.
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: p.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      indicatorColor: p.primaryTint,
      iconTheme: WidgetStateProperty.resolveWith((states) =>
          IconThemeData(size: SrTokens.icon, color: states.contains(WidgetState.selected) ? scheme.onPrimaryContainer : p.textSecondary)),
      labelTextStyle: WidgetStateProperty.resolveWith((states) =>
          s(12, strong: states.contains(WidgetState.selected), color: states.contains(WidgetState.selected) ? p.text : p.textSecondary)),
    ),
    badgeTheme: BadgeThemeData(backgroundColor: p.alertInk, textColor: brightness == Brightness.dark ? p.background : Colors.white),
    chipTheme: ChipThemeData(
      backgroundColor: p.surface,
      selectedColor: p.primaryTint,
      checkmarkColor: scheme.onPrimaryContainer,
      side: WidgetStateBorderSide.resolveWith((states) => BorderSide(color: states.contains(WidgetState.selected) ? p.primary : p.border, width: 1.5)),
      labelStyle: s(14, strong: true),
      secondaryLabelStyle: s(14, strong: true, color: scheme.onPrimaryContainer),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(SrTokens.radiusPill)),
    ),
    datePickerTheme: DatePickerThemeData(rangeSelectionBackgroundColor: p.primaryTint, backgroundColor: p.surface, surfaceTintColor: Colors.transparent),
    dividerTheme: DividerThemeData(color: p.border, space: 1, thickness: 1),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
    }),
  );
}
