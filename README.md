# STORMS360 — Tournament Management v1.0

## Asas projek
Dibina daripada pakej `STORMS360_House_Management_v1.3_Confirmation_Fix`.
Modul Authentication, User Management dan House Management dikekalkan.

## Modul baharu
- Daftar kejohanan dengan ID unik, nama, tahun, tarikh mula/tamat dan lokasi.
- Status kejohanan: Draf, Aktif, Selesai dan Arkib.
- Senarai kejohanan sedia ada.
- Kemaskini nama, tarikh, lokasi dan status.
- ID dan tahun kejohanan dikekalkan sebagai medan tetap selepas pendaftaran.
- Dokumen utama kejohanan disimpan di `schools/SK_ABANG_GESA/tournaments/{tournamentId}`.

## Penting — Firestore Rules
Fail `firestore.user-management.rules` mengandungi Rules untuk:
- User Management
- House Management dan pengesahan tetapan rumah
- Tournament Management

**Sebelum menguji modul baharu**, semak keseluruhan fail dan terbitkan Rules tersebut di Firebase Console > Firestore Database > Rules. Jangan gabungkan secara membuta tuli jika Rules projek telah menerima perubahan lain selepas pakej ini disediakan. Rules dalam fail ini mengekalkan deny-by-default.

## Cara menguji
1. Extract ZIP.
2. Buka folder `STORMS360_Authentication_v1` dalam VS Code.
3. Jalankan `index.html` melalui Live Server.
4. Login menggunakan akaun Admin.
5. Menu `Pengurusan Kejohanan` akan dibuka secara lalai.
6. Daftar satu kejohanan ujian. Gunakan ID unik, contohnya `olahraga-2027`.
7. Pastikan rekod muncul dalam senarai dan status awal ialah Draf.
8. Klik `Urus`, ubah lokasi atau status, kemudian simpan.
9. Semak dokumen Firestore pada laluan `schools/SK_ABANG_GESA/tournaments/{tournamentId}`.
10. Uji semula menu Pengurusan Pengguna dan Pengurusan Rumah Sukan untuk memastikan kedua-dua modul lama masih boleh dibuka.

## Nota penting
- Ini pakej pembangunan v1.0; belum diuji pada Firebase projek pengguna selepas perubahan.
- Kejohanan tidak dipadam melalui UI. Ini mengelakkan kehilangan pautan kepada rumah sukan, penugasan dan data kejohanan.
- Tarikh disimpan sebagai teks ISO `YYYY-MM-DD` untuk medan tarikh.
- ID kejohanan ialah dokumen Firestore dan tidak boleh ditukar melalui UI.
- Pengurusan Rumah Sukan sedia ada masih menerima ID kejohanan secara manual. Masukkan ID yang sama seperti rekod Tournament Management.
- Firestore Rules mengawal akses Admin, tetapi semakan tarikh tamat selepas tarikh mula juga dibuat di UI. Rules tidak melakukan perbandingan tarikh rentetan tersebut.
- Rules pengesahan rumah menggunakan pemeriksaan jenis timestamp untuk `confirmedAt` dan `updatedAt`, selaras dengan pembaikan yang berjaya digunakan.


## Event & Category Management v1.1
- Admin menu: Kategori & Acara.
- Select a tournament, then configure flexible categories and events.
- Category eligibility is stored as eligibleBirthYears; ageRule is birthYear.
- Event registration stores eventType, format, categoryId, measurementType, unit, winnerRule, laneCapacity and status. Number of competition stages is determined later in the Saringan module after participant counts are known. Field-event attempt counts are configured later in competition settings.
- Add the two Rules blocks from firestore.event-category.rules.txt before the deny-all catch-all. Do not replace existing rules.
- No physical file upload or Cloud Functions are used.


## Event & Category Management v1.1 update
- Removed the `rounds` and `attemptCount` fields from event registration and event master writes.
- Retained `laneCapacity` as event setup metadata for track-event planning.
- Competition stages are deferred to the Saringan module after entries are available.
- Field-event attempt count is deferred to the later competition configuration workflow.
- Existing legacy event documents, if any, may retain old `rounds` / `attemptCount` values; this version no longer reads or updates those values.


## Event & Category Management v1.3
- Event form now switches the final numeric field dynamically by event type.
- Track events show `Kapasiti lorong` and save `laneCapacity` (0–16).
- Field events show `Bilangan percubaan` and save `attemptCount` (1–12; default 3).
- Existing track-event documents and their `laneCapacity` values are preserved.
- Event Firestore Rules now validate the appropriate field based on `eventType`. Replace only the existing `events/{eventId}` Rules block with the updated block in `firestore.event-category.rules.txt`; keep the category Rules and all other modules' Rules unchanged.
- JavaScript syntax checks pass. Firebase integration still requires user testing.


