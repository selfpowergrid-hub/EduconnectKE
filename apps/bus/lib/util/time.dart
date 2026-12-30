/// Nairobi is UTC+3 all year (no daylight saving), so local school time is a fixed offset.
const nairobiOffset = Duration(hours: 3);

DateTime toNairobi(DateTime t) => t.toUtc().add(nairobiOffset);

enum DayPart { morning, afternoon, evening }

DayPart dayPartOf(DateTime t) {
  final h = toNairobi(t).hour;
  if (h < 12) return DayPart.morning;
  if (h < 17) return DayPart.afternoon;
  return DayPart.evening;
}

/// "6:42 am": 12-hour time with lower-case am/pm, in Nairobi time.
String formatTime(DateTime t) {
  final n = toNairobi(t);
  final h = n.hour % 12 == 0 ? 12 : n.hour % 12;
  return '$h:${n.minute.toString().padLeft(2, '0')} ${n.hour < 12 ? 'am' : 'pm'}';
}

/// "06:40" (school schedule string) → "6:40 am".
String formatHhmm(String hhmm) {
  final parts = hhmm.split(':');
  if (parts.length != 2) return hhmm;
  final h = int.tryParse(parts[0]) ?? 0;
  final m = parts[1];
  final h12 = h % 12 == 0 ? 12 : h % 12;
  return '$h12:$m ${h < 12 ? 'am' : 'pm'}';
}

const _months = {
  'en': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  'sw': ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'],
};

/// "2026-12-15" → "15 Dec". [language] is "en" or "sw".
String formatDate(String isoDate, String language) {
  final d = DateTime.parse(isoDate);
  return '${d.day} ${_months[language]![d.month - 1]}';
}

/// "2026-12-15": the school day a moment belongs to.
String nairobiDate(DateTime t) => toNairobi(t).toIso8601String().substring(0, 10);

const _days = {
  'en': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  'sw': ['Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi', 'Jumapili'],
};

/// "2026-12-15" → "Tue 15 Dec".
String formatDay(String isoDate, String language) => '${_days[language]![DateTime.parse(isoDate).weekday - 1]} ${formatDate(isoDate, language)}';

/// "2026-12-15" plus 1 → "2026-12-16". Counted in UTC, so a clock change on the phone cannot skip a day.
String addDays(String isoDate, int days) => DateTime.parse('${isoDate}T00:00:00Z').add(Duration(days: days)).toIso8601String().substring(0, 10);

bool isWeekend(String isoDate) => DateTime.parse(isoDate).weekday > 5;
