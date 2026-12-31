import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/models/driver_models.dart';
import '../../core/state/app_controller.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/formatters.dart';

enum DriverHistoryArea {
  withdrawals,
  account,
  routes,
}

class DriverHistoryScreen extends StatefulWidget {
  const DriverHistoryScreen({
    super.key,
    required this.controller,
    required this.area,
  });

  final AppController controller;
  final DriverHistoryArea area;

  @override
  State<DriverHistoryScreen> createState() => _DriverHistoryScreenState();
}

class _DriverHistoryScreenState extends State<DriverHistoryScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  Timer? _debounce;

  DriverHistoryResponseModel? _data;
  bool _loading = true;
  String? _error;
  String _filterValue = 'ALL';
  String _search = '';
  int _page = 1;

  bool get _isAm => widget.controller.language == AppLanguage.am;

  String get _endpoint {
    switch (widget.area) {
      case DriverHistoryArea.withdrawals:
        return '/wallet/history';
      case DriverHistoryArea.account:
        return '/driver/history';
      case DriverHistoryArea.routes:
        return '/routes/history';
    }
  }

  String get _filterParam {
    switch (widget.area) {
      case DriverHistoryArea.withdrawals:
        return 'status';
      case DriverHistoryArea.account:
      case DriverHistoryArea.routes:
        return 'eventType';
    }
  }

  List<MapEntry<String, String>> get _filterOptions {
    switch (widget.area) {
      case DriverHistoryArea.withdrawals:
        return [
          MapEntry('ALL', _isAm ? 'ሁሉም' : 'All'),
          MapEntry('PENDING', _isAm ? 'በመጠባበቅ' : 'Pending'),
          MapEntry('PROCESSING', _isAm ? 'በሂደት' : 'Processing'),
          MapEntry('COMPLETED', _isAm ? 'ተጠናቋል' : 'Completed'),
          MapEntry('FAILED', _isAm ? 'ውድቅ' : 'Failed'),
        ];
      case DriverHistoryArea.account:
        return [
          MapEntry('ALL', _isAm ? 'ሁሉም' : 'All'),
          MapEntry('REGISTRATION', _isAm ? 'ምዝገባ' : 'Registration'),
          MapEntry('VERIFICATION', _isAm ? 'ማረጋገጫ' : 'Verification'),
          MapEntry('SUSPENSION', _isAm ? 'እገዳ' : 'Suspension'),
          MapEntry('PAYOUT', _isAm ? 'የክፍያ መለያ' : 'Payout'),
          MapEntry('PROFILE', _isAm ? 'መገለጫ' : 'Profile'),
        ];
      case DriverHistoryArea.routes:
        return [
          MapEntry('ALL', _isAm ? 'ሁሉም' : 'All'),
          MapEntry('FARE', _isAm ? 'ታሪፍ' : 'Fares'),
          MapEntry('CREATED', _isAm ? 'መፍጠር' : 'Created'),
          MapEntry('SWAPPED', _isAm ? 'አቅጣጫ' : 'Swapped'),
          MapEntry('ACTIVATED', _isAm ? 'ንቁ' : 'Activated'),
          MapEntry('DELETED', _isAm ? 'የተሰረዘ' : 'Deleted'),
        ];
    }
  }

  String get _title {
    switch (widget.area) {
      case DriverHistoryArea.withdrawals:
        return _isAm ? 'የወጪ ጥያቄዎች ታሪክ' : 'Withdrawal History';
      case DriverHistoryArea.account:
        return _isAm ? 'የመለያ እና የክፍያ ታሪክ' : 'Account & Verification History';
      case DriverHistoryArea.routes:
        return _isAm ? 'የመስመሮች እና የታሪፍ ታሪክ' : 'Routes & Fares History';
    }
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await widget.controller.fetchSelfHistory(
        basePath: _endpoint,
        filterParam: _filterParam,
        filterValue: _filterValue,
        search: _search,
        page: _page,
      );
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

  void _onSearchChanged(String val) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 250), () {
      if (!mounted) return;
      setState(() {
        _search = val.trim();
        _page = 1;
      });
      _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final muted = isDark ? AppColors.mutedDark : AppColors.mutedLight;

    return Scaffold(
      appBar: AppBar(
        title: Text(_title),
        actions: [
          IconButton(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Column(
              children: [
                TextField(
                  controller: _searchCtrl,
                  onChanged: _onSearchChanged,
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search, size: 20),
                    hintText: _isAm ? 'ታሪክ ፈልግ...' : 'Search history...',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 10),
                SizedBox(
                  height: 36,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _filterOptions.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (context, idx) {
                      final opt = _filterOptions[idx];
                      final selected = _filterValue == opt.key;
                      return ChoiceChip(
                        label: Text(opt.value),
                        selected: selected,
                        onSelected: (_) {
                          setState(() {
                            _filterValue = opt.key;
                            _page = 1;
                          });
                          _load();
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading && _data == null
                ? const Center(child: CircularProgressIndicator())
                : _error != null && _data == null
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.error_outline,
                                size: 40,
                                color: AppColors.red,
                              ),
                              const SizedBox(height: 8),
                              Text(_error!, textAlign: TextAlign.center),
                              const SizedBox(height: 12),
                              FilledButton(
                                onPressed: _load,
                                child: Text(_isAm ? 'እንደገና ሞክር' : 'Retry'),
                              ),
                            ],
                          ),
                        ),
                      )
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: ListView(
                          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                          children: [
                            if (_data != null && _data!.summaryRows.isNotEmpty)
                              _buildSummarySection(muted),
                            const SizedBox(height: 8),
                            if (_data == null || _data!.items.isEmpty)
                              Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 40),
                                child: Text(
                                  _isAm
                                      ? 'ምንም ታሪክ አልተመዘገበም።'
                                      : 'No history records found yet.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(color: muted),
                                ),
                              )
                            else
                              for (final item in _data!.items)
                                _HistoryTimelineCard(
                                  item: item,
                                  isAm: _isAm,
                                  muted: muted,
                                ),
                            if (_data != null && _data!.totalPages > 1)
                              Padding(
                                padding: const EdgeInsets.only(top: 12),
                                child: Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    OutlinedButton(
                                      onPressed: _page > 1
                                          ? () {
                                              setState(() => _page -= 1);
                                              _load();
                                            }
                                          : null,
                                      child: Text(_isAm ? 'ቀዳሚ' : 'Prev'),
                                    ),
                                    Text(
                                      '$_page / ${_data!.totalPages}',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    OutlinedButton(
                                      onPressed: _page < _data!.totalPages
                                          ? () {
                                              setState(() => _page += 1);
                                              _load();
                                            }
                                          : null,
                                      child: Text(_isAm ? 'ቀጣይ' : 'Next'),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),
          ),
        ],
      ),
    );
  }

  Widget _buildSummarySection(Color muted) {
    final rows = _data!.summaryRows;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          _isAm ? 'ማጠቃለያ' : 'Summary',
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: muted,
          ),
        ),
        const SizedBox(height: 6),
        for (final row in rows.take(5))
          Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: _buildSummaryTileContent(row, muted),
            ),
          ),
      ],
    );
  }

  Widget _buildSummaryTileContent(Map<String, dynamic> row, Color muted) {
    if (widget.area == DriverHistoryArea.withdrawals) {
      final status = row['status'] as String? ?? '';
      final amount = row['amount'] as String? ?? '';
      final masked = row['maskedPayoutAccount'] as String? ?? '—';
      final failureReason = row['failureReason'] as String?;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                amount,
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.yellow.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  status,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Payout: $masked',
            style: TextStyle(fontSize: 12, color: muted),
          ),
          if (failureReason != null && failureReason.isNotEmpty)
            Text(
              failureReason,
              style: const TextStyle(fontSize: 12, color: AppColors.red),
            ),
        ],
      );
    }

    if (widget.area == DriverHistoryArea.routes) {
      final from = row['fromName'] as String? ?? '';
      final to = row['toName'] as String? ?? '';
      final prevFare = row['previousFare'] as String? ?? 'Not recorded';
      final currFare = row['currentFare'] as String? ?? '';
      return Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '$from → $to',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  '${_isAm ? 'ቀዳሚ' : 'Prev'}: $prevFare',
                  style: TextStyle(fontSize: 12, color: muted),
                ),
              ],
            ),
          ),
          Text(
            currFare,
            style: const TextStyle(
              fontWeight: FontWeight.w700,
              color: AppColors.green,
            ),
          ),
        ],
      );
    }

    final verifiedStatus = row['verifiedStatus'] as String? ?? '';
    final payoutMasked = row['maskedPayoutAccount'] as String? ?? '—';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              '${row['carModel'] ?? ''} · ${row['plateNumber'] ?? ''}',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            Text(
              verifiedStatus,
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                color: AppColors.green,
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          '${_isAm ? 'የክፍያ መለያ' : 'Payout'}: $payoutMasked',
          style: TextStyle(fontSize: 12, color: muted),
        ),
      ],
    );
  }
}

class _HistoryTimelineCard extends StatelessWidget {
  const _HistoryTimelineCard({
    required this.item,
    required this.isAm,
    required this.muted,
  });

  final ReadableHistoryItemModel item;
  final bool isAm;
  final Color muted;

  @override
  Widget build(BuildContext context) {
    final summary = isAm ? item.summaryAm : item.summaryEn;
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              summary,
              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
            ),
            const SizedBox(height: 6),
            Text(
              formatAddisTimestamp(item.createdAt),
              style: TextStyle(fontSize: 11, color: muted),
            ),
            if (item.changes.isNotEmpty) ...[
              const Divider(height: 16),
              for (final diff in item.changes)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          isAm ? diff.labelAm : diff.labelEn,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: muted,
                          ),
                        ),
                      ),
                      Text(
                        '${diff.oldValue} → ${diff.newValue}',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
