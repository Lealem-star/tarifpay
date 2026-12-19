import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';

Future<void> showPerformanceSheet(
  BuildContext context,
  AppController controller,
) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (_) => _PerformanceSheetBody(controller: controller),
  );
}

class _PerformanceSheetBody extends StatefulWidget {
  const _PerformanceSheetBody({required this.controller});

  final AppController controller;

  @override
  State<_PerformanceSheetBody> createState() => _PerformanceSheetBodyState();
}

class _PerformanceSheetBodyState extends State<_PerformanceSheetBody> {
  String _period = 'day';
  PerformanceModel? _data;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await widget.controller.fetchPerformance(_period);
    if (mounted) {
      setState(() {
        _data = res;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final line = isDark ? AppColors.lineDark : AppColors.lineLight;

    final isWeek = _period == 'week';
    final target = _data?.target ?? (isWeek ? 300 : 50);
    final deposits = _data?.deposits ?? 0;
    final pct = (deposits / target).clamp(0.0, 1.0);
    final (statusLabel, statusColor) = deposits == 0
        ? ('SLOW START', AppColors.red)
        : pct < 0.5
            ? ('KEEP GOING', AppColors.warningLight)
            : pct < 1.0
                ? ('ALMOST THERE', AppColors.green)
                : ('TARGET HIT', AppColors.green);

    final remaining = math.max(0, target - deposits);
    final dateStr = _data?.date ?? DateTime.now().toIso8601String().substring(0, 10);
    final leaderboard = _data?.leaderboard ?? const <LeaderboardEntry>[];

    return DraggableScrollableSheet(
      initialChildSize: 0.88,
      minChildSize: 0.5,
      maxChildSize: 0.94,
      expand: false,
      builder: (ctx, scrollCtrl) => ListView(
        controller: scrollCtrl,
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 24),
        children: [
          Center(
            child: Container(
              width: 46,
              height: 5,
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: line,
                borderRadius: BorderRadius.circular(9),
              ),
            ),
          ),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Your performance',
                      style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                    ),
                    Text(dateStr, style: TextStyle(color: muted)),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close, size: 26),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Center(
            child: SizedBox(
              width: 200,
              height: 200,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  CustomPaint(
                    size: const Size(200, 200),
                    painter: _RingPainter(
                      progress: pct,
                      trackColor: line,
                      progressColor: statusColor,
                    ),
                  ),
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        isWeek ? 'THIS WEEK' : 'TODAY',
                        style: TextStyle(
                          color: muted,
                          fontSize: 11,
                          letterSpacing: 1.2,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text.rich(
                        TextSpan(
                          text: '$deposits',
                          style: const TextStyle(
                            fontSize: 42,
                            fontWeight: FontWeight.w700,
                            height: 1.1,
                          ),
                          children: [
                            TextSpan(
                              text: '/$target',
                              style: TextStyle(
                                fontSize: 22,
                                color: muted,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Text('deposits', style: TextStyle(color: muted)),
                      const SizedBox(height: 2),
                      Text(
                        statusLabel,
                        style: TextStyle(
                          color: statusColor,
                          fontSize: 12,
                          letterSpacing: 0.9,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '$remaining more deposits to hit your ${isWeek ? 'weekly' : 'daily'} target',
            textAlign: TextAlign.center,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: line,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Row(
              children: [
                _PeriodTab(
                  label: 'DAY',
                  selected: !isWeek,
                  onTap: () {
                    if (_period != 'day') {
                      _period = 'day';
                      _load();
                    }
                  },
                ),
                _PeriodTab(
                  label: 'WEEK',
                  selected: isWeek,
                  onTap: () {
                    if (_period != 'week') {
                      _period = 'week';
                      _load();
                    }
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Text(
                deposits > 0
                    ? "You're on the board with $deposits deposit${deposits > 1 ? 's' : ''}!"
                    : "Not ranked yet — one deposit and you're on the board!",
                textAlign: TextAlign.center,
                style: TextStyle(color: muted, fontWeight: FontWeight.w600),
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            "${isWeek ? "THIS WEEK'S" : "TODAY'S"} TOP 10",
            textAlign: TextAlign.center,
            style: TextStyle(
              color: muted,
              fontWeight: FontWeight.w700,
              letterSpacing: 1.2,
            ),
          ),
          const SizedBox(height: 6),
          if (_loading)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else
            for (var i = 0; i < leaderboard.length; i++)
              _LeaderboardRow(index: i, entry: leaderboard[i]),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(),
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFF7C3AED),
              foregroundColor: Colors.white,
            ),
            child: const Text('CONTINUE'),
          ),
        ],
      ),
    );
  }
}

class _PeriodTab extends StatelessWidget {
  const _PeriodTab({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          height: 44,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selected ? const Color(0xFF7C3AED) : Colors.transparent,
            borderRadius: BorderRadius.circular(13),
          ),
          child: Text(
            label,
            style: TextStyle(
              color: selected ? Colors.white : muted,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ),
    );
  }
}

class _LeaderboardRow extends StatelessWidget {
  const _LeaderboardRow({required this.index, required this.entry});

  final int index;
  final LeaderboardEntry entry;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isFirst = index == 0;
    final rankColor = switch (index) {
      0 => const Color(0xFFC08A00),
      1 => const Color(0xFF666677),
      2 => const Color(0xFFA0522D),
      _ => isDark ? AppColors.mutedDark : AppColors.mutedLight,
    };

    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: isFirst
            ? (isDark ? AppColors.yellowSoftDark : const Color(0xFFFFF8E0))
            : (isDark ? AppColors.bgDark : AppColors.bgLight),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isFirst
              ? const Color(0xFFF3D77A)
              : (isDark ? AppColors.lineDark : AppColors.lineLight),
        ),
      ),
      child: Row(
        children: [
          SizedBox(
            width: 22,
            child: Text(
              '${index + 1}',
              style: TextStyle(color: rankColor, fontWeight: FontWeight.w700),
            ),
          ),
          CircleAvatar(
            radius: 20,
            backgroundColor: const Color(0xFF7C5CE6),
            child: Text(
              entry.initials,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w700,
                fontSize: 13,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  entry.driverCode,
                  style: const TextStyle(
                    fontFamily: 'monospace',
                    fontWeight: FontWeight.w600,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 4),
                ClipRRect(
                  borderRadius: BorderRadius.circular(9),
                  child: LinearProgressIndicator(
                    value: (entry.score / 100).clamp(0.0, 1.0),
                    minHeight: 7,
                    backgroundColor: Colors.transparent,
                    valueColor: AlwaysStoppedAnimation(
                      entry.score >= 90 ? AppColors.green : const Color(0xFFF0A30A),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter({
    required this.progress,
    required this.trackColor,
    required this.progressColor,
  });

  final double progress;
  final Color trackColor;
  final Color progressColor;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width / 2) - 12;
    const strokeWidth = 16.0;

    final trackPaint = Paint()
      ..color = trackColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;
    canvas.drawCircle(center, radius, trackPaint);

    if (progress > 0) {
      final arcPaint = Paint()
        ..color = progressColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth
        ..strokeCap = StrokeCap.round;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        2 * math.pi * progress,
        false,
        arcPaint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _RingPainter oldDelegate) =>
      oldDelegate.progress != progress ||
      oldDelegate.progressColor != progressColor ||
      oldDelegate.trackColor != trackColor;
}
