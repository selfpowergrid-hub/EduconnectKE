// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Swahili (`sw`).
class AppLocalizationsSw extends AppLocalizations {
  AppLocalizationsSw([String locale = 'sw']) : super(locale);

  @override
  String get appName => 'ShuleRide';

  @override
  String get loginTitle => 'Ingia';

  @override
  String get loginSubtitle =>
      'Tumia barua pepe au nambari ya simu, na nenosiri, unazotumia kwenye mfumo wa shule.';

  @override
  String get signIn => 'Ingia';

  @override
  String get checking => 'Inakagua…';

  @override
  String get privacyNote =>
      'Kwa kuingia unakubali jinsi ShuleRide inavyotumia taarifa zako.';

  @override
  String get chooseRoleTitle => 'Shule gani leo?';

  @override
  String get chooseRoleSubtitle =>
      'Unafanya kazi kwenye basi la zaidi ya shule moja. Chagua moja; unaweza kubadilisha baadaye.';

  @override
  String get roleAssistant => 'Msaidizi wa basi';

  @override
  String get roleDriver => 'Dereva';

  @override
  String get notRegisteredTitle => 'Humo kwenye wafanyakazi wa basi';

  @override
  String notRegisteredBody(String who) {
    return 'Omba shule imweke $who kuwa dereva au msaidizi wa basi. Kisha gusa Jaribu tena.';
  }

  @override
  String get signOut => 'Toka';

  @override
  String get menu => 'Menyu';

  @override
  String get switchRole => 'Badilisha shule';

  @override
  String get retry => 'Jaribu tena';

  @override
  String greetingMorning(String name) {
    return 'Habari za asubuhi, $name';
  }

  @override
  String greetingAfternoon(String name) {
    return 'Habari za mchana, $name';
  }

  @override
  String greetingEvening(String name) {
    return 'Habari za jioni, $name';
  }

  @override
  String get today => 'Leo';

  @override
  String get morningTrip => 'Safari ya asubuhi';

  @override
  String get afternoonTrip => 'Safari ya alasiri';

  @override
  String get startTrip => 'Anza safari';

  @override
  String tripStartsAt(String time) {
    return 'Inaanza saa $time';
  }

