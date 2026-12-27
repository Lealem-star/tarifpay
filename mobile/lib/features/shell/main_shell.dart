import 'package:material_ui/material_ui.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/lekfel_widgets.dart';
import '../dashboard/dashboard_tab.dart';
import '../dashboard/performance_sheet.dart';
import '../profile/driver_entries_screen.dart';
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

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
          child: Row(
            children: [
              const TarifPayLogo(width: 56, height: 42),
              const Spacer(),
              LanguagePillButton(
                label: c.language == AppLanguage.en ? '🇬🇧 EN' : '🇪🇹 አማ',
                onPressed: c.toggleLanguage,
              ),
              const SizedBox(width: 8),
              Tooltip(
                message: t('Logout'),
                child: InkWell(
                  onTap: c.logout,
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: 42,
                    height: 38,
                    decoration: BoxDecoration(
                      color: surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.red, width: 1.5),
                    ),
                    child: const Icon(
                      Icons.logout,
                      size: 20,
                      color: AppColors.red,
                    ),
                  ),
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
              DriverEntriesTab(controller: c),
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
                  icon: Icons.confirmation_num_outlined,
                  label: t('Entries'),
                  selected: c.tabIndex == 2,
                  onTap: () => c.setTab(2),
                ),
                _NavPill(
                  icon: Icons.map_outlined,
                  label: t('Route'),
                  selected: c.tabIndex == 3,
                  onTap: () => c.setTab(3),
                ),
                _NavPill(
                  icon: Icons.person_outline,
                  label: t('Profile'),
                  selected: c.tabIndex == 4,
                  onTap: () => c.setTab(4),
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

    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
          decoration: BoxDecoration(
            color: selected ? AppColors.yellow : Colors.transparent,
            borderRadius: BorderRadius.circular(22),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                icon,
                size: 21,
                color: selected ? AppColors.yellowInk : muted,
              ),
              const SizedBox(height: 2),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: selected ? AppColors.yellowInk : muted,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
