import 'package:material_ui/material_ui.dart';

import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';

class WalletTab extends StatelessWidget {
  const WalletTab({super.key, required this.controller});

  final AppController controller;

  Future<void> _openWithdrawSheet(BuildContext context) async {
    final amountCtrl = TextEditingController();
    final driver = controller.driver;
    final balance = driver?.balance ?? 0;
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
            const SizedBox(height: 12),
            TextField(
              controller: amountCtrl,
              autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(hintText: 'Amount'),
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: () async {
                final amount = double.tryParse(amountCtrl.text.trim());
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
                final ok = await controller.withdraw(amount);
                if (ok && ctx.mounted) Navigator.of(ctx).pop();
              },
              child: const Text('Confirm'),
            ),
          ],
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
        FilledButton.icon(
          onPressed: () => _openWithdrawSheet(context),
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.green,
            foregroundColor: Colors.white,
          ),
          icon: const Icon(Icons.download_rounded),
          label: Text(t('Withdraw')),
        ),
        const SizedBox(height: 14),
        Text(
          t('Transactions'),
          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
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
                        ? 'Withdrawal'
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
