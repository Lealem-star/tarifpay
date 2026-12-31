import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/lekfel_widgets.dart';
import '../history/driver_history_screen.dart';

class ProfileTab extends StatelessWidget {
  const ProfileTab({super.key, required this.controller});

  final AppController controller;

  Future<void> _openQrSheet(BuildContext context, DriverModel driver) async {
    final qrBoundaryKey = GlobalKey();
    final qrUrl = '${AppConfig.passengerPortalUrl}/?driver=${driver.driverCode}';
    const channel = MethodChannel('com.tarifpay/qr_export');

    Future<Uint8List?> capturePosterBytes() async {
      final boundary = qrBoundaryKey.currentContext?.findRenderObject()
          as RenderRepaintBoundary?;
      if (boundary == null) {
        controller.showToast('Could not capture QR poster.');
        return null;
      }
      final image = await boundary.toImage(pixelRatio: 3.0);
      final byteData = await image.toByteData(format: ui.ImageByteFormat.png);
      if (byteData == null) {
        controller.showToast('Could not encode QR image.');
        return null;
      }
      return byteData.buffer.asUint8List();
    }

    Future<void> downloadQrPoster(BuildContext sheetCtx) async {
      try {
        final pngBytes = await capturePosterBytes();
        if (pngBytes == null) return;
        final savedPath = await channel.invokeMethod<String>('saveQrPng', {
          'bytes': pngBytes,
          'filename': 'TarifPay_QR_${driver.driverCode}.png',
        });
        if (sheetCtx.mounted) Navigator.of(sheetCtx).pop();
        controller.showToast(
          savedPath != null
              ? 'QR poster saved to $savedPath'
              : 'QR poster downloaded!',
          isSuccess: true,
        );
      } on MissingPluginException {
        await Clipboard.setData(ClipboardData(text: qrUrl));
        if (sheetCtx.mounted) Navigator.of(sheetCtx).pop();
        controller.showToast(
          'QR link copied to clipboard.',
          isSuccess: true,
        );
      } catch (err) {
        controller.showToast('Failed to save QR: $err');
      }
    }

    Future<void> shareQrPoster(BuildContext sheetCtx) async {
      final shareText =
          'Pay ${driver.fullName} on TarifPay (Driver ID: ${driver.driverCode}): $qrUrl';
      try {
        final pngBytes = await capturePosterBytes();
        if (pngBytes == null) return;
        await channel.invokeMethod<bool>('shareQrPng', {
          'bytes': pngBytes,
          'filename': 'TarifPay_QR_${driver.driverCode}.png',
          'text': shareText,
        });
      } on MissingPluginException {
        await Clipboard.setData(ClipboardData(text: shareText));
        if (sheetCtx.mounted) Navigator.of(sheetCtx).pop();
        controller.showToast(
          'Driver QR link copied to clipboard!',
          isSuccess: true,
        );
      } catch (err) {
        controller.showToast('Failed to share QR: $err');
      }
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 46,
                height: 5,
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: AppColors.lineLight,
                  borderRadius: BorderRadius.circular(9),
                ),
              ),
            ),
            Text(
              controller.tr('QR Code'),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 10),
            RepaintBoundary(
              key: qrBoundaryKey,
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: AppColors.yellow, width: 2),
                ),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        const TarifPayLogo(width: 108),
                        Image.asset(
                          'assets/images/enqopa_logo.png',
                          height: 36,
                          fit: BoxFit.contain,
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    const Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: 'QR ',
                            style: TextStyle(
                              color: Color(0xFF1D8FD1),
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          TextSpan(
                            text: 'ስካን ያድርጉ ይክፈሉ!',
                            style: TextStyle(
                              color: Color(0xFF111111),
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.yellow, width: 2),
                      ),
                      child: DeterministicQrMatrix(
                        data: qrUrl,
                        size: 190,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.fromLTRB(10, 8, 10, 4),
                      decoration: BoxDecoration(
                        color: AppColors.yellow,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Column(
                        children: [
                          const Text(
                            'የአሽከርካሪ መለያ:',
                            style: TextStyle(
                              color: Color(0xFF111111),
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.symmetric(vertical: 4),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              driver.driverCode,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: Color(0xFF111111),
                                fontSize: 28,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          const SizedBox(height: 2),
                          const Text(
                            'TarifPay',
                            style: TextStyle(
                              color: Color(0xFF111111),
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => shareQrPoster(ctx),
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFF229ED9),
                      foregroundColor: Colors.white,
                      minimumSize: const Size.fromHeight(48),
                    ),
                    icon: const Icon(Icons.share, size: 18),
                    label: const Text('Share'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => downloadQrPoster(ctx),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(48),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    icon: const Icon(Icons.download, size: 18),
                    label: const Text('Download QR'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openEditProfileSheet(
    BuildContext context,
    DriverModel driver,
  ) async {
    final nameCtrl = TextEditingController(text: driver.fullName);
    final plateCtrl = TextEditingController(text: driver.plateNumber);
    var carModel = kCarModels.contains(driver.carModel)
        ? driver.carModel
        : canonicalCarModel(driver.carModel);
    final seatCountCtrl = TextEditingController(
      text: driver.seatCount.toString(),
    );
    final t = controller.tr;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            14,
            18,
            20 + MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  t('Edit Profile'),
                  style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: nameCtrl,
                  decoration: InputDecoration(labelText: t('Full Name')),
                ),
                const SizedBox(height: 10),
                TextField(
                  enabled: false,
                  controller: TextEditingController(text: '251${driver.phone}'),
                  decoration: InputDecoration(labelText: t('Phone Number')),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: carModel,
                  decoration: const InputDecoration(labelText: 'Car Model'),
                  items: kCarModels
                      .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                      .toList(),
                  onChanged: (v) {
                    if (v != null) {
                      setSheet(() {
                        carModel = v;
                        seatCountCtrl.text = seatCountForCarModel(v).toString();
                      });
                    }
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: seatCountCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 2,
                  decoration: const InputDecoration(
                    counterText: '',
                    labelText: 'Number of Seats',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: plateCtrl,
                  textCapitalization: TextCapitalization.characters,
                  decoration: const InputDecoration(labelText: 'Plate Number'),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () => Navigator.of(ctx).pop(),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size.fromHeight(48),
                        ),
                        child: Text(t('Cancel')),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: FilledButton(
                        onPressed: () async {
                          final name = nameCtrl.text.trim();
                          final plate = plateCtrl.text.trim();
                          final seatCount = int.tryParse(seatCountCtrl.text.trim());
                          if (name.length < 2 || plate.length < 3) {
                            controller.showToast(
                              'Enter your name and plate number.',
                            );
                            return;
                          }
                          if (seatCount == null || seatCount < 1 || seatCount > 60) {
                            controller.showToast(
                              'Enter number of passenger seats (1–60).',
                            );
                            return;
                          }
                          final ok = await controller.updateProfile(
                            fullName: name,
                            carModel: carModel,
                            seatCount: seatCount,
                            plateNumber: plate,
                          );
                          if (ok && ctx.mounted) Navigator.of(ctx).pop();
                        },
                        child: Text(t('Save')),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _openChangePinSheet(BuildContext context) async {
    final pin1 = TextEditingController();
    final pin2 = TextEditingController();
    final t = controller.tr;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          18,
          14,
          18,
          20 + MediaQuery.of(ctx).viewInsets.bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              t('Change PIN'),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: pin1,
              obscureText: true,
              maxLength: 6,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                counterText: '',
                labelText: 'New PIN (6 digits)',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: pin2,
              obscureText: true,
              maxLength: 6,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                counterText: '',
                labelText: 'Confirm PIN',
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(ctx).pop(),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(48),
                    ),
                    child: Text(t('Cancel')),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    onPressed: () async {
                      final a = pin1.text.trim();
                      if (!RegExp(r'^\d{6}$').hasMatch(a)) {
                        controller.showToast('PIN must be 6 digits.');
                        return;
                      }
                      if (a != pin2.text.trim()) {
                        controller.showToast('The PINs do not match.');
                        return;
                      }
                      final ok = await controller.changePin(a);
                      if (ok && ctx.mounted) Navigator.of(ctx).pop();
                    },
                    child: Text(t('Save')),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openNotificationsSheet(BuildContext context) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => ListenableBuilder(
        listenable: controller,
        builder: (ctx, _) {
          final driver = controller.driver;
          if (driver == null) return const SizedBox.shrink();
          return Padding(
            padding: const EdgeInsets.fromLTRB(18, 14, 18, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  controller.tr('Notifications'),
                  style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                _NotifSwitchRow(
                  icon: Icons.volume_up,
                  title: 'Payment voice',
                  subtitle: 'Says the fare out loud. On unless you switch it off.',
                  value: driver.voiceEnabled,
                  onChanged: (v) =>
                      controller.updateSettings({'voiceEnabled': v}),
                  extra: OutlinedButton(
                    onPressed: controller.testVoiceAnnouncement,
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(74, 32),
                      side: const BorderSide(color: AppColors.yellow, width: 1.5),
                      shape: const StadiumBorder(),
                    ),
                    child: const Text('Test'),
                  ),
                ),
                _NotifSwitchRow(
                  icon: Icons.vibration,
                  title: 'Vibration',
                  subtitle:
                      'A strong buzz with each spoken fare. On unless you switch it off.',
                  value: driver.vibrationEnabled,
                  onChanged: (v) =>
                      controller.updateSettings({'vibrationEnabled': v}),
                ),
                _NotifSwitchRow(
                  icon: Icons.location_on_outlined,
                  title: 'Next-stop requests (ጫፍ ወራጅ አለ)',
                  subtitle:
                      'Passengers who paid can ask you to stop at the next stop. Your phone says it out loud.',
                  value: driver.nextStopEnabled,
                  onChanged: (v) =>
                      controller.updateSettings({'nextStopEnabled': v}),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: AppColors.yellowSoftLight,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(Icons.chat_bubble_outline, color: AppColors.yellow),
                  ),
                  title: const Text(
                    'SMS to another phone',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: const Text(
                    'Get each payment SMS on a second phone too.',
                  ),
                  trailing: OutlinedButton(
                    onPressed: () {
                      Navigator.of(ctx).pop();
                      controller.showToast(
                        'Second phone SMS alerts are coming soon.',
                        isSuccess: true,
                      );
                    },
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: AppColors.yellow, width: 1.5),
                      shape: const StadiumBorder(),
                    ),
                    child: const Text('Add'),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Future<void> _switchPaymentMode(BuildContext context, String mode) async {
    final driver = controller.driver;
    if (driver == null || driver.paymentMode == mode) return;
    final isAdv = mode == 'ADVANCED';

    final ok = await showLekfelConfirmDialog(
      context: context,
      icon: Icons.attach_money,
      title: 'Switch to ${isAdv ? 'Advanced' : 'Basic'}?',
      message: isAdv
          ? 'Passengers can only pay the fixed fare you set — no custom amounts.'
          : 'Passengers can type any amount to pay you.',
      cancelLabel: 'No',
      confirmLabel: 'Yes, change',
    );
    if (ok) {
      await controller.updateSettings({'paymentMode': mode});
    }
  }

  Future<void> _confirmDeleteAccount(BuildContext context) async {
    final ok = await showLekfelConfirmDialog(
      context: context,
      icon: Icons.delete_outline,
      title: 'Delete account',
      message: 'This permanently removes your driver account.',
      cancelLabel: controller.tr('Cancel'),
      confirmLabel: controller.tr('Delete'),
      destructive: true,
    );
    if (ok) {
      await controller.deleteAccount();
    }
  }

  @override
  Widget build(BuildContext context) {
    final driver = controller.driver;
    if (driver == null) return const SizedBox.shrink();
    final t = controller.tr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final line = isDark ? AppColors.lineDark : AppColors.lineLight;

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
      children: [
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF16213A), Color(0xFF0D1424)],
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                driver.fullName,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 25,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 4),
              Row(
                children: [
                  const Icon(Icons.phone, size: 16, color: Color(0xFF9AA6BB)),
                  const SizedBox(width: 6),
                  Text(
                    '251${driver.phone}',
                    style: const TextStyle(color: Color(0xFF9AA6BB)),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  children: [
                    _DriverSubCell(
                      label: 'Driver ID',
                      value: driver.driverCode,
                      valueColor: AppColors.yellow,
                    ),
                    _DriverSubCell(
                      label: 'Car Model',
                      value: '${driver.carModel} (${driver.seatCount})',
                      withDivider: true,
                    ),
                    _DriverSubCell(
                      label: 'Plate Number',
                      value: driver.plateNumber,
                      withDivider: true,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            _ActionTile(
              icon: Icons.qr_code,
              label: t('QR Code'),
              iconBg: isDark ? AppColors.yellowSoftDark : AppColors.yellowSoftLight,
              iconColor: AppColors.yellow,
              onTap: () => _openQrSheet(context, driver),
            ),
            const SizedBox(width: 10),
            _ActionTile(
              icon: Icons.person_outline,
              label: t('Edit Profile'),
              iconBg: const Color(0xFFE8EEFF),
              iconColor: const Color(0xFF4466DD),
              onTap: () => _openEditProfileSheet(context, driver),
            ),
            const SizedBox(width: 10),
            _ActionTile(
              icon: Icons.lock_outline,
              label: t('Change PIN'),
              iconBg: isDark ? AppColors.greenSoftDark : AppColors.greenSoftLight,
              iconColor: AppColors.green,
              onTap: () => _openChangePinSheet(context),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Text(
          t('Settings'),
          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              children: [
                const Row(
                  children: [
                    Icon(Icons.attach_money, color: AppColors.yellow),
                    SizedBox(width: 10),
                    Text(
                      'Passenger payment view',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    _ModeOption(
                      title: 'Basic',
                      subtitle: 'Simple amount input',
                      selected: driver.paymentMode == 'BASIC',
                      onTap: () => _switchPaymentMode(context, 'BASIC'),
                    ),
                    const SizedBox(width: 10),
                    _ModeOption(
                      title: 'Advanced',
                      subtitle: 'Full seat map',
                      selected: driver.paymentMode == 'ADVANCED',
                      onTap: () => _switchPaymentMode(context, 'ADVANCED'),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  secondary: const Icon(Icons.wifi_off, color: AppColors.yellow),
                  title: Text(
                    t('Offline payments'),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  value: driver.offlinePayments,
                  onChanged: (v) =>
                      controller.updateSettings({'offlinePayments': v}),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: ListTile(
            onTap: () => _openNotificationsSheet(context),
            leading: const Icon(Icons.notifications_none, color: AppColors.yellow),
            title: Text(
              t('Notifications'),
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            trailing: const Icon(Icons.chevron_right),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: ListTile(
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => DriverHistoryScreen(
                    controller: controller,
                    area: DriverHistoryArea.account,
                  ),
                ),
              );
            },
            leading: const Icon(Icons.history, color: AppColors.yellow),
            title: Text(
              controller.language == AppLanguage.am
                  ? 'የመለያ እና የክፍያ ታሪክ'
                  : 'Account & Payout History',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            trailing: const Icon(Icons.chevron_right),
          ),
        ),
        const SizedBox(height: 10),
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: line,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            children: [
              _ThemeSegment(
                icon: Icons.light_mode_outlined,
                label: t('Light'),
                selected: controller.themeMode != ThemeMode.dark,
                onTap: () => controller.setThemeMode(ThemeMode.light),
              ),
              _ThemeSegment(
                icon: Icons.dark_mode_outlined,
                label: t('Dark'),
                selected: controller.themeMode == ThemeMode.dark,
                onTap: () => controller.setThemeMode(ThemeMode.dark),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Text(
          t('Statistics'),
          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            gradient: const LinearGradient(
              colors: [Color(0xFFFDB82B), Color(0xFFFCC44C)],
            ),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    t('Total Income'),
                    style: const TextStyle(
                      color: AppColors.yellowInk,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    '${formatEtb(driver.totalIncome)} ${t('Birr')}',
                    style: const TextStyle(
                      color: AppColors.yellowInk,
                      fontSize: 25,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const Icon(
                Icons.account_balance_wallet_outlined,
                color: AppColors.yellowInk,
                size: 28,
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Row(
              children: [
                _StatCell(value: '${controller.routes.length}', label: t('Routes')),
                _StatCell(
                  value: '${driver.totalPassengers}',
                  label: 'Passengers',
                  withDivider: true,
                ),
                _StatCell(
                  value: '${driver.totalTrips}',
                  label: 'Trips',
                  withDivider: true,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        FilledButton.icon(
          onPressed: controller.logout,
          style: FilledButton.styleFrom(
            backgroundColor: isDark ? AppColors.redSoftDark : AppColors.redSoftLight,
            foregroundColor: AppColors.red,
          ),
          icon: const Icon(Icons.logout),
          label: Text(t('Logout')),
        ),
        TextButton(
          onPressed: () => _confirmDeleteAccount(context),
          child: Text('Delete account', style: TextStyle(color: muted)),
        ),
      ],
    );
  }
}

class _DriverSubCell extends StatelessWidget {
  const _DriverSubCell({
    required this.label,
    required this.value,
    this.valueColor = Colors.white,
    this.withDivider = false,
  });

  final String label;
  final String value;
  final Color valueColor;
  final bool withDivider;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        decoration: withDivider
            ? BoxDecoration(
                border: Border(
                  left: BorderSide(color: Colors.white.withValues(alpha: 0.14)),
                ),
              )
            : null,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: const TextStyle(color: Color(0xFF9AA6BB), fontSize: 12),
            ),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: valueColor,
                fontWeight: FontWeight.w700,
                fontSize: 15,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.label,
    required this.iconBg,
    required this.iconColor,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final Color iconBg;
  final Color iconColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Card(
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(18),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
            child: Column(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: iconBg,
                    borderRadius: BorderRadius.circular(15),
                  ),
                  child: Icon(icon, color: iconColor, size: 26),
                ),
                const SizedBox(height: 8),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ModeOption extends StatelessWidget {
  const _ModeOption({
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: selected
                ? (isDark ? AppColors.yellowSoftDark : AppColors.yellowSoftLight)
                : (isDark ? AppColors.bgDark : AppColors.bgLight),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: selected ? AppColors.yellow : Colors.transparent,
              width: 2,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
              ),
              Text(subtitle, style: TextStyle(color: muted, fontSize: 12)),
            ],
          ),
        ),
      ),
    );
  }
}

class _ThemeSegment extends StatelessWidget {
  const _ThemeSegment({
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
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          height: 44,
          decoration: BoxDecoration(
            color: selected ? AppColors.yellow : Colors.transparent,
            borderRadius: BorderRadius.circular(13),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 18,
                color: selected ? AppColors.yellowInk : muted,
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  color: selected ? AppColors.yellowInk : muted,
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

class _StatCell extends StatelessWidget {
  const _StatCell({
    required this.value,
    required this.label,
    this.withDivider = false,
  });

  final String value;
  final String label;
  final bool withDivider;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final line = isDark ? AppColors.lineDark : AppColors.lineLight;

    return Expanded(
      child: Container(
        decoration: withDivider
            ? BoxDecoration(border: Border(left: BorderSide(color: line)))
            : null,
        child: Column(
          children: [
            Text(
              value,
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            Text(label, style: TextStyle(color: muted, fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }
}

class _NotifSwitchRow extends StatelessWidget {
  const _NotifSwitchRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
    this.extra,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;
  final Widget? extra;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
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
                Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
                Text(subtitle, style: TextStyle(color: muted, fontSize: 12)),
                if (extra != null) ...[
                  const SizedBox(height: 6),
                  extra!,
                ],
              ],
            ),
          ),
          Switch(value: value, onChanged: onChanged),
        ],
      ),
    );
  }
}
