import 'package:material_ui/material_ui.dart';

import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';

class PermissionsScreen extends StatelessWidget {
  const PermissionsScreen({super.key, required this.controller});

  final AppController controller;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final t = controller.tr;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 110,
              height: 110,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: isDark ? AppColors.yellowSoftDark : AppColors.yellowSoftLight,
              ),
              child: const Icon(
                Icons.verified_user_outlined,
                size: 54,
                color: AppColors.yellow,
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            t('App permissions'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 10),
          Text(
            t('Permissions intro'),
            textAlign: TextAlign.center,
            style: TextStyle(color: muted, fontSize: 14),
          ),
          const SizedBox(height: 16),
          _PermissionCard(
            icon: Icons.chat_bubble_outline,
            title: t('SMS messages'),
            paragraphs: [t('SMS desc 1'), t('SMS desc 2')],
          ),
          const SizedBox(height: 12),
          _PermissionCard(
            icon: Icons.battery_charging_full_rounded,
            title: t('Battery usage'),
            paragraphs: [t('Battery desc 1'), t('Battery desc 2')],
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: controller.completePermissions,
            child: Text(t('Continue')),
          ),
          const SizedBox(height: 6),
          TextButton(
            onPressed: controller.completePermissions,
            child: Text(
              t('Not now'),
              style: TextStyle(
                color: isDark ? AppColors.inkDark : AppColors.inkLight,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PermissionCard extends StatelessWidget {
  const _PermissionCard({
    required this.icon,
    required this.title,
    required this.paragraphs,
  });

  final IconData icon;
  final String title;
  final List<String> paragraphs;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: isDark ? AppColors.yellowSoftDark : AppColors.yellowSoftLight,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: AppColors.yellow),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 4),
                  for (var i = 0; i < paragraphs.length; i++) ...[
                    if (i > 0) const SizedBox(height: 6),
                    Text(
                      paragraphs[i],
                      style: TextStyle(color: muted, fontSize: 13),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