## Konfigurasi khas Lompat Tinggi (v1.3)
- Acara padang boleh dipilih sebagai `Berdasarkan jarak` atau `Berdasarkan ketinggian (Lompat Tinggi)`.
- Lompat Tinggi menyimpan `startHeight` dan `heightIncrement` dalam sentimeter.
- Peraturan disimpan sebagai `maxConsecutiveFailures: 3` dan `allowHeightSkip: true`.
- Lompat Tinggi menggunakan ukuran jarak dan kaedah pemenang nilai tertinggi.
- Acara padang berdasarkan jarak kekal menggunakan `attemptCount`.
- Acara trek kekal menggunakan `laneCapacity`.
- Modul ini menyimpan konfigurasi acara; pengiraan kedudukan dan rekod percubaan sebenar akan dilaksanakan dalam modul pengurusan keputusan.

## Participant Management v1.0 — added 2026-12-09

### Fungsi
- Admin dan Guru Sukan mempunyai menu Pengurusan Peserta.
- Admin memilih kejohanan, boleh melihat semua peserta atau menapis mengikut rumah, serta menetapkan had penyertaan.
- Tetapan awal diwujudkan secara automatik untuk setiap kejohanan: 3 acara individu dan 2 acara berpasukan.
- Admin boleh mengubah had pada bila-bila masa. Perubahan tidak memadam penyertaan sedia ada.
- Guru Sukan hanya boleh memilih kejohanan yang mempunyai penugasan rumah untuk akaunnya; peserta yang dipaparkan dan diurus adalah peserta rumah tersebut.
- Maklumat peserta: nama, tahun lahir, jantina dan rumah sukan.
- Pendaftaran acara memisahkan acara individu daripada acara berpasukan. Format `relay` dan `team` dikira sebagai berpasukan; format `individual` dikira sebagai individu.
- Semakan aplikasi: had berasingan, kategori aktif, tahun lahir, jantina dan pertindihan disiplin merentas kategori.
- Nama peserta dinormalkan kepada huruf besar.

### Laluan Firestore baharu
- `schools/SK_ABANG_GESA/tournaments/{tournamentId}/settings/participantRules`
- `schools/SK_ABANG_GESA/tournaments/{tournamentId}/participants/{participantId}`

Medan pendaftaran peserta menyimpan `individualEventIds` dan `teamEventIds` sebagai senarai ID acara.

### Firestore Rules — tindakan wajib sebelum ujian
1. Terbitkan helper `teacherAccessPath`, `isAssignedTeacher` dan `teacherOwnsHouse` yang ditambah dalam `firestore.user-management.rules` (jika belum ada).
2. Dalam Rules kategori dan acara sedia ada, benarkan bacaan oleh guru yang ditugaskan untuk kejohanan tersebut. Gunakan `allow read: if isActiveAdmin() || isAssignedTeacher(tournamentId);`. Fail `firestore.event-category.rules.txt` yang disertakan sudah menunjukkan baris tersebut.
3. Dalam Rules rumah sukan, benarkan bacaan oleh Admin atau guru yang ditugaskan: `allow read: if isActiveAdmin() || isAssignedTeacher(tournamentId);`.
4. Tambahkan dua blok dalam `firestore.participant.rules.txt` sebelum catch-all deny-all.
5. Kekalkan semua Rules lain yang telah berjaya digunakan. Jangan menggantikan keseluruhan Rules projek dengan snippet ini.

### Batasan pengesahan v1.0 yang perlu diketahui
- Firestore Rules menguatkuasakan identiti/rumah guru, had maksimum pada kemas kini senarai acara dan akses tetapan.
- Semakan kelayakan tahun lahir/jantina dan pertindihan disiplin dibuat dalam aplikasi JavaScript. Oleh sebab tiada Cloud Functions/backend dipercayai digunakan dalam seni bina semasa, semakan semantik ini belum boleh dianggap kalis manipulasi oleh klien yang diubah suai. Jangan anggap ia perlindungan keselamatan mutlak.
- Jika Admin mengurangkan had di bawah bilangan penyertaan sedia ada, data lama dikekalkan. Guru perlu mengubah penyertaan supaya berada dalam had baharu sebelum kemas kini seterusnya diterima oleh Rules.
- Tiada Firebase Emulator atau ujian langsung terhadap projek Firebase pengguna dijalankan semasa pakej ini dibina. Ujian sintaks JavaScript sahaja telah dibuat.

