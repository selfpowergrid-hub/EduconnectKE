import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../app/update.dart';
import '../../design/theme.dart';
import '../../design/widgets/empty_state.dart';
import '../../design/widgets/person_photo.dart';
import '../../design/widgets/skeleton.dart';
import '../../design/widgets/status.dart';
import '../../l10n/app_localizations.dart';
import '../../trip/models.dart';
import '../../trip/trip_controller.dart';
import '../../util/time.dart';
import '../common/account_menu.dart';
import '../common/labels.dart';
import '../common/phone_services.dart';
import 'crew_data.dart';
import 'trip_screen.dart' show SyncPill;

/// Crew "Today" screen: the bus, its route, and the two trips of the day.
class CrewHomeScreen extends ConsumerStatefulWidget {
  const CrewHomeScreen({super.key});

  @override
  ConsumerState<CrewHomeScreen> createState() => _CrewHomeScreenState();
}

class _CrewHomeScreenState extends ConsumerState<CrewHomeScreen> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: () {
      unawaited(ref.read(tripsProvider.notifier).syncNow());
      _refresh().ignore();
      ref.invalidate(screenLockProvider);
      ref.invalidate(newerVersionProvider);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final l = AppLocalizations.of(context);
    // Set before a saved trip starts sharing again after a restart.
    ref.read(tripsProvider.notifier).setNotice((title: l.sharingNoticeTitle, text: l.sharingNoticeText));
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _refresh() => ref.read(crewDayProvider.notifier).refresh();

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final day = ref.watch(crewDayProvider);
    final trips = ref.watch(tripsProvider);
    final locked = ref.watch(screenLockProvider).value ?? true;
    return Scaffold(
      appBar: AppBar(title: Text(l.today), actions: const [AccountMenu()]),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _refresh,
          child: day.when(
            skipError: true,
            loading: () => ListView(padding: const EdgeInsets.all(16), children: const [
              Skeleton(height: 72),
              SizedBox(height: 16),
              SkeletonList(count: 3, itemHeight: 120),
            ]),
            error: (_, _) => ListView(children: [
              EmptyState(
                title: l.errorGeneric,
                body: l.errorNetwork,
                action: OutlinedButton(onPressed: () => ref.invalidate(crewDayProvider), child: Text(l.retry)),
              ),
            ]),
            // A trip under way goes on whatever happens: children are on that bus.
            data: (d) => locked || !trips.loaded || trips.active != null || d.trips.any((t) => t.status == TripStatus.active)
                ? _Today(day: d, trips: trips)
                : const _ScreenLockNeeded(),
          ),
        ),
      ),
    );
  }
}

/// Children's names and photos are in this app, so a crew phone must have a screen lock.
class _ScreenLockNeeded extends ConsumerWidget {
  const _ScreenLockNeeded();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return ListView(children: [
      EmptyState(
        illustration: Icon(LucideIcons.lockKeyhole, size: 48, color: context.sr.primary),
        title: l.screenLockTitle,
        body: l.screenLockBody,
        action: FilledButton(onPressed: ref.read(phoneServicesProvider).openScreenLockSettings, child: Text(l.screenLockOpen)),
      ),
    ]);
  }
}

/// A trip as this phone knows it: its own record first, then what the server said.
class _TripView {
  _TripView(CrewDay day, TripsState trips, this.type, this.date)
      : record = trips.record(day.busId, type, date),
        server = day.trip(type, date);
  final TripType type;
  final String date;
  final TripRecord? record;
  final ServerTrip? server;

  bool get active => record?.active ?? (server?.startedAt != null && server?.endedAt == null);
  bool get finished => record != null ? !record!.active : server?.endedAt != null;
  DateTime? get startedAt => record?.startedAt ?? server?.startedAt;
  DateTime? get endedAt => record?.endedAt ?? server?.endedAt;

  /// Ended, but the server still counts a child on board.
  bool get alert => server?.status == TripStatus.alert && !active && (record?.waiting ?? 0) == 0;
}

