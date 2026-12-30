// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'ShuleRide';

  @override
  String get loginTitle => 'Sign in';

  @override
  String get loginSubtitle =>
      'Use the same email or phone number, and password, as for the school system.';

  @override
  String get signIn => 'Sign in';

  @override
  String get checking => 'Checking…';

  @override
  String get privacyNote =>
      'By signing in you agree to how ShuleRide uses your data.';

  @override
  String get chooseRoleTitle => 'Which school today?';

  @override
  String get chooseRoleSubtitle =>
      'You work on a bus for more than one school. Choose one; you can switch later.';

  @override
  String get roleAssistant => 'Bus assistant';

  @override
  String get roleDriver => 'Driver';

  @override
  String get notRegisteredTitle => 'You\'re not in the crew of a bus';

  @override
  String notRegisteredBody(String who) {
    return 'Ask the school to make $who a driver or bus assistant. Then tap Try again.';
  }

  @override
  String get signOut => 'Sign out';

  @override
  String get menu => 'Menu';

  @override
  String get switchRole => 'Switch school';

  @override
  String get retry => 'Try again';

  @override
  String greetingMorning(String name) {
    return 'Good morning, $name';
  }

  @override
  String greetingAfternoon(String name) {
    return 'Good afternoon, $name';
  }

  @override
  String greetingEvening(String name) {
    return 'Good evening, $name';
  }

  @override
  String get today => 'Today';

  @override
  String get morningTrip => 'Morning trip';

  @override
  String get afternoonTrip => 'Afternoon trip';

  @override
  String get startTrip => 'Start trip';

  @override
  String tripStartsAt(String time) {
    return 'Starts $time';
  }

  @override
  String studentsOnBus(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children on this bus',
      one: '1 child on this bus',
    );
    return '$_temp0';
  }

  @override
  String get noBusTitle => 'You\'re not on a bus yet';

  @override
  String get noBusBody => 'Ask your transport manager to assign you to a bus.';

  @override
  String get statusOnTrip => 'On trip';

  @override
  String get statusAlert => 'Needs attention';

  @override
  String get undo => 'Undo';

  @override
  String get allSynced => 'All synced';

  @override
  String waitingToSync(int count) {
    return '$count waiting';
  }

  @override
  String onBoardCount(int onBoard, int total) {
    return '$onBoard of $total on board';
  }

  @override
  String get errorAccessTitle => 'We couldn\'t load your account';

  @override
  String get errorTooManyRequests =>
      'Too many attempts. Wait a few minutes, then try again.';

  @override
  String get errorNetwork =>
      'You seem to be offline. Check your connection and try again.';

  @override
  String get errorGeneric => 'Something went wrong. Please try again.';

  @override
  String get openTrip => 'Open trip';

  @override
  String get seeTrip => 'See trip';

  @override
  String tripStartedAt(String time) {
    return 'Started $time';
  }

  @override
  String tripFinishedAt(String time) {
    return 'Finished $time';
  }

  @override
  String get tripFinished => 'Finished';

  @override
  String get tripNotStarted => 'Not started';

  @override
  String get finishOtherTripFirst => 'Finish the other trip first.';

  @override
  String stillOpenMorning(String date) {
    return 'The morning trip of $date is still open';
  }

  @override
  String stillOpenAfternoon(String date) {
    return 'The afternoon trip of $date is still open';
  }

  @override
  String get noRouteTitle => 'Your bus has no route yet';

  @override
  String get noRouteBody => 'Ask your transport manager to give it one.';

  @override
  String leftAtSchool(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children are',
      one: '1 child is',
    );
    return '$_temp0 still marked on board. Look through the bus now. Tap each child who has got off.';
  }

  @override
  String get refusedNotice =>
      'The school\'s system is not accepting this trip. Your taps are safe on this phone. Call your transport manager.';

  @override
  String get storageNotice =>
      'This phone is full. Delete some photos or videos now, and keep this app open.';

  @override
  String get signOutBlockedTitle => 'You can\'t sign out yet';

  @override
  String get signOutBlockedTrip => 'A trip is still running. End it first.';

  @override
  String signOutBlockedWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count things are',
      one: '1 thing is',
    );
    return '$_temp0 still waiting to be sent. Find signal, then try again.';
  }

  @override
  String get ok => 'OK';

  @override
  String get cancel => 'Cancel';

  @override
  String get checkBusTitle => 'Is this your bus?';

  @override
  String get checkBusHint => 'Check the number plate before you start.';

  @override
  String expectedCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children expected',
      one: '1 child expected',
    );
    return '$_temp0';
  }

  @override
  String get reportedAbsentTitle => 'Not coming today';

  @override
  String get noAbsences => 'No absences reported';

  @override
  String absentCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count reported absent',
      one: '1 reported absent',
    );
    return '$_temp0';
  }

  @override
  String listSavedAt(String date) {
    return 'This list was saved on $date. It may have changed.';
  }

  @override
  String get sharingExplained =>
      'The school sees where the bus is from the start of the trip until you end it.';

  @override
  String get nextStop => 'Next stop';

  @override
  String get atStop => 'You are at';

  @override
  String minutesAway(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: 'About $minutes minutes',
      one: 'About 1 minute',
    );
    return '$_temp0';
  }

  @override
  String dueAt(String time) {
    return 'Planned for $time';
  }

  @override
  String stopProgress(int n, int total) {
    return 'Stop $n of $total';
  }

  @override
  String get previousStop => 'Back to the stop before';

  @override
  String get leaveStop => 'Next stop';

  @override
  String get leaveSchool => 'Leave school';

  @override
  String get thisStop => 'This stop';

  @override
  String get allChildren => 'All children';

  @override
  String get noChildrenHereTitle => 'No children at this stop';

  @override
  String get noChildrenHereBody => 'Carry on to the next one.';

  @override
  String get nobodyOnBoardTitle => 'Nobody is on the bus';

  @override
  String get nobodyOnBoardBody => 'Children you marked on board show here.';

  @override
  String get cardExpected => 'Waiting';

  @override
  String get cardOnBoard => 'On the bus';

  @override
  String get cardOff => 'Off the bus';

  @override
  String get cardAbsent => 'Absent';

  @override
  String get medicalFlag => 'has medical notes';

  @override
  String isOnBoard(String name) {
    return '$name is on the bus';
  }

  @override
  String isOff(String name) {
    return '$name got off';
  }

  @override
  String isAbsent(String name) {
    return '$name marked absent';
  }

  @override
  String tooSoon(String name) {
    return 'You just marked $name. To change it, press and hold the photo.';
  }

  @override
  String alreadyOff(String name) {
    return '$name is already off the bus. To change it, press and hold the photo.';
  }

  @override
  String farTitle(String name) {
    return 'Is $name getting off here?';
  }

  @override
  String get farBodySchool =>
      'This is not school. If you say yes, the school will be told.';

  @override
  String farBodyStop(String stop) {
    return 'This is not $stop. If you say yes, the school will be told.';
  }

  @override
  String get farYes => 'Yes, getting off here';

  @override
  String get farNo => 'No, still on the bus';

  @override
  String get markAbsent => 'Mark absent';

  @override
  String undoLast(String what) {
    return 'Undo \"$what\"';
  }

  @override
  String get medicalTitle => 'Medical';

  @override
  String get noMedical => 'No medical notes';

  @override
  String callPerson(String name) {
    return 'Call $name';
  }

  @override
  String callFailed(String phone) {
    return 'This phone can\'t make the call. The number is $phone.';
  }

  @override
  String get markAllBoarded => 'Mark all boarded';

  @override
  String get headcountTitle => 'Count the children on the bus';

  @override
  String get headcountBody =>
      'Walk through the bus and count. Then type the number.';

  @override
  String get headcountLabel => 'Children on the bus';

  @override
  String get confirmCount => 'Confirm';

  @override
  String headcountDiffers(int typed, int total, int onBoard, int notMarked) {
    return 'You counted $typed, but the list has $total: $onBoard marked on the bus and $notMarked not marked. Tap each child who is on the bus, then count again.';
  }

  @override
  String get tapTheChildren => 'Tap the children';

  @override
  String get headcountList => 'Not marked yet';

  @override
  String headcountOk(int count) {
    return 'Headcount agrees: $count';
  }

  @override
  String notBoardedTitle(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children are not on the bus',
      one: '1 child is not on the bus',
    );
    return '$_temp0';
  }

  @override
  String notBoardedBody(String stop) {
    return 'You left $stop. What happened?';
  }

  @override
  String get onTheBus => 'On the bus';

  @override
  String get waitForThem => 'Go back and wait';

  @override
  String notOffTitle(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children are still on the bus',
      one: '1 child is still on the bus',
    );
    return '$_temp0';
  }

  @override
  String notOffBody(String stop) {
    return 'They should have got off at $stop.';
  }

  @override
  String get gotOff => 'Got off';

  @override
  String get stillOnBus => 'Still on the bus';

  @override
  String get allOffAtSchool => 'All off at school';

  @override
  String get endTrip => 'End trip';

  @override
  String get finishTitle => 'Before you finish';

  @override
  String get finishStepOff => 'Everyone is off the bus';

  @override
  String finishStillOn(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children are still marked on the bus',
      one: '1 child is still marked on the bus',
    );
    return '$_temp0';
  }

  @override
  String get neverBoarded => 'Was never on';

  @override
  String get finishStepWalk =>
      'I walked to the back of the bus and looked at every seat';

  @override
  String get finishStepHold => 'Hold the button to finish';

  @override
  String get holdToEnd => 'Hold to end the trip';

  @override
  String get tripEnded => 'Trip ended';

  @override
  String driverStillOn(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children',
      one: '1 child',
    );
    return 'The bus assistant still has $_temp0 marked on the bus. The trip can\'t end yet.';
  }

  @override
  String neverMarked(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children were never marked',
      one: '1 child was never marked',
    );
    return '$_temp0';
  }

  @override
  String get doneTitle => 'Trip finished';

  @override
  String doneMorning(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children got to school.',
      one: '1 child got to school.',
      zero: 'No children rode today.',
    );
    return '$_temp0';
  }

  @override
  String doneAfternoon(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children got home.',
      one: '1 child got home.',
      zero: 'No children rode today.',
    );
    return '$_temp0';
  }

  @override
  String get doneDriver =>
      'The bus is parked and its location is no longer shared.';

  @override
  String get doneSending =>
      'Your phone will send the rest when it has signal. Keep it on.';

  @override
  String get backToToday => 'Back to Today';

  @override
  String driverOnBoard(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count children on board',
      one: '1 child on board',
      zero: 'No children on board',
    );
    return '$_temp0';
  }

  @override
  String get driverNote => 'The bus assistant marks the children.';

  @override
  String get assistantRuns =>
      'The bus assistant runs this trip and shares the location.';

  @override
  String get sharingOn => 'Sharing location';

  @override
  String get sharingElsewhere => 'Location is shared from the other phone';

  @override
  String get locationOff =>
      'Location is off, so the school can\'t see the bus.';

  @override
  String get locationDenied =>
      'ShuleRide may not use location, so the school can\'t see the bus.';

  @override
  String get turnOn => 'Turn on';

  @override
  String get sharingNoticeTitle => 'Trip running';

  @override
  String get sharingNoticeText =>
      'ShuleRide is sharing the bus\'s location with the school.';

  @override
  String notSentYet(int count) {
    return '$count waiting, no signal';
  }

  @override
  String get emergency => 'Emergency';

  @override
  String get emergencyTitle => 'Send an emergency alert?';

  @override
  String get emergencyBody =>
      'The school gets a red alert with the bus and where it is.';

  @override
  String get holdToSend => 'Hold to send the alert';

  @override
  String get emergencySending => 'Sending the alert';

  @override
  String get emergencySent => 'The school has been alerted';

  @override
  String get emergencyWaiting =>
      'No signal yet. The alert will go as soon as there is. Call the school now.';

  @override
  String get callSchool => 'Call the school';

  @override
  String get close => 'Close';

  @override
  String get noStopSet => 'No stop set';

  @override
  String get language => 'Language';

  @override
  String get english => 'English';

  @override
  String get kiswahili => 'Kiswahili';

  @override
  String get privacyFull => 'Read the full privacy policy';

  @override
  String get screenLockTitle => 'Turn on your phone\'s screen lock';

  @override
  String get screenLockBody =>
      'This app shows children\'s names and photos. A PIN, pattern or fingerprint keeps them private if the phone is lost. Set one, then come back here.';

  @override
  String get screenLockOpen => 'Open phone settings';

  @override
  String get whoLabel => 'Email or phone number';

  @override
  String get passwordLabel => 'Password';

  @override
  String get showPassword => 'Show the password';

  @override
  String get hidePassword => 'Hide the password';

  @override
  String get forgotPassword =>
      'Forgotten your password? Ask the school office for a new one.';

  @override
  String get errorIncomplete => 'Fill in both boxes.';

  @override
  String get errorWrongSignIn =>
      'That doesn\'t match a sign-in we know. Check both, then try again.';

  @override
  String get noteLabel => 'Note from the school';

  @override
  String get collectedBy => 'Collected by';

  @override
  String get bookingsTitle => 'Matches and outings';

  @override
  String get bookingYouDrive => 'You drive';

  @override
  String bookingDrives(String name) {
    return '$name drives';
  }

  @override
  String get bookingNoDriver => 'No driver chosen yet';

  @override
  String bookingPeople(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count people',
      one: '1 person',
    );
    return '$_temp0';
  }

  @override
  String bookingWith(String contact) {
    return 'With $contact';
  }

  @override
  String get updateTitle => 'A new version is ready';

  @override
  String get updateBody =>
      'Install it when the bus is parked. Nothing on this phone is lost.';

  @override
  String get updateGet => 'Get it';
}
