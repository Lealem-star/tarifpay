import 'package:material_ui/material_ui.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/lekfel_widgets.dart';
import '../history/driver_history_screen.dart';

class RoutesTab extends StatefulWidget {
  const RoutesTab({super.key, required this.controller});

  final AppController controller;

  @override
  State<RoutesTab> createState() => _RoutesTabState();
}

class _RoutesTabState extends State<RoutesTab> {
  final _fromCtrl = TextEditingController();
  final _toCtrl = TextEditingController();
  final _fareCtrl = TextEditingController();
  final List<MidRouteStopModel> _draftStops = [];

  @override
  void dispose() {
    _fromCtrl.dispose();
    _toCtrl.dispose();
    _fareCtrl.dispose();
    super.dispose();
  }

  Future<void> _openAddStopDialog() async {
    if (_fromCtrl.text.trim().isEmpty) {
      widget.controller.showToast('Set the origin first.');
      return;
    }

    final nameCtrl = TextEditingController();
    final fareCtrl = TextEditingController();

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text('Mid-route stop'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              autofocus: true,
              decoration: const InputDecoration(hintText: 'Stop name'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: fareCtrl,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(
                hintText: 'Fare to this stop (Birr)',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(widget.controller.tr('Cancel')),
          ),
          FilledButton(
            onPressed: () {
              final name = nameCtrl.text.trim();
              final fare = double.tryParse(fareCtrl.text.trim());
              if (name.isEmpty || fare == null || fare <= 0) {
                widget.controller.showToast(
                  'Enter a stop name and a fare above 0.',
                );
                return;
              }
              setState(() {
                _draftStops.add(MidRouteStopModel(name: name, fare: fare));
              });
              Navigator.of(ctx).pop();
            },
            style: FilledButton.styleFrom(minimumSize: const Size(100, 44)),
            child: const Text('Add'),
          ),
        ],
      ),
    );
  }

  Future<void> _submitNewRoute() async {
    final from = _fromCtrl.text.trim();
    final to = _toCtrl.text.trim();
    final fare = double.tryParse(_fareCtrl.text.trim());

    if (from.isEmpty) {
      widget.controller.showToast('Enter a starting point.');
      return;
    }
    if (to.isEmpty) {
      widget.controller.showToast('Enter a destination point.');
      return;
    }
    if (fare == null || fare <= 0) {
      widget.controller.showToast('Enter total fares.');
      return;
    }

    final ok = await widget.controller.addRoute(
      fromName: from,
      toName: to,
      fare: fare,
      stops: List.of(_draftStops),
    );
    if (ok) {
      setState(() {
        _fromCtrl.clear();
        _toCtrl.clear();
        _fareCtrl.clear();
        _draftStops.clear();
      });
    }
  }

  Future<void> _openEditRouteDialog(RouteModel route) async {
    final fromCtrl = TextEditingController(text: route.fromName);
    final toCtrl = TextEditingController(text: route.toName);
    final fareCtrl = TextEditingController(text: formatEtb(route.fare));
    final t = widget.controller.tr;

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Text('${t('Edit')} route'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: fromCtrl,
              decoration: const InputDecoration(hintText: 'From'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: toCtrl,
              decoration: const InputDecoration(hintText: 'To'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: fareCtrl,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(suffixText: t('Birr')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(t('Cancel')),
          ),
          FilledButton(
            onPressed: () async {
              final from = fromCtrl.text.trim();
              final to = toCtrl.text.trim();
              final fare = double.tryParse(fareCtrl.text.trim());
              if (from.isEmpty || to.isEmpty || fare == null || fare <= 0) {
                widget.controller.showToast(
                  'Fill in both places and a fare above 0.',
                );
                return;
              }
              final ok = await widget.controller.editRoute(
                routeId: route.id,
                fromName: from,
                toName: to,
                fare: fare,
              );
              if (ok && ctx.mounted) Navigator.of(ctx).pop();
            },
            style: FilledButton.styleFrom(minimumSize: const Size(100, 44)),
            child: Text(t('Save')),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmDeleteRoute(RouteModel route) async {
    if (widget.controller.routes.length < 2) {
      widget.controller.showToast('Keep at least one route.');
      return;
    }

    final ok = await showLekfelConfirmDialog(
      context: context,
      icon: Icons.delete_outline,
      title: 'Delete route',
      message: 'This route will be removed.',
      cancelLabel: widget.controller.tr('Cancel'),
      confirmLabel: widget.controller.tr('Delete'),
      destructive: true,
    );
    if (ok) {
      await widget.controller.deleteRoute(route.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final t = c.tr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;
    final activeId = c.activeRoute?.id;

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 18),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Icon(Icons.alt_route, color: AppColors.yellow),
                    const SizedBox(width: 8),
                    Text(
                      t('Add New Route'),
                      style: const TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                const Text('Starting Path', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                TextField(
                  controller: _fromCtrl,
                  decoration: const InputDecoration(hintText: 'Enter starting point'),
                ),
                const SizedBox(height: 10),
                const Text('Finishing Path', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                TextField(
                  controller: _toCtrl,
                  decoration: const InputDecoration(hintText: 'Enter destination point'),
                ),
                const SizedBox(height: 10),
                const Text('Fares (Birr)', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                TextField(
                  controller: _fareCtrl,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(hintText: 'Enter total fares'),
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: c.isBusy ? null : _submitNewRoute,
                  icon: const Icon(Icons.add),
                  label: Text(t('Add New Route')),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: isDark ? AppColors.bgDark : AppColors.bgLight,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: isDark ? AppColors.lineDark : AppColors.lineLight,
                    ),
                  ),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Mid-Route Stops',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          FilledButton.icon(
                            onPressed: _openAddStopDialog,
                            style: FilledButton.styleFrom(
                              minimumSize: const Size(86, 38),
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                            ),
                            icon: const Icon(Icons.add, size: 16),
                            label: const Text('Add', style: TextStyle(fontSize: 13)),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (_draftStops.isEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          child: Text(
                            'No sub-routes added yet.',
                            style: TextStyle(color: muted),
                          ),
                        )
                      else
                        for (var i = 0; i < _draftStops.length; i++)
                          Container(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            decoration: BoxDecoration(
                              border: Border(
                                bottom: BorderSide(
                                  color: isDark
                                      ? AppColors.lineDark
                                      : AppColors.lineLight,
                                ),
                              ),
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(_draftStops[i].name),
                                Row(
                                  children: [
                                    Text(
                                      '${formatEtb(_draftStops[i].fare)} Birr',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    IconButton(
                                      onPressed: () => setState(
                                        () => _draftStops.removeAt(i),
                                      ),
                                      visualDensity: VisualDensity.compact,
                                      icon: const Icon(
                                        Icons.close,
                                        size: 16,
                                        color: AppColors.red,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              t('Your Routes'),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            TextButton.icon(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => DriverHistoryScreen(
                      controller: c,
                      area: DriverHistoryArea.routes,
                    ),
                  ),
                );
              },
              icon: const Icon(Icons.history, size: 18),
              label: Text(
                c.language == AppLanguage.am ? 'የታሪፍ ታሪክ' : 'Routes History',
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        for (final r in c.routes)
          Card(
            margin: const EdgeInsets.only(bottom: 10),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(18),
              side: BorderSide(
                color: r.id == activeId
                    ? AppColors.yellow
                    : (isDark ? AppColors.lineDark : AppColors.lineLight),
                width: r.id == activeId ? 1.5 : 1,
              ),
            ),
            child: InkWell(
              onTap: () => c.activateRoute(r.id),
              borderRadius: BorderRadius.circular(18),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${r.fromName} → ${r.toName}',
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text.rich(
                            TextSpan(
                              text: 'Main fares: ${formatEtb(r.fare)} Birr',
                              style: TextStyle(color: muted),
                              children: [
                                if (r.stops.isNotEmpty)
                                  TextSpan(text: ' · ${r.stops.length} stops'),
                                if (r.id == activeId)
                                  const TextSpan(
                                    text: ' · In use',
                                    style: TextStyle(
                                      color: AppColors.green,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Column(
                      children: [
                        OutlinedButton.icon(
                          onPressed: () => _openEditRouteDialog(r),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(92, 36),
                            backgroundColor: isDark
                                ? AppColors.yellowSoftDark
                                : AppColors.yellowSoftLight,
                            foregroundColor: isDark
                                ? AppColors.warningDark
                                : AppColors.warningLight,
                            side: const BorderSide(color: Color(0xFFF3D77A)),
                          ),
                          icon: const Icon(Icons.edit, size: 15),
                          label: Text(t('Edit'), style: const TextStyle(fontSize: 13)),
                        ),
                        const SizedBox(height: 6),
                        OutlinedButton.icon(
                          onPressed: () => _confirmDeleteRoute(r),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(92, 36),
                            backgroundColor: isDark
                                ? AppColors.redSoftDark
                                : AppColors.redSoftLight,
                            foregroundColor: AppColors.red,
                            side: const BorderSide(color: Color(0xFFF4B4AE)),
                          ),
                          icon: const Icon(Icons.delete_outline, size: 15),
                          label: Text(t('Delete'), style: const TextStyle(fontSize: 13)),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}