class _Today extends ConsumerWidget {
  const _Today({required this.day, required this.trips});
  final CrewDay day;
  final TripsState trips;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final p = context.sr;
    final now = ref.read(clockProvider)();
    final today = nairobiDate(now);
    final views = [for (final t in TripType.values) _TripView(day, trips, t, today)];
    final active = trips.active;
    // A trip nobody ended, from an earlier day or another bus. It comes first, until it is closed.
    final old = [
      if (active != null && (active.date != today || active.busId != day.busId)) (active.type, active.date, null as ServerTrip?),
      if (active == null)
        for (final t in day.trips) if (t.date != today && t.status == TripStatus.active && trips.record(day.busId, t.type, t.date) == null) (t.type, t.date, t),
    ];

    Future<void> open(ServerTrip? server) async {
      if (trips.active == null && server != null) unawaited(ref.read(tripsProvider.notifier).join(day, server));
      if (context.mounted) context.go(Routes.trip);
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(children: [
          PersonPhoto(name: day.staffName, path: day.staffPhotoPath, size: 56),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(greeting(l, now, day.staffName.split(' ').first), style: context.text.titleLarge),
              Text(day.role.label(l), style: context.text.bodySmall),
            ]),
          ),
        ]),
        const SizedBox(height: 20),
        for (final (type, date, server) in old) ...[
          _TripCard(
            type: type,
            title: type == TripType.morning ? l.stillOpenMorning(formatDate(date, l.localeName)) : l.stillOpenAfternoon(formatDate(date, l.localeName)),
            pill: StatusPill(tone: SrTone.alert, label: l.statusAlert),
            button: FilledButton(onPressed: trips.loaded ? () => open(server) : null, child: Text(l.openTrip)),
          ),
          const SizedBox(height: 16),
        ],
        if (!day.hasBus)
          Card(child: EmptyState(title: l.noBusTitle, body: l.noBusBody))
        else ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(color: p.accent, borderRadius: BorderRadius.circular(14)),
                  child: Icon(LucideIcons.busFront, color: p.onAccent, size: 30),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${day.busName} · ${day.plateNumber ?? ''}', style: context.text.titleLarge),
                    if (day.routeName != null) Text(day.routeName!, style: context.text.bodyMedium),
                    if (day.students != null) Text(l.studentsOnBus(day.students!.length), style: context.text.bodySmall),
                  ]),
                ),
              ]),
            ),
          ),
          const SizedBox(height: 16),
          if (day.stops.isEmpty)
            Card(child: EmptyState(title: l.noRouteTitle, body: l.noRouteBody))
          else
            for (final v in views) ...[
              _card(context, l, v, busy: old.isNotEmpty || views.any((o) => o != v && o.active), open: open),
              const SizedBox(height: 12),
            ],
          const SizedBox(height: 4),
          Align(alignment: Alignment.centerLeft, child: SyncPill(trips: trips)),
        ],
        if (day.bookings.any((b) => b.ends.compareTo(today) > 0)) ...[
          const SizedBox(height: 24),
          Text(l.bookingsTitle, style: context.text.titleLarge),
          const SizedBox(height: 8),
          for (final b in day.bookings)
            if (b.ends.compareTo(today) > 0) ...[_BookingCard(b), const SizedBox(height: 12)],
        ],
        // Never while children are on the bus.
        if (active == null && (ref.watch(newerVersionProvider).value ?? false)) ...[const SizedBox(height: 16), const _UpdateCard()],
      ],
    );
  }

  Widget _card(BuildContext context, AppLocalizations l, _TripView v, {required bool busy, required Future<void> Function(ServerTrip?) open}) {
    final morning = v.type == TripType.morning;
    final planned = morning ? day.stops.first.morning : day.afternoonStart;
    return _TripCard(
      type: v.type,
      title: morning ? l.morningTrip : l.afternoonTrip,
      subtitle: v.active && v.startedAt != null
          ? l.tripStartedAt(formatTime(v.startedAt!))
          : v.finished && v.endedAt != null
              ? l.tripFinishedAt(formatTime(v.endedAt!))
              : planned == null
                  ? null
                  : l.tripStartsAt(formatHhmm(planned)),
      pill: v.active
          ? StatusPill(tone: SrTone.success, icon: LucideIcons.busFront, label: l.statusOnTrip)
          : v.alert
              ? StatusPill(tone: SrTone.alert, label: l.statusAlert)
              : v.finished
                  ? StatusPill(tone: SrTone.success, label: l.tripFinished)
                  : StatusPill(tone: SrTone.idle, icon: LucideIcons.clock, label: l.tripNotStarted),
      note: !v.active && !v.finished && busy ? l.finishOtherTripFirst : null,
      button: v.finished
          ? null
          : v.active
              ? FilledButton.icon(
                  onPressed: trips.loaded ? () => open(v.server) : null,
                  icon: const Icon(LucideIcons.arrowRight),
                  label: Text(v.record == null && !day.recordsChildren && v.server?.startedByMe != true ? l.seeTrip : l.openTrip),
                )
              : FilledButton.icon(
                  onPressed: busy || !trips.loaded ? null : () => context.go(Routes.startTrip(v.type.name)),
                  icon: const Icon(LucideIcons.play),
                  label: Text(l.startTrip),
                ),
    );
  }
}

