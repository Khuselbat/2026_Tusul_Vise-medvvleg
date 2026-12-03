-- =====================================================================
-- Цахим виз мэдүүлгийн нэгдсэн веб программ (civiz) — бүрэн схем (зөвхөн бүтэц)
-- Үүсгэсэн: mysqldump --no-data --routines --triggers --ignore-table=civiz.schema_migrations civiz
-- Migration 001–015-ийн эцсийн төлөв · 26 хүснэгт · 45 FOREIGN KEY · routine/trigger байхгүй.
-- ER диаграмд (MySQL Workbench → File → Import → Reverse Engineer MySQL Create Script) зориулав.
-- ⚠ Ажиллаж буй санг migration-оор шинэчилнэ (npm run db:migrate); энэ файлыг migration-ын оронд бүү ашигла.
-- Монгол COMMENT-тэй, бүлэглэсэн өмнөх хувилбар: git show fb2763e:database/civiz_full_schema.sql
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `civiz` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;
USE `civiz`;

-- MySQL dump 10.13  Distrib 8.4.9, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: civiz
-- ------------------------------------------------------
-- Server version	8.4.9

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `account_deletion_requests`
--

DROP TABLE IF EXISTS `account_deletion_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `account_deletion_requests` (
  `request_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `status` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `reason` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `requested_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `decided_by` bigint unsigned DEFAULT NULL,
  `decided_at` datetime(6) DEFAULT NULL,
  `decision_note` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`request_id`),
  KEY `ix_deletion_status` (`status`,`requested_at`),
  KEY `ix_deletion_user` (`user_id`,`status`),
  KEY `fk_deletion_decider` (`decided_by`),
  CONSTRAINT `fk_deletion_decider` FOREIGN KEY (`decided_by`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_deletion_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_deletion_decided` CHECK (((`status` in (_utf8mb4'PENDING',_utf8mb4'CANCELLED')) or ((`decided_by` is not null) and (`decided_at` is not null)))),
  CONSTRAINT `ck_deletion_status` CHECK ((`status` in (_utf8mb4'PENDING',_utf8mb4'APPROVED',_utf8mb4'REJECTED',_utf8mb4'CANCELLED')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `applicant_profiles`
--

DROP TABLE IF EXISTS `applicant_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `applicant_profiles` (
  `user_id` bigint unsigned NOT NULL,
  `family_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `given_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `birth_date` date DEFAULT NULL,
  `sex` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nationality_code` char(2) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `marital_status` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `passport_number_enc` varbinary(512) DEFAULT NULL,
  `passport_key_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `passport_issued_on` date DEFAULT NULL,
  `passport_expires_on` date DEFAULT NULL,
  `contact_email` varchar(254) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `home_address` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `occupation` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `employer_or_school` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_profiles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_profiles_marital` CHECK (((`marital_status` is null) or (`marital_status` in (_utf8mb4'SINGLE',_utf8mb4'MARRIED',_utf8mb4'DIVORCED',_utf8mb4'WIDOWED')))),
  CONSTRAINT `ck_profiles_passport` CHECK (((`passport_number_enc` is null) = (`passport_key_id` is null))),
  CONSTRAINT `ck_profiles_passport_dates` CHECK (((`passport_issued_on` is null) or (`passport_expires_on` is null) or (`passport_expires_on` > `passport_issued_on`))),
  CONSTRAINT `ck_profiles_sex` CHECK (((`sex` is null) or (`sex` in (_utf8mb4'M',_utf8mb4'F'))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `application_documents`
--

DROP TABLE IF EXISTS `application_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `application_documents` (
  `document_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint unsigned NOT NULL,
  `version_id` bigint unsigned NOT NULL,
  `requirement_id` bigint unsigned NOT NULL,
  `supplement_id` bigint unsigned DEFAULT NULL,
  `original_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `storage_key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mime_type` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size_bytes` bigint unsigned NOT NULL,
  `sha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scan_status` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `source_profile_document_id` bigint unsigned DEFAULT NULL,
  `scanned_at` datetime(6) DEFAULT NULL,
  `uploaded_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`document_id`),
  UNIQUE KEY `uq_documents_storage_key` (`storage_key`),
  KEY `ix_documents_application` (`application_id`,`requirement_id`),
  KEY `fk_documents_version` (`version_id`),
  KEY `fk_documents_requirement` (`requirement_id`),
  KEY `ix_documents_supplement` (`supplement_id`),
  KEY `ix_documents_scan` (`scan_status`),
  CONSTRAINT `fk_documents_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_documents_requirement` FOREIGN KEY (`requirement_id`) REFERENCES `visa_requirements` (`requirement_id`),
  CONSTRAINT `fk_documents_supplement` FOREIGN KEY (`supplement_id`) REFERENCES `application_supplements` (`supplement_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_documents_version` FOREIGN KEY (`version_id`) REFERENCES `visa_info_versions` (`version_id`),
  CONSTRAINT `ck_documents_mime` CHECK ((`mime_type` in (_utf8mb4'application/pdf',_utf8mb4'image/jpeg',_utf8mb4'image/png'))),
  CONSTRAINT `ck_documents_scan` CHECK ((`scan_status` in (_utf8mb4'PENDING',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED'))),
  CONSTRAINT `ck_documents_size` CHECK (((`size_bytes` > 0) and (`size_bytes` <= 10485760)))
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `application_forms`
--

DROP TABLE IF EXISTS `application_forms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `application_forms` (
  `application_id` bigint unsigned NOT NULL,
  `family_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `given_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `birth_date` date NOT NULL,
  `nationality_code` char(2) COLLATE utf8mb4_unicode_ci NOT NULL,
  `passport_number_enc` varbinary(512) NOT NULL,
  `passport_key_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `passport_expires_on` date NOT NULL,
  `contact_email` varchar(254) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contact_phone` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `travel_purpose` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `intended_entry_on` date NOT NULL,
  `intended_exit_on` date NOT NULL,
  `extra_fields` json DEFAULT NULL,
  PRIMARY KEY (`application_id`),
  CONSTRAINT `fk_forms_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_forms_dates` CHECK ((`intended_exit_on` >= `intended_entry_on`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `application_handovers`
--

DROP TABLE IF EXISTS `application_handovers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `application_handovers` (
  `handover_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint unsigned NOT NULL,
  `operator_id` bigint unsigned NOT NULL,
  `authority` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `official_ref` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `delivered_on` date NOT NULL,
  `evidence_file_id` bigint unsigned NOT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `recorded_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`handover_id`),
  UNIQUE KEY `uq_handovers_application` (`application_id`),
  UNIQUE KEY `uq_handovers_evidence` (`evidence_file_id`),
  KEY `fk_handovers_operator` (`operator_id`),
  CONSTRAINT `fk_handovers_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`),
  CONSTRAINT `fk_handovers_evidence` FOREIGN KEY (`evidence_file_id`) REFERENCES `evidence_files` (`file_id`),
  CONSTRAINT `fk_handovers_operator` FOREIGN KEY (`operator_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_handovers_ref` CHECK (((char_length(`official_ref`) > 0) and (char_length(`authority`) > 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `application_supplements`
--

DROP TABLE IF EXISTS `application_supplements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `application_supplements` (
  `supplement_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint unsigned NOT NULL,
  `round_no` int unsigned NOT NULL,
  `review_id` bigint unsigned NOT NULL,
  `status` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `submitted_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`supplement_id`),
  UNIQUE KEY `uq_supplements_app_round` (`application_id`,`round_no`),
  UNIQUE KEY `uq_supplements_review` (`review_id`),
  CONSTRAINT `fk_supplements_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_supplements_review` FOREIGN KEY (`review_id`) REFERENCES `reviews` (`review_id`),
  CONSTRAINT `ck_supplements_status` CHECK ((`status` in (_utf8mb4'DRAFT',_utf8mb4'SUBMITTED'))),
  CONSTRAINT `ck_supplements_submitted` CHECK (((`status` = _utf8mb4'DRAFT') or (`submitted_at` is not null)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `applications`
--

DROP TABLE IF EXISTS `applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `applications` (
  `application_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `public_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `applicant_id` bigint unsigned NOT NULL,
  `assigned_operator_id` bigint unsigned DEFAULT NULL,
  `assigned_at` datetime(6) DEFAULT NULL,
  `version_id` bigint unsigned NOT NULL,
  `idempotency_key` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `submitted_at` datetime(6) DEFAULT NULL,
  `archived_at` datetime(6) DEFAULT NULL,
  `applicant_ref_note` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `form_autosave_enc` varbinary(8192) DEFAULT NULL,
  `form_autosave_key_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `form_autosave_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`application_id`),
  UNIQUE KEY `uq_applications_public_id` (`public_id`),
  UNIQUE KEY `uq_applications_idem` (`applicant_id`,`idempotency_key`),
  KEY `ix_applications_owner` (`applicant_id`,`submitted_at`),
  KEY `ix_applications_operator` (`assigned_operator_id`,`status`),
  KEY `ix_applications_status` (`status`,`submitted_at`),
  KEY `fk_applications_version` (`version_id`),
  CONSTRAINT `fk_applications_applicant` FOREIGN KEY (`applicant_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_applications_operator` FOREIGN KEY (`assigned_operator_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_applications_version` FOREIGN KEY (`version_id`) REFERENCES `visa_info_versions` (`version_id`),
  CONSTRAINT `ck_applications_status` CHECK ((`status` in (_utf8mb4'DRAFT',_utf8mb4'SUBMITTED',_utf8mb4'IN_REVIEW',_utf8mb4'INCOMPLETE',_utf8mb4'COMPLETE',_utf8mb4'DELIVERED'))),
  CONSTRAINT `ck_applications_submitted` CHECK (((`status` = _utf8mb4'DRAFT') or (`submitted_at` is not null)))
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `audit_events`
--

DROP TABLE IF EXISTS `audit_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_events` (
  `event_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` bigint unsigned DEFAULT NULL,
  `application_id` bigint unsigned DEFAULT NULL,
  `action` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_key` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `request_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `occurred_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`event_id`),
  KEY `ix_audit_time` (`occurred_at`),
  KEY `ix_audit_actor` (`actor_id`,`occurred_at`),
  KEY `ix_audit_action` (`action`,`occurred_at`),
  KEY `fk_audit_application` (`application_id`),
  CONSTRAINT `fk_audit_actor` FOREIGN KEY (`actor_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_audit_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=46 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `countries`
--

DROP TABLE IF EXISTS `countries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `countries` (
  `country_id` smallint unsigned NOT NULL AUTO_INCREMENT,
  `iso_code` char(2) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_mn` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `service_status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'COMING_SOON',
  `official_result_url` varchar(2048) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`country_id`),
  UNIQUE KEY `uq_countries_iso` (`iso_code`),
  CONSTRAINT `ck_countries_status` CHECK ((`service_status` in (_utf8mb4'ACTIVE',_utf8mb4'COMING_SOON',_utf8mb4'DISABLED'))),
  CONSTRAINT `ck_countries_url` CHECK (((`official_result_url` is null) or (`official_result_url` like _utf8mb4'https://%')))
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `document_types`
--

DROP TABLE IF EXISTS `document_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `document_types` (
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_mn` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `has_expiry` tinyint(1) NOT NULL DEFAULT '0',
  `sort_order` smallint unsigned NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `evidence_files`
--

DROP TABLE IF EXISTS `evidence_files`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `evidence_files` (
  `file_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `kind` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_id` bigint unsigned DEFAULT NULL,
  `import_id` bigint unsigned DEFAULT NULL,
  `uploaded_by` bigint unsigned NOT NULL,
  `original_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `storage_key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mime_type` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size_bytes` bigint unsigned NOT NULL,
  `sha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scan_status` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACCEPTED',
  `scanned_at` datetime(6) DEFAULT NULL,
  `uploaded_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`file_id`),
  UNIQUE KEY `uq_evidence_storage_key` (`storage_key`),
  KEY `ix_evidence_application` (`application_id`),
  KEY `ix_evidence_import` (`import_id`),
  KEY `fk_evidence_uploader` (`uploaded_by`),
  KEY `ix_evidence_scan` (`scan_status`),
  CONSTRAINT `fk_evidence_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`),
  CONSTRAINT `fk_evidence_import` FOREIGN KEY (`import_id`) REFERENCES `imported_applications` (`import_id`),
  CONSTRAINT `fk_evidence_uploader` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_evidence_kind` CHECK ((`kind` in (_utf8mb4'HANDOVER',_utf8mb4'OFFICIAL_RESULT',_utf8mb4'IMPORT'))),
  CONSTRAINT `ck_evidence_mime` CHECK ((`mime_type` in (_utf8mb4'application/pdf',_utf8mb4'image/jpeg',_utf8mb4'image/png'))),
  CONSTRAINT `ck_evidence_owner` CHECK ((((`kind` = _utf8mb4'IMPORT') and (`import_id` is not null) and (`application_id` is null)) or ((`kind` <> _utf8mb4'IMPORT') and (`application_id` is not null) and (`import_id` is null)))),
  CONSTRAINT `ck_evidence_scan` CHECK ((`scan_status` in (_utf8mb4'PENDING',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED'))),
  CONSTRAINT `ck_evidence_size` CHECK (((`size_bytes` > 0) and (`size_bytes` <= 10485760)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `imported_applications`
--

DROP TABLE IF EXISTS `imported_applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `imported_applications` (
  `import_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `public_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `applicant_id` bigint unsigned NOT NULL,
  `idempotency_key` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `country_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `visa_category` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `applied_on` date NOT NULL,
  `authority` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `official_ref` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `outcome` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NOT_CHECKED',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`import_id`),
  UNIQUE KEY `uq_imports_public_id` (`public_id`),
  UNIQUE KEY `uq_imports_idem` (`applicant_id`,`idempotency_key`),
  KEY `ix_imports_owner` (`applicant_id`,`applied_on`),
  CONSTRAINT `fk_imports_applicant` FOREIGN KEY (`applicant_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_imports_outcome` CHECK ((`outcome` in (_utf8mb4'NOT_CHECKED',_utf8mb4'PENDING',_utf8mb4'APPROVED',_utf8mb4'REFUSED')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `mfa_recovery_codes`
--

DROP TABLE IF EXISTS `mfa_recovery_codes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mfa_recovery_codes` (
  `code_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `code_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `used_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`code_id`),
  UNIQUE KEY `uq_recovery_user_hash` (`user_id`,`code_hash`),
  CONSTRAINT `fk_recovery_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `notification_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `kind` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_id` bigint unsigned DEFAULT NULL,
  `ref` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `read_at` datetime(6) DEFAULT NULL,
  `email_status` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `email_attempts` tinyint unsigned NOT NULL DEFAULT '0',
  `emailed_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`notification_id`),
  KEY `ix_notifications_user` (`user_id`,`read_at`,`created_at`),
  KEY `ix_notifications_outbox` (`email_status`,`created_at`),
  KEY `fk_notifications_application` (`application_id`),
  CONSTRAINT `fk_notifications_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_notifications_email` CHECK ((`email_status` in (_utf8mb4'PENDING',_utf8mb4'SENT',_utf8mb4'FAILED',_utf8mb4'SKIPPED')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `official_result_verifications`
--

DROP TABLE IF EXISTS `official_result_verifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `official_result_verifications` (
  `verification_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `result_id` bigint unsigned NOT NULL,
  `operator_id` bigint unsigned NOT NULL,
  `verdict` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `verified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`verification_id`),
  UNIQUE KEY `uq_verifications_result` (`result_id`),
  KEY `fk_verifications_operator` (`operator_id`),
  CONSTRAINT `fk_verifications_operator` FOREIGN KEY (`operator_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_verifications_result` FOREIGN KEY (`result_id`) REFERENCES `official_results` (`result_id`),
  CONSTRAINT `ck_verifications_note` CHECK (((`verdict` = _utf8mb4'MATCHES') or ((`note` is not null) and (char_length(`note`) > 0)))),
  CONSTRAINT `ck_verifications_verdict` CHECK ((`verdict` in (_utf8mb4'MATCHES',_utf8mb4'MISMATCH')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `official_results`
--

DROP TABLE IF EXISTS `official_results`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `official_results` (
  `result_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint unsigned NOT NULL,
  `entry_no` int unsigned NOT NULL,
  `idempotency_key` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `outcome` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL,
  `checked_on` date NOT NULL,
  `source` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `source_url` varchar(2048) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `evidence_file_id` bigint unsigned DEFAULT NULL,
  `recorded_by` bigint unsigned NOT NULL,
  `recorded_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`result_id`),
  UNIQUE KEY `uq_results_app_entry` (`application_id`,`entry_no`),
  UNIQUE KEY `uq_results_idem` (`application_id`,`idempotency_key`),
  UNIQUE KEY `uq_results_evidence` (`evidence_file_id`),
  KEY `fk_results_recorder` (`recorded_by`),
  CONSTRAINT `fk_results_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`),
  CONSTRAINT `fk_results_evidence` FOREIGN KEY (`evidence_file_id`) REFERENCES `evidence_files` (`file_id`),
  CONSTRAINT `fk_results_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_results_outcome` CHECK ((`outcome` in (_utf8mb4'PENDING',_utf8mb4'APPROVED',_utf8mb4'REFUSED'))),
  CONSTRAINT `ck_results_url` CHECK (((`source_url` is null) or (`source_url` like _utf8mb4'https://%')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `profile_documents`
--

DROP TABLE IF EXISTS `profile_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `profile_documents` (
  `document_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `type_code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `original_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `storage_key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mime_type` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size_bytes` bigint unsigned NOT NULL,
  `sha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scan_status` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `scanned_at` datetime(6) DEFAULT NULL,
  `issued_on` date DEFAULT NULL,
  `valid_until` date DEFAULT NULL,
  `uploaded_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`document_id`),
  UNIQUE KEY `uq_profile_docs_storage_key` (`storage_key`),
  KEY `ix_profile_docs_user` (`user_id`,`type_code`),
  KEY `fk_profile_docs_type` (`type_code`),
  CONSTRAINT `fk_profile_docs_type` FOREIGN KEY (`type_code`) REFERENCES `document_types` (`code`),
  CONSTRAINT `fk_profile_docs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_profile_docs_dates` CHECK (((`issued_on` is null) or (`valid_until` is null) or (`valid_until` >= `issued_on`))),
  CONSTRAINT `ck_profile_docs_mime` CHECK ((`mime_type` in (_utf8mb4'application/pdf',_utf8mb4'image/jpeg',_utf8mb4'image/png'))),
  CONSTRAINT `ck_profile_docs_scan` CHECK ((`scan_status` in (_utf8mb4'PENDING',_utf8mb4'ACCEPTED',_utf8mb4'REJECTED'))),
  CONSTRAINT `ck_profile_docs_size` CHECK (((`size_bytes` > 0) and (`size_bytes` <= 10485760)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `requirement_document_types`
--

DROP TABLE IF EXISTS `requirement_document_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `requirement_document_types` (
  `requirement_id` bigint unsigned NOT NULL,
  `type_code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`requirement_id`,`type_code`),
  KEY `ix_req_doc_types_type` (`type_code`),
  CONSTRAINT `fk_req_doc_types_requirement` FOREIGN KEY (`requirement_id`) REFERENCES `visa_requirements` (`requirement_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_req_doc_types_type` FOREIGN KEY (`type_code`) REFERENCES `document_types` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `reviews`
--

DROP TABLE IF EXISTS `reviews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reviews` (
  `review_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint unsigned NOT NULL,
  `operator_id` bigint unsigned NOT NULL,
  `review_no` int unsigned NOT NULL,
  `completeness` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL,
  `comment` text COLLATE utf8mb4_unicode_ci,
  `reviewed_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`review_id`),
  UNIQUE KEY `uq_reviews_app_no` (`application_id`,`review_no`),
  KEY `ix_reviews_operator` (`operator_id`,`reviewed_at`),
  CONSTRAINT `fk_reviews_application` FOREIGN KEY (`application_id`) REFERENCES `applications` (`application_id`),
  CONSTRAINT `fk_reviews_operator` FOREIGN KEY (`operator_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_reviews_comment` CHECK (((`completeness` = _utf8mb4'COMPLETE') or ((`comment` is not null) and (char_length(`comment`) > 0)))),
  CONSTRAINT `ck_reviews_completeness` CHECK ((`completeness` in (_utf8mb4'COMPLETE',_utf8mb4'INCOMPLETE')))
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `role_id` tinyint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`role_id`),
  UNIQUE KEY `uq_roles_code` (`code`),
  CONSTRAINT `ck_roles_code` CHECK ((`code` in (_utf8mb4'APPLICANT',_utf8mb4'OPERATOR',_utf8mb4'MANAGER',_utf8mb4'ADMIN')))
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_sessions`
--

DROP TABLE IF EXISTS `user_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_sessions` (
  `session_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `last_seen_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `expires_at` datetime(6) NOT NULL,
  `revoked_at` datetime(6) DEFAULT NULL,
  `user_agent` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`session_id`),
  KEY `ix_sessions_user` (`user_id`,`revoked_at`,`expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_tokens`
--

DROP TABLE IF EXISTS `user_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_tokens` (
  `token_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `purpose` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `attempts` tinyint unsigned NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `expires_at` datetime(6) NOT NULL,
  `used_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`token_id`),
  UNIQUE KEY `uq_tokens_hash` (`token_hash`),
  KEY `ix_tokens_user` (`user_id`,`purpose`,`used_at`),
  CONSTRAINT `fk_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_tokens_purpose` CHECK ((`purpose` in (_utf8mb4'VERIFY_EMAIL',_utf8mb4'RESET_PASSWORD',_utf8mb4'MFA_PENDING')))
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `user_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `public_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role_id` tinyint unsigned NOT NULL,
  `email` varchar(254) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email_verified_at` datetime(6) DEFAULT NULL,
  `password_changed_at` datetime(6) DEFAULT NULL,
  `mfa_secret_enc` varbinary(256) DEFAULT NULL,
  `mfa_key_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mfa_enabled_at` datetime(6) DEFAULT NULL,
  `mfa_last_step` bigint DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_public_id` (`public_id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `ix_users_role_active` (`role_id`,`is_active`),
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`role_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `visa_info_versions`
--

DROP TABLE IF EXISTS `visa_info_versions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `visa_info_versions` (
  `version_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `visa_type_id` bigint unsigned NOT NULL,
  `version_no` int unsigned NOT NULL,
  `name_mn` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `source_org` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `source_url` varchar(2048) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verified_at` date DEFAULT NULL,
  `verified_by` bigint unsigned DEFAULT NULL,
  `created_by` bigint unsigned NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `published_at` datetime(6) DEFAULT NULL,
  `published_by` bigint unsigned DEFAULT NULL,
  PRIMARY KEY (`version_id`),
  UNIQUE KEY `uq_versions_type_no` (`visa_type_id`,`version_no`),
  KEY `ix_versions_published` (`visa_type_id`,`published_at`),
  KEY `fk_versions_creator` (`created_by`),
  KEY `fk_versions_verifier` (`verified_by`),
  KEY `fk_versions_publisher` (`published_by`),
  CONSTRAINT `fk_versions_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_versions_publisher` FOREIGN KEY (`published_by`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_versions_type` FOREIGN KEY (`visa_type_id`) REFERENCES `visa_types` (`visa_type_id`),
  CONSTRAINT `fk_versions_verifier` FOREIGN KEY (`verified_by`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_versions_publish` CHECK (((`published_at` is null) or ((`source_url` is not null) and (`verified_at` is not null))))
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `visa_requirements`
--

DROP TABLE IF EXISTS `visa_requirements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `visa_requirements` (
  `requirement_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `version_id` bigint unsigned NOT NULL,
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `instructions` text COLLATE utf8mb4_unicode_ci,
  `applies_to` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `original_or_copy` varchar(12) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `translation_note` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_required` tinyint(1) NOT NULL DEFAULT '1',
  `sort_order` smallint unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`requirement_id`),
  UNIQUE KEY `uq_requirements_version_code` (`version_id`,`code`),
  KEY `ix_requirements_sort` (`version_id`,`sort_order`),
  CONSTRAINT `fk_requirements_version` FOREIGN KEY (`version_id`) REFERENCES `visa_info_versions` (`version_id`),
  CONSTRAINT `ck_requirements_original` CHECK (((`original_or_copy` is null) or (`original_or_copy` in (_utf8mb4'ORIGINAL',_utf8mb4'COPY',_utf8mb4'BOTH'))))
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `visa_types`
--

DROP TABLE IF EXISTS `visa_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `visa_types` (
  `visa_type_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `country_id` smallint unsigned NOT NULL,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`visa_type_id`),
  UNIQUE KEY `uq_visa_types_country_code` (`country_id`,`code`),
  CONSTRAINT `fk_visa_types_country` FOREIGN KEY (`country_id`) REFERENCES `countries` (`country_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping routines for database 'civiz'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed
