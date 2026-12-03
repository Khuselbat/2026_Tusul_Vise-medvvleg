# civiz — ER диаграм

Ажиллаж буй `civiz` сангийн `information_schema`-аас `scripts/erd.mjs`-ээр үүсгэсэн (migration 001–015, `schema_migrations`-гүй).
Тоо, FK-ийн бүрэн жагсаалт: [report.md](report.md).

| Файл | Агуулга |
| --- | --- |
| `00_full.mmd` | Бүх 26 хүснэгт, бүх 45 FK (уншигдахуйц байлгах үүднээс зөвхөн PK/FK/UK багана) |
| `01_users_auth` | Хэрэглэгч ба нэвтрэлт |
| `02_visa_reference` | Визийн лавлах |
| `03_applications` | Мэдүүлэг |
| `04_review_results` | Хяналт ба үр дүн |
| `05_profile_documents` | Профайл ба бичиг баримтын сан |
| `06_security_audit` | Аюулгүй байдал, аудит, мэдэгдэл |

**PNG/SVG авах:** `.mmd` файлын агуулгыг https://mermaid.live дээр буулгаад **Actions → PNG/SVG** татна (эсвэл доорх `--render`).
Зургийг энэ хавтсанд `<нэр>.png`/`.svg` нэрээр хадгална.

Бүлгийн зурагт тухайн бүлгийн хүснэгт бүх баганатай, өөр бүлгийн холбогдох хүснэгт зөвхөн PK-тэй харагдана.
Холбоос бүрийн шошго: `FK багана (1–N | 1–1)`. Шугамын тэмдэглэгээ: `||` заавал (NOT NULL FK), `|o` заавал биш (NULL болох FK),
`o{` олон, `o|` нэг (FK багана PK/UNIQUE).

Дахин үүсгэх: `node scripts/erd.mjs` (`.mmd` + тайлан), `node scripts/erd.mjs --render` (PNG/SVG; `npx @mermaid-js/mermaid-cli`,
Chrome-ын зам `.puppeteer.json`-д; `MMDC=<mmdc зам>` өгч болно).

## FK-гүй `*_id` баганууд (9)

| Багана | Юу вэ | FK болгох уу? |
| --- | --- | --- |
| `application_documents.source_profile_document_id` | Хавсралт профайлын аль баримтаас хуулагдсан | **Санаатай FK-гүй** (migration 013): профайлын баримт устсан ч илгээсэн мэдүүлгийн хуулбар хэвээр (BR-07, NFR-05). `ON DELETE SET NULL` FK болгож болох ч «профайлаас хуулсан» тэмдэг устана, мөр нь өөрчлөгдөнө (илгээсэн мэдүүлэг засахгүй дүрэм). Санал: **үгүй**. |
| `users.public_id`, `applications.public_id`, `imported_applications.public_id` | Гадагш харагдах UUID (UNIQUE) — өөр хүснэгт рүү заадаггүй | Лавлах зүйлгүй — FK **боломжгүй/шаардлагагүй**. |
| `audit_events.request_id` | HTTP хүсэлтийн correlation UUID (лог ↔ аудит) | Хүснэгт биш — FK **боломжгүй**. |
| `users.mfa_key_id`, `applicant_profiles.passport_key_id`, `application_forms.passport_key_id`, `applications.form_autosave_key_id` | AES-256-GCM түлхүүрийн хувилбар (`.env`/KMS-д, санд биш; `rotate-keys.js`) | Түлхүүр санд хадгалагддаггүй — FK **боломжгүй**. |

Дүгнэлт: FK болгох боломжтой цорын ганц багана нь `source_profile_document_id`, түүнийг ч санаатай FK-гүй үлдээсэн.
Workbench эдгээрийн хооронд шугам зурахгүй нь зөв. Сангийн бүтцийг өөрчлөөгүй.
