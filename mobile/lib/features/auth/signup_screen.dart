import 'package:material_ui/material_ui.dart';

import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key, required this.controller});

  final AppController controller;

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _pinCtrl = TextEditingController();
  final _seatCountCtrl = TextEditingController();
  final _plateCtrl = TextEditingController();
  final _agentCtrl = TextEditingController();
  String? _carModel;
  bool _obscurePin = true;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _pinCtrl.dispose();
    _seatCountCtrl.dispose();
    _plateCtrl.dispose();
    _agentCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _nameCtrl.text.trim();
    final phone = normalizePhone(_phoneCtrl.text);
    final pin = _pinCtrl.text.trim();
    final seatCount = int.tryParse(_seatCountCtrl.text.trim());
    final plate = _plateCtrl.text.trim();

    if (name.length < 2) {
      widget.controller.showToast('Enter your full name.');
      return;
    }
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
    if (_carModel == null || _carModel!.isEmpty) {
      widget.controller.showToast('Select your car model.');
      return;
    }
    if (seatCount == null || seatCount < 1 || seatCount > 60) {
      widget.controller.showToast('Enter number of passenger seats (1–60).');
      return;
    }
    if (plate.length < 3) {
      widget.controller.showToast('Enter your plate number.');
      return;
    }

    await widget.controller.signup(
      fullName: name,
      phone: phone,
      pin: pin,
      carModel: _carModel!,
      seatCount: seatCount,
      plateNumber: plate,
      agentCode: _agentCtrl.text,
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final gold = isDark ? AppColors.goldDark : AppColors.goldLight;
    final t = widget.controller.tr;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            t('Create driver account'),
            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            'Sign up with your mobile number.',
            style: TextStyle(color: muted),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _nameCtrl,
            decoration: InputDecoration(hintText: t('Full Name')),
          ),
          const SizedBox(height: 12),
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
            decoration: InputDecoration(
              counterText: '',
              hintText: 'PIN (6 digits)',
              suffixIcon: IconButton(
                onPressed: () => setState(() => _obscurePin = !_obscurePin),
                icon: Icon(
                  _obscurePin ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(left: 4, top: 4, bottom: 12),
            child: Text(
              "You'll use this PIN to log in.",
              style: TextStyle(color: muted, fontSize: 12),
            ),
          ),
          DropdownButtonFormField<String>(
            initialValue: _carModel,
            hint: const Text('Select car model'),
            items: kCarModels
                .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                .toList(),
            onChanged: (v) {
              setState(() {
                _carModel = v;
                if (v != null) {
                  _seatCountCtrl.text = seatCountForCarModel(v).toString();
                }
              });
            },
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _seatCountCtrl,
            keyboardType: TextInputType.number,
            maxLength: 2,
            decoration: const InputDecoration(
              counterText: '',
              hintText: 'Number of Seats (e.g. 3, 4, 12, 20)',
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _plateCtrl,
            textCapitalization: TextCapitalization.characters,
            decoration: const InputDecoration(hintText: 'Plate Number'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _agentCtrl,
            decoration: const InputDecoration(hintText: 'Agent code (optional)'),
          ),
          Padding(
            padding: const EdgeInsets.only(left: 4, top: 4, bottom: 14),
            child: Text(
              'If an agent signed you up, enter their code.',
              style: TextStyle(color: muted, fontSize: 12),
            ),
          ),
          FilledButton(
            onPressed: widget.controller.isBusy ? null : _submit,
            child: widget.controller.isBusy
                ? const SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(strokeWidth: 2.5),
                  )
                : Text(t('Send verification code')),
          ),
          const SizedBox(height: 10),
          Text.rich(
            TextSpan(
              text: 'By creating an account you agree to the ',
              style: TextStyle(color: muted, fontSize: 12),
              children: [
                TextSpan(
                  text: 'Terms',
                  style: TextStyle(color: gold, fontWeight: FontWeight.w700),
                ),
                const TextSpan(text: ' and '),
                TextSpan(
                  text: 'Privacy Policy',
                  style: TextStyle(color: gold, fontWeight: FontWeight.w700),
                ),
              ],
            ),
            textAlign: TextAlign.center,
          ),
          TextButton(
            onPressed: () => widget.controller.goToAuthStep(AuthScreenStep.login),
            child: Text(
              'Already have an account? Login',
              style: TextStyle(color: gold, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}
