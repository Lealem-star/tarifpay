class DriverModel {
  const DriverModel({
    required this.id,
    required this.driverCode,
    required this.fullName,
    required this.phone,
    required this.carModel,
    required this.seatCount,
    required this.plateNumber,
    this.agentCode,
    required this.isVerified,
    required this.paymentMode,
    required this.offlinePayments,
    required this.voiceEnabled,
    required this.vibrationEnabled,
    required this.nextStopEnabled,
    required this.theme,
    required this.language,
    required this.balance,
    required this.totalIncome,
    required this.totalPassengers,
    required this.totalTrips,
    this.activeRouteId,
    this.payoutAccountType,
    this.payoutAccountNumber,
    this.payoutAccountName,
  });

  final String id;
  final String driverCode;
  final String fullName;
  final String phone;
  final String carModel;
  final int seatCount;
  final String plateNumber;
  final String? agentCode;
  final bool isVerified;
  final String paymentMode; // BASIC | ADVANCED
  final bool offlinePayments;
  final bool voiceEnabled;
  final bool vibrationEnabled;
  final bool nextStopEnabled;
  final String theme; // SYSTEM | LIGHT | DARK
  final String language; // EN | AM
  final double balance;
  final double totalIncome;
  final int totalPassengers;
  final int totalTrips;
  final String? activeRouteId;
  final String? payoutAccountType;
  final String? payoutAccountNumber;
  final String? payoutAccountName;

  factory DriverModel.fromJson(Map<String, dynamic> json) {
    return DriverModel(
      id: json['id'] as String,
      driverCode: json['driverCode'] as String,
      fullName: json['fullName'] as String,
      phone: json['phone'] as String,
      carModel: json['carModel'] as String,
      seatCount: (json['seatCount'] as num?)?.toInt() ?? 4,
      plateNumber: json['plateNumber'] as String,
      agentCode: json['agentCode'] as String?,
      isVerified: json['isVerified'] as bool? ?? false,
      paymentMode: json['paymentMode'] as String? ?? 'ADVANCED',
      offlinePayments: json['offlinePayments'] as bool? ?? true,
      voiceEnabled: json['voiceEnabled'] as bool? ?? true,
      vibrationEnabled: json['vibrationEnabled'] as bool? ?? true,
      nextStopEnabled: json['nextStopEnabled'] as bool? ?? true,
      theme: json['theme'] as String? ?? 'SYSTEM',
      language: json['language'] as String? ?? 'EN',
      balance: (json['balance'] as num?)?.toDouble() ?? 0,
      totalIncome: (json['totalIncome'] as num?)?.toDouble() ?? 0,
      totalPassengers: (json['totalPassengers'] as num?)?.toInt() ?? 0,
      totalTrips: (json['totalTrips'] as num?)?.toInt() ?? 0,
      activeRouteId: json['activeRouteId'] as String?,
      payoutAccountType: json['payoutAccountType'] as String?,
      payoutAccountNumber: json['payoutAccountNumber'] as String?,
      payoutAccountName: json['payoutAccountName'] as String?,
    );
  }
}

class MidRouteStopModel {
  const MidRouteStopModel({
    this.id,
    required this.name,
    required this.fare,
    this.sortOrder = 0,
  });

  final String? id;
  final String name;
  final double fare;
  final int sortOrder;

  factory MidRouteStopModel.fromJson(Map<String, dynamic> json) {
    return MidRouteStopModel(
      id: json['id'] as String?,
      name: json['name'] as String,
      fare: (json['fare'] as num).toDouble(),
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
        'name': name,
        'fare': fare,
      };
}

class RouteModel {
  const RouteModel({
    required this.id,
    required this.fromName,
    required this.toName,
    required this.fare,
    required this.stops,
  });

  final String id;
  final String fromName;
  final String toName;
  final double fare;
  final List<MidRouteStopModel> stops;

