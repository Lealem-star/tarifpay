const List<String> kCarModels = [
  'Bajaji',
  'Lada',
  'Taxi',
  'Meter Taxi',
  'Dolphin',
  'Abadula',
  'Bus',
];

String canonicalCarModel(String raw) {
  final n = raw.trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');
  if (n.contains('bajaj') || n.contains('tripod')) return 'Bajaji';
  if (n == 'lada') return 'Lada';
  if (n.contains('meter taxi')) return 'Meter Taxi';
  if (n == 'taxi' || n.contains('special taxi')) return 'Taxi';
  if (n.contains('dolphin') || n.contains('toyota 5l')) return 'Dolphin';
  if (n.contains('abadul')) return 'Abadula';
  if (n.contains('bus')) return 'Bus';
  return kCarModels.first;
}

int seatCountForCarModel(String carModel) {
  final normalized = carModel.trim().toLowerCase();
  if (normalized.contains('bajaj') || normalized.contains('tripod')) return 3;
  if (normalized == 'lada' ||
      normalized == 'taxi' ||
      normalized.contains('meter taxi') ||
      normalized.contains('special taxi')) {
    return 4;
  }
  if (normalized.contains('bus')) return 20;
  if (normalized.contains('toyota 5l') ||
      normalized.contains('dolphin') ||
      normalized.contains('abadul')) {
    return 12;
  }
  return 4;
}

String normalizePhone(String raw) {
  final digits = raw.replaceAll(RegExp(r'\D'), '');
  if (digits.startsWith('251')) return digits.substring(3);
  if (digits.startsWith('0')) return digits.substring(1);
  return digits;
}

bool isValidEthiopianPhone(String normalized) {
  return RegExp(r'^[97]\d{8}$').hasMatch(normalized);
}

String formatEtb(num value) {
  final rounded = (value * 100).round() / 100;
  final isWhole = rounded == rounded.truncateToDouble();
  final fixed = isWhole
      ? rounded.toInt().toString()
      : rounded.toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '');
  final parts = fixed.split('.');
  final intPart = parts[0].replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => ',',
  );
  return parts.length > 1 ? '$intPart.${parts[1]}' : intPart;
}

String formatAddisTimestamp(DateTime dt) {
  final addis = dt.toUtc().add(const Duration(hours: 3));
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  final d = addis.day;
  final m = months[addis.month - 1];
  final y = addis.year;
  final hh = addis.hour.toString().padLeft(2, '0');
  final mm = addis.minute.toString().padLeft(2, '0');
  return '$d $m $y, $hh:$mm';
}
