import 'package:material_ui/material_ui.dart';

import 'core/config/app_config.dart';
import 'core/l10n/app_strings.dart';
import 'core/state/app_controller.dart';
import 'core/theme/app_colors.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/lekfel_widgets.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/permissions_screen.dart';
import 'features/auth/signup_screen.dart';
import 'features/auth/verify_screen.dart';
import 'features/shell/main_shell.dart';

class LekfelDriverApp extends StatefulWidget {
  const LekfelDriverApp({super.key, this.controller});

  final AppController? controller;

  @override
  State<LekfelDriverApp> createState() => _LekfelDriverAppState();
}

class _LekfelDriverAppState extends State<LekfelDriverApp> {
  late final AppController _controller;
  late final bool _ownsController;

  @override
  void initState() {
    super.initState();
    _ownsController = widget.controller == null;
    _controller = widget.controller ?? AppController();
    _controller.init();
  }

  @override
  void dispose() {
    if (_ownsController) {
      _controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _controller,
      builder: (context, _) {
        return MaterialApp(
          title: AppConfig.appName,
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light,
          darkTheme: AppTheme.dark,
          themeMode: _controller.themeMode,
          home: _RootViewport(controller: _controller),
        );
      },
    );
  }
}

class _RootViewport extends StatelessWidget {
  const _RootViewport({required this.controller});

  final AppController controller;

  Future<void> _openServerUrlDialog(BuildContext context) async {
    final urlCtrl = TextEditingController(text: controller.apiBaseUrl);
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text('Backend Server URL'),
        content: TextField(
          controller: urlCtrl,
          keyboardType: TextInputType.url,
          decoration: const InputDecoration(
            hintText: 'https://tarifpay-backend.onrender.com/api/v1',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(controller.tr('Cancel')),
          ),
          FilledButton(
            onPressed: () async {
              await controller.setApiBaseUrl(urlCtrl.text);
              if (ctx.mounted) Navigator.of(ctx).pop();
            },
            style: FilledButton.styleFrom(minimumSize: const Size(100, 44)),
            child: Text(controller.tr('Save')),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surface = isDark ? AppColors.surfaceDark : AppColors.surfaceLight;
    final line = isDark ? AppColors.lineDark : AppColors.lineLight;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 430),
            child: Stack(
              children: [
                if (controller.isInitializing)
                  const Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        TarifPayLogo(width: 240, withWhiteCard: true),
                        SizedBox(height: 22),
                        SizedBox(
                          width: 28,
                          height: 28,
                          child: CircularProgressIndicator(strokeWidth: 3),
                        ),
                      ],
                    ),
                  )
                else if (controller.isAuthenticated)
                  MainShell(controller: controller)
                else
                  Column(
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
                        child: Row(
                          children: [
                            if (controller.authStep == AuthScreenStep.signup ||
                                controller.authStep == AuthScreenStep.verify)
                              InkWell(
                                onTap: () => controller.goToAuthStep(
                                  controller.authStep == AuthScreenStep.verify
                                      ? AuthScreenStep.signup
                                      : AuthScreenStep.login,
                                ),
                                borderRadius: BorderRadius.circular(12),
                                child: Container(
                                  height: 38,
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                  ),
                                  decoration: BoxDecoration(
                                    color: surface,
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(color: line),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      const Icon(Icons.chevron_left, size: 20),
                                      const SizedBox(width: 4),
                                      Text(
                                        controller.tr('Back'),
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            const Spacer(),
                            IconButton(
                              tooltip: 'Server URL',
                              onPressed: () => _openServerUrlDialog(context),
                              icon: const Icon(Icons.dns_outlined, size: 20),
                            ),
                            LanguagePillButton(
                              label: controller.language == AppLanguage.en
                                  ? '🇬🇧 EN'
                                  : '🇪🇹 አማ',
                              onPressed: controller.toggleLanguage,
                            ),
                          ],
                        ),
                      ),
                      Expanded(
                        child: switch (controller.authStep) {
                          AuthScreenStep.permissions =>
                            PermissionsScreen(controller: controller),
                          AuthScreenStep.login =>
                            LoginScreen(controller: controller),
                          AuthScreenStep.signup =>
                            SignupScreen(controller: controller),
                          AuthScreenStep.verify =>
                            VerifyScreen(controller: controller),
                        },
                      ),
                    ],
                  ),
                if (controller.toast != null)
                  Positioned(
                    left: 12,
                    right: 12,
                    top: 10,
                    child: LekfelToastBanner(
                      toast: controller.toast!,
                      onDismiss: controller.dismissToast,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