### Ujian disyorkan
1. Admin buka Pengurusan Peserta bagi satu kejohanan. Pastikan tetapan awal 3 individu / 2 berpasukan diwujudkan.
2. Daftar peserta dengan tahun lahir dan jantina yang layak.
3. Daftarkan 3 acara individu + 2 acara berpasukan; pastikan berjaya.
4. Cuba tambah acara individu keempat dan acara berpasukan ketiga; pastikan ditolak.
5. Cuba daftar dua acara dengan disiplin sama dalam kategori berbeza (contoh 100M-L11 dan 100M-L12); pastikan ditolak.
6. Cuba acara berlainan disiplin dalam kategori berlainan; pastikan dibenarkan jika kategori layak.
7. Login sebagai Guru Sukan; pastikan hanya rumah yang ditugaskan boleh diurus.
8. Ubah had oleh Admin selepas ada peserta berdaftar; pastikan penyertaan lama kekal dan had baharu digunakan untuk kemas kini seterusnya.


## v1.0.2 — Role UI refinement
- Admin view is read-only for participant records and retains participant-rule settings and monitoring.
- Participant registration and event-entry management are shown only to Sports Teachers.
- Tournament selector redesigned with a clearer label, larger selection area, focus state, and responsive styling.


## Participant Management v1.0.3
- Teacher tournament selector now resolves and displays the tournament's full `name` and `year` from the tournament document, rather than showing the access document ID.
- Added CSV participant import for Sports Teachers, automatically assigning each imported row to the teacher's assigned house.
- CSV headers: `NAMA_PENUH,TAHUN_LAHIR,JANTINA`. Gender accepts `L`/`LELAKI`/`MALE` or `P`/`PEREMPUAN`/`FEMALE`.
- Added downloadable CSV template, preview, row validation, and import summary. Invalid rows are skipped; valid rows are saved one at a time.
- The tournament root document must be readable by an assigned teacher so the full tournament name can be retrieved. Add `allow read: if isActiveAdmin() || isAssignedTeacher(tournamentId);` to the tournament root match block.


## Participant Management v1.0.4 — CSV with event selections and event modal
- CSV now includes 8 columns: NAMA_PENUH, TAHUN_LAHIR, JANTINA, INDIVIDU_1, INDIVIDU_2, INDIVIDU_3, BERPASUKAN_1, BERPASUKAN_2.
- Event cells use the exact event `code` from Event & Category Management. Use `-` or blank for unused slots.
- CSV preview validates event code, active status, participant birth-year/gender eligibility, individual/team format, per-type maximums, duplicate codes and same-discipline conflicts.
- Valid CSV rows save participant and event IDs together in the participant document.
- Manual "Urus acara" now opens a dedicated modal dialog with close/cancel/save controls.
- This package does not alter Firestore collection paths or participant document schema; it uses existing individualEventIds and teamEventIds arrays.
- JavaScript syntax and ZIP integrity checked. No live Firebase test was run.


## Participant Management v1.0.5 — Global Uppercase Standard
- Added a shared delegated uppercase handler that covers static and dynamically-rendered text inputs, search/tel/url inputs, textareas and contenteditable fields.
- Converts on input, paste-triggered input, change, blur and composition end; CSS also presents uppercase immediately.
- Technical/authentication fields are excluded: email, password, UID-like fields, hidden fields, numeric/date/time controls and file controls.
- Added service-layer normalization before Firestore writes for tournament names/locations, house names, category names, event names and member display names. Participant names already normalize to uppercase.
- Keeps technical document IDs, tournament IDs, Firebase UIDs, emails, passwords, enum values and machine keys unchanged.
- Carries forward v1.0.4 event-aware CSV import and the manual event-selection modal.
- JavaScript syntax and ZIP integrity checked. No live Firebase/browser test was run.


## Participant Management / Event Management v1.0.6 — Delete event
- Added an Admin-facing PADAM action beside URUS in the event list.
- Requires browser confirmation showing event code, name and category.
- Before permanent deletion, the service checks participant documents for the event ID in `individualEventIds` and `teamEventIds`, plus child `stages` and `results` documents under the event.
- If any reference is found, deletion is blocked and the UI recommends using URUS to disable the event instead.
- Firestore event Rules snippet changes `allow delete` from false to `isActiveAdmin()`. Keep category deletion disabled and retain all other project Rules.
- IMPORTANT: Firestore Rules cannot atomically guarantee that no cross-collection references exist. The reference check is an application-side safeguard; only Admins should have event-delete permission. For stronger integrity, use disable/archive for events that may have been used.
- JavaScript syntax and ZIP integrity checked; no live Firebase/Emulator test was run.


