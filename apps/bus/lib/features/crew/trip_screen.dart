import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../design/theme.dart';
import '../../design/widgets/empty_state.dart';
import '../../design/widgets/primary_action_bar.dart';
import '../../design/widgets/skeleton.dart';
import '../../design/widgets/status.dart';
import '../../design/widgets/student_photo_card.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/location.dart';
import '../../trip/logic.dart';
import '../../trip/models.dart';
import '../../trip/trip_controller.dart';
import '../../util/time.dart';
import '../common/messages.dart';
import '../common/phone_services.dart';
import 'crew_data.dart';
import 'trip_sheets.dart';

/// The main working screen: the next stop, the children at it, and a running count. Made for one
/// hand, standing in a moving bus. Drivers get the same screen without the children.
class TripScreen extends ConsumerStatefulWidget {
  const TripScreen({super.key});

  @override
  ConsumerState<TripScreen> createState() => _TripScreenState();
}

class _TripScreenState extends ConsumerState<TripScreen> {
  bool _showAll = false;
  bool _asking = false;
  bool _warned = false;
  Timer? _clock;

  @override
  void initState() {
    super.initState();
    // Keeps the minutes fresh, and the count on a phone that only follows the trip.
    _clock = Timer.periodic(const Duration(seconds: 20), (_) {
      if (!mounted) return;
      setState(() {});
      if (ref.read(tripsProvider).active?.sharing == false) unawaited(ref.read(crewDayProvider.notifier).refresh());
    });
  }

  @override
  void dispose() {
    _clock?.cancel();
    super.dispose();
  }

  TripController get _ctl => ref.read(tripsProvider.notifier);

  void _problem(String message) {
    HapticFeedback.vibrate();
    unawaited(ref.read(phoneServicesProvider).problemSound());
    showMessage(context, message);
  }

  void _done(TripRecord r, TripEvent e, String message) {
    HapticFeedback.mediumImpact();
    unawaited(ref.read(phoneServicesProvider).okSound());
    final l = AppLocalizations.of(context);
    showMessage(context, message, actionLabel: l.undo, onAction: () => _ctl.undo(r, e.id));
  }

  Future<void> _tap(TripRecord r, CrewDay plan, Student s) async {
    final l = AppLocalizations.of(context);
    var out = _ctl.tap(r, plan, s);
    if (out.needsConfirm) {
      final stopId = r.type == TripType.morning ? null : s.dropoffStopId;
      final stop = stopId == null ? null : placesFor(plan, r.type).firstWhere((p) => p.stopId == stopId).name;
      if (!await confirmFarDropoff(context, s, stop) || !mounted) return;
      out = _ctl.tap(r, plan, s, confirmed: true);
    }
    switch (out.result) {
      case TapResult.tooSoon:
        _problem(l.tooSoon(s.shortName));
      case TapResult.alreadyOff:
        _problem(l.alreadyOff(s.shortName));
      case TapResult.board when out.event != null:
        _done(r, out.event!, l.isOnBoard(s.shortName));
      case TapResult.alight when out.event != null:
        _done(r, out.event!, l.isOff(s.shortName));
      case _:
        break;
    }
  }

  Future<void> _hold(TripRecord r, Student s, ChildStatus status) async {
    HapticFeedback.selectionClick();
    final l = AppLocalizations.of(context);
    final latest = latestEvents(r.events)[s.id];
    final action = await showChildSheet(context, s, status: status, latest: latest);
    if (!mounted) return;
    switch (action) {
      case ChildAction.absent:
        final e = _ctl.markAbsent(r, s);
        if (e != null) _done(r, e, l.isAbsent(s.shortName));
      case ChildAction.undo:
        _ctl.undo(r, latest!.id);
      case null:
        break;
    }
  }

