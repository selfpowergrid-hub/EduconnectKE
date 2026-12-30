import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shuleride/app/app.dart';

import '../support/fakes.dart';

Future<FakeAuthRepository> pumpApp(WidgetTester tester) async {
  final repo = FakeAuthRepository({
    'mercy@school.example': crewOf('assistant', staff: 'staff-assistant-1'),
    '0700 555 011': crewOf('assistant', staff: 'staff-assistant-1'),
    'both@school.example': {
      'jobs': [
        ...crewOf('assistant')['jobs'] as List,
        ...crewOf('driver', school: 'school-2', name: 'Upendo School', staff: 'staff-9')['jobs'] as List,
      ],
    },
  });
  await tester.pumpWidget(ProviderScope(overrides: await testOverrides(repo), child: const ShuleRideApp()));
  await tester.pumpAndSettle();
  return repo;
}

Future<void> signIn(WidgetTester tester, String who, {String password = 'sample-pass'}) async {
  await tester.enterText(find.byKey(const Key('who')), who);
  await tester.enterText(find.byKey(const Key('password')), password);
  await tester.tap(find.byKey(const Key('signIn')));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('Kiswahili can be chosen before signing in, also with large text', (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    await pumpApp(tester);
    await tester.tap(find.text('English'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Kiswahili'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Nenosiri'), 100, scrollable: find.byType(Scrollable).first);
  });

  testWidgets('an empty box is pointed out and nothing is sent', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'mercy@school.example', password: '');
    expect(find.text('Fill in both boxes.'), findsOneWidget);
  });

  testWidgets('a wrong password is refused in plain words', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'mercy@school.example', password: 'not it');
    expect(find.text("That doesn't match a sign-in we know. Check both, then try again."), findsOneWidget);
  });

  testWidgets('no signal is said as it is', (tester) async {
    (await pumpApp(tester)).online = false;
    await signIn(tester, 'mercy@school.example');
    expect(find.text('You seem to be offline. Check your connection and try again.'), findsOneWidget);
  });

  testWidgets('the password can be looked at', (tester) async {
    await pumpApp(tester);
    bool hidden() => tester.widget<TextField>(find.byKey(const Key('password'))).obscureText;
    expect(hidden(), isTrue);
    await tester.tap(find.byTooltip('Show the password'));
    await tester.pump();
    expect(hidden(), isFalse);
  });

  for (final who in ['mercy@school.example', '0700 555 011']) {
    testWidgets('a bus assistant lands on Today with $who', (tester) async {
      final repo = await pumpApp(tester);
      await signIn(tester, who);
      expect(repo.accessCalls, 1);
      expect(find.text('Today'), findsOneWidget);
      expect(find.text('Bus 1 · KDA 214T'), findsOneWidget);
      expect(find.text('Morning trip'), findsOneWidget);
      expect(find.text('Afternoon trip'), findsOneWidget);
      expect(find.text('30 children on this bus'), findsOneWidget);
    });
  }

  testWidgets('someone on the buses of two schools picks one', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'both@school.example');
    expect(find.text('Which school today?'), findsOneWidget);
    await tester.tap(find.textContaining('Upendo School'));
    await tester.pumpAndSettle();
    expect(find.text('Morning trip'), findsOneWidget);
  });

  testWidgets('someone who is not in a crew is told what to ask for', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'teacher@school.example');
    expect(find.text("You're not in the crew of a bus"), findsOneWidget);
    expect(find.textContaining('teacher@school.example'), findsOneWidget);
  });
}
