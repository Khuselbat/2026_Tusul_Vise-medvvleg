# civiz ERD — товч тайлан

Эх сурвалж: ажиллаж буй `civiz` сангийн `information_schema` (scripts/erd.mjs). `schema_migrations`-ийг тоолоогүй.

| Үзүүлэлт | Тоо |
|---|---|
| Хүснэгт | 26 |
| FOREIGN KEY | 45 |
| 1–1 холбоос | 7 |
| FK-гүй `*_id` багана (PK-ээс бусад) | 9 |

## FOREIGN KEY

| Хүснэгт.багана | → | Cardinality | Constraint |
|---|---|---|---|
| account_deletion_requests.decided_by | users.user_id | 1–N (заавал биш) | fk_deletion_decider |
| account_deletion_requests.user_id | users.user_id | 1–N | fk_deletion_user |
| applicant_profiles.user_id | users.user_id | 1–1 | fk_profiles_user |
| application_documents.application_id | applications.application_id | 1–N | fk_documents_application |
| application_documents.requirement_id | visa_requirements.requirement_id | 1–N | fk_documents_requirement |
| application_documents.supplement_id | application_supplements.supplement_id | 1–N (заавал биш) | fk_documents_supplement |
| application_documents.version_id | visa_info_versions.version_id | 1–N | fk_documents_version |
| application_forms.application_id | applications.application_id | 1–1 | fk_forms_application |
| application_handovers.application_id | applications.application_id | 1–1 | fk_handovers_application |
| application_handovers.evidence_file_id | evidence_files.file_id | 1–1 | fk_handovers_evidence |
| application_handovers.operator_id | users.user_id | 1–N | fk_handovers_operator |
| application_supplements.application_id | applications.application_id | 1–N | fk_supplements_application |
| application_supplements.review_id | reviews.review_id | 1–1 | fk_supplements_review |
| applications.applicant_id | users.user_id | 1–N | fk_applications_applicant |
| applications.assigned_operator_id | users.user_id | 1–N (заавал биш) | fk_applications_operator |
| applications.version_id | visa_info_versions.version_id | 1–N | fk_applications_version |
| audit_events.actor_id | users.user_id | 1–N (заавал биш) | fk_audit_actor |
| audit_events.application_id | applications.application_id | 1–N (заавал биш) | fk_audit_application |
| evidence_files.application_id | applications.application_id | 1–N (заавал биш) | fk_evidence_application |
| evidence_files.import_id | imported_applications.import_id | 1–N (заавал биш) | fk_evidence_import |
| evidence_files.uploaded_by | users.user_id | 1–N | fk_evidence_uploader |
| imported_applications.applicant_id | users.user_id | 1–N | fk_imports_applicant |
| mfa_recovery_codes.user_id | users.user_id | 1–N | fk_recovery_user |
| notifications.application_id | applications.application_id | 1–N (заавал биш) | fk_notifications_application |
| notifications.user_id | users.user_id | 1–N | fk_notifications_user |
| official_result_verifications.operator_id | users.user_id | 1–N | fk_verifications_operator |
| official_result_verifications.result_id | official_results.result_id | 1–1 | fk_verifications_result |
| official_results.application_id | applications.application_id | 1–N | fk_results_application |
| official_results.evidence_file_id | evidence_files.file_id | 1–1 (заавал биш) | fk_results_evidence |
| official_results.recorded_by | users.user_id | 1–N | fk_results_recorder |
| profile_documents.type_code | document_types.code | 1–N | fk_profile_docs_type |
| profile_documents.user_id | users.user_id | 1–N | fk_profile_docs_user |
| requirement_document_types.requirement_id | visa_requirements.requirement_id | 1–N | fk_req_doc_types_requirement |
| requirement_document_types.type_code | document_types.code | 1–N | fk_req_doc_types_type |
| reviews.application_id | applications.application_id | 1–N | fk_reviews_application |
| reviews.operator_id | users.user_id | 1–N | fk_reviews_operator |
| user_sessions.user_id | users.user_id | 1–N | fk_sessions_user |
| user_tokens.user_id | users.user_id | 1–N | fk_tokens_user |
| users.role_id | roles.role_id | 1–N | fk_users_role |
| visa_info_versions.created_by | users.user_id | 1–N | fk_versions_creator |
| visa_info_versions.published_by | users.user_id | 1–N (заавал биш) | fk_versions_publisher |
| visa_info_versions.verified_by | users.user_id | 1–N (заавал биш) | fk_versions_verifier |
| visa_info_versions.visa_type_id | visa_types.visa_type_id | 1–N | fk_versions_type |
| visa_requirements.version_id | visa_info_versions.version_id | 1–N | fk_requirements_version |
| visa_types.country_id | countries.country_id | 1–N | fk_visa_types_country |

## FK-гүй `*_id` багана

| Хүснэгт.багана | Төрөл |
|---|---|
| applicant_profiles.passport_key_id | varchar |
| application_documents.source_profile_document_id | bigint |
| application_forms.passport_key_id | varchar |
| applications.public_id | char |
| applications.form_autosave_key_id | varchar |
| audit_events.request_id | char |
| imported_applications.public_id | char |
| users.public_id | char |
| users.mfa_key_id | varchar |