  @override
  String studentsOnBus(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count kwenye basi hili',
      one: 'Mtoto 1 kwenye basi hili',
    );
    return '$_temp0';
  }

  @override
  String get noBusTitle => 'Bado hujapewa basi';

  @override
  String get noBusBody => 'Omba meneja wa usafiri akupangie basi.';

  @override
  String get statusOnTrip => 'Safarini';

  @override
  String get statusAlert => 'Linahitaji uangalizi';

  @override
  String get undo => 'Tengua';

  @override
  String get allSynced => 'Yote yametumwa';

  @override
  String waitingToSync(int count) {
    return '$count yanasubiri';
  }

  @override
  String onBoardCount(int onBoard, int total) {
    return '$onBoard kati ya $total wamepanda';
  }

  @override
  String get errorAccessTitle => 'Hatukuweza kufungua akaunti yako';

  @override
  String get errorTooManyRequests =>
      'Umejaribu mara nyingi mno. Subiri dakika chache, kisha ujaribu tena.';

  @override
  String get errorNetwork =>
      'Inaonekana huna mtandao. Kagua muunganisho wako kisha ujaribu tena.';

  @override
  String get errorGeneric => 'Hitilafu imetokea. Tafadhali jaribu tena.';

  @override
  String get openTrip => 'Fungua safari';

  @override
  String get seeTrip => 'Tazama safari';

  @override
  String tripStartedAt(String time) {
    return 'Ilianza saa $time';
  }

  @override
  String tripFinishedAt(String time) {
    return 'Iliisha saa $time';
  }

  @override
  String get tripFinished => 'Imekamilika';

  @override
  String get tripNotStarted => 'Haijaanza';

  @override
  String get finishOtherTripFirst => 'Maliza safari ile nyingine kwanza.';

  @override
  String stillOpenMorning(String date) {
    return 'Safari ya asubuhi ya $date bado haijafungwa';
  }

  @override
  String stillOpenAfternoon(String date) {
    return 'Safari ya alasiri ya $date bado haijafungwa';
  }

  @override
  String get noRouteTitle => 'Basi lako bado halina njia';

  @override
  String get noRouteBody => 'Omba meneja wa usafiri alipangie njia.';

  @override
  String leftAtSchool(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count bado wameonyeshwa',
      one: 'Mtoto 1 bado ameonyeshwa',
    );
    return '$_temp0 kuwa kwenye basi. Kagua basi lote sasa. Gusa kila mtoto aliyeshuka.';
  }

  @override
  String get refusedNotice =>
      'Mfumo wa shule haukubali safari hii. Ulichorekodi kiko salama kwenye simu hii. Mpigie meneja wa usafiri.';

  @override
  String get storageNotice =>
      'Simu hii imejaa. Futa baadhi ya picha au video sasa, na uache programu hii wazi.';

  @override
  String get signOutBlockedTitle => 'Huwezi kutoka bado';

  @override
  String get signOutBlockedTrip => 'Safari bado inaendelea. Imalize kwanza.';

  @override
  String signOutBlockedWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Rekodi $count bado zinasubiri',
      one: 'Rekodi 1 bado inasubiri',
    );
    return '$_temp0 kutumwa. Tafuta mtandao, kisha ujaribu tena.';
  }

  @override
  String get ok => 'Sawa';

  @override
  String get cancel => 'Ghairi';

  @override
  String get checkBusTitle => 'Je, hili ni basi lako?';

  @override
  String get checkBusHint => 'Kagua nambari ya usajili kabla ya kuanza.';

  @override
  String expectedCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count wanatarajiwa',
      one: 'Mtoto 1 anatarajiwa',
    );
    return '$_temp0';
  }

  @override
  String get reportedAbsentTitle => 'Hawaji leo';

  @override
  String get noAbsences => 'Hakuna aliyeripotiwa kutokuja';

  @override
  String absentCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count wameripotiwa kutokuja',
      one: '1 ameripotiwa kutokuja',
    );
    return '$_temp0';
  }

  @override
  String listSavedAt(String date) {
    return 'Orodha hii ilihifadhiwa $date. Huenda imebadilika.';
  }

  @override
  String get sharingExplained =>
      'Shule inaona basi lilipo kuanzia mwanzo wa safari hadi utakapoimaliza.';

  @override
  String get nextStop => 'Kituo kijacho';

  @override
  String get atStop => 'Uko';

  @override
  String minutesAway(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: 'Takriban dakika $minutes',
      one: 'Takriban dakika 1',
    );
    return '$_temp0';
  }

  @override
  String dueAt(String time) {
    return 'Imepangwa saa $time';
  }

  @override
  String stopProgress(int n, int total) {
    return 'Kituo cha $n kati ya $total';
  }

  @override
  String get previousStop => 'Rudi kituo kilichopita';

  @override
  String get leaveStop => 'Kituo kijacho';

  @override
  String get leaveSchool => 'Ondoka shuleni';

  @override
  String get thisStop => 'Kituo hiki';

  @override
  String get allChildren => 'Watoto wote';

  @override
  String get noChildrenHereTitle => 'Hakuna watoto katika kituo hiki';

  @override
  String get noChildrenHereBody => 'Endelea hadi kinachofuata.';

  @override
  String get nobodyOnBoardTitle => 'Hakuna mtu kwenye basi';

  @override
  String get nobodyOnBoardBody =>
      'Watoto uliorekodi kuwa wamepanda wataonekana hapa.';

  @override
  String get cardExpected => 'Anasubiriwa';

  @override
  String get cardOnBoard => 'Amepanda';

  @override
  String get cardOff => 'Ameshuka';

  @override
  String get cardAbsent => 'Hayupo';

  @override
  String get medicalFlag => 'ana maelezo ya afya';

  @override
  String isOnBoard(String name) {
    return '$name amepanda';
  }

  @override
  String isOff(String name) {
    return '$name ameshuka';
  }

  @override
  String isAbsent(String name) {
    return '$name amerekodiwa kuwa hayupo';
  }

  @override
  String tooSoon(String name) {
    return 'Umemrekodi $name sasa hivi. Ili kubadilisha, bonyeza na ushikilie picha.';
  }

  @override
  String alreadyOff(String name) {
    return '$name tayari ameshuka. Ili kubadilisha, bonyeza na ushikilie picha.';
  }

  @override
  String farTitle(String name) {
    return 'Je, $name anashuka hapa?';
  }

  @override
  String get farBodySchool =>
      'Hapa si shuleni. Ukisema ndiyo, shule itajulishwa.';

  @override
  String farBodyStop(String stop) {
    return 'Hapa si $stop. Ukisema ndiyo, shule itajulishwa.';
  }

  @override
  String get farYes => 'Ndiyo, anashuka hapa';

  @override
  String get farNo => 'Hapana, bado yuko kwenye basi';

  @override
  String get markAbsent => 'Rekodi kuwa hayupo';

  @override
  String undoLast(String what) {
    return 'Tengua \"$what\"';
  }

  @override
  String get medicalTitle => 'Afya';

  @override
  String get noMedical => 'Hakuna maelezo ya afya';

  @override
  String callPerson(String name) {
    return 'Mpigie $name';
  }

  @override
  String callFailed(String phone) {
    return 'Simu hii haiwezi kupiga. Nambari ni $phone.';
  }

  @override
  String get markAllBoarded => 'Rekodi wote wamepanda';

  @override
  String get headcountTitle => 'Hesabu watoto kwenye basi';

  @override
  String get headcountBody =>
      'Tembea ndani ya basi na uhesabu. Kisha andika idadi.';

  @override
  String get headcountLabel => 'Watoto kwenye basi';

  @override
  String get confirmCount => 'Thibitisha';

  @override
  String headcountDiffers(int typed, int total, int onBoard, int notMarked) {
    return 'Umehesabu $typed, lakini orodha ina $total: $onBoard wamerekodiwa kwenye basi na $notMarked hawajarekodiwa. Gusa kila mtoto aliye kwenye basi, kisha uhesabu tena.';
  }

  @override
  String get tapTheChildren => 'Gusa watoto';

  @override
  String get headcountList => 'Hawajarekodiwa bado';

  @override
  String headcountOk(int count) {
    return 'Hesabu inalingana: $count';
  }

  @override
  String notBoardedTitle(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count hawako kwenye basi',
      one: 'Mtoto 1 hayuko kwenye basi',
    );
    return '$_temp0';
  }

  @override
  String notBoardedBody(String stop) {
    return 'Umeondoka $stop. Nini kilitokea?';
  }

  @override
  String get onTheBus => 'Amepanda';

  @override
  String get waitForThem => 'Rudi usubiri';

  @override
  String notOffTitle(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count bado wako kwenye basi',
      one: 'Mtoto 1 bado yuko kwenye basi',
    );
    return '$_temp0';
  }

  @override
  String notOffBody(String stop) {
    return 'Walipaswa kushuka $stop.';
  }

  @override
  String get gotOff => 'Ameshuka';

  @override
  String get stillOnBus => 'Bado yuko kwenye basi';

  @override
  String get allOffAtSchool => 'Wote wameshuka shuleni';

  @override
  String get endTrip => 'Maliza safari';

  @override
  String get finishTitle => 'Kabla ya kumaliza';

  @override
  String get finishStepOff => 'Kila mtu ameshuka kwenye basi';

  @override
  String finishStillOn(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count bado wameonyeshwa kuwa kwenye basi',
      one: 'Mtoto 1 bado ameonyeshwa kuwa kwenye basi',
    );
    return '$_temp0';
  }

  @override
  String get neverBoarded => 'Hakupanda kabisa';

  @override
  String get finishStepWalk =>
      'Nimetembea hadi nyuma ya basi na kuangalia kila kiti';

  @override
  String get finishStepHold => 'Shikilia kitufe ili kumaliza';

  @override
  String get holdToEnd => 'Shikilia ili kumaliza safari';

  @override
  String get tripEnded => 'Safari imeisha';

  @override
  String driverStillOn(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'watoto $count',
      one: 'mtoto 1',
    );
    return 'Msaidizi wa basi bado ana $_temp0 kwenye orodha ya walio kwenye basi. Safari haiwezi kuisha bado.';
  }

  @override
  String neverMarked(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count hawakurekodiwa kabisa',
      one: 'Mtoto 1 hakurekodiwa kabisa',
    );
    return '$_temp0';
  }

  @override
  String get doneTitle => 'Safari imekamilika';

  @override
  String doneMorning(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count wamefika shuleni.',
      one: 'Mtoto 1 amefika shuleni.',
      zero: 'Hakuna mtoto aliyesafiri leo.',
    );
    return '$_temp0';
  }

  @override
  String doneAfternoon(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count wamefika nyumbani.',
      one: 'Mtoto 1 amefika nyumbani.',
      zero: 'Hakuna mtoto aliyesafiri leo.',
    );
    return '$_temp0';
  }

  @override
  String get doneDriver =>
      'Basi limeegeshwa na mahali lilipo hapaonyeshwi tena.';

  @override
  String get doneSending =>
      'Simu yako itatuma yaliyobaki ikipata mtandao. Usiizime.';

  @override
  String get backToToday => 'Rudi kwenye Leo';

  @override
  String driverOnBoard(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watoto $count kwenye basi',
      one: 'Mtoto 1 kwenye basi',
      zero: 'Hakuna watoto kwenye basi',
    );
    return '$_temp0';
  }

  @override
  String get driverNote => 'Msaidizi wa basi ndiye anayerekodi watoto.';

  @override
  String get assistantRuns =>
      'Msaidizi wa basi anaendesha safari hii kwenye simu yake na kuonyesha mahali basi lilipo.';

  @override
  String get sharingOn => 'Mahali panaonyeshwa';

  @override
  String get sharingElsewhere => 'Mahali panaonyeshwa kutoka simu ile nyingine';

  @override
  String get locationOff =>
      'Huduma ya mahali imezimwa, kwa hiyo shule haioni basi.';

  @override
  String get locationDenied =>
      'ShuleRide hairuhusiwi kutumia mahali ulipo, kwa hiyo shule haioni basi.';

  @override
  String get turnOn => 'Washa';

  @override
  String get sharingNoticeTitle => 'Safari inaendelea';

  @override
  String get sharingNoticeText =>
      'ShuleRide inaonyesha shule mahali basi lilipo.';

  @override
  String notSentYet(int count) {
    return '$count bila mtandao';
  }

  @override
  String get emergency => 'Dharura';

  @override
  String get emergencyTitle => 'Tuma tahadhari ya dharura?';

  @override
  String get emergencyBody =>
      'Shule itapata tahadhari nyekundu yenye basi na mahali lilipo.';

  @override
  String get holdToSend => 'Shikilia ili kutuma tahadhari';

  @override
  String get emergencySending => 'Inatuma tahadhari';

  @override
  String get emergencySent => 'Shule imejulishwa';

  @override
  String get emergencyWaiting =>
      'Hakuna mtandao bado. Tahadhari itatumwa mara tu utakapopatikana. Pigia shule sasa.';

  @override
  String get callSchool => 'Pigia shule';

  @override
  String get close => 'Funga';

  @override
  String get noStopSet => 'Hakuna kituo kilichowekwa';

  @override
  String get language => 'Lugha';

  @override
  String get english => 'English';

  @override
  String get kiswahili => 'Kiswahili';

  @override
  String get privacyFull => 'Soma sera kamili ya faragha';

  @override
  String get screenLockTitle => 'Washa kufuli ya skrini ya simu yako';

  @override
  String get screenLockBody =>
      'Programu hii inaonyesha majina na picha za watoto. PIN, mchoro au alama ya kidole huzilinda simu ikipotea. Weka moja, kisha urudi hapa.';

  @override
  String get screenLockOpen => 'Fungua mipangilio ya simu';

  @override
  String get whoLabel => 'Barua pepe au nambari ya simu';

  @override
  String get passwordLabel => 'Nenosiri';

  @override
  String get showPassword => 'Onyesha nenosiri';

  @override
  String get hidePassword => 'Ficha nenosiri';

  @override
  String get forgotPassword =>
      'Umesahau nenosiri? Omba ofisi ya shule ikupe jipya.';

  @override
  String get errorIncomplete => 'Jaza visanduku vyote viwili.';

  @override
  String get errorWrongSignIn =>
      'Hazilingani na akaunti tunayoijua. Kagua zote mbili, kisha ujaribu tena.';

  @override
  String get noteLabel => 'Ujumbe kutoka shuleni';

  @override
  String get collectedBy => 'Huchukuliwa na';

  @override
  String get bookingsTitle => 'Mechi na ziara';

  @override
  String get bookingYouDrive => 'Unaendesha wewe';

  @override
  String bookingDrives(String name) {
    return '$name anaendesha';
  }

  @override
  String get bookingNoDriver => 'Dereva bado hajachaguliwa';

  @override
  String bookingPeople(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Watu $count',
      one: 'Mtu 1',
    );
    return '$_temp0';
  }

  @override
  String bookingWith(String contact) {
    return 'Pamoja na $contact';
  }

  @override
  String get updateTitle => 'Toleo jipya liko tayari';

  @override
  String get updateBody =>
      'Lisakinishe basi likiwa limeegeshwa. Hakuna kitakachopotea kwenye simu hii.';

  @override
  String get updateGet => 'Lipate';
}
