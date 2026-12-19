import 'package:material_ui/material_ui.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/lekfel_widgets.dart';
import '../dashboard/dashboard_tab.dart';
import '../dashboard/performance_sheet.dart';
import '../profile/profile_tab.dart';
import '../routes/routes_tab.dart';
import '../wallet/wallet_tab.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key, required this.controller});

  final AppController controller;

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && widget.controller.consumeWelcomePerfPrompt()) {
        showPerformanceSheet(context, widget.controller);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final t = c.tr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surface = isDark ? AppColors.surfaceDark : AppColors.surfaceLight;
    final line = isDark ? AppColors.lineDark : AppColors.lineLight;

    final titles = [
      t('Dashboard'),
      t('Wallet'),
      t('Routes'),
      t('Profile'),
    ];

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
          child: Row(
            children: [
              Flexible(
                child: Text(
                  titles[c.tabIndex],
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 1),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(9),
                  border: Border.all(color: AppColors.green, width: 1.5),
                ),
                child: const Text(
                  '49',
                  style: TextStyle(
                    color: AppColors.green,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              const Spacer(),
              LanguagePillButton(
                label: c.language == AppLanguage.en ? '🇬🇧 EN' : '🇪🇹 አማ',
                onPressed: c.toggleLanguage,
              ),
              const SizedBox(width: 8),
              PopupMenuButton<String>(
                onSelected: (value) {
                  switch (value) {
                    case 'home':
                      c.setTab(0);
                    case 'profile':
                      c.setTab(3);
                    case 'wallet':
                      c.setTab(1);
                    case 'logout':
                      c.logout();
                  }
                },
                itemBuilder: (_) => [
                  PopupMenuItem(
                    value: 'home',
                    child: Row(
                      children: [
                        const Icon(Icons.speed, size: 20),
                        const SizedBox(width: 10),
                        Text(t('Dashboard')),
                      ],
                    ),
                  ),
                  PopupMenuItem(
                    value: 'profile',
                    child: Row(
                      children: [
                        const Icon(Icons.person_outline, size: 20),
                        const SizedBox(width: 10),
                        Text(t('Profile')),
                      ],
                    ),
                  ),
                  PopupMenuItem(
                    value: 'wallet',
                    child: Row(
                      children: [
                        const Icon(Icons.account_balance_wallet_outlined, size: 20),
                        const SizedBox(width: 10),
                        Text(t('Wallet')),
                      ],
                    ),
                  ),
                  const PopupMenuDivider(),
                  PopupMenuItem(
                    value: 'logout',
                    child: Row(
                      children: [
                        const Icon(Icons.logout, size: 20, color: AppColors.red),
                        const SizedBox(width: 10),
                        Text(
                          t('Logout'),
                          style: const TextStyle(color: AppColors.red),
                        ),
                      ],
                    ),
                  ),
                ],
                child: Container(
                  width: 42,
                  height: 38,
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.yellow, width: 1.5),
                  ),
                  child: const Icon(Icons.menu),
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: IndexedStack(
            index: c.tabIndex,
            children: [
              DashboardTab(controller: c),
              WalletTab(controller: c),
              RoutesTab(controller: c),
              ProfileTab(controller: c),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 10),
          child: Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: surface,
              borderRadius: BorderRadius.circular(28),
              border: Border.all(color: line),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x14111A2E),
                  blurRadius: 16,
                  offset: Offset(0, 6),
                ),
              ],
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _NavPill(
                  icon: Icons.speed,
                  label: t('Home'),
                  selected: c.tabIndex == 0,
                  onTap: () => c.setTab(0),
                ),
                _NavPill(
                  icon: Icons.account_balance_wallet_outlined,
                  label: t('Wallet'),
                  selected: c.tabIndex == 1,
                  onTap: () => c.setTab(1),
                ),
                _NavPill(
                  icon: Icons.map_outlined,
                  label: t('Route'),
                  selected: c.tabIndex == 2,
                  onTap: () => c.setTab(2),
                ),
                _NavPill(
                  icon: Icons.person_outline,
                  label: t('Profile'),
                  selected: c.tabIndex == 3,
                  onTap: () => c.setTab(3),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _NavPill extends StatelessWidget {
  const _NavPill({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(22),
      child: Container(
        constraints: const BoxConstraints(minWidth: 72),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.yellow : Colors.transparent,
          borderRadius: BorderRadius.circular(22),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 22,
              color: selected ? AppColors.yellowInk : muted,
            ),
            const SizedBox(height: 2),
            Text(
              label,
              style: TextStyle(
                color: selected ? AppColors.yellowInk : muted,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