  void _askIfNeeded(TripRecord r, CrewDay plan) {
    if (r.askAbout == null || _asking) return;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted || _asking || ref.read(tripsProvider).active?.askAbout == null || ModalRoute.of(context)?.isCurrent != true) return;
      _asking = true;
      ScaffoldMessenger.of(context).clearSnackBars();
      unawaited(ref.read(phoneServicesProvider).problemSound());
      await showUnaccountedSheet(context, plan);
      _asking = false;
      if (mounted) setState(() {});
    });
  }

  /// Once each time it starts; the notice itself stays until everyone is off.
  void _warn(bool leftBehind) {
    if (leftBehind && !_warned) {
      HapticFeedback.vibrate();
      unawaited(ref.read(phoneServicesProvider).problemSound());
    }
    _warned = leftBehind;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final trips = ref.watch(tripsProvider);
    final day = ref.watch(crewDayProvider).value;
    final r = trips.active;
    final plan = r == null ? null : _ctl.planFor(r, day);
    if (r == null || plan == null) {
      return Scaffold(
        appBar: AppBar(),
        body: !trips.loaded || (r != null && day == null)
            ? const Padding(padding: EdgeInsets.all(16), child: SkeletonList(count: 4, itemHeight: 110))
            : Center(child: EmptyState(title: l.tripEnded, action: FilledButton(onPressed: () => context.go(Routes.crew), child: Text(l.backToToday)))),
      );
    }
    _askIfNeeded(r, plan);

    final places = placesFor(plan, r.type);
    final place = places[r.placeIndex];
    final status = childStatuses(r);
    final records = plan.recordsChildren;
    final onBoard = records ? status.values.where((s) => s == ChildStatus.onBoard).length : r.onBoardOnServer;
    final leftBehind = leftAtSchool(r, places: places.length, onBoard: onBoard, now: ref.read(clockProvider)());
    _warn(leftBehind);
    return Scaffold(
      appBar: AppBar(
        title: Text(r.type == TripType.morning ? l.morningTrip : l.afternoonTrip),
        actions: [
          if (MediaQuery.textScalerOf(context).scale(16) > 20 || MediaQuery.sizeOf(context).width < 350)
            // No room for the word next to the title, so the icon stands alone, larger.
            IconButton(
              tooltip: l.emergency,
              color: context.sr.alertInk,
              iconSize: 30,
              onPressed: () => showEmergencySheet(context, r, plan),
              icon: const Icon(LucideIcons.siren),
            )
          else
            TextButton.icon(
              style: TextButton.styleFrom(foregroundColor: context.sr.alertInk),
              onPressed: () => showEmergencySheet(context, r, plan),
              icon: const Icon(LucideIcons.siren),
              label: Text(l.emergency),
            ),
          if (r.sharing || records)
            PopupMenuButton<String>(
              icon: const Icon(LucideIcons.ellipsisVertical),
              onSelected: (_) => context.go(Routes.finishTrip),
              itemBuilder: (_) => [PopupMenuItem(value: 'end', child: ListTile(leading: const Icon(LucideIcons.flag), title: Text(l.endTrip)))],
            ),
        ],
      ),
      body: SafeArea(
        bottom: false,
        child: ListView(
          // Room to scroll the last row of photos clear of the Undo message.
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 88),
          children: [
            if (leftBehind) ...[_Notice(text: l.leftAtSchool(onBoard), urgent: true), const SizedBox(height: 12)],
            _NextStopCard(record: r, places: places, trips: trips, onBack: r.placeIndex == 0 ? null : () => _ctl.backToStop(r, r.placeIndex - 1)),
            const SizedBox(height: 12),
            _LocationLine(record: r, problem: trips.locationProblem),
            if (trips.refused) ...[const SizedBox(height: 8), _Notice(text: l.refusedNotice)],
            if (trips.storageProblem) ...[const SizedBox(height: 8), _Notice(text: l.storageNotice)],
            const SizedBox(height: 16),
            if (records)
              ..._children(l, r, plan, places, status)
            else
              Card(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
                  child: Column(children: [
                    Icon(LucideIcons.users, size: 40, color: context.sr.primary),
                    const SizedBox(height: 12),
                    Text(l.driverOnBoard(onBoard), style: context.text.headlineMedium, textAlign: TextAlign.center),
                    const SizedBox(height: 4),
                    Text(r.sharing ? l.driverNote : l.assistantRuns, textAlign: TextAlign.center, style: context.text.bodySmall),
                  ]),
                ),
              ),
          ],
        ),
      ),
      bottomNavigationBar: PrimaryActionBar(
        above: Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 12,
          runSpacing: 4,
          children: [
            if (records)
              Text(l.onBoardCount(onBoard, status.values.where((s) => s != ChildStatus.absent).length), style: context.text.titleLarge),
            SyncPill(trips: trips),
          ],
        ),
        child: _mainButton(l, r, plan, place, places, status),
      ),
    );
  }

  List<Widget> _children(AppLocalizations l, TripRecord r, CrewDay plan, List<Place> places, Map<String, ChildStatus> status) {
    final all = [for (final s in plan.students!) if (status.containsKey(s.id)) s];
    final place = places[r.placeIndex];
    final boarding = isBoardingPlace(r.type, place);
    Widget grid(List<Student> students) => _PhotoGrid(
          students: students,
          status: status,
          boarding: boarding,
          onTap: (s) => _tap(r, plan, s),
          onHold: (s) => _hold(r, s, status[s.id]!),
        );
    final here = studentsAt(r.type, places, r.placeIndex, all, status);
    final noStop = [for (final s in all) if (homeStopId(s, r.type, places) == null) s];
    return [
      SegmentedButton<bool>(
        showSelectedIcon: false,
        style: SegmentedButton.styleFrom(minimumSize: const Size(48, 48)),
        segments: [
          ButtonSegment(value: false, label: Text('${l.thisStop} (${here.length})')),
          ButtonSegment(value: true, label: Text('${l.allChildren} (${all.length})')),
        ],
        selected: {_showAll},
        onSelectionChanged: (v) => setState(() => _showAll = v.first),
      ),
      const SizedBox(height: 16),
      if (!_showAll)
        here.isEmpty
            ? EmptyState(
                title: place.isSchool ? l.nobodyOnBoardTitle : l.noChildrenHereTitle,
                body: place.isSchool ? l.nobodyOnBoardBody : l.noChildrenHereBody,
              )
            : grid(here)
      else
        // In the order the bus reaches them.
        for (final (title, students) in [
          for (final p in places) if (!p.isSchool) (p.name, [for (final s in all) if (homeStopId(s, r.type, places) == p.stopId) s]),
          (l.noStopSet, noStop),
        ])
          if (students.isNotEmpty) ...[
            Text(title, style: context.text.titleMedium),
            const SizedBox(height: 12),
            grid(students),
            const SizedBox(height: 20),
          ],
    ];
  }

  Widget _mainButton(AppLocalizations l, TripRecord r, CrewDay plan, Place place, List<Place> places, Map<String, ChildStatus> status) {
    final last = r.placeIndex == places.length - 1;
    if (!r.sharing && !plan.recordsChildren) {
      return OutlinedButton(onPressed: () => context.go(Routes.crew), child: Text(l.backToToday));
    }
    if (last) {
      final morning = r.type == TripType.morning && plan.recordsChildren;
      return FilledButton.icon(
        onPressed: () => context.go(Routes.finishTrip),
        icon: const Icon(LucideIcons.flag),
        label: Text(morning ? l.allOffAtSchool : l.endTrip),
      );
    }
    final toBoardAtSchool = plan.recordsChildren && place.isSchool && status.containsValue(ChildStatus.expected);
    if (toBoardAtSchool) {
      return Row(children: [
        Expanded(
          child: FilledButton.icon(
            onPressed: () async {
              final result = await showHeadcountSheet(context, r, plan);
              if (result != null && mounted) {
                final n = childStatuses(ref.read(tripsProvider).active ?? r).values.where((s) => s == ChildStatus.onBoard).length;
                showMessage(context, l.headcountOk(n));
              }
            },
            icon: const Icon(LucideIcons.listChecks),
            label: Text(l.markAllBoarded),
          ),
        ),
        const SizedBox(width: 8),
        OutlinedButton(onPressed: () => _ctl.leaveStop(r, plan), child: Text(l.leaveSchool)),
      ]);
    }
    return FilledButton.icon(
      onPressed: () => _ctl.leaveStop(r, plan),
      icon: const Icon(LucideIcons.arrowRight),
      label: Text(place.isSchool ? l.leaveSchool : l.leaveStop),
    );
  }
}

