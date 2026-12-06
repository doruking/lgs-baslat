"use strict";
// Telefondaki "uygulama": Codespace'i uyandırır, hazır olunca kitaplığı açar. Hiçbir HTML enjekte edilmez.
const API = "https://api.github.com";
const $ = (id) => document.getElementById(id);
const depo = {
  al(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } },
  yaz(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* özel pencere */ } },
};
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

function durum(metin, tur) {
  const d = $("durum");
  d.textContent = metin;
  d.className = "durum" + (tur ? " " + tur : "");
}

async function gh(yol, method = "GET") {
  const r = await fetch(API + yol, {
    method,
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + depo.al("gh"),
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (r.status === 401) throw new Error("GitHub token geçersiz ya da süresi dolmuş (Ayarlar'dan yenile).");
  if (r.status === 403 || r.status === 404) throw new Error("Token bu Codespace'e erişemiyor (izinleri kontrol et). Kod: " + r.status);
  if (!r.ok && r.status !== 202) throw new Error("GitHub hatası: " + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : {};
}

async function codespaceBul() {
  const repo = (depo.al("repo") || "lgs-kitaplik").trim();
  const j = await gh("/user/codespaces?per_page=50");
  const liste = (j.codespaces || []).filter((c) => c.repository && c.repository.name === repo);
  liste.sort((a, b) => String(b.last_used_at).localeCompare(String(a.last_used_at)));
  return liste[0] || null;
}

// Uygulamanın portu cevap verene kadar dener (en fazla ~3 dk). no-cors: yanıt içeriği okunmaz, sadece ulaşılıp ulaşılmadığı.
async function hazirMi(adres) {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(adres, { mode: "no-cors", cache: "no-store" });
      return true;
    } catch (e) {
      durum("Kitaplık başlatılıyor… (" + (i * 3) + " sn)");
      await bekle(3000);
    }
  }
  throw new Error("Kitaplık açılmadı. Codespace'i kapatıp tekrar aç ya da bana hatayı yaz.");
}

let mesgul = false;
async function ac() {
  if (mesgul) return;
  if (!depo.al("gh") || !depo.al("ui")) { $("ayar").open = true; durum("Önce Ayarlar'ı doldur", "hata"); return; }
  mesgul = true; $("ac").disabled = true;
  try {
    durum("Codespace aranıyor…");
    let cs = await codespaceBul();
    if (!cs) throw new Error("Codespace bulunamadı. GitHub'da repo → Code → Codespaces ile bir tane oluştur.");
    const zatenAcik = cs.state === "Available";
    if (!zatenAcik) {
      durum("Sistem uyandırılıyor… (30-60 sn)");
      await gh("/user/codespaces/" + encodeURIComponent(cs.name) + "/start", "POST");
      for (let i = 0; i < 90; i++) {            // en fazla ~4,5 dk
        await bekle(3000);
        cs = await gh("/user/codespaces/" + encodeURIComponent(cs.name));
        durum("Sistem uyandırılıyor… (" + (cs.state || "?") + ")");
        if (cs.state === "Available") break;
      }
      if (cs.state !== "Available") throw new Error("Sistem zamanında açılmadı, biraz sonra tekrar dene.");
      for (let s = 25; s > 0; s--) { durum("Kitaplık başlıyor… " + s); await bekle(1000); }
    }
    // Codespace "Available" olsa bile uygulama portu birkaç saniye geç açılır. Hazır olana kadar bekle.
    const adres = "https://" + cs.name + "-8000.app.github.dev/";
    durum("Kitaplık başlatılıyor… (30 sn kadar sürebilir)");
    await hazirMi(adres);
    durum("Açılıyor…", "ok");
    // Şifre adres çubuğunda kalmaz: sunucu şifreyi çereze çevirip sayfayı doğrudan döndürür.
    location.href = adres + "?t=" + encodeURIComponent(depo.al("ui"));
  } catch (e) {
    durum(e.message || "Hata", "hata");
  } finally {
    mesgul = false; $("ac").disabled = false;
  }
}

async function durdur() {
  if (!confirm("Sistem durdurulsun mu? (İndirdiğin dosyalar silinmez.)")) return;
  try {
    const cs = await codespaceBul();
    if (!cs) throw new Error("Codespace bulunamadı.");
    await gh("/user/codespaces/" + encodeURIComponent(cs.name) + "/stop", "POST");
    durum("Durduruldu ✓", "ok");
  } catch (e) { durum(e.message || "Hata", "hata"); }
}

$("ac").onclick = ac;
$("durdur").onclick = durdur;
$("kaydet").onclick = () => {
  if ($("gh").value) depo.yaz("gh", $("gh").value.trim());
  if ($("ui").value) depo.yaz("ui", $("ui").value.trim());
  depo.yaz("repo", ($("repo").value || "lgs-kitaplik").trim());
  $("gh").value = ""; $("ui").value = "";
  $("ayar").open = false; durum("Kaydedildi ✓", "ok");
};
$("repo").value = depo.al("repo") || "lgs-kitaplik";
if (!depo.al("gh") || !depo.al("ui")) { $("ayar").open = true; durum("İlk kurulum: Ayarlar'ı doldur"); }
$("ipucu").textContent = "Uygulamayı kapatınca sistem ~1 dk içinde kendini durdurur.";
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
