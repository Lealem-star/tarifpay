import 'package:material_ui/material_ui.dart';

import '../state/app_controller.dart';
import '../theme/app_colors.dart';

class LekfelToastBanner extends StatelessWidget {
  const LekfelToastBanner({
    super.key,
    required this.toast,
    required this.onDismiss,
  });

  final ToastMessage toast;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    final bg = toast.isSuccess ? AppColors.greenSoftLight : AppColors.redSoftLight;
    final border = toast.isSuccess
        ? const Color(0xFF9BE0B4)
        : const Color(0xFFF4B4AE);
    final fg = toast.isSuccess ? const Color(0xFF14733A) : const Color(0xFFB3261E);

    return Material(
      color: Colors.transparent,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: border),
          boxShadow: const [
            BoxShadow(
              color: Color(0x22111A2E),
              blurRadius: 14,
              offset: Offset(0, 6),
            ),
          ],
        ),
        child: Row(
          children: [
            Icon(
              toast.isSuccess ? Icons.check_circle_outline : Icons.warning_amber_rounded,
              color: fg,
              size: 20,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                toast.text,
                style: TextStyle(
                  color: fg,
                  fontWeight: FontWeight.w700,
                  fontSize: 13.5,
                ),
              ),
            ),
            IconButton(
              onPressed: onDismiss,
              visualDensity: VisualDensity.compact,
              icon: Icon(Icons.close, color: fg, size: 18),
            ),
          ],
        ),
      ),
    );
  }
}

class LanguagePillButton extends StatelessWidget {
  const LanguagePillButton({
    super.key,
    required this.label,
    required this.onPressed,
  });

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        height: 38,
        padding: const EdgeInsets.symmetric(horizontal: 11),
        decoration: BoxDecoration(
          color: isDark ? AppColors.surfaceDark : AppColors.surfaceLight,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.yellow, width: 1.5),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
            ),
            const SizedBox(width: 4),
            const Icon(Icons.arrow_drop_down, size: 18),
          ],
        ),
      ),
    );
  }
}

class TarifPayLogo extends StatelessWidget {
  const TarifPayLogo({
    super.key,
    this.width = 180,
    this.height,
    this.withWhiteCard = false,
  });

  final double width;
  final double? height;
  final bool withWhiteCard;

  @override
  Widget build(BuildContext context) {
    final image = Image.asset(
      'assets/images/tarifpay_logo.png',
      width: width,
      height: height,
      fit: BoxFit.contain,
    );

    if (!withWhiteCard) return image;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        boxShadow: const [
          BoxShadow(
            color: Color(0x14111A2E),
            blurRadius: 18,
            offset: Offset(0, 8),
          ),
        ],
      ),
      child: image,
    );
  }
}

class DeterministicQrMatrix extends StatelessWidget {
  const DeterministicQrMatrix({super.key, required this.data, this.size = 200});

  final String data;
  final double size;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(painter: _QrPainter(data)),
    );
  }
}

class _QrPainter extends CustomPainter {
  _QrPainter(this.data);
  final String data;

  @override
  void paint(Canvas canvas, Size size) {
    const n = 25;
    final u = size.width / n;
    final paint = Paint()..color = Colors.black;

    var h = 0;
    for (final code in data.codeUnits) {
      h = ((h * 31) + code) & 0xFFFFFFFF;
    }

    bool isFinder(int x, int y) =>
        (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16);

    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        bool on;
        if (isFinder(x, y)) {
          final lx = x > 16 ? x - 18 : x;
          final ly = y > 16 ? y - 18 : y;
          on = lx == 0 ||
              ly == 0 ||
              lx == 6 ||
              ly == 6 ||
              (lx > 1 && lx < 5 && ly > 1 && ly < 5);
          if (lx == 7 || ly == 7) on = false;
        } else {
          h = ((h * 1103515245) + 12345) & 0xFFFFFFFF;
          on = ((h >> 16) & 1) == 1;
        }
        if (on) {
          canvas.drawRect(Rect.fromLTWH(x * u, y * u, u, u), paint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant _QrPainter oldDelegate) =>
      oldDelegate.data != data;
}

Future<bool> showLekfelConfirmDialog({
  required BuildContext context,
  required IconData icon,
  required String title,
  required String message,
  required String cancelLabel,
  required String confirmLabel,
  bool destructive = false,
}) async {
  final isDark = Theme.of(context).brightness == Brightness.dark;
  final result = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: destructive
                  ? (isDark ? AppColors.redSoftDark : AppColors.redSoftLight)
                  : (isDark
                      ? AppColors.yellowSoftDark
                      : AppColors.yellowSoftLight),
            ),
            child: Icon(
              icon,
              size: 30,
              color: destructive ? AppColors.red : AppColors.yellow,
            ),
          ),
          const SizedBox(height: 14),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: isDark ? AppColors.mutedDark : AppColors.mutedLight,
            ),
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.of(ctx).pop(false),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: Text(cancelLabel),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  onPressed: () => Navigator.of(ctx).pop(true),
                  style: FilledButton.styleFrom(
                    backgroundColor:
                        destructive ? AppColors.red : AppColors.yellow,
                    foregroundColor:
                        destructive ? Colors.white : AppColors.yellowInk,
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: Text(confirmLabel),
                ),
              ),
            ],
          ),
        ],
      ),
    ),
  );
  return result ?? false;
}
