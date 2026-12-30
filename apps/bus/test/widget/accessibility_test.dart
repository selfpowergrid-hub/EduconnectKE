import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../support/trip_fakes.dart';
import 'crew_trip_test.dart' as crew;
import 'login_flow_test.dart' as login;

/// Everything that can be pressed is at least 48 px and has a name for a screen reader, and every
/// text can be read against what is behind it (WCAG AA).
Future<void> check(WidgetTester tester, String screen) async {
  for (final rule in [androidTapTargetGuideline, labeledTapTargetGuideline, textContrastGuideline]) {
    final result = await rule.evaluate(tester);
    if (!result.passed) fail('$screen: ${rule.description}\n${result.reason}');
  }
}

void main() {
  for (final brightness in Brightness.values) {
    void screens(String name, Future<void> Function(WidgetTester) body) => testWidgets('$name (${brightness.name})', (tester) async {
          final semantics = tester.ensureSemantics();
          tester.platformDispatcher.platformBrightnessTestValue = brightness;
          addTearDown(tester.platformDispatcher.clearAllTestValues);
          await body(tester);
          semantics.dispose();
        });

    screens('signing in', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await login.pumpApp(tester);
      await check(tester, 'sign in');
      await login.signIn(tester, 'both@school.example', password: 'not it');
      await check(tester, 'wrong password');
      await login.signIn(tester, 'both@school.example');
      await check(tester, 'choose a school');
    });

    screens('a morning trip', (tester) async {
      final app = await crew.open(tester, FakeTripServer(demoDay(absent: ['child-4'])));
      await check(tester, 'today');
      await app.tap('Start trip');
      await check(tester, 'before the trip');
      await app.tap('Start trip');
      await check(tester, 'at a stop');
      await app.child('Amani Kiptoo');
      await check(tester, 'one child on board');
      await tester.tap(find.widgetWithText(FilledButton, 'Next stop'));
      await app.settle();
      await check(tester, 'a child is missing');
    });

    screens('a phone without a screen lock', (tester) async {
      final app = await crew.open(tester, FakeTripServer(demoDay()), locked: false);
      await check(tester, 'screen lock');
      await app.settle();
    });
  }
}
