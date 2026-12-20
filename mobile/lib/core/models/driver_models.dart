class DriverModel {
  const DriverModel({
    required this.id,
    required this.driverCode,
    required this.fullName,
    required this.phone,
    required this.carModel,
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
  });

  final String id;
  final String driverCode;
  final String fullName;
  final String phone;
  final String carModel;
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

  factory DriverModel.fromJson(Map<String, dynamic> json) {
    return DriverModel(
      id: json['id'] as String,
      driverCode: json['driverCode'] as String,
      fullName: json['fullName'] as String,
      phone: json['phone'] as String,
      carModel: json['carModel'] as String,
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
