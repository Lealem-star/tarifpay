-- AlterTable: Expand AuditLog details to LONGTEXT (prevent silent truncation)
-- and add structured target + previous/new diff columns for sensitive audit rows
ALTER TABLE `AuditLog`
    MODIFY COLUMN `details` LONGTEXT NULL,
    ADD COLUMN `targetType` VARCHAR(48) NULL,
    ADD COLUMN `targetId` VARCHAR(128) NULL,
    ADD COLUMN `previousValues` LONGTEXT NULL,
    ADD COLUMN `newValues` LONGTEXT NULL;

-- CreateIndex
CREATE INDEX `AuditLog_targetType_targetId_createdAt_idx`
    ON `AuditLog`(`targetType`, `targetId`, `createdAt`);
