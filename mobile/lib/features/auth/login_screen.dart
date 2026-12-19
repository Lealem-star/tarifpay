import 'package:material_ui/material_ui.dart';

import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/lekfel_widgets.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.controller});

  final AppController controller;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phoneCtrl = TextEditingController();
  final _pinCtrl = TextEditingController();
  bool _obscurePin = true;

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _pinCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final phone = normalizePhone(_phoneCtrl.text);
    final pin = _pinCtrl.text.trim();

    if (!isValidEthiopianPhone(phone)) {
      widget.controller.showToast(
        'Enter a valid phone number: 9 digits starting with 9 or 7.',
      );
      return;
    }
    if (!RegExp(r'^\d{6}$').hasMatch(pin)) {
      widget.controller.showToast('PIN must be 6 digits.');
      return;
    }

    await widget.controller.login(phone: phone, pin: pin);
  }

  Future<void> _openForgotPin() async {
    final phoneCtrl = TextEditingController(text: _phoneCtrl.text);
    final codeCtrl = TextEditingController();
    final newPinCtrl = TextEditingController();
    var codeSent = false;
    String? devOtp;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          title: const Text('Reset PIN'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  prefixText: '+251 ',
                  hintText: 'Phone Number',
                ),
              ),
              if (codeSent) ...[
                const SizedBox(height: 10),
                if (devOtp != null && devOtp!.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Text(
                      'Dev reset code: $devOtp',
                      style: const TextStyle(
                        color: AppColors.green,
                        fontWeight: FontWeight.w700,
                        fontSize: 12,
                      ),
                    ),
                  ),
                TextField(
                  controller: codeCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: const InputDecoration(
                    hintText: '6-digit reset code',
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: newPinCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  obscureText: true,
                  decoration: const InputDecoration(
                    hintText: 'New 6-digit PIN',
                    counterText: '',
                  ),
                ),
              ],
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: Text(widget.controller.tr('Cancel')),
            ),
            FilledButton(
              onPressed: () async {
                final phone = normalizePhone(phoneCtrl.text);
                if (!isValidEthiopianPhone(phone)) {
                  widget.controller.showToast(
                    'Enter a valid phone number: 9 digits starting with 9 or 7.',
                  );
                  return;
                }
                if (!codeSent) {
                  final res = await widget.controller.requestPinReset(phone);
                  if (res != null) {
                    setDialogState(() {
                      codeSent = true;
                      devOtp = res;
                    });
                  }
                } else {
                  final ok = await widget.controller.confirmPinReset(
                    phone: phone,
                    code: codeCtrl.text.trim(),
                    newPin: newPinCtrl.text.trim(),
                  );
                  if (ok && ctx.mounted) {
                    Navigator.of(ctx).pop();
                  }
                }
              },
              style: FilledButton.styleFrom(minimumSize: const Size(120, 44)),
              child: Text(codeSent ? 'Update PIN' : 'Send code'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final gold = isDark ? AppColors.goldDark : AppColors.goldLight;
    final t = widget.controller.tr;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 28, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Center(
            child: TarifPayLogo(width: 210, withWhiteCard: true),
          ),
          const SizedBox(height: 18),
          Text(
            t('Welcome'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            t('Sign in to your driver account'),
            textAlign: TextAlign.center,
            style: TextStyle(color: muted, fontSize: 14),
          ),
          const SizedBox(height: 20),
          TextField(
            controller: _phoneCtrl,
            keyboardType: TextInputType.phone,
            maxLength: 10,
            decoration: InputDecoration(
              counterText: '',
              hintText: t('Phone Number'),
              prefixIcon: Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 8, 8),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: isDark ? AppColors.lineDark : AppColors.lineLight,
                    borderRadius: BorderRadius.circular(9),
                  ),
                  child: const Text(
                    '+251',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _pinCtrl,
            keyboardType: TextInputType.number,
            maxLength: 6,
            obscureText: _obscurePin,
            onSubmitted: (_) => _submit(),
            decoration: InputDecoration(
              counterText: '',
              hintText: t('PIN'),
              suffixIcon: IconButton(
                onPressed: () => setState(() => _obscurePin = !_obscurePin),
                icon: Icon(
                  _obscurePin ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: widget.controller.isBusy ? null : _submit,
            child: widget.controller.isBusy
                ? const SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(strokeWidth: 2.5),
                  )
                : Text(t('Login')),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: _openForgotPin,
            child: Text(
              t('Forgot Password?'),
              style: TextStyle(color: gold, fontWeight: FontWeight.w700),
            ),
          ),
          TextButton(
            onPressed: () => widget.controller.goToAuthStep(AuthScreenStep.signup),
            child: Text(
              t('Create a driver account'),
              style: TextStyle(color: gold, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}
