import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/lekfel_widgets.dart';
import 'performance_sheet.dart';

class DashboardTab extends StatefulWidget {
  const DashboardTab({super.key, required this.controller});

  final AppController controller;

  @override
  State<DashboardTab> createState() => _DashboardTabState();
}

class _DashboardTabState extends State<DashboardTab> {
  final _customAmountCtrl = TextEditingController();

  @override
  void dispose() {
    _customAmountCtrl.dispose();
    super.dispose();
  }

  Future<void> _showVolumeDialog() async {
    final c = widget.controller;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialog) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: isDark ? AppColors.redSoftDark : AppColors.redSoftLight,
                ),
                child: const Icon(Icons.volume_off, size: 30, color: AppColors.red),
              ),
              const SizedBox(height: 12),
              const Text(
                'Why you are not hearing payments',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              const Text('Found on this phone:', textAlign: TextAlign.center),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: isDark ? AppColors.bgDark : AppColors.bgLight,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            color: isDark
                                ? AppColors.redSoftDark
                                : AppColors.redSoftLight,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(Icons.volume_up, color: AppColors.red),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                c.volumePercent < 75
                                    ? 'Volume is low'
                                    : 'Volume is fine',
                                style: const TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                c.volumePercent < 75
                                    ? 'Notification volume is at ${c.volumePercent}%. Turn it up past 75% so you hear every payment over the engine.'
                                    : 'Notification volume is at ${c.volumePercent}%. Nothing else found.',
                                style: TextStyle(
                                  color: isDark
                                      ? AppColors.mutedDark
                                      : AppColors.mutedLight,
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    if (c.volumePercent < 75) ...[
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: () {
                          c.turnUpVolume();
                          Navigator.of(ctx).pop();
                        },
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFF7A5410),
                          foregroundColor: Colors.white,
                        ),
                        child: const Text('Turn it up'),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  TextButton(
                    onPressed: () => setDialog(() {}),
                    child: const Text('Check again'),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(ctx).pop(),
                    child: const Text('Close'),
                  ),
                ],
              ),
              TextButton.icon(
                onPressed: () {
                  Navigator.of(ctx).pop();
                  c.showToast('Report sent to support (simulated)', isSuccess: true);
                },
                icon: const Icon(Icons.phone, size: 16),
                label: const Text('Send report to support'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _showEditFareDialog(RouteModel route) async {
    final fareCtrl = TextEditingController(text: formatEtb(route.fare));
    final t = widget.controller.tr;

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text('Edit fare'),
        content: TextField(
          controller: fareCtrl,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(
            suffixText: t('Birr'),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16),
              borderSide: const BorderSide(color: AppColors.yellow, width: 2),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16),
              borderSide: const BorderSide(color: AppColors.yellow, width: 2),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(t('Cancel')),
          ),
          FilledButton(
            onPressed: () async {
              final value = double.tryParse(fareCtrl.text.trim());
              if (value == null || value <= 0) {
                widget.controller.showToast('Enter a fare above 0.');
                return;
              }
              final ok = await widget.controller.updateActiveRouteFare(value);
              if (ok && ctx.mounted) Navigator.of(ctx).pop();
            },
            style: FilledButton.styleFrom(minimumSize: const Size(110, 46)),
            child: Text(t('Save')),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmFinishTrip() async {
    final ok = await showLekfelConfirmDialog(
      context: context,
      icon: Icons.warning_amber_rounded,
      title: 'Finish Trip',
      message: 'Are you sure you want to finish the trip?',
      cancelLabel: widget.controller.tr('Cancel'),
      confirmLabel: 'Finish Trip',
      destructive: true,
    );
    if (ok) {
      await widget.controller.finishTrip();
    }
  }

  Future<void> _onSeatTap(int seatIndex, bool alreadyPaid) async {
    if (alreadyPaid) {
      widget.controller.showToast(
        'Seat ${seatIndex + 1} is already paid.',
        isSuccess: true,
      );
      return;
    }
    final ok = await widget.controller.paySeat(seatIndex + 1);
    if (ok && (widget.controller.driver?.vibrationEnabled ?? true)) {
      await HapticFeedback.heavyImpact();
    }
  }

  Future<void> _submitCustomAmount() async {
    final amount = double.tryParse(_customAmountCtrl.text.trim());
    if (amount == null || amount <= 0) {
      widget.controller.showToast('Enter an amount above 0.');
      return;
    }
    final ok = await widget.controller.payCustomAmount(amount);
    if (ok) {
      _customAmountCtrl.clear();
      if (widget.controller.driver?.vibrationEnabled ?? true) {
        await HapticFeedback.heavyImpact();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final driver = c.driver;
    final route = c.activeRoute;
    final trip = c.activeTrip;
    final tripOn = trip != null;
    final t = c.tr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final isBasicMode = driver?.paymentMode == 'BASIC';

    final seats = trip?.seats ?? const [false, false, false, false, false];
    final tripPaid = trip?.totalPaid ?? 0;
    final riders = trip?.ridersCount ?? 0;

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 18),
      children: [
        if (c.volumePercent < 75) ...[
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: isDark ? AppColors.warningDark.withValues(alpha: 0.14) : const Color(0xFFFFF1E3),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFF0B36A), width: 1.5),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.volume_up,
                  color: isDark ? AppColors.warningDark : AppColors.warningLight,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Volume is at ${c.volumePercent}%. You may not hear payments.',
                    style: TextStyle(
                      color: isDark ? AppColors.warningDark : AppColors.warningLight,
                      fontWeight: FontWeight.w600,
                      fontSize: 13,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton(
                  onPressed: _showVolumeDialog,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(86, 34),
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    backgroundColor: const Color(0xFFFDE3C4),
                    foregroundColor: AppColors.warningLight,
                  ),
                  child: const Text('Turn up', style: TextStyle(fontSize: 13)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: isDark ? AppColors.surfaceDark : AppColors.surfaceLight,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.yellow, width: 1.5),
          ),
          child: Row(
            children: [
              Expanded(
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Flexible(
                      child: Text(
                        route?.fromName ?? '—',
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    IconButton(
                      onPressed: route == null ? null : c.swapActiveRoute,
                      icon: const Icon(Icons.sync, color: AppColors.yellow),
                    ),
                    Flexible(
                      child: Text(
                        route?.toName ?? '—',
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              InkWell(
                onTap: route == null ? null : () => _showEditFareDialog(route),
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                  decoration: BoxDecoration(
                    color: isDark ? AppColors.bgDark : AppColors.bgLight,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: isDark ? AppColors.lineDark : AppColors.lineLight,
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        '${formatEtb(route?.fare ?? 0)} ${t('Birr')}',
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                        ),
                      ),
                      const SizedBox(width: 6),
                      const Icon(Icons.edit, size: 15, color: AppColors.yellow),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            SizedBox(
              width: 76,
              height: 54,
              child: FilledButton(
                onPressed: () => showPerformanceSheet(context, c),
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFFF09A0A),
                  foregroundColor: Colors.white,
                  padding: EdgeInsets.zero,
                ),
                child: const Icon(Icons.emoji_events_outlined, size: 24),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: SizedBox(
                height: 54,
                child: FilledButton(
                  onPressed: c.isBusy
                      ? null
                      : (tripOn ? _confirmFinishTrip : c.startTrip),
                  style: FilledButton.styleFrom(
                    backgroundColor: tripOn ? AppColors.red : AppColors.yellow,
                    foregroundColor: tripOn ? Colors.white : AppColors.yellowInk,
                  ),
                  child: Text(
                    tripOn ? t('Finish Trip') : t('Start Trip'),
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            SizedBox(
              width: 76,
              height: 54,
              child: FilledButton(
                onPressed: tripOn && !c.isBusy ? c.resetTrip : null,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.green,
                  foregroundColor: Colors.white,
                  padding: EdgeInsets.zero,
                ),
                child: const Icon(Icons.refresh, size: 22),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            color: isDark ? AppColors.greenSoftDark : AppColors.greenSoftLight,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFF9BE0B4), width: 1.5),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  children: [
                    Text(
                      '${formatEtb(tripPaid)} ${t('Birr')}',
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      t('Total paid'),
                      style: TextStyle(color: muted, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
              Container(width: 1, height: 36, color: const Color(0xFFB8E6C8)),
              Expanded(
                child: Column(
                  children: [
                    Text(
                      '$riders',
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      t('Riders'),
                      style: TextStyle(color: muted, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        if (isBasicMode) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _customAmountCtrl,
                      enabled: tripOn,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                      decoration: InputDecoration(
                        hintText: 'Custom fare (${t('Birr')})',
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  FilledButton(
                    onPressed: tripOn && !c.isBusy ? _submitCustomAmount : null,
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(100, 50),
                    ),
                    child: const Text('Pay'),
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 12),
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 330),
            child: AspectRatio(
              aspectRatio: 0.72,
              child: _VanSeatMap(
                tripOn: tripOn,
                seats: seats,
                onSeatTap: _onSeatTap,
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Tap a seat to record a passenger payment.',
          textAlign: TextAlign.center,
          style: TextStyle(color: muted, fontSize: 12),
        ),
        const SizedBox(height: 10),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.phone, size: 16, color: muted),
            const SizedBox(width: 6),
            Text('Support: ', style: TextStyle(color: muted)),
            const SelectableText(
              '+251938150172',
              style: TextStyle(
                color: Color(0xFF2563EB),
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _VanSeatMap extends StatelessWidget {
  const _VanSeatMap({
    required this.tripOn,
    required this.seats,
    required this.onSeatTap,
  });

  final bool tripOn;
  final List<bool> seats;
  final Future<void> Function(int index, bool alreadyPaid) onSeatTap;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final w = constraints.maxWidth;
        final h = constraints.maxHeight;
        return Stack(
          clipBehavior: Clip.none,
          alignment: Alignment.center,
          children: [
            // Side mirrors
            Positioned(
              left: 0,
              top: h * 0.30,
              child: Container(
                width: w * 0.12,
                height: h * 0.07,
                decoration: BoxDecoration(
                  color: const Color(0xFF555555),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFF222222), width: 3),
                ),
              ),
            ),
            Positioned(
              right: 0,
              top: h * 0.30,
              child: Container(
                width: w * 0.12,
                height: h * 0.07,
                decoration: BoxDecoration(
                  color: const Color(0xFF555555),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFF222222), width: 3),
                ),
              ),
            ),
            // Van exterior shell
            Padding(
              padding: EdgeInsets.symmetric(horizontal: w * 0.09),
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFFEBE5D6),
                  border: Border.all(color: const Color(0xFF222222), width: 3),
                  borderRadius: const BorderRadius.only(
                    topLeft: Radius.circular(85),
                    topRight: Radius.circular(85),
                    bottomLeft: Radius.circular(44),
                    bottomRight: Radius.circular(44),
                  ),
                ),
                padding: EdgeInsets.fromLTRB(
                  w * 0.06,
                  h * 0.16,
                  w * 0.06,
                  h * 0.07,
                ),
                child: Container(
                  decoration: BoxDecoration(
                    color: const Color(0xFFA9A9A9),
                    border: Border.all(color: const Color(0xFF222222), width: 3),
                    borderRadius: const BorderRadius.only(
                      topLeft: Radius.circular(12),
                      topRight: Radius.circular(12),
                      bottomLeft: Radius.circular(34),
                      bottomRight: Radius.circular(34),
                    ),
                  ),
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    children: [
                      Expanded(
                        child: Row(
                          children: [
                            Expanded(
                              child: Center(
                                child: FractionallySizedBox(
                                  widthFactor: 0.62,
                                  heightFactor: 0.72,
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF3D6AA5),
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                        color: const Color(0xFF222222),
                                        width: 3,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            Expanded(child: _seatTile(0)),
                          ],
                        ),
                      ),
                      const SizedBox(height: 10),
                      Expanded(
                        child: Row(
                          children: [
                            Expanded(child: _seatTile(1)),
                            const SizedBox(width: 12),
                            Expanded(child: _seatTile(2)),
                          ],
                        ),
                      ),
                      const SizedBox(height: 10),
                      Expanded(
                        child: Row(
                          children: [
                            Expanded(child: _seatTile(3)),
                            const SizedBox(width: 12),
                            Expanded(child: _seatTile(4)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _seatTile(int index) {
    final paid = index < seats.length && seats[index];
    return Center(
      child: Opacity(
        opacity: tripOn ? 1.0 : 0.35,
        child: InkWell(
          onTap: tripOn ? () => onSeatTap(index, paid) : null,
          borderRadius: BorderRadius.circular(10),
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              Container(
                width: 68,
                height: 74,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.35),
                  ),
                ),
                padding: const EdgeInsets.all(8),
                child: CustomPaint(
                  painter: _SeatChairPainter(
                    paid ? AppColors.green : AppColors.red,
                  ),
                ),
              ),
              Positioned(
                top: -8,
                right: -8,
                child: Container(
                  width: 24,
                  height: 24,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.yellow,
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    '${index + 1}',
                    style: const TextStyle(
                      color: Color(0xFF222222),
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SeatChairPainter extends CustomPainter {
  _SeatChairPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 40;
    final sy = size.height / 46;
    final paint = Paint()..color = color;

    // Headrest
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(12 * sx, 2 * sy, 16 * sx, 7 * sy),
        Radius.circular(3 * sx),
      ),
      paint,
    );

    // Seat back + cushion
    final body = Path()
      ..moveTo(8 * sx, 14 * sy)
      ..quadraticBezierTo(8 * sx, 8 * sy, 14 * sx, 8 * sy)
      ..lineTo(26 * sx, 8 * sy)
      ..quadraticBezierTo(32 * sx, 8 * sy, 32 * sx, 14 * sy)
      ..lineTo(32 * sx, 28 * sy)
      ..lineTo(36 * sx, 34 * sy)
      ..lineTo(36 * sx, 40 * sy)
      ..lineTo(4 * sx, 40 * sy)
      ..lineTo(4 * sx, 34 * sy)
      ..lineTo(8 * sx, 28 * sy)
      ..close();
    canvas.drawPath(body, paint);
  }

  @override
  bool shouldRepaint(covariant _SeatChairPainter oldDelegate) =>
      oldDelegate.color != color;
}
