import 'package:flutter_test/flutter_test.dart';
import 'package:shuleride/app/routes.dart';
import 'package:shuleride/auth/claims.dart';
import 'package:shuleride/auth/auth_repository.dart';
import 'package:shuleride/util/phone.dart';
import 'package:shuleride/auth/session.dart';
import 'package:shuleride/util/time.dart';

import '../support/fakes.dart';

void main() {
  group('phone numbers are easy to read', () {
    for (final typed in ['0700555123', '0700 555 123', '+254700555123', '254 700-555-123', '700555123']) {
      test('"$typed"', () => expect(formatKenyanPhone(typed), '0700 555 123'));
    }
    for (final other in ['', '020 555 12', '0700 555 123 / 0700 555 124']) {
      test('"$other" stays as it was typed', () => expect(formatKenyanPhone(other), other));
    }
  });

  group('jobs', () {
    test('one choice for each school', () {
      final choices = roleChoices({
        'jobs': [
          ...crewOf('driver')['jobs'] as List,
          ...crewOf('assistant', school: 'school-2', name: 'Upendo School', staff: 'staff-9')['jobs'] as List,
          ...crewOf('something new')['jobs'] as List,
        ],
      });
      expect(choices, const [
        RoleChoice(role: AppRole.driver, schoolId: 'school-1', refId: 'staff-1'),
        RoleChoice(role: AppRole.assistant, schoolId: 'school-2', refId: 'staff-9'),
      ]);
      expect(choices.last.schoolName, 'Upendo School');
    });
    test('nobody without a job on a bus', () => expect(roleChoices({'jobs': <dynamic>[]}), isEmpty));
  });

  group('router redirect', () {
    const user = SignedInUser(uid: 'u', email: 'mercy@school.example');
    const one = RoleChoice(role: AppRole.assistant, schoolId: 's', refId: 'a');
    const two = RoleChoice(role: AppRole.driver, schoolId: 't', refId: 'b');
    SessionState ready(List<RoleChoice> choices, [RoleChoice? active]) => SessionState(status: SessionStatus.ready, user: user, choices: choices, active: active);

    test('signed out: only the sign-in screen', () {
      expect(Routes.redirect(const SessionState.signedOut(), Routes.crew), Routes.login);
      expect(Routes.redirect(const SessionState.signedOut(), Routes.login), isNull);
    });
    test('loading shows the splash', () => expect(Routes.redirect(const SessionState.loading(), Routes.login), Routes.splash));
    test('no job on a bus', () => expect(Routes.redirect(ready([]), Routes.crew), Routes.notRegistered));
    test('jobs that could not be loaded show an error with a retry', () {
      expect(Routes.redirect(const SessionState(status: SessionStatus.failed, user: user), Routes.splash), Routes.accessError);
    });
    test('two schools and none picked: the picker, then the bus', () {
      expect(Routes.redirect(ready([one, two]), Routes.login), Routes.chooseRole);
      expect(Routes.redirect(ready([one, two], two), Routes.chooseRole), Routes.crew);
    });
    test('one school: straight to the bus, and a trip stays open', () {
      expect(Routes.redirect(ready([one], one), Routes.login), Routes.crew);
      expect(Routes.redirect(ready([one], one), Routes.trip), isNull);
    });
  });

  group('time (Africa/Nairobi, 12-hour)', () {
    test('formats times', () {
      expect(formatTime(DateTime.utc(2026, 12, 11, 3, 42)), '6:42 am');
      expect(formatTime(DateTime.utc(2026, 12, 11, 13, 52)), '4:52 pm');
      expect(formatTime(DateTime.utc(2026, 12, 10, 21, 5)), '12:05 am');
      expect(formatHhmm('06:35'), '6:35 am');
      expect(formatHhmm('16:15'), '4:15 pm');
    });
    test('day parts', () {
      expect(dayPartOf(DateTime.utc(2026, 12, 11, 4)), DayPart.morning);
      expect(dayPartOf(DateTime.utc(2026, 12, 11, 11)), DayPart.afternoon);
      expect(dayPartOf(DateTime.utc(2026, 12, 11, 16)), DayPart.evening);
    });
  });
}
