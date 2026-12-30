import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations;
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_sw.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('sw'),
  ];

  /// No description provided for @appName.
  ///
  /// In en, this message translates to:
  /// **'ShuleRide'**
  String get appName;

  /// No description provided for @loginTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get loginTitle;

  /// No description provided for @loginSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Use the same email or phone number, and password, as for the school system.'**
  String get loginSubtitle;

  /// No description provided for @signIn.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signIn;

  /// No description provided for @checking.
  ///
  /// In en, this message translates to:
  /// **'Checking…'**
  String get checking;

  /// No description provided for @privacyNote.
  ///
  /// In en, this message translates to:
  /// **'By signing in you agree to how ShuleRide uses your data.'**
  String get privacyNote;

  /// No description provided for @chooseRoleTitle.
  ///
  /// In en, this message translates to:
  /// **'Which school today?'**
  String get chooseRoleTitle;

  /// No description provided for @chooseRoleSubtitle.
  ///
  /// In en, this message translates to:
  /// **'You work on a bus for more than one school. Choose one; you can switch later.'**
  String get chooseRoleSubtitle;

  /// No description provided for @roleAssistant.
  ///
  /// In en, this message translates to:
  /// **'Bus assistant'**
  String get roleAssistant;

  /// No description provided for @roleDriver.
  ///
  /// In en, this message translates to:
  /// **'Driver'**
  String get roleDriver;

  /// No description provided for @notRegisteredTitle.
  ///
  /// In en, this message translates to:
  /// **'You\'re not in the crew of a bus'**
  String get notRegisteredTitle;

  /// No description provided for @notRegisteredBody.
  ///
  /// In en, this message translates to:
  /// **'Ask the school to make {who} a driver or bus assistant. Then tap Try again.'**
  String notRegisteredBody(String who);

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @menu.
  ///
  /// In en, this message translates to:
  /// **'Menu'**
  String get menu;

  /// No description provided for @switchRole.
  ///
  /// In en, this message translates to:
  /// **'Switch school'**
  String get switchRole;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get retry;

  /// No description provided for @greetingMorning.
  ///
  /// In en, this message translates to:
  /// **'Good morning, {name}'**
  String greetingMorning(String name);

  /// No description provided for @greetingAfternoon.
  ///
  /// In en, this message translates to:
  /// **'Good afternoon, {name}'**
  String greetingAfternoon(String name);

  /// No description provided for @greetingEvening.
  ///
  /// In en, this message translates to:
  /// **'Good evening, {name}'**
  String greetingEvening(String name);

  /// No description provided for @today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get today;

  /// No description provided for @morningTrip.
  ///
  /// In en, this message translates to:
  /// **'Morning trip'**
  String get morningTrip;

  /// No description provided for @afternoonTrip.
  ///
  /// In en, this message translates to:
  /// **'Afternoon trip'**
  String get afternoonTrip;

  /// No description provided for @startTrip.
  ///
  /// In en, this message translates to:
  /// **'Start trip'**
  String get startTrip;

  /// No description provided for @tripStartsAt.
  ///
  /// In en, this message translates to:
  /// **'Starts {time}'**
  String tripStartsAt(String time);

  /// No description provided for @studentsOnBus.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child on this bus} other{{count} children on this bus}}'**
  String studentsOnBus(int count);

  /// No description provided for @noBusTitle.
  ///
  /// In en, this message translates to:
  /// **'You\'re not on a bus yet'**
  String get noBusTitle;

  /// No description provided for @noBusBody.
  ///
  /// In en, this message translates to:
  /// **'Ask your transport manager to assign you to a bus.'**
  String get noBusBody;

  /// No description provided for @statusOnTrip.
  ///
  /// In en, this message translates to:
  /// **'On trip'**
  String get statusOnTrip;

  /// No description provided for @statusAlert.
  ///
  /// In en, this message translates to:
  /// **'Needs attention'**
  String get statusAlert;

  /// No description provided for @undo.
  ///
  /// In en, this message translates to:
  /// **'Undo'**
  String get undo;

  /// No description provided for @allSynced.
  ///
  /// In en, this message translates to:
  /// **'All synced'**
  String get allSynced;

  /// No description provided for @waitingToSync.
  ///
  /// In en, this message translates to:
  /// **'{count} waiting'**
  String waitingToSync(int count);

  /// No description provided for @onBoardCount.
  ///
  /// In en, this message translates to:
  /// **'{onBoard} of {total} on board'**
  String onBoardCount(int onBoard, int total);

  /// No description provided for @errorAccessTitle.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load your account'**
  String get errorAccessTitle;

  /// No description provided for @errorTooManyRequests.
  ///
  /// In en, this message translates to:
  /// **'Too many attempts. Wait a few minutes, then try again.'**
  String get errorTooManyRequests;

  /// No description provided for @errorNetwork.
  ///
  /// In en, this message translates to:
  /// **'You seem to be offline. Check your connection and try again.'**
  String get errorNetwork;

  /// No description provided for @errorGeneric.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Please try again.'**
  String get errorGeneric;

  /// No description provided for @openTrip.
  ///
  /// In en, this message translates to:
  /// **'Open trip'**
  String get openTrip;

  /// No description provided for @seeTrip.
  ///
  /// In en, this message translates to:
  /// **'See trip'**
  String get seeTrip;

  /// No description provided for @tripStartedAt.
  ///
  /// In en, this message translates to:
  /// **'Started {time}'**
  String tripStartedAt(String time);

  /// No description provided for @tripFinishedAt.
  ///
  /// In en, this message translates to:
  /// **'Finished {time}'**
  String tripFinishedAt(String time);

  /// No description provided for @tripFinished.
  ///
  /// In en, this message translates to:
  /// **'Finished'**
  String get tripFinished;

  /// No description provided for @tripNotStarted.
  ///
  /// In en, this message translates to:
  /// **'Not started'**
  String get tripNotStarted;

  /// No description provided for @finishOtherTripFirst.
  ///
  /// In en, this message translates to:
  /// **'Finish the other trip first.'**
  String get finishOtherTripFirst;

  /// No description provided for @stillOpenMorning.
  ///
  /// In en, this message translates to:
  /// **'The morning trip of {date} is still open'**
  String stillOpenMorning(String date);

  /// No description provided for @stillOpenAfternoon.
  ///
  /// In en, this message translates to:
  /// **'The afternoon trip of {date} is still open'**
  String stillOpenAfternoon(String date);

  /// No description provided for @noRouteTitle.
  ///
  /// In en, this message translates to:
  /// **'Your bus has no route yet'**
  String get noRouteTitle;

  /// No description provided for @noRouteBody.
  ///
  /// In en, this message translates to:
  /// **'Ask your transport manager to give it one.'**
  String get noRouteBody;

  /// No description provided for @leftAtSchool.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child is} other{{count} children are}} still marked on board. Look through the bus now. Tap each child who has got off.'**
  String leftAtSchool(int count);

  /// No description provided for @refusedNotice.
  ///
  /// In en, this message translates to:
  /// **'The school\'s system is not accepting this trip. Your taps are safe on this phone. Call your transport manager.'**
  String get refusedNotice;

  /// No description provided for @storageNotice.
  ///
  /// In en, this message translates to:
  /// **'This phone is full. Delete some photos or videos now, and keep this app open.'**
  String get storageNotice;

  /// No description provided for @signOutBlockedTitle.
  ///
  /// In en, this message translates to:
  /// **'You can\'t sign out yet'**
  String get signOutBlockedTitle;

  /// No description provided for @signOutBlockedTrip.
  ///
  /// In en, this message translates to:
  /// **'A trip is still running. End it first.'**
  String get signOutBlockedTrip;

  /// No description provided for @signOutBlockedWaiting.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 thing is} other{{count} things are}} still waiting to be sent. Find signal, then try again.'**
  String signOutBlockedWaiting(int count);

  /// No description provided for @ok.
  ///
  /// In en, this message translates to:
  /// **'OK'**
  String get ok;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @checkBusTitle.
  ///
  /// In en, this message translates to:
  /// **'Is this your bus?'**
  String get checkBusTitle;

  /// No description provided for @checkBusHint.
  ///
  /// In en, this message translates to:
  /// **'Check the number plate before you start.'**
  String get checkBusHint;

  /// No description provided for @expectedCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child expected} other{{count} children expected}}'**
  String expectedCount(int count);

  /// No description provided for @reportedAbsentTitle.
  ///
  /// In en, this message translates to:
  /// **'Not coming today'**
  String get reportedAbsentTitle;

  /// No description provided for @noAbsences.
  ///
  /// In en, this message translates to:
  /// **'No absences reported'**
  String get noAbsences;

  /// No description provided for @absentCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 reported absent} other{{count} reported absent}}'**
  String absentCount(int count);

  /// No description provided for @listSavedAt.
  ///
  /// In en, this message translates to:
  /// **'This list was saved on {date}. It may have changed.'**
  String listSavedAt(String date);

  /// No description provided for @sharingExplained.
  ///
  /// In en, this message translates to:
  /// **'The school sees where the bus is from the start of the trip until you end it.'**
  String get sharingExplained;

  /// No description provided for @nextStop.
  ///
  /// In en, this message translates to:
  /// **'Next stop'**
  String get nextStop;

  /// No description provided for @atStop.
  ///
  /// In en, this message translates to:
  /// **'You are at'**
  String get atStop;

  /// No description provided for @minutesAway.
  ///
  /// In en, this message translates to:
  /// **'{minutes, plural, =1{About 1 minute} other{About {minutes} minutes}}'**
  String minutesAway(int minutes);

  /// No description provided for @dueAt.
  ///
  /// In en, this message translates to:
  /// **'Planned for {time}'**
  String dueAt(String time);

  /// No description provided for @stopProgress.
  ///
  /// In en, this message translates to:
  /// **'Stop {n} of {total}'**
  String stopProgress(int n, int total);

  /// No description provided for @previousStop.
  ///
  /// In en, this message translates to:
  /// **'Back to the stop before'**
  String get previousStop;

  /// No description provided for @leaveStop.
  ///
  /// In en, this message translates to:
  /// **'Next stop'**
  String get leaveStop;

  /// No description provided for @leaveSchool.
  ///
  /// In en, this message translates to:
  /// **'Leave school'**
  String get leaveSchool;

  /// No description provided for @thisStop.
  ///
  /// In en, this message translates to:
  /// **'This stop'**
  String get thisStop;

  /// No description provided for @allChildren.
  ///
  /// In en, this message translates to:
  /// **'All children'**
  String get allChildren;

  /// No description provided for @noChildrenHereTitle.
  ///
  /// In en, this message translates to:
  /// **'No children at this stop'**
  String get noChildrenHereTitle;

  /// No description provided for @noChildrenHereBody.
  ///
  /// In en, this message translates to:
  /// **'Carry on to the next one.'**
  String get noChildrenHereBody;

  /// No description provided for @nobodyOnBoardTitle.
  ///
  /// In en, this message translates to:
  /// **'Nobody is on the bus'**
  String get nobodyOnBoardTitle;

  /// No description provided for @nobodyOnBoardBody.
  ///
  /// In en, this message translates to:
  /// **'Children you marked on board show here.'**
  String get nobodyOnBoardBody;

  /// No description provided for @cardExpected.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get cardExpected;

  /// No description provided for @cardOnBoard.
  ///
  /// In en, this message translates to:
  /// **'On the bus'**
  String get cardOnBoard;

  /// No description provided for @cardOff.
  ///
  /// In en, this message translates to:
  /// **'Off the bus'**
  String get cardOff;

  /// No description provided for @cardAbsent.
  ///
  /// In en, this message translates to:
  /// **'Absent'**
  String get cardAbsent;

  /// No description provided for @medicalFlag.
  ///
  /// In en, this message translates to:
  /// **'has medical notes'**
  String get medicalFlag;

  /// No description provided for @isOnBoard.
  ///
  /// In en, this message translates to:
  /// **'{name} is on the bus'**
  String isOnBoard(String name);

  /// No description provided for @isOff.
  ///
  /// In en, this message translates to:
  /// **'{name} got off'**
  String isOff(String name);

  /// No description provided for @isAbsent.
  ///
  /// In en, this message translates to:
  /// **'{name} marked absent'**
  String isAbsent(String name);

  /// No description provided for @tooSoon.
  ///
  /// In en, this message translates to:
  /// **'You just marked {name}. To change it, press and hold the photo.'**
  String tooSoon(String name);

  /// No description provided for @alreadyOff.
  ///
  /// In en, this message translates to:
  /// **'{name} is already off the bus. To change it, press and hold the photo.'**
  String alreadyOff(String name);

  /// No description provided for @farTitle.
  ///
  /// In en, this message translates to:
  /// **'Is {name} getting off here?'**
  String farTitle(String name);

  /// No description provided for @farBodySchool.
  ///
  /// In en, this message translates to:
  /// **'This is not school. If you say yes, the school will be told.'**
  String get farBodySchool;

  /// No description provided for @farBodyStop.
  ///
  /// In en, this message translates to:
  /// **'This is not {stop}. If you say yes, the school will be told.'**
  String farBodyStop(String stop);

  /// No description provided for @farYes.
  ///
  /// In en, this message translates to:
  /// **'Yes, getting off here'**
  String get farYes;

  /// No description provided for @farNo.
  ///
  /// In en, this message translates to:
  /// **'No, still on the bus'**
  String get farNo;

  /// No description provided for @markAbsent.
  ///
  /// In en, this message translates to:
  /// **'Mark absent'**
  String get markAbsent;

  /// No description provided for @undoLast.
  ///
  /// In en, this message translates to:
  /// **'Undo \"{what}\"'**
  String undoLast(String what);

  /// No description provided for @medicalTitle.
  ///
  /// In en, this message translates to:
  /// **'Medical'**
  String get medicalTitle;

  /// No description provided for @noMedical.
  ///
  /// In en, this message translates to:
  /// **'No medical notes'**
  String get noMedical;

  /// No description provided for @callPerson.
  ///
  /// In en, this message translates to:
  /// **'Call {name}'**
  String callPerson(String name);

  /// No description provided for @callFailed.
  ///
  /// In en, this message translates to:
  /// **'This phone can\'t make the call. The number is {phone}.'**
  String callFailed(String phone);

  /// No description provided for @markAllBoarded.
  ///
  /// In en, this message translates to:
  /// **'Mark all boarded'**
  String get markAllBoarded;

  /// No description provided for @headcountTitle.
  ///
  /// In en, this message translates to:
  /// **'Count the children on the bus'**
  String get headcountTitle;

  /// No description provided for @headcountBody.
  ///
  /// In en, this message translates to:
  /// **'Walk through the bus and count. Then type the number.'**
  String get headcountBody;

  /// No description provided for @headcountLabel.
  ///
  /// In en, this message translates to:
  /// **'Children on the bus'**
  String get headcountLabel;

  /// No description provided for @confirmCount.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get confirmCount;

  /// No description provided for @headcountDiffers.
  ///
  /// In en, this message translates to:
  /// **'You counted {typed}, but the list has {total}: {onBoard} marked on the bus and {notMarked} not marked. Tap each child who is on the bus, then count again.'**
  String headcountDiffers(int typed, int total, int onBoard, int notMarked);

  /// No description provided for @tapTheChildren.
  ///
  /// In en, this message translates to:
  /// **'Tap the children'**
  String get tapTheChildren;

  /// No description provided for @headcountList.
  ///
  /// In en, this message translates to:
  /// **'Not marked yet'**
  String get headcountList;

  /// No description provided for @headcountOk.
  ///
  /// In en, this message translates to:
  /// **'Headcount agrees: {count}'**
  String headcountOk(int count);

  /// No description provided for @notBoardedTitle.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child is not on the bus} other{{count} children are not on the bus}}'**
  String notBoardedTitle(int count);

  /// No description provided for @notBoardedBody.
  ///
  /// In en, this message translates to:
  /// **'You left {stop}. What happened?'**
  String notBoardedBody(String stop);

  /// No description provided for @onTheBus.
  ///
  /// In en, this message translates to:
  /// **'On the bus'**
  String get onTheBus;

  /// No description provided for @waitForThem.
  ///
  /// In en, this message translates to:
  /// **'Go back and wait'**
  String get waitForThem;

  /// No description provided for @notOffTitle.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child is still on the bus} other{{count} children are still on the bus}}'**
  String notOffTitle(int count);

  /// No description provided for @notOffBody.
  ///
  /// In en, this message translates to:
  /// **'They should have got off at {stop}.'**
  String notOffBody(String stop);

  /// No description provided for @gotOff.
  ///
  /// In en, this message translates to:
  /// **'Got off'**
  String get gotOff;

  /// No description provided for @stillOnBus.
  ///
  /// In en, this message translates to:
  /// **'Still on the bus'**
  String get stillOnBus;

  /// No description provided for @allOffAtSchool.
  ///
  /// In en, this message translates to:
  /// **'All off at school'**
  String get allOffAtSchool;

  /// No description provided for @endTrip.
  ///
  /// In en, this message translates to:
  /// **'End trip'**
  String get endTrip;

  /// No description provided for @finishTitle.
  ///
  /// In en, this message translates to:
  /// **'Before you finish'**
  String get finishTitle;

  /// No description provided for @finishStepOff.
  ///
  /// In en, this message translates to:
  /// **'Everyone is off the bus'**
  String get finishStepOff;

  /// No description provided for @finishStillOn.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child is still marked on the bus} other{{count} children are still marked on the bus}}'**
  String finishStillOn(int count);

  /// No description provided for @neverBoarded.
  ///
  /// In en, this message translates to:
  /// **'Was never on'**
  String get neverBoarded;

  /// No description provided for @finishStepWalk.
  ///
  /// In en, this message translates to:
  /// **'I walked to the back of the bus and looked at every seat'**
  String get finishStepWalk;

  /// No description provided for @finishStepHold.
  ///
  /// In en, this message translates to:
  /// **'Hold the button to finish'**
  String get finishStepHold;

  /// No description provided for @holdToEnd.
  ///
  /// In en, this message translates to:
  /// **'Hold to end the trip'**
  String get holdToEnd;

  /// No description provided for @tripEnded.
  ///
  /// In en, this message translates to:
  /// **'Trip ended'**
  String get tripEnded;

  /// No description provided for @driverStillOn.
  ///
  /// In en, this message translates to:
  /// **'The bus assistant still has {count, plural, =1{1 child} other{{count} children}} marked on the bus. The trip can\'t end yet.'**
  String driverStillOn(int count);

  /// No description provided for @neverMarked.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 child was never marked} other{{count} children were never marked}}'**
  String neverMarked(int count);

  /// No description provided for @doneTitle.
  ///
  /// In en, this message translates to:
  /// **'Trip finished'**
  String get doneTitle;

  /// No description provided for @doneMorning.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No children rode today.} =1{1 child got to school.} other{{count} children got to school.}}'**
  String doneMorning(int count);

  /// No description provided for @doneAfternoon.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No children rode today.} =1{1 child got home.} other{{count} children got home.}}'**
  String doneAfternoon(int count);

  /// No description provided for @doneDriver.
  ///
  /// In en, this message translates to:
  /// **'The bus is parked and its location is no longer shared.'**
  String get doneDriver;

  /// No description provided for @doneSending.
  ///
  /// In en, this message translates to:
  /// **'Your phone will send the rest when it has signal. Keep it on.'**
  String get doneSending;

  /// No description provided for @backToToday.
  ///
  /// In en, this message translates to:
  /// **'Back to Today'**
  String get backToToday;

  /// No description provided for @driverOnBoard.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No children on board} =1{1 child on board} other{{count} children on board}}'**
  String driverOnBoard(int count);

  /// No description provided for @driverNote.
  ///
  /// In en, this message translates to:
  /// **'The bus assistant marks the children.'**
  String get driverNote;

  /// No description provided for @assistantRuns.
  ///
  /// In en, this message translates to:
  /// **'The bus assistant runs this trip and shares the location.'**
  String get assistantRuns;

  /// No description provided for @sharingOn.
  ///
  /// In en, this message translates to:
  /// **'Sharing location'**
  String get sharingOn;

  /// No description provided for @sharingElsewhere.
  ///
  /// In en, this message translates to:
  /// **'Location is shared from the other phone'**
  String get sharingElsewhere;

  /// No description provided for @locationOff.
  ///
  /// In en, this message translates to:
  /// **'Location is off, so the school can\'t see the bus.'**
  String get locationOff;

  /// No description provided for @locationDenied.
  ///
  /// In en, this message translates to:
  /// **'ShuleRide may not use location, so the school can\'t see the bus.'**
  String get locationDenied;

  /// No description provided for @turnOn.
  ///
  /// In en, this message translates to:
  /// **'Turn on'**
  String get turnOn;

  /// No description provided for @sharingNoticeTitle.
  ///
  /// In en, this message translates to:
  /// **'Trip running'**
  String get sharingNoticeTitle;

  /// No description provided for @sharingNoticeText.
  ///
  /// In en, this message translates to:
  /// **'ShuleRide is sharing the bus\'s location with the school.'**
  String get sharingNoticeText;

  /// No description provided for @notSentYet.
  ///
  /// In en, this message translates to:
  /// **'{count} waiting, no signal'**
  String notSentYet(int count);

  /// No description provided for @emergency.
  ///
  /// In en, this message translates to:
  /// **'Emergency'**
  String get emergency;

  /// No description provided for @emergencyTitle.
  ///
  /// In en, this message translates to:
  /// **'Send an emergency alert?'**
  String get emergencyTitle;

  /// No description provided for @emergencyBody.
  ///
  /// In en, this message translates to:
  /// **'The school gets a red alert with the bus and where it is.'**
  String get emergencyBody;

  /// No description provided for @holdToSend.
  ///
  /// In en, this message translates to:
  /// **'Hold to send the alert'**
  String get holdToSend;

  /// No description provided for @emergencySending.
  ///
  /// In en, this message translates to:
  /// **'Sending the alert'**
  String get emergencySending;

  /// No description provided for @emergencySent.
  ///
  /// In en, this message translates to:
  /// **'The school has been alerted'**
  String get emergencySent;

  /// No description provided for @emergencyWaiting.
  ///
  /// In en, this message translates to:
  /// **'No signal yet. The alert will go as soon as there is. Call the school now.'**
  String get emergencyWaiting;

  /// No description provided for @callSchool.
  ///
  /// In en, this message translates to:
  /// **'Call the school'**
  String get callSchool;

  /// No description provided for @close.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// No description provided for @noStopSet.
  ///
  /// In en, this message translates to:
  /// **'No stop set'**
  String get noStopSet;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @english.
  ///
  /// In en, this message translates to:
  /// **'English'**
  String get english;

  /// No description provided for @kiswahili.
  ///
  /// In en, this message translates to:
  /// **'Kiswahili'**
  String get kiswahili;

  /// No description provided for @privacyFull.
  ///
  /// In en, this message translates to:
  /// **'Read the full privacy policy'**
  String get privacyFull;

  /// No description provided for @screenLockTitle.
  ///
  /// In en, this message translates to:
  /// **'Turn on your phone\'s screen lock'**
  String get screenLockTitle;

  /// No description provided for @screenLockBody.
  ///
  /// In en, this message translates to:
  /// **'This app shows children\'s names and photos. A PIN, pattern or fingerprint keeps them private if the phone is lost. Set one, then come back here.'**
  String get screenLockBody;

  /// No description provided for @screenLockOpen.
  ///
  /// In en, this message translates to:
  /// **'Open phone settings'**
  String get screenLockOpen;

  /// No description provided for @whoLabel.
  ///
  /// In en, this message translates to:
  /// **'Email or phone number'**
  String get whoLabel;

  /// No description provided for @passwordLabel.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get passwordLabel;

  /// No description provided for @showPassword.
  ///
  /// In en, this message translates to:
  /// **'Show the password'**
  String get showPassword;

  /// No description provided for @hidePassword.
  ///
  /// In en, this message translates to:
  /// **'Hide the password'**
  String get hidePassword;

  /// No description provided for @forgotPassword.
  ///
  /// In en, this message translates to:
  /// **'Forgotten your password? Ask the school office for a new one.'**
  String get forgotPassword;

  /// No description provided for @errorIncomplete.
  ///
  /// In en, this message translates to:
  /// **'Fill in both boxes.'**
  String get errorIncomplete;

  /// No description provided for @errorWrongSignIn.
  ///
  /// In en, this message translates to:
  /// **'That doesn\'t match a sign-in we know. Check both, then try again.'**
  String get errorWrongSignIn;

  /// No description provided for @noteLabel.
  ///
  /// In en, this message translates to:
  /// **'Note from the school'**
  String get noteLabel;

  /// No description provided for @collectedBy.
  ///
  /// In en, this message translates to:
  /// **'Collected by'**
  String get collectedBy;

  /// No description provided for @bookingsTitle.
  ///
  /// In en, this message translates to:
  /// **'Matches and outings'**
  String get bookingsTitle;

  /// No description provided for @bookingYouDrive.
  ///
  /// In en, this message translates to:
  /// **'You drive'**
  String get bookingYouDrive;

  /// No description provided for @bookingDrives.
  ///
  /// In en, this message translates to:
  /// **'{name} drives'**
  String bookingDrives(String name);

  /// No description provided for @bookingNoDriver.
  ///
  /// In en, this message translates to:
  /// **'No driver chosen yet'**
  String get bookingNoDriver;

  /// No description provided for @bookingPeople.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 person} other{{count} people}}'**
  String bookingPeople(int count);

  /// No description provided for @bookingWith.
  ///
  /// In en, this message translates to:
  /// **'With {contact}'**
  String bookingWith(String contact);

  /// No description provided for @updateTitle.
  ///
  /// In en, this message translates to:
  /// **'A new version is ready'**
  String get updateTitle;

  /// No description provided for @updateBody.
  ///
  /// In en, this message translates to:
  /// **'Install it when the bus is parked. Nothing on this phone is lost.'**
  String get updateBody;

  /// No description provided for @updateGet.
  ///
  /// In en, this message translates to:
  /// **'Get it'**
  String get updateGet;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'sw'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'sw':
      return AppLocalizationsSw();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
