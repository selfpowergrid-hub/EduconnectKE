/// "+254712345678" and "0712345678" become "0712 345 678". Any other number is shown as it was typed.
String formatKenyanPhone(String typed) {
  final digits = typed.replaceAll(RegExp(r'\D'), '');
  final n = RegExp(r'^(?:0|254|00254)?([71]\d{8})$').firstMatch(digits)?.group(1);
  return n == null ? typed : '0${n.substring(0, 3)} ${n.substring(3, 6)} ${n.substring(6)}';
}
