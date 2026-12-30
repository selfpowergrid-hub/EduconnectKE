import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shuleride/design/theme.dart';
import 'package:shuleride/design/widgets/hold_to_confirm.dart';
import 'package:shuleride/design/widgets/student_photo_card.dart';

Widget host(Widget child) => ProviderScope(
      child: MaterialApp(theme: buildTheme(Brightness.light), home: Scaffold(body: Center(child: child))),
    );

void main() {
  testWidgets('photo card is at least 96 dp and flips to a tick when tapped', (tester) async {
    var checked = false;
    await tester.pumpWidget(host(StatefulBuilder(
      builder: (context, setState) => StudentPhotoCard(
        name: 'Amani Kiptoo',
        checked: checked,
        checkedLabel: 'Boarded',
        onTap: () => setState(() => checked = !checked),
      ),
    )));
    expect(tester.getSize(find.byType(StudentPhotoCard)).width, greaterThanOrEqualTo(96));
    expect(find.byKey(const ValueKey('photo')), findsOneWidget);

    await tester.tap(find.byType(StudentPhotoCard));
    await tester.pumpAndSettle();
    expect(checked, isTrue);
    expect(find.byKey(const ValueKey('checked')), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('Amani Kiptoo, Boarded')), findsOneWidget);
  });

  testWidgets('hold-to-confirm ignores a tap and fires after a full hold', (tester) async {
    var confirmed = 0;
    await tester.pumpWidget(host(SizedBox(
      width: 320,
      child: HoldToConfirm(label: 'Hold to confirm', doneLabel: 'Confirmed', onConfirmed: () => confirmed++),
    )));

    await tester.tap(find.byType(HoldToConfirm));
    await tester.pumpAndSettle();
    expect(confirmed, 0, reason: 'a quick tap must never confirm a safety check');

    final gesture = await tester.startGesture(tester.getCenter(find.byType(HoldToConfirm)));
    await tester.pump(); // first frame starts the hold animation's clock
    await tester.pump(const Duration(milliseconds: 700));
    expect(confirmed, 0);
    await tester.pump(const Duration(milliseconds: 900));
    await gesture.up();
    await tester.pumpAndSettle();
    expect(confirmed, 1);
    expect(find.text('Confirmed'), findsOneWidget);
  });
}
