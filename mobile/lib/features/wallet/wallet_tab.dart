import 'package:material_ui/material_ui.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../history/driver_history_screen.dart';

class WalletTab extends StatelessWidget {
  const WalletTab({super.key, required this.controller});

  final AppController controller;

  Future<void> _openWithdrawSheet(BuildContext context) async {
    final driver = controller.driver;
    if (driver?.payoutAccountType == null ||
        driver?.payoutAccountNumber == null) {
      controller.showToast(
        'Set up your verified payout account first.',
      );
      await _openPayoutAccountSheet(context);
      return;
    }

    final amountCtrl = TextEditingController();
    final pinCtrl = TextEditingController();
    final balance = driver?.balance ?? 0;
    final t = controller.tr;
    final submitKey =
        'wd_${DateTime.now().microsecondsSinceEpoch}_${driver?.driverCode ?? 'drv'}';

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
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  t('Withdraw'),
                  style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                ),
                IconButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  icon: const Icon(Icons.close, size: 24),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${t('Balance')}: ${formatEtb(balance)} ${t('Birr')}',
              style: const TextStyle(color: AppColors.mutedLight),
            ),
            const SizedBox(height: 4),
            Text(
              'Payout to: ${driver?.payoutAccountType} · ${driver?.payoutAccountNumber}',
              style: const TextStyle(fontSize: 12, color: AppColors.mutedLight),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: amountCtrl,
              autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(hintText: 'Amount (Birr)'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: pinCtrl,
              obscureText: true,
              maxLength: 6,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                hintText: 'Enter 6-digit PIN to confirm',
                counterText: '',
              ),
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: () async {
                final amount = double.tryParse(amountCtrl.text.trim());
                final pin = pinCtrl.text.trim();
                if (amount == null || amount <= 0) {
                  controller.showToast('Enter an amount above 0.');
                  return;
                }
                if (amount > balance) {
                  controller.showToast(
                    'You can withdraw up to ${formatEtb(balance)} Birr.',
                  );
                  return;
                }
                if (!RegExp(r'^\d{6}$').hasMatch(pin)) {
                  controller.showToast('Enter your 6-digit PIN.');
                  return;
                }
                final ok = await controller.withdraw(
                  amount: amount,
                  pin: pin,
                  idempotencyKey: submitKey,
                );
                if (ok && ctx.mounted) Navigator.of(ctx).pop();
              },
              child: const Text('Confirm Withdrawal'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openPayoutAccountSheet(BuildContext context) async {
    final driver = controller.driver;
    var selectedType = driver?.payoutAccountType ?? 'TELEBIRR';
    final numberCtrl = TextEditingController(text: driver?.payoutAccountNumber ?? '');
    final nameCtrl = TextEditingController(text: driver?.payoutAccountName ?? driver?.fullName ?? '');
    final pinCtrl = TextEditingController();
    final otpCtrl = TextEditingController();
    var otpRequested = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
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
                const Text(
                  'Payout Account Setup',
                  style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                const Text(
                  'PIN & SMS OTP verification required to change payout destination.',
                  style: TextStyle(fontSize: 12, color: AppColors.mutedLight),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: selectedType,
                  items: const [
                    DropdownMenuItem(value: 'TELEBIRR', child: Text('Telebirr Wallet')),
                    DropdownMenuItem(value: 'CBE', child: Text('CBE Bank Account')),
                    DropdownMenuItem(value: 'CBE_BIRR', child: Text('CBE Birr')),
                    DropdownMenuItem(value: 'BANK', child: Text('Other Bank')),
                  ],
                  onChanged: (v) {
                    if (v != null) setModalState(() => selectedType = v);
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: numberCtrl,
                  decoration: const InputDecoration(hintText: 'Account / Wallet Number'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(hintText: 'Account Holder Full Name'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: pinCtrl,
                  obscureText: true,
                  maxLength: 6,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    hintText: 'Current 6-digit PIN',
                    counterText: '',
                  ),
                ),
                if (otpRequested) ...[
                  const SizedBox(height: 10),
                  TextField(
                    controller: otpCtrl,
                    maxLength: 6,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      hintText: '6-digit SMS OTP Code',
                      counterText: '',
                    ),
                  ),
                ],
                const SizedBox(height: 14),
                if (!otpRequested)
                  FilledButton(
                    onPressed: () async {
                      final pin = pinCtrl.text.trim();
                      if (!RegExp(r'^\d{6}$').hasMatch(pin)) {
                        controller.showToast('Enter your 6-digit PIN.');
                        return;
                      }
                      final devOtp = await controller.requestPayoutAccountOtp(pin);
                      if (ctx.mounted) {
                        setModalState(() {
                          otpRequested = true;
                          if (devOtp != null) otpCtrl.text = devOtp;
                        });
                      }
                    },
                    child: const Text('Send Verification OTP'),
                  )
                else
                  FilledButton(
                    onPressed: () async {
                      final ok = await controller.updatePayoutAccount(
                        payoutAccountType: selectedType,
                        payoutAccountNumber: numberCtrl.text.trim(),
                        payoutAccountName: nameCtrl.text.trim(),
                        pin: pinCtrl.text.trim(),
                        otpCode: otpCtrl.text.trim(),
                      );
                      if (ok && ctx.mounted) Navigator.of(ctx).pop();
                    },
                    child: const Text('Verify OTP & Save Payout Account'),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final driver = controller.driver;
    final balance = driver?.balance ?? 0;
    final phone = driver?.phone ?? '';
    final tail = phone.length >= 3 ? phone.substring(phone.length - 3) : phone;
    final t = controller.tr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 18),
      children: [
        Container(
          height: 170,
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFF5A00A), Color(0xFFF97316)],
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    t('TarifPay account'),
                    style: const TextStyle(
                      color: Color(0xFF2B1500),
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  IconButton(
                    onPressed: controller.toggleBalanceVisibility,
                    icon: Icon(
                      controller.showBalance
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                      color: const Color(0xFF2B1500),
                    ),
                  ),
                ],
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    t('Balance'),
                    style: TextStyle(
                      color: const Color(0xFF2B1500).withValues(alpha: 0.72),
                    ),
                  ),
                  Text(
                    '${controller.showBalance ? formatEtb(balance) : '••••'} ${t('Birr')}',
                    style: const TextStyle(
                      color: Color(0xFF2B1500),
                      fontSize: 32,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    '2519***$tail',
                    style: const TextStyle(
                      color: Color(0xFF2B1500),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    'Active',
                    style: TextStyle(
                      color: const Color(0xFF2B1500).withValues(alpha: 0.72),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: FilledButton.icon(
                onPressed: () => _openWithdrawSheet(context),
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.green,
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.download_rounded),
                label: Text(t('Withdraw')),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton.icon(
              onPressed: () => _openPayoutAccountSheet(context),
              icon: const Icon(Icons.account_balance_outlined, size: 18),
              label: Text(
                driver?.payoutAccountNumber != null ? 'Payout' : 'Set Payout',
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              t('Transactions'),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            TextButton.icon(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => DriverHistoryScreen(
                      controller: controller,
                      area: DriverHistoryArea.withdrawals,
                    ),
                  ),
                );
              },
              icon: const Icon(Icons.history, size: 18),
              label: Text(
                controller.language == AppLanguage.am
                    ? 'የወጪ ታሪክ'
                    : 'Withdrawal History',
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (controller.transactions.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 28),
            child: Text(
              'There are no transactions',
              textAlign: TextAlign.center,
              style: TextStyle(color: muted),
            ),
          )
        else
          for (final tx in controller.transactions)
            _TransactionTile(tx: tx, birrLabel: t('Birr')),
      ],
    );
  }
}

class _TransactionTile extends StatelessWidget {
  const _TransactionTile({required this.tx, required this.birrLabel});

  final TransactionModel tx;
  final String birrLabel;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final isWithdrawal = tx.isWithdrawal;

    final iconBg = isWithdrawal
        ? (isDark ? AppColors.yellowSoftDark : AppColors.yellowSoftLight)
        : (isDark ? AppColors.greenSoftDark : AppColors.greenSoftLight);
    final iconColor = isWithdrawal ? AppColors.yellow : AppColors.green;

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                isWithdrawal ? Icons.download_rounded : Icons.attach_money,
                color: iconColor,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isWithdrawal
                        ? 'Withdrawal · ${tx.status}'
                        : tx.seatNumber != null
                            ? 'Fare · Seat ${tx.seatNumber}'
                            : 'Fare payment',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  Text(
                    formatAddisTimestamp(tx.createdAt),
                    style: TextStyle(color: muted, fontSize: 12),
                  ),
                ],
              ),
            ),
            Text(
              '${isWithdrawal ? '−' : '+'}${formatEtb(tx.amount)} $birrLabel',
              style: TextStyle(
                color: isWithdrawal ? AppColors.red : AppColors.green,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