## STORMS360 v1.0.7 — Sidebar Navigation
- Reorganized Admin and Sports Teacher dashboards into a left-side navigation layout.
- Admin modules are shown in a vertical sidebar; the selected module renders in the main workspace.
- Teacher dashboard uses the same sidebar pattern with its available participant module.
- Sidebar is sticky on desktop to remain visible while the main content scrolls.
- On narrow/mobile screens, navigation changes to a horizontally scrollable menu above the workspace.
- Existing module IDs and activation logic are retained.


## STORMS360 v1.0.8 — Compact professional dashboard
- Reduced Dashboard Admin/Guru Sukan title size and vertical spacing.
- Reduced outer dashboard card padding and compacted profile/sidebar spacing.
- Adjusted sidebar width and workspace typography for a denser desktop layout.
- Removed visible Firebase UID from Admin, Teacher, and bootstrap profile displays; UID remains used internally for authentication and Firestore paths.
- Responsive layout remains in place for smaller screens.
- Based on the uploaded v1.0.7 ZIP. No Firestore schema or business logic changed.
- JavaScript syntax and ZIP integrity checked; no live browser/Firebase test performed.


## v1.1.0 — Nombor badan peserta
- Template CSV kini mewajibkan lajur `NO_BADAN` sebagai lajur pertama.
- Guru Sukan menentukan nombor badan sendiri; nombor disimpan sebagai teks supaya sifar di hadapan dikekalkan.
- Import CSV menyemak nombor badan kosong dan menyimpan nombor badan pada rekod peserta.
- Pendaftaran manual turut menyediakan medan nombor badan.
- Senarai peserta dan pratonton import memaparkan nombor badan.

## v1.2.0 — Pengurusan Peserta Simpanan
- Menu baharu dalam Dashboard Guru Sukan: Pengurusan Peserta Simpanan.
- Menggunakan rekod peserta sedia ada; tiada import atau penciptaan peserta baharu.
- Guru Sukan boleh menetapkan acara individu dan berpasukan sebagai simpanan.
- Semakan kelayakan umur/jantina, status acara, pertindihan disiplin dan had penyertaan gabungan utama + simpanan.
- Simpanan disimpan pada dokumen peserta melalui `reserveIndividualEventIds` dan `reserveTeamEventIds`.
- Firestore Rules peserta perlu dikemas kini menggunakan `firestore.participant.rules.txt` sebelum fungsi simpanan digunakan.

## Participant Management v1.3.0 — Permohonan Pengecualian Kategori Umur

### Aliran kerja
- Guru Sukan membuka menu `Permohonan Pengecualian Umur`, memilih peserta berdaftar, acara luar kategori umur, peranan (Utama/Simpanan) dan memberikan sebab permohonan.
- Permohonan disimpan dalam `ageExceptionRequests/{requestId}` dengan status `pending`; ia tidak terus menambah penyertaan pada rekod peserta.
- Admin membuka menu yang sama pada Dashboard Admin untuk menyemak, meluluskan atau menolak permohonan.
- Apabila diluluskan, sistem menambah ID acara ke `individualEventIds` / `teamEventIds` atau medan reserve yang berkaitan. Kemas kini rekod peserta dan status permohonan dibuat menggunakan satu Firestore batch.
- Penolakan memerlukan catatan sebab. Semua permohonan kekal sebagai sejarah; dokumen tidak dipadam.

### Peraturan kelayakan
- Pengecualian ini hanya melonggarkan syarat `eligibleBirthYears`.
- Syarat jantina, status aktif acara/kategori, had maksimum acara individu/berpasukan dan larangan pertindihan disiplin tetap berkuat kuasa.
- Pertindihan disiplin disemak merentas kategori dan merentas status utama/simpanan. Contohnya, peserta yang sudah menyertai 100m U11 tidak boleh memohon 100m U12.
- Permohonan luar umur bagi acara yang sama-sama layak tidak diperlukan; gunakan pendaftaran biasa.
- Peserta yang telah mencapai had acara tidak boleh memohon acara tambahan.