  factory RouteModel.fromJson(Map<String, dynamic> json) {
    final rawStops = json['stops'] as List<dynamic>? ?? const [];
    return RouteModel(
      id: json['id'] as String,
      fromName: json['fromName'] as String,
      toName: json['toName'] as String,
      fare: (json['fare'] as num).toDouble(),
      stops: rawStops
          .map((e) => MidRouteStopModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class TripModel {
  const TripModel({
    required this.id,
    this.routeId,
    required this.status,
    required this.seatCount,
    required this.seats,
    required this.totalPaid,
    required this.ridersCount,
    this.lastNextStopSeat,
    this.lastNextStopAt,
  });

  final String id;
  final String? routeId;
  final String status;
  final int seatCount;
  final List<bool> seats;
  final double totalPaid;
  final int ridersCount;
  final int? lastNextStopSeat;
  final DateTime? lastNextStopAt;

  factory TripModel.fromJson(Map<String, dynamic> json) {
    final rawSeats = json['seats'] as List<dynamic>? ?? const [];
    final rawStopAt = json['lastNextStopAt'] as String?;
    return TripModel(
      id: json['id'] as String,
      routeId: json['routeId'] as String?,
      status: json['status'] as String,
      seatCount: (json['seatCount'] as num?)?.toInt() ?? 5,
      seats: rawSeats.map((e) => e == true).toList(),
      totalPaid: (json['totalPaid'] as num?)?.toDouble() ?? 0,
      ridersCount: (json['ridersCount'] as num?)?.toInt() ?? 0,
      lastNextStopSeat: (json['lastNextStopSeat'] as num?)?.toInt(),
      lastNextStopAt: rawStopAt != null ? DateTime.tryParse(rawStopAt) : null,
    );
  }
}

class TransactionModel {
  const TransactionModel({
    required this.id,
    required this.type,
    required this.status,
    required this.amount,
    this.seatNumber,
    required this.createdAt,
  });

  final String id;
  final String type; // FARE | WITHDRAWAL
  final String status;
  final double amount;
  final int? seatNumber;
  final DateTime createdAt;

  bool get isWithdrawal => type == 'WITHDRAWAL';

  factory TransactionModel.fromJson(Map<String, dynamic> json) {
    return TransactionModel(
      id: json['id'] as String,
      type: json['type'] as String,
      status: json['status'] as String,
      amount: (json['amount'] as num).toDouble(),
      seatNumber: (json['seatNumber'] as num?)?.toInt(),
      createdAt: DateTime.parse(json['createdAt'] as String),
    );
  }
}

class LeaderboardEntry {
  const LeaderboardEntry({
    required this.initials,
    required this.driverCode,
    required this.deposits,
    required this.score,
  });

  final String initials;
  final String driverCode;
  final int deposits;
  final int score;

  factory LeaderboardEntry.fromJson(Map<String, dynamic> json) {
    return LeaderboardEntry(
      initials: json['initials'] as String,
      driverCode: json['driverCode'] as String,
      deposits: (json['deposits'] as num?)?.toInt() ?? 0,
      score: (json['score'] as num?)?.toInt() ?? 0,
    );
  }
}

class PerformanceModel {
  const PerformanceModel({
    required this.period,
    required this.date,
    required this.deposits,
    required this.target,
    required this.leaderboard,
  });

  final String period; // day | week
  final String date;
  final int deposits;
  final int target;
  final List<LeaderboardEntry> leaderboard;

  factory PerformanceModel.fromJson(Map<String, dynamic> json) {
    final rawList = json['leaderboard'] as List<dynamic>? ?? const [];
    return PerformanceModel(
      period: json['period'] as String,
      date: json['date'] as String,
      deposits: (json['deposits'] as num).toInt(),
      target: (json['target'] as num).toInt(),
      leaderboard: rawList
          .map((e) => LeaderboardEntry.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class DriverCampaignSummary {
  const DriverCampaignSummary({
    required this.id,
    required this.name,
    required this.code,
    this.description,
    required this.status,
    required this.startDate,
    required this.endDate,
    required this.durationDays,
    this.prizeName,
    this.prizeDescription,
  });

  final String id;
  final String name;
  final String code;
  final String? description;
  final String status;
  final DateTime startDate;
  final DateTime endDate;
  final int durationDays;
  final String? prizeName;
  final String? prizeDescription;

  factory DriverCampaignSummary.fromJson(Map<String, dynamic> json) {
    final prize = json['prize'] as Map<String, dynamic>?;
    return DriverCampaignSummary(
      id: json['id'] as String,
      name: json['name'] as String,
      code: json['code'] as String,
      description: json['description'] as String?,
      status: json['status'] as String,
      startDate: DateTime.parse(json['startDate'] as String),
      endDate: DateTime.parse(json['endDate'] as String),
      durationDays: (json['durationDays'] as num?)?.toInt() ?? 0,
      prizeName: prize?['prizeName'] as String?,
      prizeDescription: prize?['prizeDescription'] as String?,
    );
  }
}

class DriverCampaignEntryModel {
  const DriverCampaignEntryModel({
    required this.publicEntryNumber,
    required this.status,
    this.tripReference,
    this.routeReference,
    this.vehicleReference,
    required this.issuedAt,
    this.invalidationReason,
    required this.campaignName,
    required this.campaignCode,
    required this.campaignStatus,
  });

  final String publicEntryNumber;
  final String status;
  final String? tripReference;
  final String? routeReference;
  final String? vehicleReference;
  final DateTime issuedAt;
  final String? invalidationReason;
  final String campaignName;
  final String campaignCode;
  final String campaignStatus;

  factory DriverCampaignEntryModel.fromJson(Map<String, dynamic> json) {
    final campaign = json['campaign'] as Map<String, dynamic>? ?? const {};
    return DriverCampaignEntryModel(
      publicEntryNumber: json['publicEntryNumber'] as String,
      status: json['status'] as String,
      tripReference: json['tripReference'] as String?,
      routeReference: json['routeReference'] as String?,
      vehicleReference: json['vehicleReference'] as String?,
      issuedAt: DateTime.parse(json['issuedAt'] as String),
      invalidationReason: json['invalidationReason'] as String?,
      campaignName: campaign['name'] as String? ?? '',
      campaignCode: campaign['code'] as String? ?? '',
      campaignStatus: campaign['status'] as String? ?? '',
    );
  }
}

class DriverEntriesResponse {
  const DriverEntriesResponse({
    this.activeCampaign,
    this.closedCampaign,
    required this.isVerified,
    required this.hasVehicle,
    required this.hasActiveRoute,
    required this.totalValidEntries,
    required this.entries,
  });

  final DriverCampaignSummary? activeCampaign;
  final DriverCampaignSummary? closedCampaign;
  final bool isVerified;
  final bool hasVehicle;
  final bool hasActiveRoute;
  final int totalValidEntries;
  final List<DriverCampaignEntryModel> entries;

  factory DriverEntriesResponse.fromJson(Map<String, dynamic> json) {
    final activeRaw = json['activeCampaign'] as Map<String, dynamic>?;
    final closedRaw = json['closedCampaign'] as Map<String, dynamic>?;
    final elig = json['driverEligibility'] as Map<String, dynamic>? ?? const {};
    final rawEntries = json['entries'] as List<dynamic>? ?? const [];

    return DriverEntriesResponse(
      activeCampaign: activeRaw != null
          ? DriverCampaignSummary.fromJson(activeRaw)
          : null,
      closedCampaign: closedRaw != null
          ? DriverCampaignSummary.fromJson(closedRaw)
          : null,
      isVerified: elig['isVerified'] as bool? ?? false,
      hasVehicle: elig['hasVehicle'] as bool? ?? false,
      hasActiveRoute: elig['hasActiveRoute'] as bool? ?? false,
      totalValidEntries: (json['totalValidEntries'] as num?)?.toInt() ?? 0,
      entries: rawEntries
          .map(
            (e) => DriverCampaignEntryModel.fromJson(e as Map<String, dynamic>),
          )
          .toList(),
    );
  }
}


class HistoryChangeDiffModel {
  const HistoryChangeDiffModel({
    required this.field,
    required this.labelEn,
    required this.labelAm,
    required this.oldValue,
    required this.newValue,
  });

  final String field;
  final String labelEn;
  final String labelAm;
  final String oldValue;
  final String newValue;

  factory HistoryChangeDiffModel.fromJson(Map<String, dynamic> json) {
    return HistoryChangeDiffModel(
      field: json['field'] as String? ?? '',
      labelEn: json['labelEn'] as String? ?? '',
      labelAm: json['labelAm'] as String? ?? '',
      oldValue: json['oldValue'] as String? ?? 'Not recorded',
      newValue: json['newValue'] as String? ?? 'Not recorded',
    );
  }
}

class ReadableHistoryItemModel {
  const ReadableHistoryItemModel({
    required this.id,
    required this.action,
    required this.actorName,
    required this.targetName,
    required this.summaryEn,
    required this.summaryAm,
    required this.changes,
    required this.createdAt,
  });

  final String id;
  final String action;
  final String actorName;
  final String targetName;
  final String summaryEn;
  final String summaryAm;
  final List<HistoryChangeDiffModel> changes;
  final DateTime createdAt;

  factory ReadableHistoryItemModel.fromJson(Map<String, dynamic> json) {
    final rawChanges = json['changes'] as List<dynamic>? ?? const [];
    return ReadableHistoryItemModel(
      id: json['id'] as String? ?? '',
      action: json['action'] as String? ?? '',
      actorName: json['actorName'] as String? ?? '',
      targetName: json['targetName'] as String? ?? '',
      summaryEn: json['summaryEn'] as String? ?? '',
      summaryAm: json['summaryAm'] as String? ?? '',
      changes: rawChanges
          .map((c) => HistoryChangeDiffModel.fromJson(c as Map<String, dynamic>))
          .toList(),
      createdAt: DateTime.parse(json['createdAt'] as String),
    );
  }
}

class DriverHistoryResponseModel {
  const DriverHistoryResponseModel({
    required this.items,
    required this.total,
    required this.page,
    required this.totalPages,
    this.summaryRows = const [],
  });

  final List<ReadableHistoryItemModel> items;
  final int total;
  final int page;
  final int totalPages;
  final List<Map<String, dynamic>> summaryRows;

  factory DriverHistoryResponseModel.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'] as List<dynamic>? ?? const [];
    final summaryList =
        (json['withdrawals'] ?? json['routes'] ?? json['lifecycle'])
                as List<dynamic>? ??
            const [];
    return DriverHistoryResponseModel(
      items: rawItems
          .map((x) => ReadableHistoryItemModel.fromJson(x as Map<String, dynamic>))
          .toList(),
      total: (json['total'] as num?)?.toInt() ?? 0,
      page: (json['page'] as num?)?.toInt() ?? 1,
      totalPages: (json['totalPages'] as num?)?.toInt() ?? 1,
      summaryRows: summaryList.cast<Map<String, dynamic>>(),
    );
  }
}
