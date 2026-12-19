import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';

class VerifyScreen extends StatefulWidget {
  const VerifyScreen({super.key, required this.controller});

  final AppController controller;

  @override
  State<VerifyScreen> createState() => _VerifyScreenState();
}

class _VerifyScreenState extends State<VerifyScreen> {
  final _codeCtrl = TextEditingController();
  int _secondsLeft = 45;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startCountdown();
  }

  void _startCountdown() {
    _timer?.cancel();
    setState(() => _secondsLeft = 45);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      if (_secondsLeft > 0) {
        setState(() => _secondsLeft--);
      } else {
        t.cancel();
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _codeCtrl.dispose();
    super.dispose();
  }

  String _maskedPhone(String? raw) {
    final p = raw ?? '';
    if (p.length < 6) return '0$p';
    return '0${p.substring(0, 3)}•••${p.substring(p.length - 3)}';
  }

  Future<void> _submit() async {
    final code = _codeCtrl.text.trim();
    if (!RegExp(r'^\d{6}$').hasMatch(code)) {
      widget.controller.showToast('Enter the 6-digit code.');
      return;
    }
    await widget.controller.verifyOtp(code: code);
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final gold = isDark ? AppColors.goldDark : AppColors.goldLight;
    final t = widget.controller.tr;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 24, 16, 24),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            t('Verify your phone'),
            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 6),
          Text(
            'Enter the 6-digit code we sent to ${_maskedPhone(widget.controller.pendingPhone)}.',
            style: TextStyle(color: muted),
          ),
          if (widget.controller.devOtpHint != null) ...[
            const SizedBox(height: 8),
            Text(
              'Dev code: ${widget.controller.devOtpHint}',
              style: const TextStyle(
                color: AppColors.green,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
          const SizedBox(height: 16),
          TextField(
            controller: _codeCtrl,
            keyboardType: TextInputType.number,
            maxLength: 6,
            onSubmitted: (_) => _submit(),
            decoration: const InputDecoration(
              counterText: '',
              hintText: 'Verification code',
            ),
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: widget.controller.isBusy ? null : _submit,
            child: widget.controller.isBusy
                ? const SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(strokeWidth: 2.5),
                  )
                : Text(t('Verify & create account')),
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              TextButton(
                onPressed: () =>
                    widget.controller.goToAuthStep(AuthScreenStep.signup),
                child: Text(
                  'Change details',
                  style: TextStyle(color: gold, fontWeight: FontWeight.w700),
                ),
              ),
              if (_secondsLeft > 0)
                Text(
                  'Resend code in ${_secondsLeft}s',
                  style: TextStyle(color: muted),
                )
              else
                TextButton(
                  onPressed: () async {
                    final ok = await widget.controller.resendOtp();
                    if (ok && mounted) _startCountdown();
                  },
                  child: Text(
                    'Resend code',
                    style: TextStyle(color: gold, fontWeight: FontWeight.w700),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