### Firestore
- Koleksi baharu: `schools/SK_ABANG_GESA/tournaments/{tournamentId}/ageExceptionRequests/{requestId}`.
- Tambahkan blok `ageExceptionRequests` daripada `firestore.participant.rules.txt` sebelum catch-all deny-all. Jangan menggantikan keseluruhan Rules projek.
- Rules membenarkan Guru Sukan mencipta dan membaca permohonan untuk rumah yang ditugaskan; hanya Admin boleh mengubah status permohonan.
- Pastikan Rules peserta sedia ada membenarkan Admin mengemas kini empat senarai acara dan medan audit seperti dalam blok `participants` semasa.

### Had dan ujian
- Semakan semantik dibuat dalam klien dan Firestore Rules mengawal identiti/rumah serta hak keputusan. Tanpa Cloud Functions/backend dipercayai, semakan kelayakan tidak boleh dianggap kalis manipulasi oleh klien yang diubah suai.
- Uji sebagai Guru Sukan: hantar permohonan 11 tahun ke acara U12 yang berbeza disiplin; pastikan status Menunggu dan tiada acara ditambah sebelum kelulusan.
- Uji sebagai Admin: luluskan; pastikan acara masuk ke senarai utama/simpanan yang diminta.
- Uji penolakan; pastikan sebab penolakan disimpan dan peserta tidak menerima penyertaan.
- Uji pertindihan 100m U11 → 100m U12; sistem mesti menolak penghantaran.
- Uji had penuh, jantina tidak sepadan, acara tidak aktif dan permohonan berganda.
- JavaScript syntax and ZIP integrity checks are required; live Firebase integration remains subject to user testing.


## Participant Management v1.3.1 — Penapisan Kategori Umur
- Dropdown acara permohonan kini hanya memaparkan kategori yang lebih tinggi daripada kategori umur asal peserta.
- Perbandingan dibuat secara dinamik menggunakan `eligibleBirthYears`: semua tahun lahir yang layak bagi kategori sasaran mesti lebih awal daripada tahun lahir peserta.
- Acara kategori umur sama atau lebih rendah tidak dipaparkan. Penapisan jantina dan status aktif dikekalkan.
- Perubahan ini hanya melibatkan pilihan acara pada UI; aliran penghantaran, semakan dan kelulusan permohonan tidak diubah.


## Participant Management v1.3.2 — Penapisan Disiplin Bertindih
- Dropdown permohonan menapis acara yang disiplin asasnya telah disertai peserta dalam mana-mana senarai utama atau simpanan.
- Penapisan menggunakan kunci disiplin yang sama seperti semakan penghantaran dan kelulusan.
- Permohonan yang masih berstatus pending bagi disiplin yang sama turut dikecualikan daripada dropdown.
- Penapisan kategori umur lebih tinggi dan jantina daripada v1.3.1 dikekalkan.
- Semakan pertindihan pada service penghantaran dan kelulusan kekal sebagai perlindungan kedua.

## Championship Records v1.4.0
- Added Admin-only Pengurusan Rekod Kejohanan at school level, independent of tournamentId.
- Supports individual, relay/team records; track and field; time, distance and points units.
- Supports add/edit/delete, CSV import, and manual Admin review of pending record proposals.
- Editing a record snapshots the previous version to its `history` subcollection.
- Empty event/category combination means no official record exists yet; the first record should be entered/approved by Admin.
- CSV template is `assets/rekod-kejohanan-template.csv`. Legacy columns `REKOD,JENIS,ACARA,KATEGORI,TAHUN,NAMA` are accepted by importer; for reliable CSV import, use simple comma-separated fields and quote values containing commas.
- Added Firestore rules for `championshipRecords`, nested `history`, and `recordProposals`. Full merged Rules are in `firestore.rules.updated.txt`.
- Participant Rules now permit reserve event arrays and enforce combined main+reserve ceilings.
- No live Firebase deployment or emulator test was performed. Admin must publish the updated Rules in Firebase Console before testing this module.


## v1.4.1 – Kemas Kini Reka Bentuk Tindakan Rekod
- Menyeragamkan butang Tambah Rekod, Import CSV dan Muat Turun Templat CSV.
- Menggunakan tinggi, jarak, ikon dan gaya visual yang konsisten serta susun atur responsif.



## v1.6.0 — Pengurusan Pasukan Relay Pukal dan kemasan pemilih kejohanan

