import { initGlobalUppercase } from "./uppercase.js";
import { login, logout, observeAuth } from "./auth.js";
import { getMemberProfile, listMemberProfiles, createBootstrapAdminProfile, createTeacherProfile, updateTeacherProfile } from "./profile-service.js";
import { isBootstrapAdmin } from "./constants.js";
import { INITIAL_TEACHER_UIDS } from "./teacher-registry.js";
import { renderHouseManagement } from "./house-ui.js";
import { renderTournamentManagement } from "./tournament-ui.js";
import { renderEventCategoryManagement } from "./event-category-ui.js";
import { renderParticipantManagement } from "./participant-ui.js";
import { renderReserveManagement } from "./reserve-ui.js";
import { renderAgeExceptionManagement } from "./age-exception-ui.js";
import { renderChampionshipRecordManagement } from "./championship-record-ui.js";
import { renderRelayTeamManagement } from "./relay-team-ui.js";
import { renderFinalEventManagement } from "./final-event-ui.js";
import { renderPrintFormManagement } from "./print-form-ui.js";
import { renderDecisionManagement } from "./decision-ui.js";
import { renderAwardManagement } from "./award-ui.js";
import { renderChampionshipAnalysis } from "./analysis-ui.js";
import { renderTournamentReset } from "./reset-ui.js";

initGlobalUppercase();

const loginForm = document.getElementById("login-form");
const loginButton = document.getElementById("login-button");
const messagePanel = document.getElementById("message-panel");
const profilePanel = document.getElementById("profile-panel");
const title = document.getElementById("view-title");
const intro = document.getElementById("view-intro");

function showMessage(message, type = "info") {
  messagePanel.hidden = false;
  messagePanel.className = `message-panel ${type}`;
  messagePanel.textContent = message;
}
function clearMessage() {
  messagePanel.hidden = true;
  messagePanel.textContent = "";
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}
function friendlyError(error) {
  if (error?.code === "permission-denied") return "Firestore menolak operasi. Semak sama ada Rules User Management telah diterbitkan.";
  if (error?.code === "already-exists") return "Profil dengan UID ini sudah wujud.";
  if (error?.code === "auth/invalid-credential") return "E-mel atau kata laluan tidak tepat.";
  if (error?.code === "auth/too-many-requests") return "Terlalu banyak percubaan. Cuba lagi kemudian.";
  return error?.message || "Operasi tidak berjaya. Sila semak Console browser.";
}
function showLogin() {
  title.textContent = "Log Masuk";
  intro.textContent = "Akses sistem pengurusan kejohanan.";
  loginForm.hidden = false;
  profilePanel.hidden = true;
  clearMessage();
}
function showBootstrap(user) {
  loginForm.hidden = true;
  profilePanel.hidden = false;
  title.textContent = "First-Time Setup Admin";
  intro.textContent = "UID ini dikenal pasti sebagai salah satu daripada dua Admin permulaan yang dibenarkan.";
  profilePanel.innerHTML = `
    <div class="profile-summary">
      <span class="role-chip">ADMIN BOOTSTRAP</span>
      <p>Akaun Firebase berjaya disahkan, tetapi profil Firestore belum diwujudkan.</p>
      <label for="admin-name">Nama paparan Admin</label>
      <input id="admin-name" type="text" maxlength="100" placeholder="Masukkan nama Admin" required>
      <button class="primary-button" id="setup-button" type="button">WUJUDKAN PROFIL ADMIN</button>
      <button class="text-button" id="cancel-button" type="button">BATAL / LOG KELUAR</button>
    </div>`;
  document.getElementById("setup-button").addEventListener("click", async () => {
    const button = document.getElementById("setup-button");
    button.disabled = true;
    try {
      await createBootstrapAdminProfile(user, document.getElementById("admin-name").value);
      const profile = await getMemberProfile(user.uid);
      await showProfile(user, profile);
      showMessage("Profil Admin berjaya diwujudkan.", "success");
    } catch (error) {
      button.disabled = false;
      showMessage(friendlyError(error), "error");
    }
  });
  document.getElementById("cancel-button").addEventListener("click", () => logout());
}

