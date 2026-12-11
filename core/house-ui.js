import {
  listHouses, listAssignments, listTeachers, saveHouse, deleteHouse,
  assignTeacher, unassignTeacher, confirmHouseSetup
} from "./house-service.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
})[ch]);

export async function renderHouseManagement(container, notify) {
  container.innerHTML = `
    <section class="user-management">
      <div class="section-heading">
        <div><span class="role-chip">PENGURUSAN KEJOHANAN</span>
          <h2>Rumah Sukan</h2>
          <p class="muted">Rumah dan penempatan guru disimpan secara berasingan bagi setiap kejohanan.</p>
        </div>
      </div>
      <div class="add-user-grid">
        <label>ID Kejohanan<input id="hm-tournament" placeholder="Contoh: olahraga-2027"></label>
        <button class="primary-button" id="hm-load">BUKA KEJOHANAN</button>
      </div>
      <div id="hm-workspace"></div>
    </section>`;
  const loadBtn = container.querySelector("#hm-load");
  loadBtn.addEventListener("click", async () => {
    const tournamentId = container.querySelector("#hm-tournament").value.trim();
    if (!tournamentId) { notify("Masukkan ID kejohanan.", "error"); return; }
    try { await renderWorkspace(container.querySelector("#hm-workspace"), tournamentId, notify); }
    catch (e) { notify(e.message, "error"); }
  });
}

async function renderWorkspace(host, tournamentId, notify) {
  const [houses, assignments, teachers] = await Promise.all([
    listHouses(tournamentId), listAssignments(tournamentId), listTeachers()
  ]);
  const activeHouses = houses.filter(h => h.status !== "disabled");
  const assignedHouseIds = new Set(assignments.map(a => a.houseId));
  const assignedTeacherUids = new Set(assignments.map(a => a.teacherUid));
  const missing = activeHouses.filter(h => !assignedHouseIds.has(h.id));
  const rows = houses.map(h => {
    const a = assignments.find(x => x.houseId === h.id);
    const t = teachers.find(x => x.uid === a?.teacherUid);
    return `<tr>
      <td><span class="house-swatch" style="background:${/^#[0-9a-fA-F]{6}$/.test(h.color || "") ? h.color : "#94a3b8"}"></span><strong>${esc(h.name)}</strong><small>${esc(h.id)}</small></td>
      <td>${esc(h.status || "active")}</td>
      <td>${a ? `${esc(t?.displayName || a.teacherUid)}<small>${esc(a.teacherUid)}</small>` : '<span class="muted">Belum ditugaskan</span>'}</td>
      <td>${a ? `<button class="small-button" data-unassign="${esc(h.id)}" data-teacher="${esc(a.teacherUid)}">Nyah-tugas</button>` : `<select data-teacher-for="${esc(h.id)}"><option value="">Pilih guru aktif</option>${teachers.filter(t => !assignedTeacherUids.has(t.uid)).map(t => `<option value="${esc(t.uid)}">${esc(t.displayName)} — ${esc(t.uid.slice(0,8))}</option>`).join("")}</select><button class="small-button" data-assign="${esc(h.id)}">Tugaskan</button>`}</td>
    </tr>`;
  }).join("");

  host.innerHTML = `
    <div id="hm-feedback" class="message-panel" hidden aria-live="polite"></div>
    <div class="house-summary">
      <div><strong>${activeHouses.length}</strong><span>Rumah aktif</span></div>
      <div><strong>${assignments.length}</strong><span>Penugasan</span></div>
      <div><strong>${missing.length}</strong><span>Belum ada guru</span></div>
    </div>
    <h3>Tambah rumah sukan</h3>
    <div class="add-user-grid house-form">
      <label>ID rumah<input id="hm-house-id" placeholder="merah"></label>
      <label>Nama rumah<input id="hm-house-name" placeholder="Rumah Merah"></label>
      <label>Warna rumah<input id="hm-house-color" type="color" value="#dc2626"></label>
      <button class="primary-button" id="hm-add-house">TAMBAH RUMAH</button>
    </div>
    <h3>Senarai rumah dan penempatan guru</h3>
    <div class="table-wrap"><table><thead><tr><th>Rumah</th><th>Status</th><th>Guru bertanggungjawab</th><th>Tindakan</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Belum ada rumah sukan untuk kejohanan ini.</td></tr>'}</tbody></table></div>
    <div class="house-actions">
      <button class="secondary-button" id="hm-confirm">SAHKAN TETAPAN RUMAH SUKAN</button>
      <p class="muted">Pengesahan hanya dibenarkan apabila setiap rumah aktif mempunyai tepat seorang guru dan setiap guru hanya mengurus satu rumah bagi kejohanan ini.</p>
    </div>`;

  host.querySelector("#hm-add-house").addEventListener("click", async () => {
    try {
      await saveHouse(tournamentId, {
        id: host.querySelector("#hm-house-id").value,
        name: host.querySelector("#hm-house-name").value,
        color: host.querySelector("#hm-house-color").value
      });
      notify("Rumah sukan berjaya ditambah.", "success");
      await renderWorkspace(host, tournamentId, notify);
    } catch (e) { notify(e.message, "error"); }
  });
  host.querySelectorAll("[data-assign]").forEach(btn => btn.addEventListener("click", async () => {
    const houseId = btn.dataset.assign;
    const teacherUid = host.querySelector(`[data-teacher-for="${CSS.escape(houseId)}"]`).value;
    try {
      if (!teacherUid) throw new Error("Pilih seorang Guru Sukan dahulu.");
      await assignTeacher(tournamentId, houseId, teacherUid);
      notify("Guru Sukan berjaya ditugaskan.", "success");
      await renderWorkspace(host, tournamentId, notify);
    } catch (e) { notify(e.message, "error"); }
  }));
  host.querySelectorAll("[data-unassign]").forEach(btn => btn.addEventListener("click", async () => {
    try {
      await unassignTeacher(tournamentId, btn.dataset.unassign, btn.dataset.teacher);
      notify("Penugasan Guru Sukan telah dibatalkan.", "success");
      await renderWorkspace(host, tournamentId, notify);
    } catch (e) { notify(e.message, "error"); }
  }));
  host.querySelector("#hm-confirm").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const feedback = (message, type) => {
      const panel = host.querySelector("#hm-feedback");
      if (panel) {
        panel.hidden = false;
        panel.className = `message-panel ${type}`;
        panel.textContent = message;
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        notify(message, type);
      }
    };
    button.disabled = true;
    button.textContent = "SEDANG MENGESAHKAN…";
    try {
      const count = await confirmHouseSetup(tournamentId);
      await renderWorkspace(host, tournamentId, notify);
      const panel = host.querySelector("#hm-feedback");
      if (panel) {
        panel.hidden = false;
        panel.className = "message-panel success";
        panel.textContent = `Tetapan ${count} rumah sukan berjaya disahkan.`;
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    } catch (e) {
      feedback(e?.message || "Pengesahan tidak berjaya. Sila cuba lagi.", "error");
      button.disabled = false;
      button.textContent = "SAHKAN TETAPAN RUMAH SUKAN";
    }
  });
}
