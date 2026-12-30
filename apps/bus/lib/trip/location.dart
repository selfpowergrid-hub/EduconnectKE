import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:permission_handler/permission_handler.dart';

import 'models.dart';

/// Why the bus's location cannot be shared, if it cannot.
enum LocationProblem { off, denied, blocked }

abstract class LocationSource {
  /// Asks for permission if needed. Null means location can be shared.
  Future<LocationProblem?> prepare();

  /// Readings while the trip runs, with the screen on or off. Android shows [title] and [text] in a
  /// notification the whole time, so the crew always know sharing is on.
  Stream<Fix> watch({required String title, required String text});

  Future<void> openSettings(LocationProblem problem);
}

final locationSourceProvider = Provider<LocationSource>((ref) => PhoneLocation());

class PhoneLocation implements LocationSource {
  @override
  Future<LocationProblem?> prepare() async {
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      await Permission.notification.request(); // for the "sharing location" notice (Android 13+)
    }
    var p = await Geolocator.checkPermission();
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    if (p == LocationPermission.deniedForever) return LocationProblem.blocked;
    if (p == LocationPermission.denied) return LocationProblem.denied;
    if (!await Geolocator.isLocationServiceEnabled()) return LocationProblem.off;
    return null;
  }

  @override
  Stream<Fix> watch({required String title, required String text}) {
    final settings = switch (defaultTargetPlatform) {
      TargetPlatform.android when !kIsWeb => AndroidSettings(
          accuracy: LocationAccuracy.high,
          intervalDuration: const Duration(seconds: 10),
          foregroundNotificationConfig: ForegroundNotificationConfig(
            notificationTitle: title,
            notificationText: text,
            notificationChannelName: title,
            enableWakeLock: true, // keeps sending while the phone is locked
            setOngoing: true,
          ),
        ),
      TargetPlatform.iOS when !kIsWeb => AppleSettings(
          accuracy: LocationAccuracy.high,
          activityType: ActivityType.automotiveNavigation,
          pauseLocationUpdatesAutomatically: false,
          showBackgroundLocationIndicator: true,
        ),
      _ => const LocationSettings(accuracy: LocationAccuracy.high),
    };
    return Geolocator.getPositionStream(locationSettings: settings).map((p) => Fix(
          point: GeoPoint(p.latitude, p.longitude),
          // The phone's clock, like every other time in the trip.
          at: DateTime.now().toUtc(),
          speed: p.speed.isFinite && p.speed > 0 ? p.speed : 0,
          heading: p.heading.isFinite ? p.heading : 0,
          accuracy: p.accuracy,
        ));
  }

  @override
  Future<void> openSettings(LocationProblem problem) async {
    problem == LocationProblem.off ? await Geolocator.openLocationSettings() : await Geolocator.openAppSettings();
  }
}