class _PhotoGrid extends StatelessWidget {
  const _PhotoGrid({required this.students, required this.status, required this.boarding, required this.onTap, required this.onHold});
  final List<Student> students;
  final Map<String, ChildStatus> status;
  final bool boarding;
  final void Function(Student) onTap;
  final void Function(Student) onHold;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return LayoutBuilder(builder: (context, box) {
      const gap = 12.0;
      const smallest = 100.0; // the ring around a photo takes 6 of the spec's 96 dp minimum
      final columns = ((box.maxWidth + gap) / (smallest + gap)).floor().clamp(2, 6);
      final size = (box.maxWidth - gap * (columns - 1)) / columns;
      return Wrap(spacing: gap, runSpacing: 16, children: [
        for (final s in students)
          () {
            final st = status[s.id]!;
            final (caption, tone) = switch (st) {
              ChildStatus.expected => (l.cardExpected, null),
              ChildStatus.onBoard => (l.cardOnBoard, SrTone.success),
              ChildStatus.dropped => (l.cardOff, SrTone.success),
              ChildStatus.absent => (l.cardAbsent, SrTone.idle),
            };
            return StudentPhotoCard(
              key: ValueKey(s.id),
              name: s.name,
              photoPath: s.photoPath,
              size: size.floorToDouble(),
              // The tick means "done at this point": on the bus while boarding, off it afterwards.
              checked: boarding ? st == ChildStatus.onBoard || st == ChildStatus.dropped : st == ChildStatus.dropped,
              checkedLabel: caption,
              caption: caption,
              tone: tone,
              dimmed: st == ChildStatus.absent,
              flag: s.hasMedicalInfo ? l.medicalFlag : null,
              onTap: () => onTap(s),
              onLongPress: () => onHold(s),
            );
          }(),
      ]);
    });
  }
}