async function renderAdminUsers() {
  const profiles = await listMemberProfiles();
  const teachers = profiles.filter(p => p.role === "teacher");
  const existing = new Set(teachers.map(p => p.uid));
  const pending = INITIAL_TEACHER_UIDS.filter(uid => !existing.has(uid));

  const rows = teachers.map(p => `
    <tr>
      <td><strong>${escapeHtml(p.displayName || "Tanpa nama")}</strong><small>${escapeHtml(p.uid)}</small></td>
      <td>${escapeHtml(p.status)}</td>
      <td><span class="muted">Mengikut kejohanan</span></td>
      <td><button class="small-button" data-edit="${escapeHtml(p.uid)}">Urus</button></td>
    </tr>`).join("");

  const pendingRows = pending.map((uid, i) => `
    <div class="pending-user">
      <div><strong>UID Guru Sukan ${i + 1}</strong><small>${escapeHtml(uid)}</small></div>
      <label>Nama guru
        <input data-name-for="${escapeHtml(uid)}" type="text" maxlength="100" placeholder="Masukkan nama guru">
      </label>
      <button class="small-button" data-provision="${escapeHtml(uid)}">Daftar profil</button>
    </div>`).join("");

  const mount = document.getElementById("admin-users-mount");
  if (!mount) throw new Error("Ruang Pengurusan Pengguna tidak ditemui.");
  mount.innerHTML = `
    <section class="user-management">
      <div class="section-heading">
        <div><span class="role-chip">PENGURUSAN PENGGUNA</span><h2>Guru Sukan</h2>
        <p class="muted">Profil guru didaftarkan di Firestore. Akaun login sedia ada dalam Firebase Authentication tidak dicipta semula.</p></div>
        <button class="secondary-button" id="refresh-users">MUAT SEMULA</button>
      </div>
      <h3>Profil berdaftar (${teachers.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>Pengguna</th><th>Status</th><th>Penugasan rumah</th><th>Tindakan</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Belum ada profil Guru Sukan.</td></tr>'}</tbody></table></div>
      <h3>Enam UID Guru Sukan yang telah diberikan</h3>
      <p class="muted">Daftarkan satu demi satu. Nama boleh dikemaskini kemudian. Rumah sukan belum ditetapkan dalam langkah ini.</p>
      ${pendingRows || '<p class="success-text">Kesemua enam UID awal sudah mempunyai profil.</p>'}
      <h3>Tambah akaun Guru Sukan lain</h3>
      <div class="add-user-grid">
        <label>UID Firebase Authentication<input id="new-teacher-uid" type="text" placeholder="Tampal UID akaun sedia ada"></label>
        <label>Nama paparan<input id="new-teacher-name" type="text" maxlength="100" placeholder="Nama guru"></label>
        <button class="primary-button" id="add-teacher">TAMBAH PROFIL</button>
      </div>
      <div id="edit-user-area"></div>
    </section>`;

  document.getElementById("refresh-users").addEventListener("click", () => renderAdminUsers().catch(e => showMessage(friendlyError(e), "error")));
  document.querySelectorAll("[data-provision]").forEach(button => button.addEventListener("click", async () => {
    const uid = button.dataset.provision;
    const name = document.querySelector(`[data-name-for="${CSS.escape(uid)}"]`).value.trim();
    button.disabled = true;
    try { await createTeacherProfile(uid, name); showMessage("Profil Guru Sukan berjaya didaftarkan.", "success"); await renderAdminUsers(); }
    catch (e) { button.disabled = false; showMessage(friendlyError(e), "error"); }
  }));
  document.getElementById("add-teacher").addEventListener("click", async () => {
    const button = document.getElementById("add-teacher");
    button.disabled = true;
    try {
      await createTeacherProfile(document.getElementById("new-teacher-uid").value, document.getElementById("new-teacher-name").value);
      showMessage("Profil Guru Sukan baharu berjaya ditambah.", "success");
      await renderAdminUsers();
    } catch (e) { button.disabled = false; showMessage(friendlyError(e), "error"); }
  });
  document.querySelectorAll("[data-edit]").forEach(button => button.addEventListener("click", async () => {
    const uid = button.dataset.edit;
    const profile = teachers.find(p => p.uid === uid);
    const area = document.getElementById("edit-user-area");
    area.innerHTML = `
      <div class="edit-card">
        <h3>Kemaskini ${escapeHtml(profile.displayName || "Guru Sukan")}</h3>
        <p class="uid-line">${escapeHtml(uid)}</p>
        <label>Nama paparan<input id="edit-name" value="${escapeHtml(profile.displayName || "")}" maxlength="100"></label>
        <label>Status akaun<select id="edit-status"><option value="active" ${profile.status === "active" ? "selected" : ""}>Aktif</option><option value="disabled" ${profile.status === "disabled" ? "selected" : ""}>Tidak aktif</option></select></label>
        <p class="muted">Penugasan rumah sukan tidak diubah melalui profil pengguna. Tetapkan guru kepada rumah melalui menu Pengurusan Rumah Sukan bagi setiap kejohanan. Peranan teacher tidak boleh diubah melalui borang ini.</p>
        <button class="primary-button" id="save-teacher">SIMPAN PERUBAHAN</button>
      </div>`;
    document.getElementById("save-teacher").addEventListener("click", async () => {
      const save = document.getElementById("save-teacher");
      save.disabled = true;
      try {
        await updateTeacherProfile(uid, {
          displayName: document.getElementById("edit-name").value,
          status: document.getElementById("edit-status").value
        });
        showMessage("Profil Guru Sukan berjaya dikemaskini.", "success");
        await renderAdminUsers();
      } catch (e) { save.disabled = false; showMessage(friendlyError(e), "error"); }
    });
  }));
}

