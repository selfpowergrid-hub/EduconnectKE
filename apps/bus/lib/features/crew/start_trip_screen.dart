import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../design/theme.dart';
import '../../design/widgets/empty_state.dart';
import '../../design/widgets/person_photo.dart';
import '../../design/widgets/primary_action_bar.dart';
import '../../design/widgets/skeleton.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/models.dart';
import '../../trip/trip_controller.dart';
import '../../util/time.dart';
import 'crew_data.dart';
import 'trip_screen.dart' show SyncPill;

/// Before a trip: the right bus, how many children to expect, and who is not coming.
class StartTripScreen extends ConsumerStatefulWidget {
  const StartTripScreen({super.key, required this.type});
  final TripType type;

  @override
  ConsumerState<StartTripScreen> createState() => _StartTripScreenState();
}

class _StartTripScreenState extends ConsumerState<StartTripScreen> {
  bool _starting = false;

  @override
  void initState() {
    super.initState();
    // A parent may have reported an absence a minute ago.
    Future(() => ref.read(crewDayProvider.notifier).refresh()).ignore();
  }

  Future<void> _start(CrewDay day) async {
    setState(() => _starting = true);
    // Not waiting for the location permission: the trip has started either way.
    unawaited(ref.read(tripsProvider.notifier).start(day, widget.type));
    context.go(Routes.trip);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final day = ref.watch(crewDayProvider).value;
    final trips = ref.watch(tripsProvider);
    final title = widget.type == TripType.morning ? l.morningTrip : l.afternoonTrip;
    if (day == null || !trips.loaded) {
      return Scaffold(appBar: AppBar(title: Text(title)), body: const Padding(padding: EdgeInsets.all(16), child: SkeletonList(count: 3, itemHeight: 100)));
    }
    if (!day.hasBus || day.stops.isEmpty) {
      return Scaffold(appBar: AppBar(title: Text(title)), body: Center(child: EmptyState(title: l.noRouteTitle, body: l.noRouteBody)));
    }
    final today = nairobiDate(ref.read(clockProvider)());
    final known = day.trip(widget.type, today);
    final absentIds = known?.reportedAbsent ?? const <String>{};
    final absent = [for (final s in day.students ?? const <Student>[]) if (absentIds.contains(s.id)) s];
    final expected = known?.expected ?? day.students?.length;
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(16), children: [
          Text(l.checkBusTitle, style: context.text.headlineMedium),
          const SizedBox(height: 4),
          Text(l.checkBusHint, style: context.text.bodyMedium?.copyWith(color: context.sr.textSecondary)),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Row(children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(color: context.sr.accent, borderRadius: BorderRadius.circular(16)),
                  child: Icon(LucideIcons.busFront, color: context.sr.onAccent, size: 34),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(day.plateNumber ?? '', style: context.text.headlineMedium),
                    Text([day.busName, day.routeName].whereType<String>().join(' · '), style: context.text.bodyMedium),
                  ]),
                ),
              ]),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (expected != null) Text(l.expectedCount(expected), style: context.text.headlineMedium),
                const SizedBox(height: 4),
                if (!day.recordsChildren)
                  Text((known?.absent ?? 0) == 0 ? l.noAbsences : l.absentCount(known!.absent), style: context.text.bodyMedium)
                else if (absent.isEmpty)
                  Text(l.noAbsences, style: context.text.bodyMedium?.copyWith(color: context.sr.textSecondary))
                else ...[
                  const SizedBox(height: 8),
                  Text(l.reportedAbsentTitle, style: context.text.titleMedium),
                  for (final s in absent)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Row(children: [
                        PersonPhoto(name: s.name, path: s.photoPath, size: 44),
                        const SizedBox(width: 12),
                        Expanded(child: Text(s.name, style: context.text.bodyLarge)),
                      ]),
                    ),
                ],
                if (day.date != today) ...[
                  const SizedBox(height: 12),
                  Text(l.listSavedAt(formatDate(day.date, l.localeName)), style: context.text.bodyMedium?.copyWith(color: context.sr.delayedInk)),
                ],
              ]),
            ),
          ),
          const SizedBox(height: 16),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(LucideIcons.navigation, size: 20, color: context.sr.textSecondary),
            const SizedBox(width: 10),
            Expanded(child: Text(l.sharingExplained, style: context.text.bodySmall)),
          ]),
          if (trips.waiting > 0) ...[const SizedBox(height: 16), Align(alignment: Alignment.centerLeft, child: SyncPill(trips: trips))],
        ]),
      ),
      bottomNavigationBar: PrimaryActionBar(
        child: FilledButton.icon(
          onPressed: _starting || trips.active != null ? null : () => _start(day),
          icon: const Icon(LucideIcons.play),
          label: Text(l.startTrip),
        ),
      ),
    );
  }
}