class _NextStopCard extends StatelessWidget {
  const _NextStopCard({required this.record, required this.places, required this.trips, this.onBack});
  final TripRecord record;
  final List<Place> places;
  final TripsState trips;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final place = places[record.placeIndex];
    final eta = record.arrived ? null : etaMinutes(place, trips.recentFixes, DateTime.now().toUtc());
    final when = [
      if (eta != null) l.minutesAway(eta),
      if (!record.arrived && place.time != null) l.dueAt(formatHhmm(place.time!)),
    ].join(' · ');
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 4, 16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(record.arrived ? l.atStop : l.nextStop, style: context.text.bodySmall),
                Text(place.name, style: context.text.headlineMedium),
                if (when.isNotEmpty) Text(when, style: context.text.bodyMedium?.copyWith(color: context.sr.textSecondary)),
              ]),
            ),
            if (onBack != null) IconButton(tooltip: l.previousStop, onPressed: onBack, icon: const Icon(LucideIcons.undo2)),
          ]),
          const SizedBox(height: 14),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Semantics(
              label: l.stopProgress(record.placeIndex + 1, places.length),
              child: _StopLine(count: places.length, index: record.placeIndex),
            ),
          ),
        ]),
      ),
    );
  }
}

/// A dot per stop, filled up to where the bus is; the current one pulses.
class _StopLine extends StatefulWidget {
  const _StopLine({required this.count, required this.index});
  final int count;
  final int index;

  @override
  State<_StopLine> createState() => _StopLineState();
}

class _StopLineState extends State<_StopLine> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    MediaQuery.disableAnimationsOf(context) ? _c.stop() : _c.repeat(reverse: true);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 20,
        width: double.infinity,
        child: CustomPaint(painter: _StopLinePainter(widget.count, widget.index, context.sr.primary, context.sr.border, context.sr.accent, _c)),
      );
}