/// A match or an outing of the bus. To read only: the transport office books it, and calls it off.
class _BookingCard extends StatelessWidget {
  const _BookingCard(this.booking);
  final Booking booking;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final b = booking;
    String day(String at) => formatDay(at.substring(0, 10), l.localeName);
    String time(String at) => formatHhmm(at.substring(11, 16));
    final sameDay = b.starts.substring(0, 10) == b.ends.substring(0, 10);
    final lines = [
      if (b.place != null) b.place!,
      b.bus,
      b.isMine ? l.bookingYouDrive : b.driver == null ? l.bookingNoDriver : l.bookingDrives(b.driver!),
      if (b.people != null) l.bookingPeople(b.people!),
      if (b.contact != null) l.bookingWith(b.contact!),
      ?b.note,
    ];
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(LucideIcons.calendarCheck, color: context.sr.primary),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${day(b.starts)}, ${time(b.starts)} – ${sameDay ? '' : '${day(b.ends)}, '}${time(b.ends)}', style: context.text.titleMedium),
              const SizedBox(height: 2),
              Text(b.what, style: context.text.bodyMedium),
              for (final line in lines) Text(line, style: context.text.bodySmall),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _UpdateCard extends ConsumerWidget {
  const _UpdateCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(l.updateTitle, style: context.text.titleMedium),
          const SizedBox(height: 4),
          Text(l.updateBody, style: context.text.bodySmall),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: () => ref.read(phoneServicesProvider).openPage(updatePage), child: Text(l.updateGet)),
        ]),
      ),
    );
  }
}

class _TripCard extends StatelessWidget {
  const _TripCard({required this.type, required this.title, required this.pill, this.subtitle, this.note, this.button});
  final TripType type;
  final String title;
  final Widget pill;
  final String? subtitle;
  final String? note;
  final Widget? button;

  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Wrap(alignment: WrapAlignment.spaceBetween, crossAxisAlignment: WrapCrossAlignment.center, spacing: 8, runSpacing: 8, children: [
              Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(type == TripType.morning ? LucideIcons.sunrise : LucideIcons.sunset, color: context.sr.primary),
                const SizedBox(width: 10),
                Flexible(child: Text(title, style: context.text.titleLarge)),
              ]),
              pill,
            ]),
            if (subtitle != null) ...[const SizedBox(height: 4), Text(subtitle!, style: context.text.bodySmall)],
            if (button != null) ...[const SizedBox(height: 16), button!],
            if (note != null) ...[const SizedBox(height: 8), Text(note!, textAlign: TextAlign.center, style: context.text.bodySmall)],
          ]),
        ),
      );
}
