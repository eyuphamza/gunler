'use strict';
{
/* ───────── Yardımcılar ───────── */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const anahtar = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tarih = k => { const [y, a, g] = k.split('-').map(Number); return new Date(y, a - 1, g); };
const kaydir = (k, n) => { const d = tarih(k); d.setDate(d.getDate() + n); return anahtar(d); };
const bicim = (d, o) => new Intl.DateTimeFormat('tr-TR', o).format(d);
const buyukHarf = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
const para = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n) + ' ₺';
const ondalik = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(n);
const eksi = n => '-' + para(n).replace(/\s₺/, '');
const topla = (l, f) => l.reduce((t, x) => t + f(x), 0);
const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// "1.250,50", "1250.5" ve "1.250" biçimlerini anlar
const sayiOku = s => {
  s = String(s).replace(/[\s₺]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

/* ───────── Kayıt türleri ─────────
   Yeni bir takip alanı eklemek için buraya bir tür eklemen yeterli.
   alanlar: formda görünen girdiler, serit: haftalık sayfadaki kısa yazı, puan: günün ölçüsü.
   gizli: şimdilik ekranda yok, ama eski kayıtlar ve yedekler bozulmasın diye tanımlı */
const TURLER = {
  rutin: { ad: 'Rutin', gizli: 1 }, // idman ekleme listesindeki kalıp: ad ve tür. kaldirildi: listeden çıkarılmış
  foto: { ad: 'Fotoğraf', gizli: 1, ikon: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>', yuz: () => '', puan: () => 1 },
  diyet: {
    ad: 'Diyet',  ikon: '<path d="M12 8c-3-3-8-1-8 4 0 4 3 9 6 9 1 0 1-.5 2-.5s1 .5 2 .5c3 0 6-5 6-9 0-5-5-7-8-4z"/><path d="M12 8c0-3 1.5-5 4-5"/>',
    serit: l => l.at(-1).skor, puan: x => x.skor || 0
  },
  spor: {
    ad: 'Spor', ikon: '<path d="M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11"/>',
    alanlar: [
      { k: 'ne', ad: 'İdmanın adı', tip: 'yazi', zorunlu: 1 },
      { k: 'hacim', ad: 'Türü', tip: 'secim', zorunlu: 1, sec: ['Spor salonu', 'Ev idmanı', 'Yüzme', 'Koşu'] },
      { k: 'not', ad: 'Not', tip: 'yazi' },
      { k: 'skor', ad: 'Nasıl geçti?', tip: 'skor' }],
    serit: l => enYogun(l).ne, puan: x => x.skor || 0,
    baslik: x => x.ne + (x.hacim && x.hacim !== x.ne ? `, ${x.hacim.toLocaleLowerCase('tr')}` : '') + (x.skor ? `, ${x.skor}/10` : ''),
    ozet: l => l.length ? `Bu ay ${l.length} idman yaptın` : 'Bu ay idman yok'
  },
  gider: {
    ad: 'Gider', ikon: '<path d="M5 3v18l3-2 2 2 2-2 2 2 2-2 3 2V3z"/><path d="M9 8h6M9 12h6"/>',
    alanlar: [
      { k: 'tutar', ad: 'Tutar (₺)', tip: 'sayi' },
      { k: 'kat', ad: 'Kategori', tip: 'secim', sec: ['Market', 'Yemek', 'Ulaşım', 'Ev', 'Eğlence', 'Sağlık', 'Diğer'] },
      { k: 'not', ad: 'Not', tip: 'yazi' }],
    serit: l => { const n = topla(l, x => x.tutar); return (n < 10000 ? eksi(Math.round(n)) : '-' + new Intl.NumberFormat('tr-TR', { notation: 'compact' }).format(n)) + '₺'; }, puan: x => x.tutar, baslik: x => `${para(x.tutar)}, ${x.kat}`, grup: x => x.kat, birim: n => para(n),
    ozet: l => l.length ? `Bu ay ${para(topla(l, x => x.tutar))} harcadın` : 'Bu ay gider kaydı yok'
  },
  dusunce: {
    ad: 'Düşünce', gizli: 1, ikon: '<path d="M4 5h16v11H11l-4 4v-4H4z"/>',
    alanlar: [
      { k: 'metin', ad: 'Aklında ne var?', tip: 'uzun' },
      { k: 'ilke', ad: 'Bunu ilkelerim arasında sakla', tip: 'isaret' }],
    yuz: l => l[0].metin, puan: x => 20 + Math.min(x.metin.length, 200),
    ozet: l => l.length ? `Bu ay ${l.length} düşünce, ${l.filter(x => x.ilke).length} yeni ilke` : 'Bu ay düşünce kaydı yok'
  }
};
// İdman türleri (kayıtta "hacim" alanı) ve simgeleri
const IDMAN_TUR = {
  'Spor salonu': '<path d="M3 9.5v5M6.5 6.5v11M17.5 6.5v11M21 9.5v5M6.5 12h11"/>',
  'Ev idmanı': '<path d="M4 11.5L12 4.5l8 7M6.5 10v9.5h11V10M12 19.5V14"/>',
  'Yüzme': '<path d="M2.5 10c2.4-2.4 4-2.4 6.3 0s4 2.4 6.4 0 4-2.4 6.3 0M2.5 16.5c2.4-2.4 4-2.4 6.3 0s4 2.4 6.4 0 4-2.4 6.3 0"/>',
  'Koşu': '<circle cx="15.5" cy="4.5" r="1.8"/><path d="M7 9.5l4.5-2 3 1.5-2.5 5 3.5 2.5-.5 5M11.5 14l-2 3.5H5M14.5 9l2 2.5H20"/>'
};
const turSimge = h => `<svg class="yog" viewBox="0 0 24 24" role="img" aria-label="${esc(h || 'Tür seçilmemiş')}">${IDMAN_TUR[h] || '<circle cx="12" cy="12" r="7" stroke-dasharray="3 3"/>'}</svg>`;
// Önceki sürümün yoğunluk türlerini yeni türlere çevirir, eskisini eskiHacim'de saklar
const turCevir = x => { const y = { Yoğun: 'Spor salonu', Orta: 'Spor salonu', Basit: 'Ev idmanı', Kardiyo: /yüz/i.test(x.ne) ? 'Yüzme' : 'Koşu' }[x.hacim]; return y ? { ...x, hacim: y, eskiHacim: x.hacim } : null; };
// Haftalık takvimde öne çıkan idman: önce tür sırası, eşitse puan
const enYogun = l => { const p = x => ({ 'Spor salonu': 4, Yüzme: 3, Koşu: 2, 'Ev idmanı': 1 }[x.hacim] || 0) * 100 + (x.skor || 0); return l.reduce((a, b) => p(b) > p(a) ? b : a); };
const ACIK = Object.keys(TURLER).filter(t => !TURLER[t].gizli);
const renk = t => `--r:var(--${t});--ri:var(--${t}I)`;
const ikon = t => `<svg viewBox="0 0 24 24" aria-hidden="true">${TURLER[t].ikon}</svg>`;

/* ───────── Veritabanı (telefonda, IndexedDB) ───────── */
let dbSoz;
const db = () => dbSoz ??= new Promise((ok, ret) => {
  const r = indexedDB.open('gunler', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kayit', { keyPath: 'id' }); r.result.createObjectStore('foto'); r.result.createObjectStore('ayar'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ret(r.error);
});
const islem = async (depolar, mod, f) => {
  const d = await db();
  return new Promise((ok, ret) => {
    const t = d.transaction(depolar, mod); const r = f(t);
    t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ret(t.error);
  });
};
const ayarOku = k => islem('ayar', 'readonly', t => t.objectStore('ayar').get(k));
const ayarYaz = (k, v) => islem('ayar', 'readwrite', t => t.objectStore('ayar').put(v, k));
const fotoOku = id => islem('foto', 'readonly', t => t.objectStore('foto').get(id));

let kayitlar = [], gunler = new Map();
let sayfa = 'bugun', bugun = anahtar(new Date()), secili = bugun;

const gruplandir = () => {
  gunler = new Map();
  for (const x of kayitlar.filter(x => x.tur !== 'rutin').sort((a, b) => a.ts - b.ts)) gunler.has(x.gun) ? gunler.get(x.gun).push(x) : gunler.set(x.gun, [x]);
};
const kaydet = async (x, blob, sessiz) => {
  await islem(['kayit', 'foto'], 'readwrite', t => { t.objectStore('kayit').put(x); if (blob) t.objectStore('foto').put(blob, x.id); });
  kayitlar = kayitlar.filter(k => k.id !== x.id).concat(x);
  sessiz ? gruplandir() : yenile(); yedekPlanla(); navigator.storage?.persist?.().catch(() => {});
};
const sil = async (x, sessiz) => {
  const blob = x.tur === 'foto' ? await fotoOku(x.id) : null;
  await islem(['kayit', 'foto'], 'readwrite', t => { t.objectStore('kayit').delete(x.id); t.objectStore('foto').delete(x.id); });
  kayitlar = kayitlar.filter(k => k.id !== x.id);
  sessiz ? gruplandir() : yenile(); yedekPlanla();
  if (!sessiz) bildir('Kayıt silindi', () => kaydet(x, blob));
};

/* ───────── Çizim ───────── */
const gunKayitlari = k => gunler.get(k) || [];
// Puanı verilmemiş diyet notu taslak sayılır, takvimlerde görünmez
const puanlilar = (k, t) => turdekiler(k, t).filter(x => t !== 'diyet' || x.skor);
const turdekiler = (k, t) => gunKayitlari(k).filter(x => x.tur === t);
const haftaBasi = k => kaydir(k, -((tarih(k).getDay() + 6) % 7));
const ayGunleri = (y, a) => Array.from({ length: new Date(y, a + 1, 0).getDate() }, (_, i) => anahtar(new Date(y, a, i + 1)));

/* Haftanın küçük sayfaları: her gün dikey bir sayfa, içinde diyet, spor ve gider bantları */
// Aynı takvimi kullanan sayfalar: ana ekran hepsinin, diğerleri kendi kayıtlarının özetini gösterir
const TAKVIMLI = ['bugun', 'spor', 'diyet'];
const idmanBantlari = l => { const n = l.length > 3 ? 2 : 3; return Array.from({ length: 3 }, (_, i) => i < n && l[i] ? `<span class="bant" style="${renk('spor')}"><span>${turSimge(l[i].hacim)}<span>${esc(l[i].ne)}</span></span></span>` : i === n && l.length > 3 ? `<span class="bant" style="${renk('spor')}">+${l.length - 2}</span>` : '<span class="bant"></span>').join(''); };
// Diyette puanlanan gün tam dolu görünür, içinde yalnız puan; not düşülmüşse üstünde küçük bir kağıt
const NOT = '<svg class="notVar" viewBox="0 0 24 24" role="img" aria-label="Not var"><path d="M5 3h14v12l-6 6H5z"/><path d="M19 15h-6v6M9 8h6M9 12h3"/></svg>';
const puanTupu = l => { const x = l.at(-1); return x ? `<span class="tup ${x.skor ? 'dolu' : ''}" style="${renk('diyet')}">${x.not ? NOT : ''}${x.skor ? `<b>${x.skor}</b>` : ''}</span>` : ''; };
const sayfacik = k => {
  const d = tarih(k), l = gunKayitlari(k), gel = k > bugun;
  return `<button class="sayfacik ${k === secili ? 'secili' : ''} ${d.getDay() === 1 ? 'pzt' : ''} ${k === bugun ? 'bugun' : ''} ${gel ? 'gelecek' : ''}" data-sec="${k}" ${gel ? 'disabled' : ''} aria-pressed="${k === secili}" aria-label="${bicim(d, { day: 'numeric', month: 'long', weekday: 'long' })}">
    <span class="gunUst"><span>${bicim(d, { weekday: 'short' })}</span><b>${d.getDate()}</b></span>${sayfa === 'spor' ? idmanBantlari(l.filter(x => x.tur === 'spor')) : sayfa === 'diyet' ? puanTupu(l.filter(x => x.tur === 'diyet')) : ACIK.map(t => { const x = l.filter(q => q.tur === t && (t !== 'diyet' || q.skor)); return `<span class="bant b-${t}" ${x.length ? `style="${renk(t)}"` : ''}>${x.length ? `<span>${t === 'spor' ? turSimge(enYogun(x).hacim) : ''}<span>${esc(TURLER[t].serit(x))}</span></span>${t === 'spor' && x.length > 1 ? `<small>+${x.length - 1}</small>` : ''}` : ''}</span>`; }).join('')}</button>`;
};
// Kaydı olan her gün çubuk alır; skoru olmayan eski kayıtlar yarım boy görünür (nabizCiz)
// Diyet: küçük silindir. Puan varsa dolgun renk ve puan; yoksa soluk ve soru işareti
const diyetSilindir = () => {
  const n = puanlilar(secili, 'diyet').at(-1)?.skor;
  return `<button class="silindir ${n ? 'dolu' : ''}" data-sayfa="diyet" style="${renk('diyet')}" aria-label="Diyet, ${n ? n + ' puan' : 'puan yok'}">${ikon('diyet')}<b>${n || '?'}</b></button>`;
};
// Spor: sağ üstte büyük kare
const sporKare = () => {
  const l = turdekiler(secili, 'spor');
  const ic = !l.length ? '' : `<ul>${l.map(x => `<li>${turSimge(x.hacim)}<span>${esc(x.ne)}</span><b>${x.skor || ''}</b></li>`).join('')}</ul>`;
  return `<div class="kare ${l.length ? 'dolu' : ''}" style="${renk('spor')}"><button class="govde" data-sayfa="spor" aria-label="Spor, ${l.length ? l.length + ' idman' : 'idman yok'}">${ikon('spor')}${ic}</button></div>`;
};
// Gider: aşağı uzanan kağıt, her harcama bir satır
const giderKagit = () => {
  const l = turdekiler(secili, 'gider'), satir = l.map(x => `<li>${eksi(x.tutar)}</li>`);
  return `<div class="kagit ${l.length ? 'dolu' : ''}" style="${renk('gider')}"><button class="govde" data-sayfa="gider" aria-label="Gider${l.length ? `, toplam ${para(topla(l, x => x.tutar))}` : ', harcama yok'}">${ikon('gider')}<ul>${satir.join('') || '<li>-</li>'}</ul></button><button class="arti" data-ekle="gider" aria-label="Harcama yaz"><svg viewBox="0 0 24 24"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3.5 3.5L8.5 19z"/><path d="M14.5 6l3.5 3.5"/></svg></button></div>`;
};
const gunAdi = k => k === bugun ? 'Bugün' : k === kaydir(bugun, -1) ? 'Dün' : buyukHarf(bicim(tarih(k), { weekday: 'long' }));
const uzunTarih = k => bicim(tarih(k), { day: 'numeric', month: 'long' });

/* Hafta şeridi: her sayfa pazartesiden pazara tam bir hafta. Sola yaklaşınca daha eskiler eklenir. */
let seritHafta = 26, seritIlk = '';
const haftaGunu = (hb, ornek) => { const k = kaydir(hb, (tarih(ornek).getDay() + 6) % 7); return k > bugun ? bugun : k; }; // o haftada, örnekle aynı gün
const S = $('serit');
function seritCiz(git) {
  const hb = haftaBasi(bugun), fark = Math.ceil((tarih(hb) - tarih(haftaBasi(secili))) / 6048e5), sagdan = S.scrollWidth - S.scrollLeft;
  seritHafta = Math.max(seritHafta, fark + 8); seritIlk = kaydir(hb, -7 * seritHafta);
  S.innerHTML = Array.from({ length: seritHafta + 1 }, (_, h) => `<div class="haftaSayfa">${Array.from({ length: 7 }, (_, i) => sayfacik(kaydir(seritIlk, 7 * h + i))).join('')}</div>`).join('');
  git ? haftayaGit() : S.scrollLeft = S.scrollWidth - sagdan;
}
const haftayaGit = yumusak => { const i = Math.round((tarih(haftaBasi(secili)) - tarih(seritIlk)) / 6048e5); S.scrollTo({ left: i * S.clientWidth, behavior: yumusak ? 'smooth' : 'instant' }); };
const gorunenHafta = () => kaydir(seritIlk, 7 * Math.max(0, Math.min(seritHafta, Math.round(S.scrollLeft / S.clientWidth))));
const haftaninGunu = hb => hb === haftaBasi(bugun) ? bugun : kaydir(hb, 3); // haftanın hangi ay ve yıla sayılacağı
const haftaAraligi = (hb, uzun) => { const a = tarih(hb), b = tarih(kaydir(hb, 6)), m = uzun ? 'long' : 'short'; return `${a.getMonth() === b.getMonth() ? a.getDate() : bicim(a, { day: 'numeric', month: m })} - ${bicim(b, { day: 'numeric', month: m })}`; };
function baslikCiz() {
  if (!S.clientWidth || !S.children.length) return;
  const hb = tutuyor ? tutulan : gorunenHafta(), buHafta = hb === haftaBasi(bugun), k = haftaninGunu(hb), y = tarih(k).getFullYear();
  const n = sayfa === 'spor' ? topla(ayGunleri(y, tarih(k).getMonth()), g => turdekiler(g, 'spor').length) : 0;
  $('ayAdi').innerHTML = `${buyukHarf(bicim(tarih(k), { month: 'long' }))} <small>${y}</small>${n ? ` <small class="sayac">${n} idman yapıldı</small>` : ''}`;
  $('ayAdi').disabled = sayfa !== 'bugun'; if (sayfa !== 'bugun') $('sekmeAd').textContent = TURLER[sayfa].ad;
  $('buguneDon').hidden = tutuyor || (secili === bugun && buHafta);
  kaydiracCiz(hb);
}
let seritKare = 0, seritDur;
S.addEventListener('scroll', () => { seritKare ||= requestAnimationFrame(() => { seritKare = 0; if (!S.offsetWidth) return; if (S.scrollLeft < S.clientWidth) { seritHafta += 26; seritCiz(); } baslikCiz(); });
  // Şerit elle kaydırılınca seçim o haftanın aynı gününe geçer
  clearTimeout(seritDur); seritDur = setTimeout(() => { if (tutuyor || surme || !S.clientWidth || Math.abs(S.scrollLeft / S.clientWidth - Math.round(S.scrollLeft / S.clientWidth)) > .01) return; const hb = gorunenHafta(); if (hb !== haftaBasi(secili)) { secili = haftaGunu(hb, secili); secimCiz(); } }, 140);
}, { passive: true });

/* Şeritte parmak: gezdirince altındaki gün seçilir, kısa ve hızlı fiske haftayı değiştirir, kenarda beklemek komşu haftaya geçirir */
let surme = null;
const surmeSec = x => {
  const q = S.getBoundingClientRect(), i = Math.max(0, Math.min(6, Math.floor((x - q.left - 12) / (q.width - 24) * 7))), k = kaydir(surme.hafta, i), yeni = k > bugun ? bugun : k;
  if (yeni !== secili && yeni >= surme.hafta) { secili = yeni; secimCiz(); titre(); }
  const yon = x < q.left + 16 ? -1 : x > q.right - 16 ? 1 : 0;
  if (!yon) { clearTimeout(surme.kenar); surme.kenar = 0; }
  else surme.kenar ||= setTimeout(() => {
    if (!surme) return; surme.kenar = 0; const hb = kaydir(surme.hafta, 7 * yon); if (hb > bugun || hb < seritIlk) return;
    surme.hafta = hb; const g = kaydir(hb, yon < 0 ? 0 : 6); secili = g > bugun ? bugun : g; secimCiz(); haftayaGit(true); surmeSec(surme.x);
  }, 550);
};
S.addEventListener('pointerdown', e => { if (e.button || surme) return; surme = { x0: e.clientX, y0: e.clientY, x: e.clientX, t: performance.now(), hafta: gorunenHafta(), ilk: secili, id: e.pointerId }; });
S.addEventListener('pointermove', e => {
  if (!surme || e.pointerId !== surme.id) return; surme.x = e.clientX;
  if (!surme.acik) {
    if (Math.abs(e.clientX - surme.x0) < 8) return;
    surme.acik = true; try { S.setPointerCapture(e.pointerId); } catch {}
    surme.bekle = setTimeout(() => { if (surme) { surme.sec = true; surmeSec(surme.x); } }, Math.max(0, 170 - (performance.now() - surme.t)));
  }
  if (surme.sec) surmeSec(e.clientX);
});
const surmeBitir = e => {
  if (!surme || e.pointerId !== surme.id) return; const m = surme, dx = e.clientX - m.x0; surme = null; clearTimeout(m.bekle); clearTimeout(m.kenar);
  if (e.type === 'pointerup' && m.acik && !m.sec && Math.abs(dx) > 24) { const hb = kaydir(m.hafta, dx > 0 ? -7 : 7); if (hb <= bugun && hb >= seritIlk) { secili = haftaGunu(hb, secili); secimCiz(); haftayaGit(true); } }
};
S.addEventListener('pointerup', surmeBitir); S.addEventListener('pointercancel', surmeBitir);

// Seçim değişince yalnızca gereken yerler çizilir
function secimCiz() {
  S.querySelector('.secili')?.classList.remove('secili');
  S.querySelector(`[data-sec="${secili}"]`)?.classList.add('secili');
  $('ozetBaslik').innerHTML = `${gunAdi(secili)} <small>${uzunTarih(secili)}</small>`;
  if (sayfa === 'spor') { const l = turdekiler(secili, 'spor'); $('gunListe').innerHTML = l.map(idmanSatiri).join('') || '<p class="soluk">Bu gün idman yok.</p>'; return baslikCiz(); }
  if (sayfa === 'diyet') { diyetSakla(); diyetCiz(); return baslikCiz(); }
  $('diyetYer').innerHTML = diyetSilindir(); $('sporYer').innerHTML = sporKare(); $('giderYer').innerHTML = giderKagit();
  baslikCiz();
}
function bugunCiz(git) { seritCiz(git); secimCiz(); }

/* Gömülü slider iki aşamalı: altta ayın haftası seçilir, parmak kalkmadan yukarı gidince o haftanın günü.
   Bir hafta, perşembesi hangi aydaysa o aya aittir; böylece her ay tam 4 ya da 5 parçadır. */
const K = $('kaydirac'), M = $('mercek');
let tutuyor = false, tutulan = '', gunModu = false, onceki = null, kenarZ = null, sonNokta = null;
const haftaninAyi = hb => { const d = tarih(kaydir(hb, 3)); return [d.getFullYear(), d.getMonth()]; };
const ayHaftalari = (y, a) => ayGunleri(y, a).filter(k => tarih(k).getDay() === 4).map(k => kaydir(k, -3));
let kaydiracAy = '';
function kaydiracCiz(hb) {
  const h = ayHaftalari(...haftaninAyi(hb)), i = h.indexOf(hb);
  if (sayfa !== 'bugun') {
    kaydiracAy = ''; const ay = haftaninAyi(hb)[1];
    $('parcalar').innerHTML = h.map(p => `<span class="noktalar">${Array.from({ length: 7 }, (_, n) => { const k = kaydir(p, n), var_ = puanlilar(k, sayfa).length; return `<i class="${var_ ? 'yapildi' : ''} ${k > bugun ? 'gelecek' : ''} ${tarih(k).getMonth() !== ay ? 'komsu' : ''}">${var_ ? '<svg viewBox="0 0 12 12"><path d="M3 6.3l2.1 2.1L9 4"/></svg>' : ''}</i>`; }).join('')}</span>`).join('');
  } else if (kaydiracAy !== h[0] + bugun) { kaydiracAy = h[0] + bugun; $('parcalar').innerHTML = h.map(k => `<span class="${k > bugun ? 'gelecek' : ''}">${tarih(k).getDate()}-${tarih(kaydir(k, 6)).getDate()}</span>`).join(''); }
  [...$('parcalar').children].forEach((e, n) => e.classList.toggle('secili', n === i));
  $('topuz').style.width = 100 / h.length + '%'; $('topuz').style.transform = `translateX(${i * 100}%)`;
  K.setAttribute('aria-valuemax', h.length); K.setAttribute('aria-valuenow', i + 1); K.setAttribute('aria-valuetext', haftaAraligi(hb, true));
}
const sakin = matchMedia('(prefers-reduced-motion:reduce)');
const mercekKur = yon => {
  M.innerHTML = Array.from({ length: 7 }, (_, i) => sayfacik(kaydir(tutulan, i)).replace('<button', '<div').replace('</button>', '</div>').replace(/ (data-sec|disabled|aria-[a-z]+)(="[^"]*")?/g, '').replace(' secili', '')).join('');
  if (yon && !sakin.matches) M.animate([{ transform: `translateX(${yon * 40}px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
};
const titre = () => { try { navigator.vibrate?.(5); } catch {} };
function haftaTut(hb) {
  const yon = Math.sign(tarih(hb) - tarih(tutulan)), degisti_ = hb !== tutulan; tutulan = hb;
  secili = haftaGunu(hb, onceki);
  if (degisti_) { mercekKur(yon); titre(); }
  secimCiz(); mercekSec();
}
const mercekSec = () => { const n = Math.round((tarih(secili) - tarih(tutulan)) / 864e5); [...M.children].forEach((e, m) => e.classList.toggle('secili', m === n)); };
function gunTut(x) {
  const q = M.getBoundingClientRect(), i = Math.max(0, Math.min(6, Math.floor((x - q.left - 12) / (q.width - 24) * 7)));
  let k = kaydir(tutulan, i); if (k > bugun) k = bugun;
  if (k === secili) return;
  secili = k; titre(); secimCiz(); mercekSec();
}
function kaydiracGit(x, y) {
  sonNokta = [x, y]; const q = $('parcalar').getBoundingClientRect();
  // Yukarı çıkınca güne, aşağı inince haftaya; aradaki pay titremeyi önler
  const yukari = y < q.top - (gunModu ? 2 : 12);
  if (yukari !== gunModu) { gunModu = yukari; K.classList.toggle('gunde', gunModu); if (!yukari) haftaTut(tutulan); }
  if (gunModu) { clearTimeout(kenarZ); kenarZ = null; return gunTut(x); }
  const h = ayHaftalari(...haftaninAyi(tutulan)); let hb = h[Math.max(0, Math.min(h.length - 1, Math.floor((x - q.left) / q.width * h.length)))];
  if (hb > bugun) hb = haftaBasi(bugun);
  if (hb !== tutulan) haftaTut(hb);
  // Kenarda beklemek komşu aya geçirir
  const yon = x <= q.left + 6 ? -1 : x >= q.right - 6 ? 1 : 0;
  if (!yon) { clearTimeout(kenarZ); kenarZ = null; }
  else kenarZ ??= setTimeout(() => {
    kenarZ = null; if (!tutuyor || gunModu) return; const [y0, a0] = haftaninAyi(tutulan), d = new Date(y0, a0 + yon, 1), yeni = ayHaftalari(d.getFullYear(), d.getMonth());
    const git = yon < 0 ? yeni.at(-1) : yeni[0]; if (git > bugun) return; haftaTut(git); kaydiracGit(...sonNokta);
  }, 600);
}
const birak = iptal => {
  if (!tutuyor) return; tutuyor = false; gunModu = false; clearTimeout(kenarZ); kenarZ = null; if (iptal) secili = onceki;
  $('takvim').classList.remove('tutuyor'); K.classList.remove('gunde'); seritCiz(true); secimCiz();
};
K.addEventListener('pointerdown', e => {
  if (e.button || tutuyor) return; try { K.setPointerCapture(e.pointerId); } catch {}
  onceki = secili; tutulan = gorunenHafta(); tutuyor = true; gunModu = false; mercekKur(); $('takvim').classList.add('tutuyor'); haftaTut(tutulan); kaydiracGit(e.clientX, e.clientY);
});
K.addEventListener('pointermove', e => { if (tutuyor) kaydiracGit(e.clientX, e.clientY); });
K.addEventListener('pointerup', () => birak()); K.addEventListener('pointercancel', () => birak(true));
K.addEventListener('contextmenu', e => e.preventDefault());
K.addEventListener('keydown', e => {
  const n = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key]; if (!n) return; e.preventDefault();
  const hb = kaydir(haftaBasi(secili), 7 * n); if (hb > bugun) return; secili = haftaGunu(hb, secili); seritCiz(true); secimCiz();
});

/* Yıl ve ay görünümü */
let bakilan = tarih(bugun);
const bosluk = (y, a) => '<i></i>'.repeat((new Date(y, a, 1).getDay() + 6) % 7);
const turSayisi = k => ACIK.filter(t => puanlilar(k, t).length).length;
const okDugme = (yon, ad) => `<button class="yuvarlak" data-kay="${yon}" aria-label="${ad}"><svg viewBox="0 0 24 24"><path d="${yon < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg></button>`;
const yilGovde = d => {
  const y = d.getFullYear(), b = tarih(bugun);
  return `<div class="yil">${Array.from({ length: 12 }, (_, a) => `<button class="miniAy ${y === b.getFullYear() && a === b.getMonth() ? 'buAy' : ''}" data-ay="${y}-${a}" ${new Date(y, a, 1) > b ? 'disabled' : ''}><strong>${buyukHarf(bicim(new Date(y, a, 1), { month: 'long' }))}</strong><span class="miniGun">${bosluk(y, a)}${ayGunleri(y, a).map((k, i) => `<span class="${k === bugun ? 'bugun' : ''} d${turSayisi(k)}">${i + 1}</span>`).join('')}</span></button>`).join('')}</div>`;
};
const ayGovde = d => {
  const y = d.getFullYear(), a = d.getMonth(), g = ayGunleri(y, a);
  return `<p class="soluk">${(n => n ? `${n} idman` : 'İdman yok')(topla(g, k => turdekiler(k, 'spor').length))}</p>
    <div class="buyukAy"><div class="gunAdlari">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(n => `<span>${n}</span>`).join('')}</div><div class="ayGunler">${bosluk(y, a)}${g.map((k, i) => `<button data-git="${k}" class="${k === bugun ? 'bugun' : ''} ${k === secili ? 'secili' : ''}" ${k > bugun ? 'disabled' : ''} aria-label="${uzunTarih(k)}"><b>${i + 1}</b>${ACIK.map(t => `<i ${puanlilar(k, t).length ? `style="background:var(--${t})"` : ''}></i>`).join('')}</button>`).join('')}</div></div>`;
};
/* Yana kaydırılan sayfalar: önceki, şimdiki, sonraki. Kayma durunca ortadaki yeniden kurulur, yani geçmişe sınır yok. */
const BIRIM = {
  yil: { ad: d => d.getFullYear(), kay: (d, n) => new Date(d.getFullYear() + n, 0, 1), govde: yilGovde, once: 'Önceki yıl', sonra: 'Sonraki yıl' },
  ay: { ad: d => `<button class="yilAc" data-sayfa="yil">${buyukHarf(bicim(d, { month: 'long' }))} <small>${d.getFullYear()}</small></button>`, kay: (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1), govde: ayGovde, once: 'Önceki ay', sonra: 'Sonraki ay' }
};
let durmaZ;
function birimCiz() {
  const B = BIRIM[sayfa], var_ = B.kay(bakilan, 1) <= tarih(bugun);
  if ($('birim')?.dataset.tur !== sayfa) {
    $('alt').innerHTML = `${altBaslik('')}${okDugme(-1, B.once)}${okDugme(1, B.sonra)}</div><div id="birim" data-tur="${sayfa}"></div>`;
    $('birim').addEventListener('scroll', birimKaydi, { passive: true });
  }
  const e = $('birim'); e.innerHTML = [-1, 0, ...(var_ ? [1] : [])].map(n => `<section>${B.govde(n ? B.kay(bakilan, n) : bakilan)}</section>`).join('');
  e.scrollTo({ left: e.clientWidth, behavior: 'instant' }); birimBaslik(0);
}
function birimBaslik(n) {
  const B = BIRIM[sayfa], d = n ? B.kay(bakilan, n) : bakilan, m = String(B.ad(d)), h = $('alt').querySelector('h1');
  if (h.innerHTML !== m) h.innerHTML = m; $('alt').querySelector('[data-kay="1"]').disabled = B.kay(d, 1) > tarih(bugun);
}
function birimKaydi() {
  const e = $('birim'); if (!e?.clientWidth || !BIRIM[sayfa]) return; const n = Math.round(e.scrollLeft / e.clientWidth) - 1;
  birimBaslik(n); clearTimeout(durmaZ);
  durmaZ = setTimeout(() => { if (!e.isConnected || !BIRIM[sayfa] || Math.abs(e.scrollLeft - (n + 1) * e.clientWidth) > 2) return; if (n) { bakilan = BIRIM[sayfa].kay(bakilan, n); birimCiz(); } }, 110);
}

/* Alt uygulamalar arasındaki bağ: iki gün grubunun ortalamasını karşılaştırır, veri azsa susar */
const ortalama = (gunl, t) => { const v = gunl.map(k => turdekiler(k, t).filter(x => t !== 'diyet' || x.skor)).filter(l => l.length || t === 'gider').map(l => topla(l, TURLER[t].puan)); return v.length >= 3 ? topla(v, x => x) / v.length : null; };
const BAG = {
  gider: ['gider', l => l.some(x => x.tur === 'spor'), 'Spor yaptığın günlerde', 'Diğer günlerde', 'ortalama harcaman', n => para(Math.round(n))]
};
const bagCiz = t => {
  if (!BAG[t]) return ''; const [olcu, kosul, a, b, ne, f] = BAG[t], g = [...gunler.keys()];
  const p = ortalama(g.filter(k => kosul(gunKayitlari(k))), olcu), q = ortalama(g.filter(k => !kosul(gunKayitlari(k))), olcu);
  if (p === null || q === null) return ''; const m = Math.max(p, q) || 1;
  return `<h3>${buyukHarf(ne)}</h3><div class="bag">${[[a, p], [b, q]].map(([ad, n]) => `<div><span>${ad}</span><strong>${f(n)}</strong><i style="width:${n / m * 100}%;background:var(--${olcu})"></i></div>`).join('')}</div>`;
};
const nabizCiz = (g, t) => {
  const puan = k => topla(turdekiler(k, t), TURLER[t].puan), enCok = Math.max(1, ...g.map(puan));
  return `<div class="nabiz" role="group" aria-label="Ayın günleri">${g.map(k => { const p = puan(k), var_ = turdekiler(k, t).length; return `<button data-git="${k}" class="${tarih(k).getDay() === 1 && k !== g[0] ? 'haftaBasi' : ''} ${var_ ? 'dolu' : ''} ${k > bugun ? 'gelecek' : ''} ${k === bugun ? 'bugun' : ''}" ${k > bugun ? 'disabled' : ''} aria-label="${uzunTarih(k)}" style="--r:var(--${t})"><i style="${var_ ? `height:${p ? Math.round(20 + 80 * p / enCok) : 50}%` : ''}"></i></button>`; }).join('')}</div>`;
};
const idmanSatiri = x => `<button class="satir idman" data-duzenle="${x.id}">${turSimge(x.hacim)}<span><strong>${esc(x.ne)}</strong>${x.not ? `<small>${esc(x.not)}</small>` : ''}</span><b>${x.skor || ''}</b></button>`;
const kayitSatiri = x => { const T = TURLER[x.tur]; return `<button class="satir" data-duzenle="${x.id}"><span>${bicim(tarih(x.gun), { day: 'numeric', month: 'short' })}</span><span><strong>${esc(T.baslik(x))}</strong>${x.not ? esc(x.not) : ''}</span></button>`; };
const altBaslik = ad => `<div class="altUst"><button class="yuvarlak" data-geri aria-label="Geri"><svg viewBox="0 0 24 24"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></button><h1>${ad}</h1>`;
function altCiz() {
  const t = sayfa, T = TURLER[t], s = tarih(bugun), g = ayGunleri(s.getFullYear(), s.getMonth()), l = g.flatMap(k => turdekiler(k, t));
  let h = `${altBaslik(T.ad)}</div><p class="soluk">${T.ozet(l)}</p>${nabizCiz(g, t)}`;
  if (T.grup && l.length) {
    const o = {}; l.forEach(x => o[T.grup(x)] = (o[T.grup(x)] || 0) + T.puan(x)); const sirali = Object.entries(o).sort((p, q) => q[1] - p[1]);
    h += `<h3>Para nereye gitti</h3>` + sirali.map(([ad, n]) => `<div class="cubuk" style="${renk(t)}"><span>${esc(ad)}</span><i style="width:${n / sirali[0][1] * 100}%"></i><strong>${T.birim(n)}</strong></div>`).join('');
  }
  h += bagCiz(t);
  const son = kayitlar.filter(x => x.tur === t).sort((p, q) => q.gun.localeCompare(p.gun) || q.ts - p.ts).slice(0, 60);
  if (son.length) h += `<h3>Son kayıtlar</h3>` + son.map(kayitSatiri).join('');
  $('alt').innerHTML = h + `<button class="altEkle" data-ekle="${t}" style="${renk(t)}">${secili === bugun ? 'Bugüne' : uzunTarih(secili) + ' için'} ekle</button>`;
}

/* Puan seçici: bir çizgi, üstünde 1'den 10'a sayılar. Dokun ya da kaydır, bırakınca kaydolur. */
const puanSecici = (v, tur, ad) => `<div class="puanla ${v ? 'var' : ''}" role="slider" tabindex="0" aria-label="${ad}" aria-valuemin="1" aria-valuemax="10" ${v ? `aria-valuenow="${v}"` : ''} data-deger="${v || ''}" style="${renk(tur)};--n:${v || 1}"><div>${Array.from({ length: 10 }, (_, i) => `<i class="${v === i + 1 ? 'dolu' : ''}">${i + 1}</i>`).join('')}</div></div>`;
const puanGoster = (e, v) => {
  e.dataset.deger = v || ''; e.classList.toggle('var', !!v); e.style.setProperty('--n', v || 1); const b = e.querySelector('.balon'); if (b) b.textContent = v || '';
  v ? e.setAttribute('aria-valuenow', v) : e.removeAttribute('aria-valuenow'); [...e.lastChild.children].forEach((q, i) => q.classList.toggle('dolu', v === i + 1));
};
let puanTut = null;
const puanGit = x => { const q = puanTut.e.lastChild.getBoundingClientRect(), v = Math.max(1, Math.min(10, Math.floor((x - q.left) / q.width * 10) + 1)); if (v !== Number(puanTut.e.dataset.deger)) { puanGoster(puanTut.e, v); titre(); if (puanTut.e.closest('#puanPop')) halkaYaz(v); } };
const puanBitir = e => { const v = Number(e.dataset.deger); if (!v) return; setTimeout(() => {
  if (!e.isConnected) return;
  if (e.closest('#idmanD')) idmanPuanla(v);
  else if (e.closest('form')) { if (!formDurum) return; formDurum.secim.skor = v; $('form').requestSubmit(); } else diyetPuanla(v);
}, 260); };
document.addEventListener('pointerdown', e => { const p = e.target.closest?.('.puanla'); if (!p || e.button || puanTut || e.clientX < p.lastChild.getBoundingClientRect().left - 10) return; puanTut = { e: p, eski: p.dataset.deger }; try { p.setPointerCapture(e.pointerId); } catch {} p.classList.add('tutuk'); puanGit(e.clientX); });
document.addEventListener('pointermove', e => {
  if (!puanTut) return; const t = puanTut;
  if (t.halka) {
    if (!t.acik && Math.abs(e.clientX - t.x0) < 10) return; t.acik = true; t.vazgec = e.clientY > t.alt;
    if (t.vazgec) { puanGoster(t.e, Number(t.eski)); return halkaYaz(Number(t.eski)); }
  }
  puanGit(e.clientX);
});
const puanBirak = iptal => { if (!puanTut) return; const { e, eski, halka, acik, vazgec } = puanTut; puanTut = null; e.classList.remove('tutuk'); if (halka && (iptal || vazgec)) return popKapat(true); if (halka && !acik) return; iptal ? puanGoster(e, Number(eski)) : puanBitir(e); };
document.addEventListener('pointerup', () => puanBirak()); document.addEventListener('pointercancel', () => puanBirak(true));
document.addEventListener('keydown', e => {
  const p = e.target.closest?.('.puanla'); if (!p) return; const n = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (n) { e.preventDefault(); puanGoster(p, Math.max(1, Math.min(10, Number(p.dataset.deger || 0) + n))); } else if (e.key === 'Enter') { e.preventDefault(); puanBitir(p); }
});
const COP = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/></svg>';

/* Diyet sayfasının gün kısmı: takvimde seçili güne yazı ve puan. Yazı kendiliğinden saklanır, halkadan puan verilince gün tamamlanır. Görünüm hep aynıdır. */
let taslak = null, degisti = false, taslakZ, sira = Promise.resolve();
function diyetCiz() {
  const x = turdekiler(secili, 'diyet').at(-1); taslak = null; popKapat();
  $('gunListe').innerHTML = `<div class="diyetGun"><button id="puanHalka" class="${x?.skor ? 'dolu' : ''}" aria-label="Günün puanı, ${x?.skor || 'verilmedi'}">${x?.skor || '?'}</button>
    <div class="notKagit"><textarea id="diyetNot" aria-label="Günün notu" placeholder="Ne yedin, nasıl geçti?">${esc(x?.not)}</textarea></div></div>
    <p id="diyetDurum" class="hata" role="alert"></p><button id="diyetSil" class="cop kose" aria-label="Bu günün diyet kaydını sil" ${x ? '' : 'hidden'}>${COP}</button>`;
}
/* Halkaya basılı tutunca halka öne fırlayıp kapsül gibi sağa uzar; parmak kaydıkça sayı değişir, bırakınca gün kaydolur.
   Kaydırmadan bırakılırsa kapsül açık kalır, sayıya dokunulabilir. Parmak iyice aşağı inerse vazgeçilir. */
const halkaYaz = v => { const h = $('puanHalka'); if (h) { h.textContent = v || '?'; h.classList.toggle('dolu', !!v); h.setAttribute('aria-label', `Günün puanı, ${v || 'verilmedi'}`); } };
const kayitliPuan = () => turdekiler(secili, 'diyet').at(-1)?.skor || 0;
let geriTusu = null; // Android geri tuşu (ve Esc) açık kapsülü kapatsın, sayfadan çıkmasın
function popKapat(geri) {
  const p = $('puanPop'), h = $('puanHalka'); if (!p) return; geriTusu?.destroy(); geriTusu = null; if (geri) halkaYaz(kayitliPuan());
  const son = () => { p.remove(); if (h) h.style.opacity = ''; };
  p.removeAttribute('id'); p.classList.add('kapaniyor');
  if (!h?.isConnected || sakin.matches) return son();
  // Kapsül geri toplanıp yeniden halka olur
  p.animate([{ width: p.style.width, height: '84px', top: p.style.top }, { width: '104px', height: '104px', top: p.dataset.ust + 'px' }], { duration: 230, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(son, son);
}
function popAc() {
  if ($('puanPop')) return $('puanPop').firstChild;
  const p = document.createElement('div'), h = $('puanHalka'), q = h.getBoundingClientRect(), g = $('gunListe').getBoundingClientRect(), en = g.width - 2 * (q.left - g.left);
  p.id = 'puanPop'; p.className = 'kapsul'; p.dataset.ust = q.top; p.innerHTML = puanSecici(kayitliPuan(), 'diyet', 'Günün puanı');
  p.firstChild.insertAdjacentHTML('beforeend', '<b class="balon"></b>'); p.firstChild.append(p.querySelector('.puanla > div')); // sayılar son çocuk kalmalı
  Object.assign(p.style, { left: q.left + 'px', width: en + 'px', top: q.top + 10 + 'px' });
  document.body.append(p); h.style.opacity = 0;
  try { geriTusu = new CloseWatcher(); geriTusu.onclose = () => { geriTusu = null; popKapat(true); }; } catch {} puanGoster(p.firstChild, kayitliPuan());
  if (!sakin.matches) {
    p.animate([
      { width: '104px', height: '104px', top: q.top + 'px', transform: 'scale(1)', easing: 'cubic-bezier(.2,.8,.4,1)' },
      { width: '104px', height: '104px', top: q.top + 'px', transform: 'scale(1.14)', offset: .32, easing: 'cubic-bezier(.3,.9,.3,1.15)' },
      { width: en + 'px', height: '84px', top: q.top + 10 + 'px', transform: 'scale(1)' }], { duration: 420 });
    p.firstChild.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], { duration: 420 });
  }
  return p.firstChild;
}
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('#puanHalka');
  if (h && !e.button && !puanTut) { const p = popAc(); puanTut = { e: p, eski: p.dataset.deger, halka: h, x0: e.clientX, alt: h.getBoundingClientRect().bottom + 110 }; try { h.setPointerCapture(e.pointerId); } catch {} p.classList.add('tutuk'); titre(); }
  else if ($('puanPop') && !e.target.closest?.('#puanPop')) popKapat(true);
}, true);
// Taslak sayfa açık kaldıkça durur: puan kaydedilirken yazılan yazı puanı ezmesin
const diyetPuanla = async v => {
  taslakAl().skor = v; await diyetSakla(); if (sayfa !== 'diyet') return; popKapat(degisti); if (!degisti) halkaYaz(v);
  if (!degisti && !sakin.matches) $('puanHalka')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 260 });
};
const taslakAl = () => { degisti = true; return taslak ??= { gun: secili, skor: turdekiler(secili, 'diyet').at(-1)?.skor ?? null, not: $('diyetNot').value }; };
const diyetSakla = () => { clearTimeout(taslakZ); if (degisti) { degisti = false; const d = { ...taslak }; sira = sira.then(() => diyetYaz(d)); } return sira; };
async function diyetYaz(d) {
  const eski = turdekiler(d.gun, 'diyet').at(-1), not = d.not.trim(), durum = m => { if ($('diyetDurum')) $('diyetDurum').textContent = m; };
  const x = { ...eski, id: eski?.id ?? 'd' + d.gun.replace(/-/g, ''), gun: d.gun, ts: eski?.ts ?? Date.now(), tur: 'diyet', skor: d.skor, not };
  try { if (d.skor || not) await kaydet(x, null, true); else if (eski) await sil(eski, true); durum('');
    if (sayfa === 'diyet' && !tutuyor) { const e = S.querySelector(`[data-sec="${d.gun}"]`); if (e) e.outerHTML = sayfacik(d.gun); baslikCiz(); }
    if ($('diyetSil') && secili === d.gun) $('diyetSil').hidden = !(d.skor || not); }
  catch { if (taslak?.gun === d.gun) degisti = true; durum('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
}
document.addEventListener('input', e => { if (e.target.id !== 'diyetNot') return; taslakAl().not = e.target.value; clearTimeout(taslakZ); taslakZ = setTimeout(diyetSakla, 500); });

const SAYFALAR = ['bugun', 'yil', 'ay', ...ACIK];
let evAcik = false; // takvimi açık olan sayfa
function yenile() {
  if (tutuyor) birak(true);
  gruplandir(); const ev = TAKVIMLI.includes(sayfa); document.body.dataset.sayfa = sayfa;
  if (sayfa !== 'diyet') popKapat();
  $('ev').hidden = !ev; $('alt').hidden = ev;
  ev ? bugunCiz(evAcik !== sayfa) : BIRIM[sayfa] ? birimCiz() : altCiz();
  evAcik = ev && sayfa; $('alt').classList.toggle('tam', !!BIRIM[sayfa]);
}
let gecmis = [];
const yonlen = async () => {
  await diyetSakla(); const h = location.hash.slice(1), once = sayfa; sayfa = SAYFALAR.includes(h) ? h : 'bugun';
  const i = gecmis.lastIndexOf(sayfa); gecmis = sayfa === 'bugun' ? ['bugun'] : i >= 0 ? gecmis.slice(0, i + 1) : [...gecmis, sayfa];
  $('alt').scrollTop = 0; yenile();
  // Ay ile yıl arasında yakınlaşma, uzaklaşma hissi
  if (BIRIM[sayfa] && BIRIM[once] && once !== sayfa && !sakin.matches) $('birim').animate([{ transform: `scale(${sayfa === 'yil' ? 1.25 : .8})`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
};
const sayfaAc = t => {
  if (t === sayfa) return; const i = gecmis.lastIndexOf(t);
  if (i >= 0) history.go(i - gecmis.length + 1); else if (t === 'bugun') location.replace('#bugun'); else location.hash = t;
};
const geriGit = () => gecmis.length > 1 ? history.back() : sayfaAc('bugun');
// İki parmakla (bilgisayarda Ctrl + tekerlek ya da dokunmatik yüzey): ayda uzaklaşınca yıl, yılda yakınlaşınca ay
let kistir = 0;
const uzaklik = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
const yakinlas = (yon, x, y) => { if (yon < 0 && sayfa === 'ay') sayfaAc('yil'); else if (yon > 0 && sayfa === 'yil') { const b = document.elementFromPoint(x, y)?.closest('[data-ay]:not(:disabled)'); if (b) b.click(); } };
$('alt').addEventListener('touchstart', e => { kistir = e.touches.length === 2 ? uzaklik(e.touches) : 0; }, { passive: true });
$('alt').addEventListener('touchmove', e => {
  if (!kistir || e.touches.length !== 2) return; const o = uzaklik(e.touches) / kistir, [p, q] = e.touches;
  if (o < .75 || o > 1.35) { kistir = 0; yakinlas(o < 1 ? -1 : 1, (p.clientX + q.clientX) / 2, (p.clientY + q.clientY) / 2); }
}, { passive: true });
let tekerZ = 0;
$('alt').addEventListener('wheel', e => { if (!e.ctrlKey || !BIRIM[sayfa]) return; e.preventDefault(); if (Date.now() - tekerZ < 500 || Math.abs(e.deltaY) < 2) return; tekerZ = Date.now(); yakinlas(e.deltaY > 0 ? -1 : 1, e.clientX, e.clientY); }, { passive: false });
addEventListener('hashchange', yonlen);

/* ───────── İdman ekleme: rutin seç, nasıl geçtiğini söyle ─────────
   Rutinler geçmiş idmanlardan kendiliğinden oluşur (aynı ad ve tür tek rutindir), en çok yapılan başta. */
const rutinAnahtar = x => x.ne.trim().toLocaleLowerCase('tr') + '|' + (x.hacim || '');
function rutinler() {
  const m = new Map(), sirali = [...kayitlar].sort((a, b) => a.ts - b.ts);
  for (const x of sirali) if (x.tur === 'spor' || x.tur === 'rutin') {
    const k = rutinAnahtar(x), o = m.get(k) || { ne: x.ne.trim(), hacim: x.hacim, n: 0, sira: m.size };
    if (x.tur === 'spor') o.n++; else o.kaldirildi = x.kaldirildi; m.set(k, o);
  }
  const l = [...m.values()].filter(o => !o.kaldirildi);
  // Türü yazılmamış eski kayıt, aynı adın türlüsü varsa listeyi kalabalıklaştırmaz
  return l.filter(o => o.hacim || !l.some(q => q.hacim && q.ne.toLocaleLowerCase('tr') === o.ne.toLocaleLowerCase('tr'))).sort((a, b) => b.n - a.n || a.sira - b.sira);
}
let idmanSecim = null, adimSimdi = '';
const idmanAc = () => { idmanAdim(rutinler().length ? 'liste' : 'yeni', null, true); $('idmanD').showModal(); if (adimSimdi === 'yeni') $('rutinAd').focus(); };
function idmanAdim(adim, x, ilk) {
  const l = rutinler(), gun = secili === bugun ? 'bugün' : uzunTarih(secili), geri = adimSimdi && adim === 'liste'; adimSimdi = adim; idmanSecim = x || null;
  $('rutinKaldir').hidden = adim !== 'puan';
  $('idmanGeri').hidden = adim === 'liste' || !l.length;
  $('idmanBaslik').innerHTML = adim === 'puan' ? `<small>${turSimge(x.hacim)}${esc(x.hacim)}</small><span>${esc(x.ne)}</span>` : adim === 'yeni' ? 'Yeni idman' : `İdman <small>${gun}</small>`;
  $('idmanIci').innerHTML = adim === 'liste'
    ? `<div class="rutinler">${l.map((o, i) => `<button data-rutin="${i}">${turSimge(o.hacim)}<span>${esc(o.ne)}</span></button>`).join('')}<button class="yeniRutin" data-adim="yeni" aria-label="Yeni idman"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>`
    : adim === 'puan'
    ? `<textarea id="idmanNot" rows="1" aria-label="İdman notu" placeholder="Not (istersen)"></textarea><h3>Nasıl geçti?</h3><div class="kapsul sabit" style="${renk('spor')}">${puanSecici(0, 'spor', 'Nasıl geçti?').replace('<div>', '<b class="balon"></b><div>')}</div>`
    : `<form id="rutinForm" novalidate><label>Adı<input id="rutinAd" class="buyukYazi" autocomplete="off" enterkeyhint="done" value="${esc(x?.ne)}"></label><div><strong>Türü</strong><div class="secenek hacimler">${Object.keys(IDMAN_TUR).map(h => `<button type="button" data-hacim="${h}" aria-pressed="false">${turSimge(h)}${h}</button>`).join('')}</div></div><p class="hata" id="rutinHata" hidden></p><button class="ana">Kaydet</button></form>`;
  if (!ilk && !sakin.matches) $('idmanIci').animate([{ transform: `translateX(${geri ? -40 : 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
  if (adim === 'yeni' && !ilk) $('rutinAd').focus();
}
async function idmanPuanla(v) {
  if (!idmanSecim) return; const x = idmanSecim; idmanSecim = null;
  try { await kaydet({ id: yeniId(), gun: secili, ts: Date.now(), tur: 'spor', ne: x.ne, hacim: x.hacim, skor: v, not: $('idmanNot').value.trim() }); $('idmanD').close(); }
  catch { idmanSecim = x; bildir('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
}
const rutinYaz = (o, kaldirildi) => { const e = kayitlar.find(x => x.tur === 'rutin' && rutinAnahtar(x) === rutinAnahtar(o)); return kaydet({ id: e?.id ?? yeniId(), gun: e?.gun ?? bugun, ts: e?.ts ?? Date.now(), tur: 'rutin', ne: o.ne, hacim: o.hacim, kaldirildi }); };
async function rutinKaldir() {
  const x = idmanSecim; if (!x) return; await rutinYaz(x, true); idmanAdim(rutinler().length ? 'liste' : 'yeni');
  bildir('Rutin kaldırıldı, geçmiş idmanlar duruyor', async () => { await rutinYaz(x, false); if ($('idmanD').open) idmanAdim('liste'); });
}
$('idmanD').addEventListener('submit', async e => {
  e.preventDefault(); const hacim = $('idmanIci').querySelector('[data-hacim][aria-pressed=true]')?.dataset.hacim, ne = $('rutinAd').value.trim() || (['Koşu', 'Yüzme'].includes(hacim) ? hacim : '');
  const hata = !ne ? 'Adını yaz.' : !hacim ? 'Türünü seç.' : ''; $('rutinHata').textContent = hata; $('rutinHata').hidden = !hata; if (hata) { if (!ne) $('rutinAd').focus(); return; }
  try { await rutinYaz({ ne, hacim }, false); idmanAdim('liste'); const i = rutinler().findIndex(o => rutinAnahtar(o) === rutinAnahtar({ ne, hacim })); const b = $('idmanIci').querySelector(`[data-rutin="${i}"]`); b?.scrollIntoView({ block: 'nearest' }); b?.classList.add('taze'); }
  catch { $('rutinHata').textContent = 'Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'; $('rutinHata').hidden = false; }
});
// Geri tuşu önce listeye döner, listedeyken pencereyi kapatır
$('idmanD').addEventListener('cancel', e => { if (e.cancelable && adimSimdi !== 'liste' && rutinler().length) { e.preventDefault(); idmanAdim('liste'); } });
$('idmanD').addEventListener('close', () => { adimSimdi = ''; idmanSecim = null; $('idmanIci').innerHTML = ''; });

/* ───────── Kayıt formu ───────── */
let formDurum = null;
function formAc(tur, x) {
  const T = TURLER[tur], gun = x?.gun ?? secili; formDurum = { tur, x, gun, secim: {} };
  $('formBaslik').innerHTML = `${{ gider: 'Harcama', spor: 'İdman' }[tur]} <small>${gunAdi(gun) === 'Bugün' ? 'bugün' : uzunTarih(gun)}</small>`;
  $('form').innerHTML = T.alanlar.map(f => {
    const v = x?.[f.k];
    if (f.tip === 'secim') { formDurum.secim[f.k] = v ?? (f.zorunlu ? undefined : f.sec[0]); return `<div><strong>${f.ad}</strong><div class="secenek" data-alan="${f.k}">${(v != null && !f.sec.includes(v) ? [v, ...f.sec] : f.sec).map(s => `<button type="button" data-secenek="${esc(s)}" aria-pressed="${s === formDurum.secim[f.k]}">${esc(s)}</button>`).join('')}</div></div>`; }
    if (f.tip === 'skor') { formDurum.secim[f.k] = v; return `<div><strong>${f.ad}</strong>${puanSecici(v, tur, f.ad)}</div>`; }
    return `<label>${f.ad}<input id="a-${f.k}" autocomplete="off" ${f.zorunlu ? 'class="buyukYazi" enterkeyhint="done"' : ''} ${f.tip === 'sayi' ? 'class="sayi" inputmode="decimal"' : ''} value="${esc(f.tip === 'sayi' && v != null ? String(v).replace('.', ',') : v)}"></label>`;
  }).join('') + `<p class="hata" id="formHata" hidden></p><button class="ana">Kaydet</button>`;
  $('formSil').hidden = !x; $('formD').showModal(); $('form').querySelector('input').focus();
}
$('form').addEventListener('submit', async e => {
  e.preventDefault(); if (!formDurum) return;
  const { tur, x, gun, secim } = formDurum, v = { ...secim }; let hata = '';
  for (const f of TURLER[tur].alanlar) {
    if (f.tip === 'secim') { if (!v[f.k]) hata ||= 'Türünü seç.'; continue; }
    if (f.tip === 'skor') { if (!v[f.k]) hata ||= 'Şimdi bir puan seç.'; continue; }
    const el = $('a-' + f.k);
    if (f.tip === 'sayi') { v[f.k] = sayiOku(el.value); if (!(v[f.k] > 0)) hata ||= `${f.ad} için sıfırdan büyük bir sayı yaz.`; }
    else { v[f.k] = el.value.trim(); if (f.zorunlu && !v[f.k]) ['Koşu', 'Yüzme'].includes(secim.hacim) ? v[f.k] = secim.hacim : hata ||= 'İdmanın adını yaz.'; }
  }
  if (hata) { $('formHata').textContent = hata; $('formHata').hidden = false; if (tur === 'spor' && !v.ne) $('a-ne').focus(); return; }
  const durum = formDurum; formDurum = null; // çift dokunuş iki kayıt açmasın
  try { await kaydet({ ...x, id: x?.id ?? yeniId(), gun, ts: x?.ts ?? Date.now(), tur, ...v }); $('formD').close(); bildir('Kaydedildi'); }
  catch { formDurum = durum; $('formHata').textContent = 'Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'; $('formHata').hidden = false; }
});

let bildirimZ;
function bildir(m, geri, ad = 'Geri al', sure = 6000) {
  const k = $('bildirim'), b = k.querySelector('button'); k.firstChild.textContent = m; b.hidden = !geri; b.textContent = ad;
  b.onclick = () => { k.hidden = true; geri?.(); };
  // Açık pencerenin üstünde görünmesi için içine taşınır
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(k); k.hidden = false;
  clearTimeout(bildirimZ); bildirimZ = setTimeout(() => k.hidden = true, geri ? sure : 2500);
}

// Bildirim sağa, sola ya da aşağı kaydırılınca hemen gider; az kaydırılırsa yerine döner
{ const k = $('bildirim'); let t = null;
  const yer = e => { const dx = e.clientX - t.x, dy = Math.max(0, e.clientY - t.y); return Math.abs(dx) >= dy ? [dx, 0] : [0, dy]; };
  k.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; t = { x: e.clientX, y: e.clientY, an: performance.now() }; try { k.setPointerCapture(e.pointerId); } catch {} clearTimeout(bildirimZ); });
  k.addEventListener('pointermove', e => { if (!t) return; const [x, y] = yer(e); k.style.transform = `translate(${x}px,${y}px)`; k.style.opacity = Math.max(.25, 1 - (Math.abs(x) + y * 2) / 320); });
  const bitir = e => {
    if (!t) return; const [x, y] = yer(e), yol = Math.abs(x) + y, git = e.type === 'pointerup' && (yol > 70 || (yol > 24 && yol / (performance.now() - t.an) > .4)); t = null;
    const once = k.style.transform || 'none', soluk = k.style.opacity || 1; k.style.transform = k.style.opacity = '';
    if (!git) { if (yol) k.animate([{ transform: once, opacity: soluk }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' }); bildirimZ = setTimeout(() => k.hidden = true, 2500); return; }
    const son = () => { k.hidden = true; }; if (sakin.matches) return son();
    const metin = k.firstChild.textContent; k.animate([{ transform: once, opacity: soluk }, { transform: x ? `translateX(${Math.sign(x) * 110}%)` : 'translateY(140px)', opacity: 0 }], { duration: 170, easing: 'ease-in' }).finished.then(() => { if (k.firstChild.textContent === metin) son(); }, son);
  };
  k.addEventListener('pointerup', bitir); k.addEventListener('pointercancel', bitir);
}

/* ───────── Yedek ─────────
   Klasörde: gunler-TARİH-CİHAZ.json (günde bir dosya, son 14'ü kalır) ve foto/KAYIT.jpg */
let klasor = null, izin = null, cihaz = '', yedekZ, yaziliyor = null, bekleyen = null;
const onizleme = self !== top;
const paket = () => ({ uygulama: 'gunler', surum: 1, zaman: Date.now(), kayitlar });
const paketGecerli = p => p?.uygulama === 'gunler' && Array.isArray(p.kayitlar) && p.kayitlar.every(x => typeof x.id === 'string' && /^\w+$/.test(x.id) && /^\d{4}-\d\d-\d\d$/.test(x.gun) && Object.hasOwn(TURLER, x.tur)
  && (x.tur !== 'spor' || (typeof x.ne === 'string' && (x.dk > 0 || (Number.isInteger(x.skor) && x.skor > 0 && x.skor <= 10)))) && (x.tur !== 'diyet' || x.skor == null || (Number.isInteger(x.skor) && x.skor > 0 && x.skor <= 10)) && (x.tur !== 'rutin' || typeof x.ne === 'string') && (x.tur !== 'gider' || x.tutar > 0) && (x.tur !== 'dusunce' || typeof x.metin === 'string'));
const dosyaYaz = async (kls, ad, icerik) => { const h = await kls.getFileHandle(ad, { create: true }), w = await h.createWritable(); await w.write(icerik); await w.close(); };
let sonYedek = 0, sonDegisim = 0;
const yedekPlanla = () => { sonDegisim = Date.now(); ayarYaz('sonDegisim', sonDegisim).catch(() => {}); clearTimeout(yedekZ); yedekZ = setTimeout(() => yedekle().catch(() => {}), 1500); };
async function yedekle() {
  if (!klasor || bekleyen || !kayitlar.length) return false;
  izin = await klasor.queryPermission({ mode: 'readwrite' }); if (izin !== 'granted') { return false; }
  while (yaziliyor) await yaziliyor.catch(() => {});
  yaziliyor = (async () => {
    const fk = await klasor.getDirectoryHandle('foto', { create: true }), var_ = new Set();
    for await (const ad of fk.keys()) var_.add(ad);
    for (const x of kayitlar) if (x.tur === 'foto' && !var_.has(x.id + '.jpg')) { const b = await fotoOku(x.id); if (b) await dosyaYaz(fk, x.id + '.jpg', b); }
    await dosyaYaz(klasor, `gunler-${bugun}-${cihaz}.json`, JSON.stringify(paket()));
    const eski = []; for await (const ad of klasor.keys()) if (new RegExp(`^gunler-\\d{4}-\\d\\d-\\d\\d-${cihaz}\\.json$`).test(ad)) eski.push(ad);
    for (const ad of eski.sort().slice(0, -14)) await klasor.removeEntry(ad);
    await ayarYaz('sonYedek', sonYedek = Date.now());
  })();
  try { await yaziliyor; } catch (e) { bildir('Klasöre yedek yazılamadı. Ayarlardan klasörü yeniden seç.'); throw e; } finally { yaziliyor = null; }
  ayarCiz(); return true;
}
/* Android'de Chrome klasör iznini uygulama kapanınca sıfırlar. Her açılışta sormak yerine, yedeklenmemiş
   kayıt varsa ve son yedek üç günü geçtiyse tek dokunuşluk bir hatırlatma çıkar. */
const YEDEK_GUN = 3;
const izinleYedekle = async () => { try { izin = await klasor.requestPermission({ mode: 'readwrite' }); if (izin === 'granted' && await yedekle()) bildir('Yedek yazıldı'); else bildir('Yedek alınmadı, izin verilmedi'); } catch {} };
const yedekHatirlat = () => {
  if (!klasor || izin === 'granted' || sonDegisim <= sonYedek || Date.now() - sonYedek < YEDEK_GUN * 864e5) return;
  const g = Math.floor((Date.now() - sonYedek) / 864e5); bildir(sonYedek ? `${g} gündür yedek alınmadı` : 'Henüz yedek alınmadı', izinleYedekle, 'Yedekle', 12000);
};
async function klasordekiYedek(k) {
  let enYeni = null;
  for await (const [ad, h] of k.entries()) if (h.kind === 'file' && /^gunler-.*\.json$/.test(ad)) try { const p = JSON.parse(await (await h.getFile()).text()); if (paketGecerli(p) && (!enYeni || p.zaman > enYeni.zaman)) enYeni = p; } catch {}
  return enYeni;
}
// Geri yükleme birleştirir: telefondaki kayıtlar silinmez, aynı kayıt iki kez eklenmez
async function geriYukle(p, fotoGetir) {
  const varOlan = new Set(kayitlar.map(x => x.id)); let n = 0, eksik = 0;
  for (const x of p.kayitlar) {
    if (varOlan.has(x.id)) continue; let b = null;
    if (x.tur === 'foto') { b = await fotoGetir(x.id).catch(() => null); if (!b) { eksik++; continue; } }
    await islem(['kayit', 'foto'], 'readwrite', t => { t.objectStore('kayit').put(x); if (b) t.objectStore('foto').put(b, x.id); }); n++;
  }
  await yukle(); bildir(`${n} kayıt geri yüklendi${eksik ? `, ${eksik} fotoğraf bulunamadı` : ''}`);
}
async function ayarCiz() {
  const son = await ayarOku('sonYedek').catch(() => null);
  $('yedekDurum').textContent = onizleme ? 'Bu bir önizleme. Klasöre yedek ve dosya indirme, uygulamayı kendi adresinden açınca çalışır.'
    : !self.showDirectoryPicker ? 'Bu tarayıcı klasöre yazamıyor. Güncel Chrome kullan veya aşağıdan dosya indir.'
    : klasor ? `"${klasor.name}" klasörüne yedekleniyor. ${izin === 'granted' ? '' : 'Chrome bu açılışta izin bekliyor, Şimdi yedekle deyince sorar. '}${son ? 'Son yedek: ' + bicim(son, { dateStyle: 'medium', timeStyle: 'short' }) : 'Henüz yedek yazılmadı.'}`
    : 'Telefonda bir klasör seç. İzin açıkken her değişiklikten sonra oraya yedek yazılır, son 14 dosya saklanır.';
  $('klasorSec').textContent = klasor ? 'Klasörü değiştir' : 'Yedek klasörü seç'; $('klasorSec').disabled = onizleme || !self.showDirectoryPicker;
  $('klasorSec').style.opacity = $('klasorSec').disabled ? .4 : 1;
  $('simdiYedekle').hidden = !klasor; $('dosyaIndir').hidden = onizleme;
  $('yedekSoru').hidden = !bekleyen; if (bekleyen) $('yedekSoruMetin').textContent = `Bu klasörde ${bekleyen.kayitlar.length} kayıtlık bir yedek var.`;
}
$('klasorSec').onclick = async () => {
  let k; try { k = await showDirectoryPicker({ mode: 'readwrite', id: 'gunler' }); } catch (e) { if (e.name !== 'AbortError') bildir('Bu klasör açılamadı. Belgeler içinde yeni bir klasör dene.'); return; }
  try {
    klasor = k; izin = 'granted'; await ayarYaz('klasor', k); const p = await klasordekiYedek(k), var_ = new Set(kayitlar.map(x => x.id));
    bekleyen = p && p.kayitlar.some(x => !var_.has(x.id)) ? p : null; await ayarCiz(); if (!bekleyen && await yedekle()) bildir('Yedek yazıldı');
  } catch { bildir('Klasör hazırlanamadı.'); }
};
$('soruYukle').onclick = async () => { const p = bekleyen; try { const fk = await klasor.getDirectoryHandle('foto', { create: true }); await geriYukle(p, async id => new Blob([await (await fk.getFileHandle(id + '.jpg')).getFile()], { type: 'image/jpeg' })); bekleyen = null; await yedekle(); } catch { bildir('Geri yükleme tamamlanamadı. Yeniden dene.'); } ayarCiz(); };
$('soruAtla').onclick = () => { bekleyen = null; ayarCiz(); yedekle().catch(() => {}); };
$('simdiYedekle').onclick = () => kayitlar.length ? izinleYedekle() : bildir('Henüz yedeklenecek kayıt yok');
const b64 = b => new Promise((ok, ret) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ret; r.readAsDataURL(b); });
$('dosyaIndir').onclick = async () => {
  if (!kayitlar.length) return bildir('Henüz yedeklenecek kayıt yok');
  const parca = [JSON.stringify(paket()).slice(0, -1), ',"fotolar":{']; let ilk = true;
  for (const x of kayitlar) if (x.tur === 'foto') { const b = await fotoOku(x.id); if (b) { parca.push(`${ilk ? '' : ','}"${x.id}":"${await b64(b)}"`); ilk = false; } }
  parca.push('}}'); const a = document.createElement('a'), u = URL.createObjectURL(new Blob(parca, { type: 'application/json' }));
  a.href = u; a.download = `gunler-tam-yedek-${bugun}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
};
$('dosyaYukle').onclick = () => { $('yedekDosya').value = ''; $('yedekDosya').click(); };
$('yedekDosya').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const p = JSON.parse(await f.text()); if (!paketGecerli(p)) throw 0; await geriYukle(p, async id => { const v = p.fotolar?.[id]; return v?.startsWith('data:image/') ? (await b64Blob(v)) : null; }); yedekPlanla(); }
  catch { bildir('Bu dosya bir Günler yedeği değil.'); }
};
const b64Blob = async v => { const h = atob(v.split(',')[1]), d = new Uint8Array(h.length); for (let i = 0; i < h.length; i++) d[i] = h.charCodeAt(i); return new Blob([d], { type: 'image/jpeg' }); };

/* ───────── Dokunuşlar ───────── */
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) { if (e.target.matches('dialog')) { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top) e.target.close(); } return; }
  const d = b.dataset;
  if (d.sec) { secili = d.sec; secimCiz(); }
  else if ('geri' in d) geriGit();
  else if (d.ay) { bakilan = new Date(...d.ay.split('-').map(Number), 1); sayfaAc('ay'); }
  else if (d.kay) { const e = $('birim'); e.scrollTo({ left: e.clientWidth * (1 + Number(d.kay)), behavior: sakin.matches ? 'instant' : 'smooth' }); }
  else if (d.git) { secili = d.git; sayfaAc(gecmis.findLast(t => t !== 'bugun' && TAKVIMLI.includes(t)) || 'bugun'); }
  else if (d.sayfa) sayfaAc(d.sayfa);
  else if (d.ekle) d.ekle === 'spor' ? idmanAc() : formAc(d.ekle);
  else if (d.rutin) { const x = rutinler()[Number(d.rutin)]; x.hacim ? idmanAdim('puan', x) : idmanAdim('yeni', x); }
  else if (d.adim) idmanAdim(d.adim);
  else if (b.id === 'rutinKaldir') rutinKaldir();
  else if (d.hacim) { for (const q of b.parentNode.children) q.setAttribute('aria-pressed', q === b); $('rutinHata').hidden = true; }
  else if (b.id === 'diyetSil') { await diyetSakla(); const x = turdekiler(secili, 'diyet').at(-1); if (x) await sil(x); }
  else if (b.id === 'puanHalka' && !e.detail) popAc().focus(); // klavye
  else if (d.secenek) { const g = b.parentNode; formDurum.secim[g.dataset.alan] = d.secenek; for (const q of g.children) q.setAttribute('aria-pressed', q === b); if (formDurum.secim.skor) setTimeout(() => formDurum && $('form').requestSubmit(), 180); }
  else if (d.duzenle) { const x = kayitlar.find(k => k.id === d.duzenle); formAc(x.tur, x); }
  else if (b.id === 'formSil') { const { x } = formDurum; $('formD').close(); await sil(x); }
  else if ('kapat' in d) b.closest('dialog').close();
});
$('formD').addEventListener('close', () => { formDurum = null; $('form').innerHTML = ''; });
$('buguneDon').onclick = () => { secili = bugun; seritCiz(); secimCiz(); haftayaGit(true); };
$('ayarAc').onclick = () => { ayarCiz(); $('ayarD').showModal(); };
// Ana ekranda başlık ayı, ay görünümünde aynı başlık yılı açar
$('ayAdi').onclick = () => { bakilan = tarih(haftaninGunu(gorunenHafta())); sayfaAc('ay'); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { diyetSakla(); if (yedekZ) yedekle().catch(() => {}); } else if (anahtar(new Date()) !== bugun) { const eski = bugun; bugun = anahtar(new Date()); if (secili === eski) secili = bugun; yenile(); } });

/* ───────── Açılış ───────── */
async function yukle() {
  kayitlar = await islem('kayit', 'readonly', t => t.objectStore('kayit').getAll());
  const cevrilen = kayitlar.map(turCevir).filter(Boolean);
  if (cevrilen.length) {
    await islem('kayit', 'readwrite', t => { for (const x of cevrilen) t.objectStore('kayit').put(x); });
    const m = new Map(cevrilen.map(x => [x.id, x])); kayitlar = kayitlar.map(x => m.get(x.id) || x);
  }
  yonlen();
}
(async () => {
  try {
    klasor = await ayarOku('klasor') || null; cihaz = await ayarOku('cihaz');
    if (!cihaz) { cihaz = Math.random().toString(36).slice(2, 6); await ayarYaz('cihaz', cihaz); }
    izin = klasor ? await klasor.queryPermission({ mode: 'readwrite' }) : null;
    sonYedek = await ayarOku('sonYedek') || 0; sonDegisim = await ayarOku('sonDegisim') || 0;
    await yukle(); yedekHatirlat();
  } catch { await yonlen(); $('uyari').hidden = false; $('uyari').textContent = 'Bu pencerede veri saklanamıyor.'; }
  if (!onizleme && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}