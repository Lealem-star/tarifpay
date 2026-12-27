import 'package:material_ui/material_ui.dart';

import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';

class DriverEntriesTab extends StatefulWidget {
  const DriverEntriesTab({super.key, required this.controller});

  final AppController controller;

  @override
  State<DriverEntriesTab> createState() => _DriverEntriesTabState();
}

class _DriverEntriesTabState extends State<DriverEntriesTab> {
  DriverEntriesResponse? _data;
  bool _loading = true;
  String? _error;
  int _lastObservedTab = -1;

  @override
  void initState() {
    super.initState();
    _lastObservedTab = widget.controller.tabIndex;
    widget.controller.addListener(_onControllerChanged);
    _load();
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onControllerChanged);
    super.dispose();
  }

  void _onControllerChanged() {
    final currentTab = widget.controller.tabIndex;
    if (currentTab == 2 && _lastObservedTab != 2 && !_loading) {
      _load();
    }
    _lastObservedTab = currentTab;
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await widget.controller.fetchDriverEntries();
      if (!mounted) return;
      setState(() {
        _data = res;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.controller.tr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    if (_loading && _data == null) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null && _data == null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, size: 42, color: AppColors.red),
              const SizedBox(height: 10),
              Text(
                'Could not load lottery entries',
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 6),
              Text(
                _error!,
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12, color: muted),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _load,
                icon: const Icon(Icons.refresh),
                label: Text(t('Refresh')),
              ),
            ],
          ),
        ),
      );
    }

    final data = _data!;
    final active = data.activeCampaign;
    final closed = data.closedCampaign;
    final featured = active ?? closed;
    final currentEntries = active != null
        ? data.entries.where((e) => e.campaignIdMatches(active.id, active.code)).toList()
        : data.entries;
    final pastEntries = active != null
        ? data.entries.where((e) => !e.campaignIdMatches(active.id, active.code)).toList()
        : const <DriverCampaignEntryModel>[];

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 4, 14, 20),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                t('My Entries'),
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
              TextButton.icon(
                onPressed: _loading ? null : _load,
                icon: const Icon(Icons.refresh, size: 18),
                label: Text(t('Refresh')),
              ),
            ],
          ),
          const SizedBox(height: 6),
          if (featured != null)
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: const Color(0xFF0B2239),
                borderRadius: BorderRadius.circular(22),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.yellow.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          active != null
                              ? 'ACTIVE CAMPAIGN'
                              : 'CAMPAIGN ${featured.status}',
                          style: const TextStyle(
                            color: AppColors.yellow,
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      Text(
                        featured.code,
                        style: const TextStyle(
                          color: Colors.white70,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    featured.name,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  if (featured.prizeName != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Driver Prize: ${featured.prizeName}',
                      style: const TextStyle(
                        color: AppColors.yellow,
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Total Valid Entries',
                                style: TextStyle(
                                  color: Colors.white70,
                                  fontSize: 11,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${data.totalValidEntries}',
                                style: const TextStyle(
                                  color: AppColors.yellow,
                                  fontSize: 24,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Closing Date',
                                style: TextStyle(
                                  color: Colors.white70,
                                  fontSize: 11,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                formatAddisTimestamp(featured.endDate),
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            )
          else
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  children: [
                    const Icon(Icons.confirmation_num_outlined, size: 36),
                    const SizedBox(height: 8),
                    const Text(
                      'No active lottery campaign right now',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Completed verified full-route trips during an active campaign generate driver lottery entries here.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12, color: muted),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Driver Eligibility Status',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  const SizedBox(height: 8),
                  _EligibilityRow(
                    label: 'Verified active driver',
                    ok: data.isVerified,
                  ),
                  _EligibilityRow(
                    label: 'Registered vehicle assigned',
                    ok: data.hasVehicle,
                  ),
                  _EligibilityRow(
                    label: 'Active route configured',
                    ok: data.hasActiveRoute,
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Your Driver Entries (${currentEntries.length})',
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          if (currentEntries.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 20),
              child: Text(
                'No driver entries issued yet. Complete a verified full-route trip with paid riders to earn an entry.',
                textAlign: TextAlign.center,
                style: TextStyle(color: muted, fontSize: 13),
              ),
            )
          else
            for (final entry in currentEntries)
              _DriverEntryCard(entry: entry, muted: muted),
          if (pastEntries.isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(
              'Historical Campaign Entries (${pastEntries.length})',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            for (final entry in pastEntries)
              _DriverEntryCard(entry: entry, muted: muted),
          ],
        ],
      ),
    );
  }
}

extension on DriverCampaignEntryModel {
  bool campaignIdMatches(String id, String code) => campaignCode == code;
}

class _EligibilityRow extends StatelessWidget {
  const _EligibilityRow({required this.label, required this.ok});

  final String label;
  final bool ok;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Icon(
            ok ? Icons.check_circle : Icons.cancel_outlined,
            size: 16,
            color: ok ? AppColors.green : AppColors.red,
          ),
          const SizedBox(width: 8),
          Text(label, style: const TextStyle(fontSize: 12)),
        ],
      ),
    );
  }
}

class _DriverEntryCard extends StatelessWidget {
  const _DriverEntryCard({required this.entry, required this.muted});

  final DriverCampaignEntryModel entry;
  final Color muted;

  @override
  Widget build(BuildContext context) {
    final isInvalid = entry.status == 'INVALIDATED';
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  entry.publicEntryNumber,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: isInvalid
                        ? AppColors.red.withValues(alpha: 0.12)
                        : AppColors.green.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    entry.status,
                    style: TextStyle(
                      color: isInvalid ? AppColors.red : AppColors.green,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            if (entry.routeReference != null)
              Text(
                'Route: ${entry.routeReference}',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
              ),
            if (entry.vehicleReference != null)
              Text(
                'Vehicle: ${entry.vehicleReference}',
                style: TextStyle(fontSize: 12, color: muted),
              ),
            Text(
              'Issued: ${formatAddisTimestamp(entry.issuedAt)}',
              style: TextStyle(fontSize: 11, color: muted),
            ),
            if (entry.invalidationReason != null) ...[
              const SizedBox(height: 6),
              Text(
                'Reason: ${entry.invalidationReason}',
                style: const TextStyle(
                  color: AppColors.red,
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
