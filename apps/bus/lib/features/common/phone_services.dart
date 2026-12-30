import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

/// Phone calls, web pages, the phone's screen lock, and the two trip sounds: a soft one for "recorded",
/// a low one for "not recorded".
abstract class PhoneServices {
  Future<void> okSound();
  Future<void> problemSound();

  /// Opens the dialler with the number. False when this device cannot.
  Future<bool> call(String phone);

  /// Opens a web page in the phone's browser.
  Future<bool> openPage(String url);

  /// Whether the phone asks for a PIN, pattern, password, finger or face. True when it cannot be
  /// known (in a browser): a doubt must not keep a bus from leaving.
  Future<bool> screenLockOn();

  /// The phone's own page for setting a screen lock.
  Future<void> openScreenLockSettings();
}

/// Asked again each time the crew comes back to the app.
final screenLockProvider = FutureProvider<bool>((ref) => ref.watch(phoneServicesProvider).screenLockOn());

final phoneServicesProvider = Provider<PhoneServices>((ref) {
  final services = _DevicePhoneServices();
  ref.onDispose(services.dispose);
  return services;
});

class _DevicePhoneServices implements PhoneServices {
  final _ok = AudioPlayer();
  final _problem = AudioPlayer();
  static const _phone = MethodChannel('ke.shuleride/phone'); // MainActivity.kt

  Future<void> _play(AudioPlayer player, String file) async {
    try {
      await player.stop();
      await player.play(AssetSource('sounds/$file'));
    } catch (_) {
      // No sound is no reason to stop a trip; the screen and the vibration say the same thing.
    }
  }

  @override
  Future<void> okSound() => _play(_ok, 'ok.wav');
  @override
  Future<void> problemSound() => _play(_problem, 'problem.wav');

  @override
  Future<bool> call(String phone) async {
    try {
      return await launchUrl(Uri(scheme: 'tel', path: phone.replaceAll(RegExp(r'[^\d+]'), '')));
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> openPage(String url) async {
    try {
      return await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> screenLockOn() async {
    try {
      return await _phone.invokeMethod<bool>('screenLockOn') ?? true;
    } catch (_) {
      return true;
    }
  }

  @override
  Future<void> openScreenLockSettings() async {
    try {
      await _phone.invokeMethod<void>('openScreenLockSettings');
    } catch (_) {
      // The text on the screen says what to do.
    }
  }

  void dispose() {
    _ok.dispose();
    _problem.dispose();
  }
}
