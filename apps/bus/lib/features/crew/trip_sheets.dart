import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../util/phone.dart';
import '../../design/theme.dart';
import '../../design/widgets/hold_to_confirm.dart';
import '../../design/widgets/person_photo.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/logic.dart';
import '../../trip/models.dart';
import '../../trip/trip_controller.dart';
import '../common/messages.dart';
import '../common/phone_services.dart';

Future<T?> _sheet<T>(BuildContext context, Widget child, {bool dismissible = true}) => showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      isDismissible: dismissible,
      enableDrag: dismissible,
      showDragHandle: dismissible,
      builder: (context) => PopScope(
        canPop: dismissible,
        child: SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(16, dismissible ? 0 : 24, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
            child: SingleChildScrollView(child: child),
          ),
        ),
      ),
    );

/// "Is Amani getting off here?", when that is not where she should.
Future<bool> confirmFarDropoff(BuildContext context, Student s, String? stopName) async {
  final l = AppLocalizations.of(context);
  return await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          icon: Icon(LucideIcons.mapPinOff, color: context.sr.delayed, size: 32),
          title: Text(l.farTitle(s.shortName)),
          content: Text(stopName == null ? l.farBodySchool : l.farBodyStop(stopName)),
          actionsOverflowButtonSpacing: 8,
          actions: [
            OutlinedButton(onPressed: () => Navigator.pop(context, true), child: Text(l.farYes)),
            FilledButton(onPressed: () => Navigator.pop(context, false), child: Text(l.farNo)),
          ],
        ),
      ) ??
      false;
}

enum ChildAction { absent, undo }

/// Press and hold on a photo: medical notes, parents' numbers, absent and undo.
Future<ChildAction?> showChildSheet(BuildContext context, Student s, {required ChildStatus status, required TripEvent? latest}) {
  final l = AppLocalizations.of(context);
  final lastDone = switch (latest?.type) {
    EventType.boarded => l.isOnBoard(s.shortName),
    EventType.alighted => l.isOff(s.shortName),
    EventType.markedAbsent => l.isAbsent(s.shortName),
    _ => null,
  };
  return _sheet(
    context,
    Consumer(
      builder: (context, ref, _) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        Row(children: [
          PersonPhoto(name: s.name, path: s.photoPath, size: 72),
          const SizedBox(width: 16),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(s.name, style: context.text.titleLarge),
              Text(s.className, style: context.text.bodySmall),
            ]),
          ),
        ]),
        const SizedBox(height: 16),
        if (s.hasMedicalInfo)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: context.sr.delayed.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: context.sr.delayed),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Icon(LucideIcons.heartPulse, color: context.sr.delayed),
                const SizedBox(width: 8),
                Expanded(child: Text(l.medicalTitle, style: context.text.titleMedium)),
              ]),
              const SizedBox(height: 8),
              Text(s.specialNeeds!, style: context.text.bodyLarge),
            ]),
          )
        else
          Text(l.noMedical, style: context.text.bodySmall),
        for (final (label, value) in [(l.noteLabel, s.note), (l.collectedBy, [s.collectBy, s.collectPhone].nonNulls.join(', '))])
          if (value != null && value.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(label, style: context.text.bodySmall),
            Text(value, style: context.text.bodyLarge),
          ],
        const SizedBox(height: 16),
        for (final c in s.contacts)
          for (final phone in [c.phone, ?c.altPhone]) ...[
            OutlinedButton.icon(
              onPressed: () => callNumber(context, ref, phone),
              icon: const Icon(LucideIcons.phone),
              label: Text('${l.callPerson(c.name)} · ${formatKenyanPhone(phone)}', textAlign: TextAlign.center),
            ),
            const SizedBox(height: 8),
          ],
        if (status == ChildStatus.expected)
          OutlinedButton.icon(
            onPressed: () => Navigator.pop(context, ChildAction.absent),
            icon: const Icon(LucideIcons.userX),
            label: Text(l.markAbsent),
          ),
        if (lastDone != null)
          OutlinedButton.icon(
            onPressed: () => Navigator.pop(context, ChildAction.undo),
            icon: const Icon(LucideIcons.undo2),
            label: Text(l.undoLast(lastDone), textAlign: TextAlign.center),
          ),
      ]),
    ),
  );
}

