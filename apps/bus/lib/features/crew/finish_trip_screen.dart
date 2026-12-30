import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../design/theme.dart';
import '../../design/widgets/empty_state.dart';
import '../../design/widgets/hold_to_confirm.dart';
import '../../design/widgets/primary_action_bar.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/logic.dart';
import '../../trip/models.dart';
import '../../trip/trip_controller.dart';
import 'crew_data.dart';
import 'trip_screen.dart' show SyncPill;
import 'trip_sheets.dart';

/// Ending a trip: everyone off, the walk to the back of the bus, then press and hold.
/// Each step opens only when the one before is done.
class FinishTripScreen extends ConsumerStatefulWidget {
  const FinishTripScreen({super.key});

  @override
  ConsumerState<FinishTripScreen> createState() => _FinishTripScreenState();
}

class _FinishTripScreenState extends ConsumerState<FinishTripScreen> {
  bool _walked = false;

  /// The trip this screen opened with, so its result still shows once it has ended.
  String? _key;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final trips = ref.watch(tripsProvider);
    final ctl = ref.read(tripsProvider.notifier);
    _key ??= trips.active?.key;
    final r = trips.records.where((x) => x.key == _key).firstOrNull;
    final plan = r == null ? null : ctl.planFor(r, ref.watch(crewDayProvider).value);
    if (r == null || plan == null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(child: EmptyState(title: l.tripEnded, action: FilledButton(onPressed: () => context.go(Routes.crew), child: Text(l.backToToday)))),
      );
    }
    final status = childStatuses(r);
    if (!r.active) return _Done(record: r, plan: plan, status: status, trips: trips);

    final children = plan.students ?? const <Student>[];
    final stillOn = [for (final s in children) if (status[s.id] == ChildStatus.onBoard) s];
    final never = [for (final s in children) if (status[s.id] == ChildStatus.expected) s];
    final onBoard = plan.recordsChildren ? status.values.where((s) => s == ChildStatus.onBoard).length : r.onBoardOnServer;
    final everyoneOff = onBoard == 0;
    if (!everyoneOff) _walked = false; // a child is back on the list, so walk through again
    final ready = canEndTrip(onBoard: onBoard, walkedThrough: _walked && everyoneOff);

    return Scaffold(
      appBar: AppBar(title: Text(l.finishTitle)),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(16), children: [
          _Step(
            number: 1,
            done: everyoneOff,
            problem: !everyoneOff,
            title: everyoneOff || !plan.recordsChildren ? l.finishStepOff : l.finishStillOn(stillOn.length),
            child: everyoneOff
                ? null
                : !plan.recordsChildren
                    ? Text(l.driverStillOn(onBoard))
                    : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        for (final s in stillOn)
                          Padding(
                            padding: const EdgeInsets.only(top: 12),
                            child: ChildQuestion(student: s, answers: [
                              (
                                l.gotOff,
                                () async {
                                  final out = ctl.tap(r, plan, s, method: EventMethod.manual);
                                  if (!out.needsConfirm) return;
                                  final stop = r.type == TripType.morning ? null : placesFor(plan, r.type).where((p) => p.stopId == s.dropoffStopId).firstOrNull?.name;
                                  if (await confirmFarDropoff(context, s, stop)) ctl.tap(r, plan, s, confirmed: true, method: EventMethod.manual);
                                }
                              ),
                              (l.neverBoarded, () => ctl.undo(r, latestEvents(r.events)[s.id]!.id)),
                            ]),
                          ),
                      ]),
          ),
          if (never.isNotEmpty) ...[
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(l.neverMarked(never.length), style: context.text.titleMedium),
                  for (final s in never)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: ChildQuestion(student: s, answers: [(l.markAbsent, () => ctl.markAbsent(r, s))]),
                    ),
                ]),
              ),
            ),
          ],
          const SizedBox(height: 12),
          _Step(
            number: 2,
            done: _walked && everyoneOff,
            title: l.finishStepWalk,
            enabled: everyoneOff,
            onTap: everyoneOff ? () => setState(() => _walked = !_walked) : null,
          ),
          const SizedBox(height: 12),
          _Step(number: 3, done: false, title: l.finishStepHold, enabled: ready),
        ]),
      ),
      bottomNavigationBar: PrimaryActionBar(
        child: HoldToConfirm(
          key: ValueKey(ready),
          enabled: ready,
          label: l.holdToEnd,
          doneLabel: l.tripEnded,
          onConfirmed: () => ctl.end(r, walkedThrough: _walked),
        ),
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.number, required this.done, required this.title, this.problem = false, this.enabled = true, this.child, this.onTap});
  final int number;
  final bool done;
  final bool problem;
  final bool enabled;
  final String title;
  final Widget? child;

  /// Set when the step is ticked by hand.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.sr;
    final colour = done ? p.success : (problem ? p.alert : (enabled ? p.primary : p.idle));
    final body = Padding(
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: done ? colour : Colors.transparent, shape: BoxShape.circle, border: Border.all(color: colour, width: 2)),
            child: done
                ? Icon(LucideIcons.check, color: p.onPrimary, size: 20)
                : Text('$number', style: context.text.titleMedium?.copyWith(color: colour)),
          ),
          const SizedBox(width: 12),
          Expanded(child: Text(title, style: context.text.titleMedium?.copyWith(color: enabled ? null : p.textSecondary))),
        ]),
        ?child,
      ]),
    );
    return Card(
      clipBehavior: Clip.antiAlias,
      child: onTap == null
          ? body
          : Semantics(label: title, checked: done, button: true, excludeSemantics: true, onTap: onTap, child: InkWell(onTap: onTap, child: body)),
    );
  }
}

class _Done extends StatelessWidget {
  const _Done({required this.record, required this.plan, required this.status, required this.trips});
  final TripRecord record;
  final CrewDay plan;
  final Map<String, ChildStatus> status;
  final TripsState trips;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final rode = status.values.where((s) => s == ChildStatus.dropped).length;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            child: EmptyState(
              illustration: Icon(LucideIcons.circleCheck, size: 96, color: context.sr.success),
              title: l.doneTitle,
              body: [
                if (plan.recordsChildren) record.type == TripType.morning ? l.doneMorning(rode) : l.doneAfternoon(rode),
                l.doneDriver,
                if (record.waiting > 0) l.doneSending,
              ].join('\n\n'),
              action: SyncPill(trips: trips),
            ),
          ),
        ),
      ),
      bottomNavigationBar: PrimaryActionBar(child: FilledButton(onPressed: () => context.go(Routes.crew), child: Text(l.backToToday))),
    );
  }
}
