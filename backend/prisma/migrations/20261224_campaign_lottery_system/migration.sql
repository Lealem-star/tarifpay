-- CreateTable
CREATE TABLE `Driver` (
    `id` VARCHAR(191) NOT NULL,
    `driverCode` VARCHAR(12) NOT NULL,
    `fullName` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(15) NOT NULL,
    `pinHash` VARCHAR(255) NOT NULL,
    `carModel` VARCHAR(64) NOT NULL,
    `plateNumber` VARCHAR(32) NOT NULL,
    `agentCode` VARCHAR(32) NULL,
    `isVerified` BOOLEAN NOT NULL DEFAULT false,
    `paymentMode` ENUM('BASIC', 'ADVANCED') NOT NULL DEFAULT 'ADVANCED',
    `offlinePayments` BOOLEAN NOT NULL DEFAULT true,
    `voiceEnabled` BOOLEAN NOT NULL DEFAULT true,
    `vibrationEnabled` BOOLEAN NOT NULL DEFAULT true,
    `nextStopEnabled` BOOLEAN NOT NULL DEFAULT true,
    `theme` ENUM('SYSTEM', 'LIGHT', 'DARK') NOT NULL DEFAULT 'SYSTEM',
    `language` ENUM('EN', 'AM') NOT NULL DEFAULT 'EN',
    `balance` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `totalIncome` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `totalPassengers` INTEGER NOT NULL DEFAULT 0,
    `totalTrips` INTEGER NOT NULL DEFAULT 0,
    `activeRouteId` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Driver_driverCode_key`(`driverCode`),
    UNIQUE INDEX `Driver_phone_key`(`phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Passenger` (
    `id` VARCHAR(191) NOT NULL,
    `telebirrOpenId` VARCHAR(128) NOT NULL,
    `fullName` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(20) NULL,
    `coinsBalance` INTEGER NOT NULL DEFAULT 0,
    `lifetimeCoins` INTEGER NOT NULL DEFAULT 0,
    `totalTrips` INTEGER NOT NULL DEFAULT 0,
    `totalSpent` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Passenger_telebirrOpenId_key`(`telebirrOpenId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OtpVerification` (
    `id` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(15) NOT NULL,
    `codeHash` VARCHAR(255) NOT NULL,
    `purpose` ENUM('SIGNUP', 'PIN_RESET') NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OtpVerification_phone_purpose_idx`(`phone`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Route` (
    `id` VARCHAR(191) NOT NULL,
    `driverId` VARCHAR(191) NOT NULL,
    `fromName` VARCHAR(120) NOT NULL,
    `toName` VARCHAR(120) NOT NULL,
    `fare` DECIMAL(10, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Route_driverId_idx`(`driverId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MidRouteStop` (
    `id` VARCHAR(191) NOT NULL,
    `routeId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `fare` DECIMAL(10, 2) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `MidRouteStop_routeId_idx`(`routeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Trip` (
    `id` VARCHAR(191) NOT NULL,
    `driverId` VARCHAR(191) NOT NULL,
    `routeId` VARCHAR(191) NULL,
    `status` ENUM('ACTIVE', 'FINISHED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `seatCount` INTEGER NOT NULL DEFAULT 5,
    `seatsJson` VARCHAR(128) NOT NULL DEFAULT '[false,false,false,false,false]',
    `totalPaid` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `ridersCount` INTEGER NOT NULL DEFAULT 0,
    `lastNextStopSeat` INTEGER NULL,
    `lastNextStopAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,

    INDEX `Trip_driverId_status_idx`(`driverId`, `status`),
    INDEX `Trip_routeId_idx`(`routeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaymentOrder` (
    `id` VARCHAR(191) NOT NULL,
    `merchOrderId` VARCHAR(64) NOT NULL,
    `prepayId` VARCHAR(128) NULL,
    `driverId` VARCHAR(191) NOT NULL,
    `tripId` VARCHAR(191) NOT NULL,
    `passengerId` VARCHAR(191) NULL,
    `seatNumber` INTEGER NULL,
    `stopId` VARCHAR(64) NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `refundedAmount` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `refundedSeatsJson` VARCHAR(128) NULL,
    `status` ENUM('PENDING', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `telebirrTransId` VARCHAR(128) NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PaymentOrder_merchOrderId_key`(`merchOrderId`),
    INDEX `PaymentOrder_driverId_idx`(`driverId`),
    INDEX `PaymentOrder_tripId_idx`(`tripId`),
    INDEX `PaymentOrder_passengerId_idx`(`passengerId`),
    INDEX `PaymentOrder_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Transaction` (
    `id` VARCHAR(191) NOT NULL,
    `driverId` VARCHAR(191) NOT NULL,
    `tripId` VARCHAR(191) NULL,
    `passengerId` VARCHAR(191) NULL,
    `type` ENUM('FARE', 'WITHDRAWAL') NOT NULL,
    `status` ENUM('PENDING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'COMPLETED',
    `amount` DECIMAL(12, 2) NOT NULL,
    `seatNumber` INTEGER NULL,
    `coinsEarned` INTEGER NOT NULL DEFAULT 0,
    `reference` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Transaction_driverId_createdAt_idx`(`driverId`, `createdAt`),
    INDEX `Transaction_tripId_idx`(`tripId`),
    INDEX `Transaction_passengerId_idx`(`passengerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `actorType` VARCHAR(24) NOT NULL,
    `actorId` VARCHAR(128) NULL,
    `action` VARCHAR(64) NOT NULL,
    `status` VARCHAR(16) NOT NULL,
    `ip` VARCHAR(64) NULL,
    `userAgent` VARCHAR(255) NULL,
    `details` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_actorType_createdAt_idx`(`actorType`, `createdAt`),
    INDEX `AuditLog_action_createdAt_idx`(`action`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Campaign` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `code` VARCHAR(24) NOT NULL,
    `description` TEXT NULL,
    `startDate` DATETIME(3) NOT NULL,
    `endDate` DATETIME(3) NOT NULL,
    `status` ENUM('DRAFT', 'PENDING_APPROVAL', 'SCHEDULED', 'ACTIVE', 'CLOSED', 'DRAW_COMPLETED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `termsAndConditions` TEXT NULL,
    `passengerEntryLimit` INTEGER NULL,
    `driverEntryLimit` INTEGER NULL,
    `passengerSeq` INTEGER NOT NULL DEFAULT 0,
    `driverSeq` INTEGER NOT NULL DEFAULT 0,
    `createdBy` VARCHAR(120) NOT NULL,
    `approvedBy` VARCHAR(120) NULL,
    `approvedAt` DATETIME(3) NULL,
    `approvalReference` VARCHAR(120) NULL,
    `approvingAuthority` VARCHAR(160) NULL,
    `approvalNotes` TEXT NULL,
    `legalAuthorizationConfirmed` BOOLEAN NOT NULL DEFAULT false,
    `closedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Campaign_code_key`(`code`),
    INDEX `Campaign_status_startDate_endDate_idx`(`status`, `startDate`, `endDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignPrize` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `participantType` ENUM('PASSENGER', 'DRIVER') NOT NULL,
    `prizeName` VARCHAR(160) NOT NULL,
    `prizeDescription` TEXT NULL,
    `prizeDetails` TEXT NULL,
    `prizeStatus` ENUM('CONFIGURED', 'ALLOCATED', 'AWARDED', 'FORFEITED') NOT NULL DEFAULT 'CONFIGURED',
    `awardInfo` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CampaignPrize_campaignId_participantType_key`(`campaignId`, `participantType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignEligibilityRule` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `participantType` ENUM('PASSENGER', 'DRIVER') NOT NULL,
    `requireVerifiedDriver` BOOLEAN NOT NULL DEFAULT true,
    `requireRegisteredVehicle` BOOLEAN NOT NULL DEFAULT true,
    `requireAssignedRoute` BOOLEAN NOT NULL DEFAULT true,
    `requireDistinctRouteEndpoints` BOOLEAN NOT NULL DEFAULT true,
    `minTripDurationSeconds` INTEGER NOT NULL DEFAULT 60,
    `minTripRiders` INTEGER NOT NULL DEFAULT 1,
    `minTripTotalPaid` DECIMAL(10, 2) NOT NULL DEFAULT 0.01,
    `requireLocationCheckpoint` BOOLEAN NOT NULL DEFAULT false,
    `minAgeNote` VARCHAR(255) NULL,
    `maxEntriesPerParticipant` INTEGER NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CampaignEligibilityRule_campaignId_participantType_key`(`campaignId`, `participantType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignEntry` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `publicEntryNumber` VARCHAR(48) NOT NULL,
    `sequenceNumber` INTEGER NOT NULL,
    `participantType` ENUM('PASSENGER', 'DRIVER') NOT NULL,
    `passengerId` VARCHAR(191) NULL,
    `driverId` VARCHAR(191) NULL,
    `paymentOrderId` VARCHAR(191) NULL,
    `tripId` VARCHAR(191) NULL,
    `paymentReference` VARCHAR(80) NULL,
    `tripReference` VARCHAR(80) NULL,
    `routeReference` VARCHAR(200) NULL,
    `vehicleReference` VARCHAR(120) NULL,
    `seatNumber` INTEGER NULL,
    `seatSequence` INTEGER NULL,
    `seatsInPurchase` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('PENDING', 'VALID', 'INVALIDATED', 'SELECTED', 'WINNER_CONFIRMED', 'NOT_SELECTED') NOT NULL DEFAULT 'VALID',
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `invalidationReason` VARCHAR(300) NULL,
    `invalidatedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CampaignEntry_campaignId_participantType_status_idx`(`campaignId`, `participantType`, `status`),
    INDEX `CampaignEntry_passengerId_campaignId_idx`(`passengerId`, `campaignId`),
    INDEX `CampaignEntry_driverId_campaignId_idx`(`driverId`, `campaignId`),
    INDEX `CampaignEntry_paymentOrderId_idx`(`paymentOrderId`),
    INDEX `CampaignEntry_tripId_idx`(`tripId`),
    UNIQUE INDEX `CampaignEntry_campaignId_publicEntryNumber_key`(`campaignId`, `publicEntryNumber`),
    UNIQUE INDEX `CampaignEntry_campaignId_participantType_sequenceNumber_key`(`campaignId`, `participantType`, `sequenceNumber`),
    UNIQUE INDEX `CampaignEntry_campaignId_paymentOrderId_seatSequence_key`(`campaignId`, `paymentOrderId`, `seatSequence`),
    UNIQUE INDEX `CampaignEntry_campaignId_tripId_key`(`campaignId`, `tripId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignEntryEvent` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `entryId` VARCHAR(191) NOT NULL,
    `eventType` VARCHAR(48) NOT NULL,
    `previousStatus` ENUM('PENDING', 'VALID', 'INVALIDATED', 'SELECTED', 'WINNER_CONFIRMED', 'NOT_SELECTED') NULL,
    `newStatus` ENUM('PENDING', 'VALID', 'INVALIDATED', 'SELECTED', 'WINNER_CONFIRMED', 'NOT_SELECTED') NOT NULL,
    `reason` VARCHAR(300) NULL,
    `actorType` VARCHAR(24) NOT NULL,
    `actorId` VARCHAR(128) NULL,
    `metadataJson` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CampaignEntryEvent_entryId_createdAt_idx`(`entryId`, `createdAt`),
    INDEX `CampaignEntryEvent_campaignId_eventType_createdAt_idx`(`campaignId`, `eventType`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignDraw` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `participantType` ENUM('PASSENGER', 'DRIVER') NOT NULL,
    `drawStatus` ENUM('FROZEN', 'COMPLETED', 'SUPERSEDED') NOT NULL DEFAULT 'FROZEN',
    `eligibleEntryCount` INTEGER NOT NULL,
    `frozenListHash` VARCHAR(64) NOT NULL,
    `frozenPoolJson` LONGTEXT NOT NULL,
    `reserveCount` INTEGER NOT NULL DEFAULT 2,
    `drawMethod` VARCHAR(80) NOT NULL,
    `drawVersion` VARCHAR(32) NOT NULL,
    `frozenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `drawnAt` DATETIME(3) NULL,
    `operatorEmail` VARCHAR(120) NOT NULL,
    `evidenceReference` VARCHAR(160) NULL,
    `repeatReason` VARCHAR(300) NULL,
    `repeatAuthRef` VARCHAR(120) NULL,
    `previousDrawId` VARCHAR(64) NULL,
    `isActiveResult` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CampaignDraw_campaignId_participantType_drawStatus_idx`(`campaignId`, `participantType`, `drawStatus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignWinner` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `drawId` VARCHAR(191) NOT NULL,
    `entryId` VARCHAR(191) NOT NULL,
    `participantType` ENUM('PASSENGER', 'DRIVER') NOT NULL,
    `passengerId` VARCHAR(191) NULL,
    `driverId` VARCHAR(191) NULL,
    `rank` INTEGER NOT NULL DEFAULT 1,
    `isReserve` BOOLEAN NOT NULL DEFAULT false,
    `verificationStatus` ENUM('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'DISQUALIFIED') NOT NULL DEFAULT 'PENDING_VERIFICATION',
    `awardStatus` ENUM('PENDING', 'SCHEDULED', 'HANDED_OVER', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `verificationNotes` TEXT NULL,
    `verifiedBy` VARCHAR(120) NULL,
    `verifiedAt` DATETIME(3) NULL,
    `handoverDate` DATETIME(3) NULL,
    `handoverNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CampaignWinner_campaignId_participantType_verificationStatus_idx`(`campaignId`, `participantType`, `verificationStatus`),
    UNIQUE INDEX `CampaignWinner_drawId_entryId_key`(`drawId`, `entryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CampaignAuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NULL,
    `adminEmail` VARCHAR(120) NOT NULL,
    `action` VARCHAR(80) NOT NULL,
    `entityType` VARCHAR(48) NOT NULL,
    `entityId` VARCHAR(128) NULL,
    `previousValue` LONGTEXT NULL,
    `newValue` LONGTEXT NULL,
    `reason` VARCHAR(300) NULL,
    `ip` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CampaignAuditLog_campaignId_createdAt_idx`(`campaignId`, `createdAt`),
    INDEX `CampaignAuditLog_action_createdAt_idx`(`action`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Route` ADD CONSTRAINT `Route_driverId_fkey` FOREIGN KEY (`driverId`) REFERENCES `Driver`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MidRouteStop` ADD CONSTRAINT `MidRouteStop_routeId_fkey` FOREIGN KEY (`routeId`) REFERENCES `Route`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Trip` ADD CONSTRAINT `Trip_driverId_fkey` FOREIGN KEY (`driverId`) REFERENCES `Driver`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Trip` ADD CONSTRAINT `Trip_routeId_fkey` FOREIGN KEY (`routeId`) REFERENCES `Route`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentOrder` ADD CONSTRAINT `PaymentOrder_driverId_fkey` FOREIGN KEY (`driverId`) REFERENCES `Driver`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentOrder` ADD CONSTRAINT `PaymentOrder_tripId_fkey` FOREIGN KEY (`tripId`) REFERENCES `Trip`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentOrder` ADD CONSTRAINT `PaymentOrder_passengerId_fkey` FOREIGN KEY (`passengerId`) REFERENCES `Passenger`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Transaction` ADD CONSTRAINT `Transaction_driverId_fkey` FOREIGN KEY (`driverId`) REFERENCES `Driver`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Transaction` ADD CONSTRAINT `Transaction_tripId_fkey` FOREIGN KEY (`tripId`) REFERENCES `Trip`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Transaction` ADD CONSTRAINT `Transaction_passengerId_fkey` FOREIGN KEY (`passengerId`) REFERENCES `Passenger`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignPrize` ADD CONSTRAINT `CampaignPrize_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `Campaign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEligibilityRule` ADD CONSTRAINT `CampaignEligibilityRule_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `Campaign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEntry` ADD CONSTRAINT `CampaignEntry_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `Campaign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEntry` ADD CONSTRAINT `CampaignEntry_passengerId_fkey` FOREIGN KEY (`passengerId`) REFERENCES `Passenger`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEntry` ADD CONSTRAINT `CampaignEntry_driverId_fkey` FOREIGN KEY (`driverId`) REFERENCES `Driver`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEntry` ADD CONSTRAINT `CampaignEntry_paymentOrderId_fkey` FOREIGN KEY (`paymentOrderId`) REFERENCES `PaymentOrder`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEntry` ADD CONSTRAINT `CampaignEntry_tripId_fkey` FOREIGN KEY (`tripId`) REFERENCES `Trip`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignEntryEvent` ADD CONSTRAINT `CampaignEntryEvent_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `CampaignEntry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignDraw` ADD CONSTRAINT `CampaignDraw_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `Campaign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignWinner` ADD CONSTRAINT `CampaignWinner_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `Campaign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignWinner` ADD CONSTRAINT `CampaignWinner_drawId_fkey` FOREIGN KEY (`drawId`) REFERENCES `CampaignDraw`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignWinner` ADD CONSTRAINT `CampaignWinner_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `CampaignEntry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignWinner` ADD CONSTRAINT `CampaignWinner_passengerId_fkey` FOREIGN KEY (`passengerId`) REFERENCES `Passenger`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignWinner` ADD CONSTRAINT `CampaignWinner_driverId_fkey` FOREIGN KEY (`driverId`) REFERENCES `Driver`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CampaignAuditLog` ADD CONSTRAINT `CampaignAuditLog_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `Campaign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