/// The red button on every trip screen: an alert to the school, and its phone number.
Future<void> showEmergencySheet(BuildContext context, TripRecord trip, CrewDay plan) => _sheet(context, _EmergencySheet(trip: trip, plan: plan));

class _EmergencySheet extends ConsumerStatefulWidget {
  const _EmergencySheet({required this.trip, required this.plan});
  final TripRecord trip;
  final CrewDay plan;

  @override
  ConsumerState<_EmergencySheet> createState() => _EmergencySheetState();
}

class _EmergencySheetState extends ConsumerState<_EmergencySheet> {
  bool _raised = false;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final trips = ref.watch(tripsProvider);
    final r = trips.record(widget.trip.busId, widget.trip.type, widget.trip.date);
    final sent = r != null && r.emergencies.isNotEmpty && r.emergencies.last.sent;
    final red = context.sr.alertInk;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      Icon(_raised && sent ? LucideIcons.circleCheck : LucideIcons.siren, color: _raised && sent ? context.sr.success : red, size: 48),
      const SizedBox(height: 12),
      Text(
        !_raised ? l.emergencyTitle : (sent ? l.emergencySent : l.emergencySending),
        textAlign: TextAlign.center,
        style: context.text.headlineMedium,
      ),
      const SizedBox(height: 8),
      if (!_raised)
        Text(l.emergencyBody, textAlign: TextAlign.center)
      else if (!sent && !trips.online)
        Text(l.emergencyWaiting, textAlign: TextAlign.center, style: context.text.titleMedium?.copyWith(color: red)),
      const SizedBox(height: 20),
      if (!_raised) ...[
        HoldToConfirm(
          label: l.holdToSend,
          doneLabel: l.emergencySending,
          color: red,
          onConfirmed: () {
            setState(() => _raised = true);
            ref.read(tripsProvider.notifier).raiseEmergency(widget.trip);
          },
        ),
        const SizedBox(height: 12),
      ],
      if (widget.plan.schoolPhone.isNotEmpty) FilledButton.icon(
        style: FilledButton.styleFrom(backgroundColor: red, foregroundColor: Colors.white),
        onPressed: () => callNumber(context, ref, widget.plan.schoolPhone),
        icon: const Icon(LucideIcons.phone),
        label: Text('${l.callSchool} · ${formatKenyanPhone(widget.plan.schoolPhone)}', textAlign: TextAlign.center),
      ),
      const SizedBox(height: 8),
      TextButton(onPressed: () => Navigator.pop(context), child: Text(_raised ? l.close : l.cancel)),
    ]);
  }
}

/// "Mark all boarded": type the headcount. Everyone is marked only when it agrees with the list.
Future<HeadcountResult?> showHeadcountSheet(BuildContext context, TripRecord trip, CrewDay plan) =>
    _sheet(context, _HeadcountSheet(trip: trip, plan: plan));

class _HeadcountSheet extends ConsumerStatefulWidget {
  const _HeadcountSheet({required this.trip, required this.plan});
  final TripRecord trip;
  final CrewDay plan;

  @override
  ConsumerState<_HeadcountSheet> createState() => _HeadcountSheetState();
}

class _HeadcountSheetState extends ConsumerState<_HeadcountSheet> {
  final _count = TextEditingController();
  int? _wrong;

  @override
  void dispose() {
    _count.dispose();
    super.dispose();
  }

  void _confirm() {
    final typed = int.tryParse(_count.text);
    if (typed == null) return;
    final result = ref.read(tripsProvider.notifier).confirmHeadcount(widget.trip, widget.plan.students!, typed);
    if (result == HeadcountResult.differs) {
      HapticFeedback.vibrate();
      ref.read(phoneServicesProvider).problemSound();
      setState(() => _wrong = typed);
    } else {
      ref.read(phoneServicesProvider).okSound();
      Navigator.pop(context, result);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final status = childStatuses(widget.trip);
    final onBoard = status.values.where((s) => s == ChildStatus.onBoard).length;
    final notMarked = [for (final s in widget.plan.students!) if (status[s.id] == ChildStatus.expected) s];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      Text(l.headcountTitle, style: context.text.headlineMedium),
      const SizedBox(height: 8),
      Text(l.headcountBody),
      const SizedBox(height: 16),
      TextField(
        key: const Key('headcount'),
        controller: _count,
        autofocus: true,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
        style: context.text.displaySmall,
        textAlign: TextAlign.center,
        decoration: InputDecoration(labelText: l.headcountLabel),
        onChanged: (_) => setState(() => _wrong = null),
        onSubmitted: (_) => _confirm(),
      ),
      if (_wrong != null) ...[
        const SizedBox(height: 12),
        Text(
          l.headcountDiffers(_wrong!, onBoard + notMarked.length, onBoard, notMarked.length),
          style: context.text.titleMedium?.copyWith(color: context.sr.alertInk),
        ),
      ],
      const SizedBox(height: 16),
      if (_wrong == null)
        FilledButton(onPressed: _count.text.isEmpty ? null : _confirm, child: Text(l.confirmCount))
      else
        FilledButton(onPressed: () => Navigator.pop(context), child: Text(l.tapTheChildren)),
      if (_wrong != null && notMarked.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(l.headcountList, style: context.text.bodySmall),
        const SizedBox(height: 4),
        for (final s in notMarked)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(children: [PersonPhoto(name: s.name, path: s.photoPath, size: 40), const SizedBox(width: 12), Expanded(child: Text(s.name))]),
          ),
      ],
    ]);
  }
}

