import { previewDummyDataReset, downloadResetBackup, executeDummyDataReset } from "./reset-service.js";

const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export async function renderTournamentReset(mount,showMessage,user){
  if(user?.role!=="admin"){
    mount.innerHTML='<section class="record-management"><div class="pm-admin-note"><strong>Akses ditolak</strong><span>Fungsi ini hanya boleh digunakan oleh Admin.</span></div></section>';
    return;
  }
  let preview=null;
  const render=()=>{
    mount.innerHTML=`
      <section class="record-management reset-management">
       <div class="section-heading"><div><span class="role-chip">ADMIN SAHAJA</span><h2>Pembersihan Data Dummy</h2><p class="muted">Bersihkan data operasi ujian bagi semua kejohanan dalam aplikasi. Konfigurasi dan rekod rasmi dikekalkan.</p></div></div>
       <div class="pm-admin-note"><strong>Skop pembersihan menyeluruh</strong><span>Semua dokumen operasi dummy bagi semua kejohanan akan dipratonton. Akaun, profil, rumah sukan, penugasan guru, kategori, acara induk, tetapan kejohanan, rekod kejohanan rasmi dan sejarah rekod rasmi tidak termasuk.</span></div>
       <div class="form-actions"><button class="primary-button" id="reset-scan">IMBAS SEMUA DATA DUMMY</button></div>
       ${preview?`
        <div class="reset-preview">
         <h3>Pratonton pembersihan</h3>
         <p><strong>${preview.totalDocuments}</strong> dokumen operasi ditemui merentasi <strong>${preview.tournaments.length}</strong> kejohanan.</p>
         <div class="table-wrap"><table><thead><tr><th>Koleksi / laluan</th><th>Bilangan</th></tr></thead><tbody>${Object.entries(preview.counts).map(([k,v])=>`<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join("")}</tbody></table></div>
         <h3>Kejohanan terlibat</h3>
         <div class="table-wrap"><table><thead><tr><th>Nama</th><th>Tahun</th><th>ID</th></tr></thead><tbody>${preview.tournaments.map(t=>`<tr><td>${esc(t.name)}</td><td>${esc(t.year)}</td><td>${esc(t.id)}</td></tr>`).join("")||'<tr><td colspan="3">Tiada kejohanan ditemui</td></tr>'}</tbody></table></div>
         <div class="pm-admin-note"><strong>Data yang dikekalkan</strong><span>Semua akaun dan profil pengguna; dokumen utama kejohanan; rumah sukan dan penugasan guru; kategori dan acara induk; tetapan/formula/anugerah; championshipRecords serta sejarah rekod rasmi.</span></div>
         <div class="pm-admin-note"><strong>Skop calon rekod</strong><span>Koleksi recordProposals berada pada peringkat sekolah. Hanya calon rekod yang mempunyai tournamentId sepadan dengan kejohanan dalam pratonton akan dimasukkan; dokumen tanpa padanan dikekalkan.</span></div>
         <div class="pm-admin-note"><strong>Perhatian teknikal</strong><span>Backup JSON ini ialah snapshot dokumen untuk simpanan dan audit. Restore automatik belum disediakan. Firestore Web SDK tidak boleh mengesan subkoleksi yang tidak diketahui; imbasan merangkumi laluan operasi yang digunakan oleh kod aplikasi.</span></div>
         <button class="secondary-button" id="reset-backup">MUAT TURUN BACKUP JSON</button>
         <div class="reset-confirm">
          <label><input type="checkbox" id="reset-backup-done"> Saya telah memuat turun dan menyimpan backup JSON.</label>
          <label>Taip <strong>PADAM SEMUA DATA DUMMY</strong> untuk mengesahkan
           <input id="reset-confirm-text" autocomplete="off" placeholder="PADAM SEMUA DATA DUMMY">
          </label>
          <button class="danger-button" id="reset-execute" disabled>BERSIHKAN SEMUA DATA DUMMY</button>
         </div>
        </div>`:""}
      </section>`;
    mount.querySelector("#reset-scan").onclick=async()=>{
      const b=mount.querySelector("#reset-scan");b.disabled=true;b.textContent="SEDANG MENGIMBAS...";
      try{preview=await previewDummyDataReset();render();showMessage(`Imbasan selesai: ${preview.totalDocuments} dokumen operasi ditemui.`,"success");}
      catch(e){showMessage(e.message||"Imbasan gagal.","error");}
      finally{const x=mount.querySelector("#reset-scan");if(x){x.disabled=false;x.textContent="IMBAS SEMULA SEMUA DATA DUMMY";}}
    };
    if(preview){
      mount.querySelector("#reset-backup").onclick=()=>{downloadResetBackup(preview);showMessage("Backup JSON dimuat turun. Simpan di lokasi yang selamat.","success");};
      const check=mount.querySelector("#reset-backup-done"),input=mount.querySelector("#reset-confirm-text"),go=mount.querySelector("#reset-execute");
      const validate=()=>go.disabled=!(check.checked&&input.value.trim()==="PADAM SEMUA DATA DUMMY");
      check.onchange=validate;input.oninput=validate;
      go.onclick=async()=>{
        if(!check.checked||input.value.trim()!=="PADAM SEMUA DATA DUMMY")return;
        if(!confirm(`AMARAN AKHIR\n\nAnda akan memadam ${preview.totalDocuments} dokumen operasi dummy merentasi ${preview.tournaments.length} kejohanan. Konfigurasi sistem dan rekod rasmi dikecualikan. Tindakan ini kekal. Teruskan?`))return;
        go.disabled=true;go.textContent="SEDANG MEMBERSIHKAN...";
        try{
          const result=await executeDummyDataReset(preview);preview=null;render();
          if(result.remaining===0)showMessage(`Pembersihan selesai dan disahkan. ${result.deleted} dokumen dipadam; tiada data operasi sasaran yang tertinggal.`,"success");
          else showMessage(`Pembersihan selesai sebahagian: ${result.deleted} dipadam, ${result.remaining} masih ditemui. Sila imbas semula.`,"warning");
        }catch(e){go.disabled=false;go.textContent="BERSIHKAN SEMUA DATA DUMMY";showMessage(`Pembersihan dihentikan: ${e.message}. Imbas semula sebelum mencuba lagi.`,"error");}
      };
    }
  };
  render();
}
