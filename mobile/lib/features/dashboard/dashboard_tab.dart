import 'dart:async';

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
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    _pollTimer = Timer.periodic(const Duration(seconds: 20), (_) {
      if (mounted && widget.controller.isAuthenticated) {
        widget.controller.refreshSession();
      }
    });
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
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
                    if (c.activeNextStopAlert != null) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: const Color(0xFFE52D27),
                borderRadius: BorderRadius.circular(16),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x33E52D27),
                    blurRadius: 12,
                    offset: Offset(0, 4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  const Icon(Icons.volume_up, color: Colors.white, size: 24),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          c.activeNextStopAlert!.message,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          c.activeNextStopAlert!.seatNumber != null
                              ? 'Passenger on Seat ${c.activeNextStopAlert!.seatNumber} requested a stop'
                              : 'Passenger requested next stop',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.9),
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: c.dismissNextStopAlert,
                    icon: const Icon(Icons.close, color: Colors.white, size: 20),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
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
                    onPressed: () {
                      c.turnUpVolume();
                      Navigator.of(ctx).pop();
                    },
                    child: const Text('Close'),
                  ),
                ],
              ),
              TextButton.icon(
                onPressed: () async {
                  final d = c.driver;
                  final summary =
                      'TarifPay Audio Diagnostic | Driver: ${d?.driverCode ?? '-'} | Volume: ${c.volumePercent}% | Voice: ${d?.voiceEnabled ?? true}';
                  await Clipboard.setData(ClipboardData(text: summary));
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  c.showToast(
                    'Diagnostic summary copied — contact support +251934551781.',
                    isSuccess: true,
                  );
                },
                icon: const Icon(Icons.phone, size: 16),
                label: const Text('Copy report for support'),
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

    final carModel = driver?.carModel ?? 'Taxi';
    final expectedSeats =
        trip?.seatCount ?? driver?.seatCount ?? seatCountForCarModel(carModel);
    final rawSeats = trip?.seats ?? const <bool>[];
    final seats = List<bool>.generate(
      expectedSeats,
      (i) => i < rawSeats.length && rawSeats[i],
    );
    final tripPaid = trip?.totalPaid ?? 0;
    final riders = trip?.ridersCount ?? 0;

    return RefreshIndicator(
      onRefresh: c.refreshSession,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 4, 14, 18),
        children: [
          if (c.activeNextStopAlert != null) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: const Color(0xFFE52D27),
                borderRadius: BorderRadius.circular(16),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x33E52D27),
                    blurRadius: 12,
                    offset: Offset(0, 4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  const Icon(Icons.volume_up, color: Colors.white, size: 24),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          c.activeNextStopAlert!.message,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          c.activeNextStopAlert!.seatNumber != null
                              ? 'Passenger on Seat ${c.activeNextStopAlert!.seatNumber} requested a stop'
                              : 'Passenger requested next stop',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.9),
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: c.dismissNextStopAlert,
                    icon: const Icon(Icons.close, color: Colors.white, size: 20),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
          if (c.volumePercent < 75) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: isDark
                    ? AppColors.warningDark.withValues(alpha: 0.14)
                    : const Color(0xFFFFF1E3),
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
          const SizedBox(height: 12),
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 340),
              child: _VehicleSeatMap(
                carModel: carModel,
                tripOn: tripOn,
                seats: seats,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 8,
                height: 8,
                margin: const EdgeInsets.only(right: 6),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: c.isRealtimeConnected ? AppColors.green : AppColors.yellow,
                ),
              ),
              Flexible(
                child: Text(
                  '$carModel · ${seats.length} seats · ${c.isRealtimeConnected ? 'Live AddisPay sync' : 'Updates automatically when passengers pay via AddisPay.'}',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: muted, fontSize: 12),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.phone, size: 16, color: muted),
              const SizedBox(width: 6),
              Text('Support: ', style: TextStyle(color: muted)),
              const SelectionArea(
                child: Text(
                  '+251934551781',
                  style: TextStyle(
                    color: Color(0xFF2563EB),
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _VehicleSeatMap extends StatelessWidget {
  const _VehicleSeatMap({
    required this.carModel,
    required this.tripOn,
    required this.seats,
  });

  final String carModel;
  final bool tripOn;
  final List<bool> seats;

  @override
  Widget build(BuildContext context) {
    final normalized = carModel.trim().toLowerCase();
    if ((normalized.contains('bajaj') || normalized.contains('tripod')) &&
        seats.length <= 4) {
      return _BajajSeatMap(tripOn: tripOn, seats: seats);
    }
    if (seats.length <= 5) {
      return _FiveSeatTaxiMap(tripOn: tripOn, seats: seats);
    }
    return _MultiRowCoachMap(tripOn: tripOn, seats: seats);
  }
}

class _BajajSeatMap extends StatelessWidget {
  const _BajajSeatMap({required this.tripOn, required this.seats});

  final bool tripOn;
  final List<bool> seats;

  @override
  Widget build(BuildContext context) {
    return AspectRatio(
      aspectRatio: 0.85,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final w = constraints.maxWidth;
          final h = constraints.maxHeight;
          return Stack(
            alignment: Alignment.center,
            children: [
              // Rear wheels of three-wheeler
              Positioned(
                left: w * 0.02,
                bottom: h * 0.14,
                child: _wheelBox(w * 0.08, h * 0.18),
              ),
              Positioned(
                right: w * 0.02,
                bottom: h * 0.14,
                child: _wheelBox(w * 0.08, h * 0.18),
              ),
              // Front wheel nose
              Positioned(
                top: 0,
                child: _wheelBox(w * 0.12, h * 0.12),
              ),
              Padding(
                padding: EdgeInsets.fromLTRB(w * 0.09, h * 0.06, w * 0.09, 0),
                child: Container(
                  decoration: BoxDecoration(
                    color: const Color(0xFF1D4ED8),
                    border: Border.all(color: const Color(0xFF222222), width: 3),
                    borderRadius: const BorderRadius.only(
                      topLeft: Radius.circular(115),
                      topRight: Radius.circular(115),
                      bottomLeft: Radius.circular(32),
                      bottomRight: Radius.circular(32),
                    ),
                  ),
                  padding: EdgeInsets.fromLTRB(
                    w * 0.06,
                    h * 0.12,
                    w * 0.06,
                    h * 0.07,
                  ),
                  child: Container(
                    decoration: BoxDecoration(
                      color: const Color(0xFFA9A9A9),
                      border: Border.all(color: const Color(0xFF222222), width: 3),
                      borderRadius: const BorderRadius.only(
                        topLeft: Radius.circular(70),
                        topRight: Radius.circular(70),
                        bottomLeft: Radius.circular(22),
                        bottomRight: Radius.circular(22),
                      ),
                    ),
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      children: [
                        // Driver handlebar + front seat
                        Expanded(
                          flex: 4,
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Container(
                                width: 64,
                                height: 8,
                                decoration: BoxDecoration(
                                  color: const Color(0xFF222222),
                                  borderRadius: BorderRadius.circular(9),
                                ),
                              ),
                              const SizedBox(height: 10),
                              const _DriverSeatBox(width: 56, height: 52),
                            ],
                          ),
                        ),
                        // Rear passenger seats (Bajaji / Tripod)
                        Expanded(
                          flex: 5,
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              for (var i = 0; i < seats.length; i++)
                                Expanded(
                                  child: _ReadOnlySeatTile(
                                    index: i,
                                    paid: seats[i],
                                    tripOn: tripOn,
                                    compact: true,
                                  ),
                                ),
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
      ),
    );
  }

  Widget _wheelBox(double width, double height) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: const Color(0xFF222222),
        borderRadius: BorderRadius.circular(8),
      ),
    );
  }
}

class _FiveSeatTaxiMap extends StatelessWidget {
  const _FiveSeatTaxiMap({required this.tripOn, required this.seats});

  final bool tripOn;
  final List<bool> seats;

  @override
  Widget build(BuildContext context) {
    return AspectRatio(
      aspectRatio: 0.72,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final w = constraints.maxWidth;
          final h = constraints.maxHeight;
          return Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              Positioned(
                left: 0,
                top: h * 0.30,
                child: _mirror(w * 0.12, h * 0.07),
              ),
              Positioned(
                right: 0,
                top: h * 0.30,
                child: _mirror(w * 0.12, h * 0.07),
              ),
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
                              const Expanded(
                                child: Center(
                                  child: _DriverSeatBox(width: 56, height: 64),
                                ),
                              ),
                              Expanded(
                                child: _ReadOnlySeatTile(
                                  index: 0,
                                  paid: seats.isNotEmpty && seats[0],
                                  tripOn: tripOn,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (seats.length > 1) ...[
                          const SizedBox(height: 10),
                          Expanded(
                            child: Row(
                              children: [
                                Expanded(
                                  child: _ReadOnlySeatTile(
                                    index: 1,
                                    paid: seats[1],
                                    tripOn: tripOn,
                                  ),
                                ),
                                if (seats.length > 2) ...[
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: _ReadOnlySeatTile(
                                      index: 2,
                                      paid: seats[2],
                                      tripOn: tripOn,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                        if (seats.length > 3) ...[
                          const SizedBox(height: 10),
                          Expanded(
                            child: Row(
                              children: [
                                Expanded(
                                  child: _ReadOnlySeatTile(
                                    index: 3,
                                    paid: seats[3],
                                    tripOn: tripOn,
                                  ),
                                ),
                                if (seats.length > 4) ...[
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: _ReadOnlySeatTile(
                                      index: 4,
                                      paid: seats[4],
                                      tripOn: tripOn,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _mirror(double width, double height) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: const Color(0xFF555555),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFF222222), width: 3),
      ),
    );
  }
}

class _MultiRowCoachMap extends StatelessWidget {
  const _MultiRowCoachMap({required this.tripOn, required this.seats});

  final bool tripOn;
  final List<bool> seats;

  @override
  Widget build(BuildContext context) {
    final isBus = seats.length > 12;
    final cols = isBus ? 4 : 3;

    return Container(
      padding: const EdgeInsets.fromLTRB(18, 28, 18, 18),
      decoration: BoxDecoration(
        color: const Color(0xFFEBE5D6),
        border: Border.all(color: const Color(0xFF222222), width: 3),
        borderRadius: const BorderRadius.only(
          topLeft: Radius.circular(64),
          topRight: Radius.circular(64),
          bottomLeft: Radius.circular(32),
          bottomRight: Radius.circular(32),
        ),
      ),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: const Color(0xFFA9A9A9),
          border: Border.all(color: const Color(0xFF222222), width: 3),
          borderRadius: BorderRadius.circular(22),
        ),
        child: Column(
          children: [
            Row(
              children: [
                const _DriverSeatBox(width: 48, height: 48),
                const Spacer(),
                if (!isBus && seats.isNotEmpty)
                  _ReadOnlySeatTile(
                    index: 0,
                    paid: seats[0],
                    tripOn: tripOn,
                    compact: true,
                  ),
              ],
            ),
            const SizedBox(height: 12),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: isBus ? seats.length : (seats.length - 1).clamp(0, seats.length),
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: cols,
                crossAxisSpacing: 8,
                mainAxisSpacing: 10,
                childAspectRatio: 0.92,
              ),
              itemBuilder: (_, gridIdx) {
                final seatIndex = isBus ? gridIdx : gridIdx + 1;
                return _ReadOnlySeatTile(
                  index: seatIndex,
                  paid: seats[seatIndex],
                  tripOn: tripOn,
                  compact: true,
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _DriverSeatBox extends StatelessWidget {
  const _DriverSeatBox({required this.width, required this.height});

  final double width;
  final double height;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: const Color(0xFF3D6AA5),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFF222222), width: 3),
      ),
    );
  }
}

class _ReadOnlySeatTile extends StatelessWidget {
  const _ReadOnlySeatTile({
    required this.index,
    required this.paid,
    required this.tripOn,
    this.compact = false,
  });

  final int index;
  final bool paid;
  final bool tripOn;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final boxW = compact ? 52.0 : 68.0;
    final boxH = compact ? 56.0 : 74.0;
    final badgeSize = compact ? 20.0 : 24.0;

    return Center(
      child: Opacity(
        opacity: tripOn ? 1.0 : 0.35,
        child: Stack(
          clipBehavior: Clip.none,
          alignment: Alignment.center,
          children: [
            Container(
              width: boxW,
              height: boxH,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.35),
                ),
              ),
              padding: EdgeInsets.all(compact ? 6 : 8),
              child: CustomPaint(
                painter: _SeatChairPainter(
                  paid ? AppColors.green : AppColors.red,
                ),
              ),
            ),
            Positioned(
              top: -7,
              right: -7,
              child: Container(
                width: badgeSize,
                height: badgeSize,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: AppColors.yellow,
                  shape: BoxShape.circle,
                ),
                child: Text(
                  '${index + 1}',
                  style: TextStyle(
                    color: const Color(0xFF222222),
                    fontWeight: FontWeight.w700,
                    fontSize: compact ? 11 : 13,
                  ),
                ),
              ),
            ),
          ],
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

    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(12 * sx, 2 * sy, 16 * sx, 7 * sy),
        Radius.circular(3 * sx),
      ),
      paint,
    );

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