/// The bus has left a stop with children unaccounted for. This cannot be swiped away: each child
/// needs an answer.
Future<void> showUnaccountedSheet(BuildContext context, CrewDay plan) => _sheet(context, _UnaccountedSheet(plan: plan), dismissible: false);

class _UnaccountedSheet extends ConsumerWidget {
  const _UnaccountedSheet({required this.plan});
  final CrewDay plan;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final ctl = ref.read(tripsProvider.notifier);
    final r = ref.watch(tripsProvider).active;
    final index = r?.askAbout;
    final places = r == null ? const <Place>[] : placesFor(plan, r.type);
    final children = r == null || index == null ? const <Student>[] : unaccountedAt(r.type, places, index, plan.students ?? const [], childStatuses(r));
    if (children.isEmpty) {
      // Everyone answered for (or the trip closed on the other phone).
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!context.mounted || ModalRoute.of(context)?.isCurrent != true) return;
        if (r?.askAbout != null) ctl.doneAsking(r!);
        Navigator.pop(context);
      });
      return const SizedBox(height: 120);
    }
    final place = places[index!];
    final boarding = isBoardingPlace(r!.type, place);
    Future<void> answer(Student s, {required bool absent}) async {
      if (absent) {
        ctl.markAbsent(r, s);
      } else {
        // They did get on (or off) here; the crew forgot to tap.
        ctl.tap(r, plan, s, confirmed: true, method: EventMethod.manual);
      }
      await ref.read(phoneServicesProvider).okSound();
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      Icon(LucideIcons.triangleAlert, color: context.sr.delayed, size: 40),
      const SizedBox(height: 8),
      Text(boarding ? l.notBoardedTitle(children.length) : l.notOffTitle(children.length), textAlign: TextAlign.center, style: context.text.headlineMedium),
      const SizedBox(height: 4),
      Text(boarding ? l.notBoardedBody(place.name) : l.notOffBody(place.name), textAlign: TextAlign.center),
      const SizedBox(height: 16),
      for (final s in children)
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: ChildQuestion(
            student: s,
            answers: boarding
                ? [(l.onTheBus, () => answer(s, absent: false)), (l.markAbsent, () => answer(s, absent: true))]
                : [(l.gotOff, () => answer(s, absent: false))],
          ),
        ),
      FilledButton(
        onPressed: () => boarding ? ctl.backToStop(r, index) : ctl.doneAsking(r),
        child: Text(boarding ? l.waitForThem : l.stillOnBus),
      ),
    ]);
  }
}

/// One child with the possible answers as big buttons.
class ChildQuestion extends StatelessWidget {
  const ChildQuestion({super.key, required this.student, required this.answers});
  final Student student;
  final List<(String, VoidCallback)> answers;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          PersonPhoto(name: student.name, path: student.photoPath, size: 56),
          const SizedBox(width: 12),
          Expanded(child: Text(student.name, style: context.text.titleMedium)),
        ]),
        const SizedBox(height: 8),
        Row(children: [
          for (final (i, (label, onTap)) in answers.indexed) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: Semantics(
                label: '$label, ${student.name}',
                button: true,
                excludeSemantics: true,
                onTap: onTap,
                child: OutlinedButton(onPressed: onTap, child: Text(label, textAlign: TextAlign.center)),
              ),
            ),
          ],
        ]),
      ]);
}