Versi ini menambah mod **Pengurusan Pukal** pada modul Pengurusan Pasukan Relay. Admin boleh melihat semua acara Trek / Berpasukan aktif mengikut kategori, dengan ruang pembentukan pasukan bagi setiap rumah sukan. Ahli utama dan simpanan boleh dipilih pada kad masing-masing, kemudian disimpan sebagai draf atau disahkan secara pukal. Mod pembentukan satu pasukan dikekalkan untuk pembetulan terpilih.

- Pasukan sedia ada dipaparkan dengan pilihan ahli yang telah disimpan.
- Pasukan berstatus disahkan dikunci dalam paparan pukal; Admin perlu menggunakan **Buka Semula** daripada senarai pasukan sebelum mengubahnya.
- Operasi pukal diproses satu demi satu. Jika ada kegagalan, sistem melaporkan pasukan yang berjaya dan yang gagal supaya Admin boleh membetulkan isu tanpa menganggap keseluruhan proses berjaya.
- Pemilih kejohanan dikemas kini dengan gaya medan yang lebih jelas, tinggi konsisten, ikon dropdown dan petunjuk ringkas.
- Tiada perubahan pada struktur pendaftaran peserta atau koleksi Firestore sedia ada. Koleksi `relayTeams` yang digunakan sejak v1.5.0 dikekalkan.

**Nota:** Pengesahan pukal bukan transaksi atomik Firestore. Jika sambungan atau validasi gagal di tengah proses, sebahagian pasukan mungkin telah berjaya disimpan; semak mesej keputusan sebelum mengulangi tindakan. Penjanaan saringan dan lorong relay masih fasa berasingan.

## v1.5.0 — Pengurusan Pasukan Relay (Admin)

Modul baharu ini menambah menu **Pengurusan Pasukan Relay** untuk Admin sahaja. Guru Sukan terus mendaftarkan ahli utama dan ahli simpanan secara individu seperti aliran sedia ada. Admin kemudian memilih acara relay dan rumah sukan, membentuk pasukan daripada peserta yang telah didaftarkan, menyimpan draf atau mengesahkan pasukan. Pasukan yang disahkan boleh dibuka semula oleh Admin sebelum dikemaskini.

### Pengesahan peserta
- Acara mesti aktif dan mempunyai `format: "relay"`.
- Peserta mesti aktif, daripada rumah yang dipilih, memenuhi kategori umur/jantina, dan telah didaftarkan dalam `teamEventIds` (ahli utama) atau `reserveTeamEventIds` (simpanan).
- Ahli utama dan simpanan tidak boleh bertindih.
- Peserta tidak boleh digunakan dalam pasukan rumah lain bagi acara yang sama.
- Satu dokumen pasukan bagi setiap kombinasi acara dan rumah (`{eventId}__{houseId}`).
- Bilangan ahli tidak dihadkan secara tetap dalam v1.5.0 kerana komposisi rasmi belum ditetapkan.

### Firestore
Pasukan disimpan di `schools/SK_ABANG_GESA/tournaments/{tournamentId}/relayTeams/{teamId}`. Rules penuh dalam `firestore.rules.updated.txt` telah ditambah dengan akses Admin sahaja untuk koleksi ini. Jika Rules semasa projek Firebase anda berbeza daripada fail penuh dalam pakej ini, jangan gantikan keseluruhan Rules secara membuta tuli; gabungkan blok `relayTeams` ke dalam rules semasa sebelum Publish.

### Nota skop
v1.5.0 hanya membina dan mengesahkan pasukan. Penjanaan saringan/lorong relay belum disambungkan kepada modul ini. Pasukan yang disahkan akan menjadi sumber entri relay untuk fasa penjanaan saringan seterusnya.


## v1.11.21 — Pembaikan kebenaran bacaan imbasan Reset

Rujuk `README_v1.11.21_RESET_SCAN_READ_PERMISSION_FIX.md`. Kebenaran bacaan Admin aktif ditambah untuk `events/{eventId}/stages`, `events/{eventId}/results` dan `finalEventGenerations/{eventId}/decisionSessions`. Mesej ralat imbasan kini menyertakan laluan Firestore yang gagal. Skop `recordProposals` v1.11.20 dikekalkan.


## v1.11.22 — Reset Delete Authorization Fix
Rujuk `README_v1.11.22_RESET_DELETE_AUTHORIZATION_FIX.md` sebelum menerbitkan Firestore Rules dan menggunakan modul pembersihan data dummy.


## v1.11.23 — Reset Auth Import Fix
Membaiki import `auth` dalam `core/reset-service.js` dengan mengambil `auth` terus daripada `core/firebase.js`. Rujuk `README_v1.11.23_RESET_AUTH_IMPORT_FIX.md`.