async function showProfile(user, profile) {
  loginForm.hidden = true;
  profilePanel.hidden = false;
  title.textContent = profile.role === "admin" ? "Dashboard Admin" : "Dashboard Guru Sukan";
  title.classList.add("dashboard-title");
  intro.textContent = `Selamat datang, ${profile.displayName || "Pengguna STORMS360"}.`;
  if (profile.role === "admin") {
    profilePanel.innerHTML = `<div class="dashboard-layout">
      <aside class="dashboard-sidebar">
        <div class="sidebar-brand"><span class="role-chip">ADMIN</span><h2>${escapeHtml(profile.displayName || "Admin")}</h2>
          <p>${escapeHtml(user.email || "")}</p>
        </div>
        <nav class="module-nav" aria-label="Menu Admin">
          <div class="nav-group-title">PENGURUSAN</div>
          <button class="small-button active" id="nav-tournaments" type="button"><span class="nav-icon">▦</span>Pengurusan Kejohanan</button>
          <button class="small-button" id="nav-users" type="button"><span class="nav-icon">♙</span>Pengurusan Pengguna</button>
          <button class="small-button" id="nav-houses" type="button"><span class="nav-icon">⌂</span>Pengurusan Rumah Sukan</button>
          <button class="small-button" id="nav-participants" type="button"><span class="nav-icon">♧</span>Pengurusan Peserta</button>
          <button class="small-button" id="nav-records" type="button"><span class="nav-icon">🏆</span>Pengurusan Rekod Kejohanan</button>
          <button class="small-button" id="nav-events" type="button"><span class="nav-icon">⚑</span>Kategori & Acara</button>
          <button class="small-button" id="nav-relay-teams" type="button"><span class="nav-icon">⇄</span>Pengurusan Pasukan Relay</button>
          <button class="small-button" id="nav-age-exceptions" type="button"><span class="nav-icon">⚖</span>Pengurusan Pengecualian Umur</button>
          <button class="small-button" id="nav-awards" type="button"><span class="nav-icon">🏆</span>Johan & Anugerah</button>
          <div class="nav-group-title">PENGURUSAN ACARA</div>
          <button class="small-button" id="nav-heats" type="button"><span class="nav-icon">🏃</span>Jana Saringan <span class="role-chip">AKAN DATANG</span></button>
          <button class="small-button" id="nav-final-events" type="button"><span class="nav-icon">🏁</span>Jana Acara Akhir</button>
          <button class="small-button" id="nav-print-forms" type="button"><span class="nav-icon">🖨</span>Cetak Borang</button>
          <div class="nav-group-title">KEPUTUSAN & ANALISA</div>
          <button class="small-button" id="nav-decisions" type="button"><span class="nav-icon">📋</span>Keputusan</button>
          <button class="small-button" id="nav-analysis" type="button"><span class="nav-icon">📊</span>Analisa Kejohanan</button>
          <div class="nav-group-title">PENYELENGGARAAN</div>
          <button class="small-button" id="nav-reset" type="button"><span class="nav-icon">♻</span>Reset Data Kejohanan</button>
        </nav>
        <button class="secondary-button sidebar-logout" id="logout-button">LOG KELUAR</button>
      </aside>
      <div class="dashboard-workspace">
        <section id="admin-tournaments-view"><div id="admin-tournaments-mount"></div></section>
        <section id="admin-users-view" hidden><div id="admin-users-mount"></div></section>
        <section id="admin-houses-view" hidden><div id="admin-houses-mount"></div></section>
        <section id="admin-events-view" hidden><div id="admin-events-mount"></div></section>
        <section id="admin-participants-view" hidden><div id="admin-participants-mount"></div></section>
        <section id="admin-age-exceptions-view" hidden><div id="admin-age-exceptions-mount"></div></section>
        <section id="admin-records-view" hidden><div id="admin-records-mount"></div></section>
        <section id="admin-relay-teams-view" hidden><div id="admin-relay-teams-mount"></div></section>
        <section id="admin-final-events-view" hidden><div id="admin-final-events-mount"></div></section>
        <section id="admin-print-forms-view" hidden><div id="admin-print-forms-mount"></div></section>
        <section id="admin-decisions-view" hidden><div id="admin-decisions-mount"></div></section>
        <section id="admin-awards-view" hidden><div id="admin-awards-mount"></div></section>
        <section id="admin-analysis-view" hidden><div id="admin-analysis-mount"></div></section>
        <section id="admin-reset-view" hidden><div id="admin-reset-mount"></div></section>
        <section id="admin-heats-view" hidden><div class="record-management"><div class="section-heading"><div><span class="role-chip">MODUL ADMIN</span><h2>Jana Saringan</h2><p class="muted">Modul ini disediakan untuk fasa pembangunan seterusnya.</p></div><span class="role-chip">AKAN DATANG</span></div><div class="pm-admin-note"><strong>Belum diaktifkan</strong><span>Fungsi penjanaan saringan, pembahagian peserta mengikut heat, kelayakan ke acara akhir dan pengesahan Admin akan dibangunkan kemudian. Buat masa ini, gunakan menu Jana Acara Akhir untuk acara yang tidak memerlukan saringan.</span></div></div></section>
      </div>
    </div>`;
    const tournamentsView = document.getElementById("admin-tournaments-view");
    const usersView = document.getElementById("admin-users-view");
    const housesView = document.getElementById("admin-houses-view");
    const eventsView = document.getElementById("admin-events-view");
    const participantsView = document.getElementById("admin-participants-view");
    const ageExceptionsView = document.getElementById("admin-age-exceptions-view");
    const recordsView = document.getElementById("admin-records-view");
    const relayTeamsView = document.getElementById("admin-relay-teams-view");
    const finalEventsView = document.getElementById("admin-final-events-view");
    const heatsView = document.getElementById("admin-heats-view");
    const printFormsView = document.getElementById("admin-print-forms-view");
    const decisionsView = document.getElementById("admin-decisions-view");
    const awardsView = document.getElementById("admin-awards-view");
    const analysisView = document.getElementById("admin-analysis-view");
    const resetView = document.getElementById("admin-reset-view");
    const tournamentsNav = document.getElementById("nav-tournaments");
    const usersNav = document.getElementById("nav-users");
    const housesNav = document.getElementById("nav-houses");
    const eventsNav = document.getElementById("nav-events");
    const participantsNav = document.getElementById("nav-participants");
    const ageExceptionsNav = document.getElementById("nav-age-exceptions");
    const recordsNav = document.getElementById("nav-records");
    const relayTeamsNav = document.getElementById("nav-relay-teams");
    const finalEventsNav = document.getElementById("nav-final-events");
    const heatsNav = document.getElementById("nav-heats");
    const printFormsNav = document.getElementById("nav-print-forms");
    const decisionsNav = document.getElementById("nav-decisions");
    const awardsNav = document.getElementById("nav-awards");
    const analysisNav = document.getElementById("nav-analysis");
    const resetNav = document.getElementById("nav-reset");
    const activate = (view, nav) => {
      [tournamentsView, usersView, housesView, eventsView, participantsView, ageExceptionsView, recordsView, relayTeamsView, finalEventsView, heatsView, printFormsView, decisionsView, awardsView, analysisView, resetView].forEach(v => v.hidden = v !== view);
      [tournamentsNav, usersNav, housesNav, eventsNav, participantsNav, ageExceptionsNav, recordsNav, relayTeamsNav, finalEventsNav, heatsNav, printFormsNav, decisionsNav, awardsNav, analysisNav, resetNav].forEach(n => n.classList.toggle("active", n === nav));
    };
    const tournamentMount = document.getElementById("admin-tournaments-mount");
    await renderTournamentManagement(tournamentMount, showMessage, user.uid);
    tournamentsNav.addEventListener("click", () => activate(tournamentsView, tournamentsNav));
    usersNav.addEventListener("click", async () => {
      activate(usersView, usersNav);
      if (!document.getElementById("admin-users-mount").dataset.initialized) {
        await renderAdminUsers();
        document.getElementById("admin-users-mount").dataset.initialized = "true";
      }
    });
    housesNav.addEventListener("click", async () => {
      activate(housesView, housesNav);
      const mount = document.getElementById("admin-houses-mount");
      if (!mount.dataset.initialized) {
        await renderHouseManagement(mount, showMessage);
        mount.dataset.initialized = "true";
      }
    });
    eventsNav.addEventListener("click", async () => {
      activate(eventsView, eventsNav);
      const mount = document.getElementById("admin-events-mount");
      if (!mount.dataset.initialized) {
        await renderEventCategoryManagement(mount, showMessage);
        mount.dataset.initialized = "true";
      }
    });
    participantsNav.addEventListener("click", async () => {
      activate(participantsView, participantsNav);
      const mount = document.getElementById("admin-participants-mount");
      if (!mount.dataset.initialized) {
        await renderParticipantManagement(mount, showMessage, user, profile);
        mount.dataset.initialized = "true";
      }
    });
    ageExceptionsNav.addEventListener("click", async () => {
      activate(ageExceptionsView, ageExceptionsNav);
      const mount = document.getElementById("admin-age-exceptions-mount");
      if (!mount.dataset.initialized) {
        await renderAgeExceptionManagement(mount, showMessage, user, "admin");
        mount.dataset.initialized = "true";
      }
    });
    recordsNav.addEventListener("click", async () => {
      activate(recordsView, recordsNav);
      const mount = document.getElementById("admin-records-mount");
      if (!mount.dataset.initialized) {
        await renderChampionshipRecordManagement(mount, showMessage, user);
        mount.dataset.initialized = "true";
      }
    });
    relayTeamsNav.addEventListener("click", async () => {
      activate(relayTeamsView, relayTeamsNav);
      const mount = document.getElementById("admin-relay-teams-mount");
      if (!mount.dataset.initialized) {
        await renderRelayTeamManagement(mount, showMessage, user);
        mount.dataset.initialized = "true";
      }
    });
    finalEventsNav.addEventListener("click", async () => {
      activate(finalEventsView, finalEventsNav);
      const mount = document.getElementById("admin-final-events-mount");
      if (!mount.dataset.initialized) {
        await renderFinalEventManagement(mount, showMessage, user);
        mount.dataset.initialized = "true";
      }
    });
    heatsNav.addEventListener("click", () => activate(heatsView, heatsNav));
    printFormsNav.addEventListener("click", async () => {
      activate(printFormsView, printFormsNav);
      const mount = document.getElementById("admin-print-forms-mount");
      if (!mount.dataset.initialized) { await renderPrintFormManagement(mount, showMessage); mount.dataset.initialized = "true"; }
    });
    decisionsNav.addEventListener("click", async () => {
      activate(decisionsView, decisionsNav);
      const mount = document.getElementById("admin-decisions-mount");
      if (!mount.dataset.initialized) { await renderDecisionManagement(mount, showMessage, user); mount.dataset.initialized = "true"; }
    });
    awardsNav.addEventListener("click", async () => {
      activate(awardsView, awardsNav);
      const mount = document.getElementById("admin-awards-mount");
      if (!mount.dataset.initialized) { await renderAwardManagement(mount, showMessage, user); mount.dataset.initialized = "true"; }
    });
    analysisNav.addEventListener("click", async () => {
      activate(analysisView, analysisNav);
      const mount = document.getElementById("admin-analysis-mount");
      if (!mount.dataset.initialized) { await renderChampionshipAnalysis(mount, showMessage); mount.dataset.initialized = "true"; }
    });
    resetNav.addEventListener("click", async () => {
      activate(resetView, resetNav);
      const mount = document.getElementById("admin-reset-mount");
      await renderTournamentReset(mount, showMessage, { ...user, role: profile.role });
    });
    document.getElementById("logout-button").addEventListener("click", async () => { await logout(); });
  } else {
    profilePanel.innerHTML = `<div class="dashboard-layout teacher-layout">
      <aside class="dashboard-sidebar">
        <div class="sidebar-brand">
          <span class="role-chip">GURU SUKAN</span><h2>${escapeHtml(profile.displayName || "Guru Sukan")}</h2>
          <p>${escapeHtml(user.email || "")}</p>
          <p class="sidebar-status">Status akaun: <strong>${escapeHtml(profile.status)}</strong></p>
        </div>
        <nav class="module-nav" aria-label="Menu Guru Sukan">
          <button class="small-button active" id="nav-teacher-participants" type="button"><span class="nav-icon">♧</span>Pengurusan Peserta</button>
          <button class="small-button" id="nav-teacher-reserves" type="button"><span class="nav-icon">♙</span>Pengurusan Peserta Simpanan</button>
          <button class="small-button" id="nav-teacher-age-exceptions" type="button"><span class="nav-icon">⚖</span>Permohonan Pengecualian Umur</button>
        </nav>
        <button class="secondary-button sidebar-logout" id="logout-button">LOG KELUAR</button>
      </aside>
      <div class="dashboard-workspace">
        <section id="teacher-participants-view"><div id="teacher-participants-mount"></div></section>
        <section id="teacher-reserves-view" hidden><div id="teacher-reserves-mount"></div></section>
        <section id="teacher-age-exceptions-view" hidden><div id="teacher-age-exceptions-mount"></div></section>
      </div>
    </div>`;
    const teacherParticipantsView=document.getElementById("teacher-participants-view");
    const teacherReservesView=document.getElementById("teacher-reserves-view");
    const teacherAgeExceptionsView=document.getElementById("teacher-age-exceptions-view");
    const teacherParticipantsNav=document.getElementById("nav-teacher-participants");
    const teacherReservesNav=document.getElementById("nav-teacher-reserves");
    const teacherAgeExceptionsNav=document.getElementById("nav-teacher-age-exceptions");
    await renderParticipantManagement(document.getElementById("teacher-participants-mount"), showMessage, user, profile);
    let reservesInitialized=false;
    teacherParticipantsNav.addEventListener("click",()=>{
      teacherParticipantsView.hidden=false; teacherReservesView.hidden=true; teacherAgeExceptionsView.hidden=true;
      teacherParticipantsNav.classList.add("active"); teacherReservesNav.classList.remove("active"); teacherAgeExceptionsNav.classList.remove("active");
    });
    teacherReservesNav.addEventListener("click",async()=>{
      teacherParticipantsView.hidden=true; teacherReservesView.hidden=false; teacherAgeExceptionsView.hidden=true;
      teacherParticipantsNav.classList.remove("active"); teacherReservesNav.classList.add("active"); teacherAgeExceptionsNav.classList.remove("active");
      if(!reservesInitialized){
        try{await renderReserveManagement(document.getElementById("teacher-reserves-mount"),showMessage,user);reservesInitialized=true;}
        catch(error){showMessage(friendlyError(error),"error");}
      }
    });
    let ageExceptionsInitialized=false;
    teacherAgeExceptionsNav.addEventListener("click",async()=>{
      teacherParticipantsView.hidden=true; teacherReservesView.hidden=true; teacherAgeExceptionsView.hidden=false;
      teacherParticipantsNav.classList.remove("active"); teacherReservesNav.classList.remove("active"); teacherAgeExceptionsNav.classList.add("active");
      if(!ageExceptionsInitialized){
        try{await renderAgeExceptionManagement(document.getElementById("teacher-age-exceptions-mount"),showMessage,user,"teacher");ageExceptionsInitialized=true;}
        catch(error){showMessage(friendlyError(error),"error");}
      }
    });
    document.getElementById("logout-button").addEventListener("click", async () => { await logout(); });
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault(); clearMessage();
  loginButton.disabled = true; loginButton.textContent = "SEDANG LOG MASUK…";
  try {
    await login(document.getElementById("email").value.trim(), document.getElementById("password").value);
  } catch (error) { showMessage(friendlyError(error), "error"); }
  finally { loginButton.disabled = false; loginButton.textContent = "LOG MASUK"; }
});

observeAuth(async user => {
  if (!user) { showLogin(); return; }
  loginForm.hidden = true;
  title.textContent = "Mengesahkan akaun…";
  intro.textContent = "Menyemak profil dan kebenaran pengguna.";
  try {
    const profile = await getMemberProfile(user.uid);
    if (!profile) {
      if (isBootstrapAdmin(user.uid)) showBootstrap(user);
      else { await logout(); showLogin(); showMessage("Akaun Authentication wujud tetapi belum didaftarkan dalam STORMS360. Sila hubungi Admin.", "error"); }
      return;
    }
    if (profile.status !== "active" || !["admin", "teacher"].includes(profile.role)) {
      await logout(); showLogin(); showMessage("Akaun STORMS360 tidak aktif atau peranannya tidak sah.", "error"); return;
    }
    await showProfile(user, profile);
  } catch (error) { showLogin(); showMessage(friendlyError(error), "error"); }
});
