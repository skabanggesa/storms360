import { listTournaments, createTournament, updateTournament } from "./tournament-service.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
})[ch]);

const statusLabel = status => ({
  draft: "Draf", active: "Aktif", completed: "Selesai", archived: "Arkib"
}[status] || status || "Draf");

export async function renderTournamentManagement(container, notify, adminUid) {
  container.innerHTML = `
    <section class="user-management">
      <div class="section-heading"><div><span class="role-chip">PENGURUSAN KEJOHANAN</span>
        <h2>Daftar & Urus Kejohanan</h2>
        <p class="muted">Setiap kejohanan mempunyai data, rumah sukan dan tetapan yang berasingan.</p></div>
        <button class="secondary-button" id="tm-refresh">MUAT SEMULA</button>
      </div>
      <h3>Daftar kejohanan baharu</h3>
      <div class="tournament-form">
        <label>ID kejohanan<input id="tm-id" maxlength="60" placeholder="contoh: olahraga-2027"></label>
        <label>Nama kejohanan<input id="tm-name" maxlength="140" placeholder="Kejohanan Olahraga SK Abang Gesa 2027"></label>
        <label>Tahun<input id="tm-year" type="number" min="2000" max="2100" value="${new Date().getFullYear()}"></label>
        <label>Tarikh mula<input id="tm-start" type="date"></label>
        <label>Tarikh tamat<input id="tm-end" type="date"></label>
        <label>Lokasi<input id="tm-location" maxlength="160" placeholder="Padang SK Abang Gesa"></label>
        <button class="primary-button" id="tm-create">DAFTAR KEJOHANAN</button>
      </div>
      <p class="muted">ID menjadi pengenal tetap dalam Firestore. Pilih ID yang ringkas dan unik; ID tidak boleh ditukar selepas didaftarkan.</p>
      <div id="tm-message" class="message-panel" hidden aria-live="polite"></div>
      <h3>Senarai kejohanan</h3>
      <div id="tm-list"><p class="muted">Memuatkan senarai…</p></div>
      <div id="tm-edit-area"></div>
    </section>`;
  const msg = (text, type="info") => {
    const el=container.querySelector("#tm-message");
    el.hidden=false; el.className=`message-panel ${type}`; el.textContent=text;
  };
  const refresh = async () => {
    const list = container.querySelector("#tm-list");
    list.innerHTML='<p class="muted">Memuatkan senarai…</p>';
    try {
      const items = await listTournaments();
      list.innerHTML = items.length ? `<div class="table-wrap"><table><thead><tr><th>Kejohanan</th><th>Tahun</th><th>Tarikh</th><th>Lokasi</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>
      ${items.map(t=>`<tr>
        <td><strong>${esc(t.name)}</strong><small>ID: ${esc(t.id)}</small></td>
        <td>${esc(t.year)}</td>
        <td>${esc(t.startDate || "—")} hingga ${esc(t.endDate || "—")}</td>
        <td>${esc(t.location || "—")}</td>
        <td><span class="status-chip status-${esc(t.status || "draft")}">${esc(statusLabel(t.status))}</span></td>
        <td><button class="small-button" data-edit-tournament="${esc(t.id)}">Urus</button></td>
      </tr>`).join("")}</tbody></table></div>` : '<p class="muted">Belum ada kejohanan didaftarkan.</p>';
      list.querySelectorAll("[data-edit-tournament]").forEach(btn=>btn.addEventListener("click",()=>{
        const t=items.find(x=>x.id===btn.dataset.editTournament);
        const area=container.querySelector("#tm-edit-area");
        area.innerHTML=`<div class="edit-card">
          <h3>Kemaskini kejohanan: ${esc(t.name)}</h3>
          <p class="uid-line">ID tetap: ${esc(t.id)} · Tahun: ${esc(t.year)}</p>
          <label>Nama kejohanan<input id="tm-edit-name" maxlength="140" value="${esc(t.name)}"></label>
          <label>Tarikh mula<input id="tm-edit-start" type="date" value="${esc(t.startDate || "")}"></label>
          <label>Tarikh tamat<input id="tm-edit-end" type="date" value="${esc(t.endDate || "")}"></label>
          <label>Lokasi<input id="tm-edit-location" maxlength="160" value="${esc(t.location || "")}"></label>
          <label>Status<select id="tm-edit-status">
            ${["draft","active","completed","archived"].map(s=>`<option value="${s}" ${t.status===s?"selected":""}>${statusLabel(s)}</option>`).join("")}
          </select></label>
          <button class="primary-button" id="tm-save">SIMPAN PERUBAHAN</button>
        </div>`;
        area.querySelector("#tm-save").addEventListener("click",async e=>{
          e.currentTarget.disabled=true;
          try{
            await updateTournament(t.id,{
              name:area.querySelector("#tm-edit-name").value,
              startDate:area.querySelector("#tm-edit-start").value,
              endDate:area.querySelector("#tm-edit-end").value,
              location:area.querySelector("#tm-edit-location").value,
              status:area.querySelector("#tm-edit-status").value
            });
            msg("Maklumat kejohanan berjaya dikemaskini.","success");
            area.innerHTML=""; await refresh();
          }catch(err){msg(err.message || "Gagal mengemaskini kejohanan.","error");e.currentTarget.disabled=false;}
        });
      }));
    } catch(e) { list.innerHTML=""; msg(e.message || "Gagal membaca senarai kejohanan.","error"); }
  };
  container.querySelector("#tm-refresh").addEventListener("click",refresh);
  container.querySelector("#tm-create").addEventListener("click",async e=>{
    const btn=e.currentTarget; btn.disabled=true;
    try{
      const id=await createTournament({
        id:container.querySelector("#tm-id").value,
        name:container.querySelector("#tm-name").value,
        year:container.querySelector("#tm-year").value,
        startDate:container.querySelector("#tm-start").value,
        endDate:container.querySelector("#tm-end").value,
        location:container.querySelector("#tm-location").value
      },adminUid);
      msg(`Kejohanan berjaya didaftarkan. ID: ${id}`,"success");
      ["#tm-id","#tm-name","#tm-start","#tm-end","#tm-location"].forEach(s=>container.querySelector(s).value="");
      await refresh();
    }catch(err){msg(err.message || "Pendaftaran kejohanan gagal.","error");}
    finally{btn.disabled=false;}
  });
  await refresh();
}
