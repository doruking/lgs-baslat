"use strict";
(function () {
  var URL_ = "https://aowfgypeaiatfjuhmvsm.supabase.co";
  var KEY = "sb_publishable_FF4hPF7f0rf670tE_L5yzA_j6qtyVyB";
  var tok = null, rows = [], thumbs = {};
  var $ = function (id) { return document.getElementById(id); };

  function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function api(method, path, body, extra) {
    var h = { apikey: KEY, "Content-Type": "application/json" };
    if (tok) h.Authorization = "Bearer " + tok;
    if (extra) for (var k in extra) h[k] = extra[k];
    return fetch(URL_ + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined,
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
  }

  function setSession(j) {
    tok = j.access_token;
    store("rt", j.refresh_token);
  }

  function giris(e, p) {
    return api("POST", "/auth/v1/token?grant_type=password", { email: e, password: p }).then(function (r) {
      if (!r.ok) throw new Error("E-posta veya şifre hatalı");
      return r.json();
    }).then(setSession);
  }

  function yenile() {
    var rt = load("rt");
    if (!rt) return Promise.reject(new Error("oturum yok"));
    return api("POST", "/auth/v1/token?grant_type=refresh_token", { refresh_token: rt }).then(function (r) {
      if (!r.ok) { store("rt", null); throw new Error("oturum süresi doldu"); }
      return r.json();
    }).then(setSession);
  }

  function gorunum(giris_) { $("giris").hidden = !giris_; $("ana").hidden = giris_; }

  function cikis() { store("rt", null); tok = null; rows = []; thumbs = {}; $("izgara").textContent = ""; gorunum(true); }

  function yetkili(path, method, body, extra) {  // 401 olursa bir kez yenile
    return api(method, path, body, extra).then(function (r) {
      if (r.status !== 401) return r;
      return yenile().then(function () { return api(method, path, body, extra); });
    });
  }

  function listele() {
    $("durum").textContent = "Yükleniyor…";
    var sel = "id,name,size,category,publisher,year,deneme_no,kitapcik,tur,sinav,sinif,chat_title,storage_path,thumb_path,msg_date,stored_size";
    return yetkili("/rest/v1/pdfs?select=" + sel + "&order=msg_date.desc.nullslast&limit=1000", "GET").then(function (r) {
      if (!r.ok) throw new Error("Liste alınamadı");
      return r.json();
    }).then(function (j) {
      rows = j; doldur(); return küçükler();
    }).then(ciz);
  }

  function küçükler() {
    var paths = rows.map(function (x) { return x.thumb_path; }).filter(Boolean);
    if (!paths.length) return;
    return yetkili("/storage/v1/object/sign/pdfs", "POST", { expiresIn: 3600, paths: paths }).then(function (r) {
      return r.ok ? r.json() : [];
    }).then(function (a) {
      a.forEach(function (x) { if (x.signedURL) thumbs[x.path] = URL_ + "/storage/v1" + x.signedURL; });
    });
  }

  function doldur() {
    function fill(id, vals) {
      var s = $(id), cur = s.value, first = s.firstChild;
      while (s.lastChild !== first) s.removeChild(s.lastChild);
      Array.from(new Set(vals.filter(Boolean))).sort().forEach(function (v) {
        var o = document.createElement("option"); o.textContent = v; s.appendChild(o);
      });
      s.value = cur;
    }
    fill("f_ders", rows.map(function (x) { return x.category; }));
    fill("f_yayin", rows.map(function (x) { return x.publisher; }));
  }

  function ciz() {
    var q = $("ara").value.trim().toLowerCase(), d = $("f_ders").value, s = $("f_sinav").value,
        y = $("f_yayin").value, t = $("f_tur").value;
    var list = rows.filter(function (x) {
      return (!q || (x.name + " " + (x.chat_title || "")).toLowerCase().indexOf(q) >= 0) &&
        (!d || x.category === d) && (!s || x.sinav === s) && (!y || x.publisher === y) && (!t || x.tur === t);
    });
    var toplam = rows.reduce(function (t, x) { return t + (x.stored_size || x.size || 0); }, 0);
    $("durum").textContent = list.length + " dosya · depo " + (toplam / 1048576).toFixed(0) + " / 1000 MB";
    var g = $("izgara"); g.textContent = "";
    list.forEach(function (x) {
      var c = document.createElement("div"); c.className = "kart";
      var k = document.createElement("div"); k.className = "kapak";
      if (thumbs[x.thumb_path]) { var im = document.createElement("img"); im.src = thumbs[x.thumb_path]; im.alt = ""; im.loading = "lazy"; k.appendChild(im); }
      else k.textContent = "📄";
      var gv = document.createElement("div"); gv.className = "g";
      var ad = document.createElement("div"); ad.className = "ad"; ad.textContent = x.name;
      var m = document.createElement("div"); m.className = "meta";
      m.textContent = [x.category, x.publisher, x.year, x.deneme_no ? x.deneme_no + ". deneme" : "", x.kitapcik ? x.kitapcik + " kit." : "", x.tur, x.sinav, (x.size / 1048576).toFixed(1) + " MB"].filter(Boolean).join(" · ");
      var bt = document.createElement("div"); bt.className = "bt";
      var ind = document.createElement("button"); ind.textContent = "İndir";
      ind.onclick = function () { indir(x, ind); };
      var sil = document.createElement("button"); sil.className = "sil"; sil.textContent = "Sil";
      sil.onclick = function () { sill(x); };
      bt.appendChild(ind); bt.appendChild(sil);
      gv.appendChild(ad); gv.appendChild(m); gv.appendChild(bt);
      c.appendChild(k); c.appendChild(gv); g.appendChild(c);
    });
  }

  // Depodaki dosya tek PDF'li zip: tarayıcıda açıp PDF olarak indirir (açılamazsa zip'i verir).
  function zipten(buf) {
    var v = new DataView(buf), MAXB = 110 * 1048576;
    if (buf.byteLength < 30 || v.getUint32(0, true) !== 0x04034b50) throw new Error("zip değil");
    var yontem = v.getUint16(8, true), csize = v.getUint32(18, true), usize = v.getUint32(22, true);
    var bas = 30 + v.getUint16(26, true) + v.getUint16(28, true);
    if (usize > MAXB || bas + csize > buf.byteLength || (yontem !== 0 && yontem !== 8)) throw new Error("zip geçersiz");
    var ham = new Blob([buf.slice(bas, bas + csize)]);
    var p = yontem === 0 ? Promise.resolve(ham) :
      new Response(ham.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
    return p.then(function (b) {
      if (b.size !== usize) throw new Error("boyut uyuşmuyor");
      return b.slice(0, 5).text().then(function (h) {
        if (h !== "%PDF-") throw new Error("PDF değil");
        return new Blob([b], { type: "application/pdf" });
      });
    });
  }

  function kaydet(url, ad) {
    var a = document.createElement("a"); a.href = url; a.download = ad; a.rel = "noopener noreferrer";
    document.body.appendChild(a); a.click(); a.remove();
  }

  function indir(x, btn) {
    btn.disabled = true;
    var yol = x.storage_path.split("/").map(encodeURIComponent).join("/");
    var zipmi = /\.zip$/.test(x.storage_path);
    yetkili("/storage/v1/object/sign/pdfs/" + yol, "POST", { expiresIn: 120 }).then(function (r) {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(function (j) {
      var u = URL_ + "/storage/v1" + j.signedURL;
      if (!zipmi) { kaydet(u + "&download=" + encodeURIComponent(x.name), x.name); return; }
      return fetch(u, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" }).then(function (r) {
        if (!r.ok) throw new Error();
        return r.arrayBuffer();
      }).then(function (buf) {
        return zipten(buf).then(function (blob) {
          var bu = URL.createObjectURL(blob); kaydet(bu, x.name);
          setTimeout(function () { URL.revokeObjectURL(bu); }, 60000);
        }, function () {  // açılamadı: zip'i olduğu gibi ver
          var bu = URL.createObjectURL(new Blob([buf], { type: "application/zip" }));
          kaydet(bu, x.name.replace(/\.pdf$/i, "") + ".zip");
          setTimeout(function () { URL.revokeObjectURL(bu); }, 60000);
        });
      });
    }).catch(function () { $("durum").textContent = "İndirme bağlantısı alınamadı"; })
      .then(function () { btn.disabled = false; });
  }

  function sill(x) {
    if (!confirm(x.name + " silinsin mi?")) return;
    var paths = [x.storage_path]; if (x.thumb_path) paths.push(x.thumb_path);
    yetkili("/storage/v1/object/pdfs", "DELETE", { prefixes: paths }).then(function (r) {
      if (!r.ok) throw new Error();
      return yetkili("/rest/v1/pdfs?id=eq." + encodeURIComponent(x.id), "DELETE");
    }).then(function (r) {
      if (!r.ok) throw new Error();
      rows = rows.filter(function (y) { return y.id !== x.id; }); ciz();
    }).catch(function () { $("durum").textContent = "Silinemedi"; });
  }

  function basla() {
    ["ara", "f_ders", "f_sinav", "f_yayin", "f_tur"].forEach(function (id) { $(id).addEventListener("input", ciz); });
    $("cikis").onclick = cikis;
    $("f_giris").addEventListener("submit", function (ev) {
      ev.preventDefault(); $("hata").textContent = "";
      giris($("e").value, $("p").value).then(function () { $("p").value = ""; gorunum(false); return listele(); })
        .catch(function (e) { $("hata").textContent = e.message || "Hata"; });
    });
    yenile().then(function () { gorunum(false); return listele(); }).catch(function () { gorunum(true); });
  }
  basla();
})();