class _StopLinePainter extends CustomPainter {
  _StopLinePainter(this.count, this.index, this.done, this.todo, this.now, this.pulse) : super(repaint: pulse);
  final int count;
  final int index;
  final Color done;
  final Color todo;
  final Color now;
  final Animation<double> pulse;

  @override
  void paint(Canvas canvas, Size size) {
    const r = 10.0;
    final y = size.height / 2;
    double x(int i) => count < 2 ? r : r + (size.width - 2 * r) * i / (count - 1);
    final line = Paint()..strokeWidth = 4..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(x(0), y), Offset(x(count - 1), y), line..color = todo);
    canvas.drawLine(Offset(x(0), y), Offset(x(index), y), line..color = done);
    for (var i = 0; i < count; i++) {
      if (i == index) {
        canvas.drawCircle(Offset(x(i), y), 7 + 3 * pulse.value, Paint()..color = now.withValues(alpha: 0.35));
        canvas.drawCircle(Offset(x(i), y), 6, Paint()..color = now);
      } else {
        canvas.drawCircle(Offset(x(i), y), 5, Paint()..color = i < index ? done : todo);
      }
    }
  }

  @override
  bool shouldRepaint(_StopLinePainter old) => old.index != index || old.count != count || old.done != done;
}

/// Sharing is never hidden: either it is on, or the crew see why not and how to fix it.
class _LocationLine extends ConsumerWidget {
  const _LocationLine({required this.record, required this.problem});
  final TripRecord record;
  final LocationProblem? problem;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final p = problem;
    if (p == null || !record.sharing) {
      return Row(children: [
        Icon(record.sharing ? LucideIcons.navigation : LucideIcons.smartphone, size: 18, color: record.sharing ? context.sr.success : context.sr.textSecondary),
        const SizedBox(width: 8),
        Expanded(child: Text(record.sharing ? l.sharingOn : l.sharingElsewhere, style: context.text.bodySmall)),
      ]);
    }
    return _Notice(
      text: p == LocationProblem.off ? l.locationOff : l.locationDenied,
      action: l.turnOn,
      onAction: () async {
        final source = ref.read(locationSourceProvider);
        if (p != LocationProblem.denied) await source.openSettings(p);
        await ref.read(tripsProvider.notifier).shareLocation(again: true);
      },
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({required this.text, this.action, this.onAction, this.urgent = false});
  final String text;
  final String? action;
  final VoidCallback? onAction;
  final bool urgent;

  @override
  Widget build(BuildContext context) {
    final color = urgent ? context.sr.alert : context.sr.delayed;
    return Semantics(
      liveRegion: urgent,
      child: Container(
        padding: urgent ? const EdgeInsets.all(16) : const EdgeInsets.fromLTRB(12, 8, 4, 8),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.13),
          border: urgent ? Border.all(color: color, width: 2) : null,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(children: [
          Icon(LucideIcons.triangleAlert, color: color),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: urgent ? context.text.titleMedium : context.text.bodyMedium)),
          if (action != null) TextButton(onPressed: onAction, child: Text(action!)) else const SizedBox(width: 8),
        ]),
      ),
    );
  }
}

/// "All synced", "3 waiting", or "3 waiting, no signal".
class SyncPill extends StatelessWidget {
  const SyncPill({super.key, required this.trips});
  final TripsState trips;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final n = trips.waiting;
    if (trips.refused) return StatusPill(tone: SrTone.alert, icon: LucideIcons.cloudAlert, label: l.waitingToSync(n));
    if (n == 0) return StatusPill(tone: SrTone.success, icon: LucideIcons.cloudCheck, label: l.allSynced);
    return StatusPill(tone: trips.online ? SrTone.idle : SrTone.delayed, icon: trips.online ? LucideIcons.cloudUpload : LucideIcons.cloudOff, label: trips.online ? l.waitingToSync(n) : l.notSentYet(n));
  }
}
