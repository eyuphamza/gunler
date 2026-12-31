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
  yapilacak: { ad: 'Yapılacak', gizli: 1 }, // metin ve bitti (bitirildiği gün, yoksa null)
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
      { k: 'not', ad: 'Not', tip: 'yazi', yaninda: 'dk' },
      { k: 'dk', ad: 'Süre', tip: 'sure' },
      { k: 'skor', ad: 'Nasıl geçti?', tip: 'skor' }],
    serit: l => enYogun(l).ne, puan: x => x.skor || 0,
    baslik: x => x.ne + (x.hacim && x.hacim !== x.ne ? `, ${x.hacim.toLocaleLowerCase('tr')}` : '') + (x.skor ? `, ${x.skor}/10` : ''),
    ozet: l => l.length ? `Bu ay ${l.length} idman yaptın` : 'Bu ay idman yok'
  },
  gider: {
    ad: 'Gider', ikon: '<path d="M5 3v18l3-2 2 2 2-2 2 2 2-2 3 2V3z"/><path d="M9 8h6M9 12h6"/>',
    serit: l => { const n = topla(l, x => x.tutar); return (n < 10000 ? eksi(Math.round(n)) : '-' + new Intl.NumberFormat('tr-TR', { notation: 'compact' }).format(n)) + '₺'; }, puan: x => x.tutar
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
// Harcama kategorileri: hazır olanlar ve kendi eklediklerin (geçmiş harcamalardan), en çok kullanılan başta
const KAT = {
  Market: '<path d="M3 4h2.5l2.5 11h10l2-7.5H6.5"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/>',
  Yemek: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-3 0-3-11 0-11z"/>',
  Ulaşım: '<path d="M5 4h14v13H5zM5 11h14M7 17v3M17 17v3"/><path d="M8.5 14h.1M15.5 14h.1"/>',
  Ev: '<path d="M4 11.5L12 4.5l8 7M6.5 10v9.5h11V10M12 19.5V14"/>',
  Eğlence: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9L3.5 9.7l5.9-.8z"/>',
  Sağlık: '<path d="M12 20S4 15 4 9.2C4 6.5 6 5 8 5c1.7 0 3.1 1 4 2.5C12.9 6 14.3 5 16 5c2 0 4 1.5 4 4.2C20 15 12 20 12 20z"/>',
  Diğer: '<path stroke-width="4" d="M5 12h.1M12 12h.1M19 12h.1"/>'
};
const katSimge = k => `<svg class="yog" viewBox="0 0 24 24" aria-hidden="true">${KAT[k] || '<path d="M4 4h8l8 8-8 8-8-8z"/><path d="M8.5 8.5h.1"/>'}</svg>`;
const kategoriler = () => {
  const n = new Map(Object.keys(KAT).map(k => [k, 0])); for (const x of kayitlar) if (x.tur === 'gider') n.set(x.kat, (n.get(x.kat) || 0) + 1);
  const sira = [...n.keys()]; return sira.slice().sort((a, b) => (a === 'Diğer') - (b === 'Diğer') || n.get(b) - n.get(a) || sira.indexOf(a) - sira.indexOf(b));
};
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

let kayitlar = [], gunler = new Map(), isGunleri = new Map(); // isGunleri: hangi gün kaç iş bitirildi
let sayfa = 'bugun', bugun = anahtar(new Date()), secili = bugun;

const gruplandir = () => {
  gunler = new Map(); isGunleri = new Map(); for (const x of kayitlar) if (x.tur === 'yapilacak' && x.bitti) isGunleri.set(x.bitti, (isGunleri.get(x.bitti) || 0) + 1);
  for (const x of kayitlar.filter(x => x.tur !== 'rutin' && x.tur !== 'yapilacak').sort((a, b) => a.ts - b.ts)) gunler.has(x.gun) ? gunler.get(x.gun).push(x) : gunler.set(x.gun, [x]);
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
// Aynı takvimi kullanan sayfalar: ana ekran hepsinin, diğerleri kendi kayıtlarının özetini gösterir. Beden, diyet ile sporun ortak sayfası.
const TAKVIMLI = ['bugun', 'beden', 'gider'], SAYFA_AD = { beden: 'Beden', gider: 'Gider' }, SAYFA_TUR = { beden: ['diyet', 'spor'], gider: ['gider'] };
// Diyete not düşülmüşse beden takviminde puanın köşesinde küçük bir kağıt durur
const NOT = '<svg class="notVar" viewBox="0 0 24 24" role="img" aria-label="Not var"><path d="M5 3h14v12l-6 6H5z"/><path d="M19 15h-6v6M9 8h6M9 12h3"/></svg>';
const giderBantlari = l => { const n = l.length > 3 ? 2 : 3; return Array.from({ length: 3 }, (_, i) => i < n && l[i] ? `<span class="bant b-gider" style="${renk('gider')}"><span>${katSimge(l[i].kat)}<span>${TURLER.gider.serit([l[i]])}</span></span></span>` : i === n && l.length > 3 ? `<span class="bant" style="${renk('gider')}">+${l.length - 2}</span>` : '<span class="bant"></span>').join(''); };
// Gün rozetleri: puan ve idman türleri yuvarlak, bitirilen iş için sarı tik, harcama kapsül. Her tür hep aynı satırda durur. Beden sayfasında yalnız diyet ve idmanlar, idmanlara ikinci satır.
const TIK = '<svg viewBox="0 0 24 24" role="img" aria-label="İş bitirildi"><path d="M6 12.5l4 4 8-9"/></svg>';
const rozet = (tur, ic, ek = '') => `<i class="rozet ${ek}" style="${renk(tur)}">${ic}</i>`;
const rozetler = (l, beden, is) => {
  const dy = l.filter(x => x.tur === 'diyet').at(-1), g = l.filter(x => x.tur === 'gider'), ilk = l.filter(x => x.tur === 'spor');
  const bas = ilk.length ? enYogun(ilk) : null, s = bas ? [bas, ...ilk.filter(x => x !== bas)] : [], yer = beden ? 4 : 2, n = s.length > yer ? yer - 1 : yer;
  const r = s.slice(0, n).map(x => rozet('spor', turSimge(x.hacim))); if (s.length > n) r.push(rozet('spor', '+' + (s.length - n)));
  const not = beden && dy?.not ? NOT : '', puan = dy?.skor ? rozet('diyet', dy.skor + not) : not;
  return `<span class="rozetler ${beden ? 'bedende' : ''}"><span>${puan}</span><span>${r.slice(0, 2).join('')}</span>${beden ? `<span>${r.slice(2).join('')}</span>` : `<span class="sTik">${is ? `<i class="rozet tamam ${is > 1 ? 'cok' : ''}">${TIK}${is > 1 ? `<b>+${is - 1}</b>` : ''}</i>` : ''}</span><span class="sPara">${g.length ? rozet('gider', TURLER.gider.serit(g), 'para') : ''}</span>`}</span>`;
};
const sayfacik = k => {
  const d = tarih(k), l = gunKayitlari(k), gel = k > bugun;
  return `<button class="sayfacik ${k === secili ? 'secili' : ''} ${d.getDay() === 1 ? 'pzt' : ''} ${k === bugun ? 'bugun' : ''} ${gel ? 'gelecek' : ''}" data-sec="${k}" ${gel ? 'disabled' : ''} aria-pressed="${k === secili}" aria-label="${bicim(d, { day: 'numeric', month: 'long', weekday: 'long' })}">
    <span class="gunUst"><span>${bicim(d, { weekday: 'short' })}</span><b>${d.getDate()}</b></span>${sayfa === 'gider' ? giderBantlari(l.filter(x => x.tur === 'gider')) : rozetler(l, sayfa === 'beden', isGunleri.get(k))}</button>`;
};
/* Beden kartı: satırı kaplayan spor kartı, sağ ucunda içine gömülü dikey diyet kapsülü. İkisi de beden sayfasını açar;
   artı idman ekler, sağ alttaki yuvarlak diyet puanını ve not kağıdını açar.
   Kural: halter ve elma yalnız boşken durur, veri girilince yerini ona bırakır. */
const bedenKarti = () => {
  const l = turdekiler(secili, 'spor'), dy = turdekiler(secili, 'diyet').at(-1), n = dy?.skor;
  return `<div id="sporKart" class="kare ${l.length ? 'dolu' : ''} ${l.length > 2 ? 'sik' : ''}" style="${renk('spor')}"><div class="sporIc"><button class="gecmis" data-sayfa="beden" aria-label="Beden${l.length ? `, bu gün ${l.length} idman` : ''}">${l.length ? '' : ikon('spor')}
    <span class="idmanlar">${l.map(x => `<span>${turSimge(x.hacim)}<span class="kartAd">${esc(x.ne)}</span><span class="surePuan ${x.dk > 0 ? 'sureli' : ''}">${x.dk > 0 ? `<small aria-label="${sureYaz(Math.round(x.dk))}">${sureKisa(Math.round(x.dk))}</small>` : ''}<b>${x.skor || ''}</b></span></span>`).join('')}</span></button>
    <button class="idmanArti" data-ekle="spor" aria-label="İdman ekle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>${l.length > 3 ? `<small class="dahasi">${l.length - 3} idman daha</small>` : ''}</div>
    <div class="silindir ${n ? 'dolu' : ''}" style="${renk('diyet')}"><button class="diyetAc" data-sayfa="beden" aria-label="Beden, diyet${dy?.kal ? `, yaklaşık ${dy.kal} kalori` : ''}">${dy?.kal ? `<span class="kartKal ${dy.kal > 9999 ? 'uzun' : ''}"><b><i>≈</i>${dy.kal}</b><small>kcal</small></span>` : ikon('diyet')}</button><button id="diyetKapsul" aria-label="${n ? `Diyet ${n} puan, değiştir` : 'Diyeti puanla'}">${n || '?'}</button></div></div>`;
};
/* Gider: ekranın alt kenarından uzanan fiş. Harcamalar kadar uzar; yenisi yazılınca adım adım yukarı çıkar. */
let yaziciBoy = 0, basiliyor = false, yaziciAn = null;
function yaziciCiz() {
  const l = turdekiler(secili, 'gider'), k = $('fis'), dolu = l.length > 0;
  k.classList.toggle('bos', !dolu); k.setAttribute('aria-label', dolu ? `Gider, toplam ${para(topla(l, x => x.tutar))}` : 'Gider, harcama yok');
  k.innerHTML = dolu ? `<ul>${l.map(x => `<li><span>${esc(x.not || x.kat)}</span><b>${eksi(x.tutar)}</b></li>`).join('')}</ul><div class="cizgi"><span>+</span></div><div class="fisToplam"><span>Toplam</span><b>${eksi(topla(l, x => x.tutar))} ₺</b></div>` : ikon('gider');
  if (dolu) { const u = k.firstChild, ust = () => u.classList.toggle('ustVar', u.scrollTop > 2); u.scrollTop = 1e6; ust(); u.addEventListener('scroll', ust, { passive: true }); } // en yeni satır en altta
  yaziciAn?.cancel(); const boy = k.offsetHeight, fark = boy - yaziciBoy; yaziciBoy = boy;
  // Kağıt en uzun halindeyse boyu değişmez, satırlar içinde kayar
  if (basiliyor && dolu && fark < 12 && !sakin.matches && k.firstChild.scrollHeight > k.firstChild.clientHeight) { for (const li of k.firstChild.children) li.animate([{ transform: 'translateY(26px)' }, { transform: 'none' }], { duration: 425, delay: 260, fill: 'backwards', easing: 'steps(5,end)' }); basiliyor = false; return; }
  if (!fark || sakin.matches) { basiliyor = false; return; }
  // Kağıt motor adımlarıyla ilerler: yeni harcamada yavaş ve titreşimli, gün değişiminde hızlı
  const yeni = basiliyor && fark > 0, adim = Math.max(2, Math.min(yeni ? 9 : 5, Math.round(Math.abs(fark) / (yeni ? 5 : 14)))), hiz = yeni ? 85 : 32; basiliyor = false;
  yaziciAn = k.animate([{ transform: `translateY(${fark}px)` }, { transform: 'none' }], { duration: adim * hiz, delay: yeni ? 260 : 0, fill: 'backwards', easing: `steps(${adim},end)` });
  if (yeni) setTimeout(() => { try { navigator.vibrate?.(Array.from({ length: adim * 2 - 1 }, (_, i) => i % 2 ? hiz - 12 : 12)); } catch {} }, 260);
}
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
  const aylik = sayfa === 'bugun' ? [] : ayGunleri(y, tarih(k).getMonth()).flatMap(g => turdekiler(g, sayfa === 'beden' ? 'spor' : 'gider'));
  const sure = sayfa === 'beden' ? Math.round(topla(aylik, x => Number(x.dk) || 0)) : 0;
  const say = !aylik.length ? '' : sayfa === 'beden' ? (sure ? `${aylik.length} idman, ${saatYaz(sure)}` : `${aylik.length} idman yapıldı`) : `${para(Math.round(topla(aylik, x => x.tutar)))} harcandı`;
  $('ayAdi').innerHTML = `${buyukHarf(bicim(tarih(k), { month: 'long' }))} <small>${y}</small>${say ? ` <small class="sayac">${say}</small>` : ''}`;
  $('ayAdi').disabled = sayfa !== 'bugun'; if (sayfa !== 'bugun') $('sekmeAd').textContent = SAYFA_AD[sayfa];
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
  $('ozetBaslik').innerHTML = `<span class="${secili === bugun ? 'bugunEtiket' : ''}">${gunAdi(secili)}</span> <small>${uzunTarih(secili)}</small>`;
  if (sayfa === 'beden') { diyetSakla(); bedenCiz(); return baslikCiz(); }
  if (sayfa === 'gider') { giderCiz(); return baslikCiz(); }
  $('kartlar').innerHTML = bedenKarti(); yapCiz(); yaziciCiz();
  baslikCiz();
}
function bugunCiz(git) { seritCiz(git); secimCiz(); }

/* Yapılacaklar: açık işler bitene kadar bugünde durur, tik atılan iş bitirildiği güne yazılır */
let yapAcik = null; // düzenlenen iş
function yapCiz(yeniId_) {
  const hepsi = kayitlar.filter(x => x.tur === 'yapilacak').sort((a, b) => a.ts - b.ts), bg = secili === bugun;
  const l = [...(bg ? hepsi.filter(x => !x.bitti) : []), ...hepsi.filter(x => x.bitti === secili)]; $('yapForm').hidden = !bg;
  $('yapListe').innerHTML = l.map(x => `<li class="${x.bitti ? 'bitti' : ''} ${x.id === yeniId_ ? 'yeni' : ''}"><button class="kutu" data-tik="${x.id}" role="checkbox" aria-checked="${!!x.bitti}" aria-label="${esc(x.metin)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>${yapAcik === x.id
    ? `<textarea id="yapDuzen" class="tek" rows="1" enterkeyhint="done" autocomplete="off" aria-label="İşi düzenle">${esc(x.metin)}</textarea><button class="cop" data-yapsil="${x.id}" aria-label="İşi sil">${COP}</button>`
    : `<button class="metin" data-yapac="${x.id}">${esc(x.metin)}</button>`}</li>`).join('');
}
const yapBul = id => kayitlar.find(x => x.id === id);
const yapHata = () => bildir('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.');
$('yapForm').addEventListener('submit', async e => {
  e.preventDefault(); const g = $('yapYeni'), metin = g.value.trim(); if (!metin) return g.blur(); g.value = '';
  const x = { id: yeniId(), gun: bugun, ts: Date.now(), tur: 'yapilacak', metin, bitti: null };
  try { await kaydet(x, null, true); yapCiz(x.id); $('yapListe').querySelector('.yeni')?.scrollIntoView({ block: 'nearest' }); } catch { g.value = metin; yapHata(); }
});
async function yapDuzenBitir() {
  if (!yapAcik) return; const x = yapBul(yapAcik), metin = $('yapDuzen')?.value.trim(); yapAcik = null;
  if (x && metin === '') return sil(x); if (x && metin && metin !== x.metin) try { await kaydet({ ...x, metin }, null, true); } catch { yapHata(); } yapCiz();
}
$('yapListe').addEventListener('keydown', e => { if (e.target.id === 'yapDuzen' && e.key === 'Enter') { e.preventDefault(); yapDuzenBitir(); } });
$('yapListe').addEventListener('focusout', e => { if (e.target.id === 'yapDuzen' && !e.relatedTarget?.closest?.('[data-yapsil]')) yapDuzenBitir(); });
// Klavye açıkken takvim toplanır, yazılan satır görünür kalır
// Yazarken takvim ile fiş çekilir, yer işlere kalır. Klavye geri tuşuyla kapanırsa (odak kalır, ekran uzar) her şey yerine döner.
let klavyeBoy = 0, klavyeEn = 0;
$('yapForm').firstElementChild.addEventListener('mousedown', e => e.preventDefault());
addEventListener('resize', () => {
  if (!document.body.classList.contains('yaziyor')) return; if (innerWidth !== klavyeEn) { klavyeEn = innerWidth; klavyeBoy = innerHeight; return; }
  if (innerHeight > klavyeBoy + 120) document.activeElement?.blur?.(); else klavyeBoy = Math.min(klavyeBoy, innerHeight);
});
$('yapilacak').addEventListener('focusin', e => { if (e.target.matches('textarea')) { if (!document.body.classList.contains('yaziyor')) { klavyeBoy = innerHeight; klavyeEn = innerWidth; } document.body.classList.add('yaziyor'); } });
$('yapilacak').addEventListener('focusout', e => { if (e.target.matches('textarea')) document.body.classList.remove('yaziyor'); });
async function yapTik(id) {
  const x = yapBul(id), g = x?.bitti || bugun, vardi = isGunleri.get(g); if (!x) return; titre();
  try { await kaydet({ ...x, bitti: x.bitti ? null : bugun }, null, true); } catch { yapHata(); } yapCiz();
  // Günün rozeti takvimde hemen belirir ya da kalkar
  const e = S.querySelector(`[data-sec="${g}"]`); if (!e || sayfa !== 'bugun' || vardi === isGunleri.get(g)) return; e.outerHTML = sayfacik(g);
  if (!sakin.matches) S.querySelector(`[data-sec="${g}"] .tamam`)?.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.25)', offset: .65 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
}

/* Ana ekranda gün özetini sağa sola kaydırınca önceki ya da sonraki güne geçilir */
{ const E = $('ev'), oynayan = () => [$('ozetBaslik'), $('kartlar'), $('yapilacak')]; let t = null, yut = false;
  const yer = e => { const dx = e.clientX - t.x; return dx < 0 && secili >= bugun ? dx * .22 : dx; }; // yarın yok, direnir
  E.addEventListener('pointerdown', e => { yut = false; if (t || e.button || sayfa !== 'bugun' || e.target.closest('header,#takvim,#kaydirac,#diyetKapsul,textarea')) return; t = { x: e.clientX, y: e.clientY, an: performance.now(), id: e.pointerId }; });
  E.addEventListener('pointermove', e => {
    if (!t || e.pointerId !== t.id) return; const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (!t.acik) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { t = null; return; } if (Math.abs(dx) < 10) return; t.acik = yut = true; try { E.setPointerCapture(e.pointerId); } catch {} }
    const x = yer(e); for (const o of oynayan()) { o.style.transform = `translateX(${x * .55}px)`; o.style.opacity = Math.max(.25, 1 - Math.abs(x) / 260); }
  });
  const bitir = e => {
    if (!t || e.pointerId !== t.id) return; const { acik, an } = t, dx = e.clientX - t.x, x = acik ? yer(e) : 0; t = null; if (!acik) return;
    const yon = dx < 0 ? 1 : -1, git = e.type === 'pointerup' && (Math.abs(dx) > 70 || (Math.abs(dx) > 24 && Math.abs(dx) / (performance.now() - an) > .35)) && !(yon > 0 && secili >= bugun);
    const bas = git ? { transform: `translateX(${yon * 70}px)`, opacity: 0 } : { transform: `translateX(${x * .55}px)`, opacity: .6 };
    for (const o of oynayan()) o.style.transform = o.style.opacity = '';
    if (git) { secili = kaydir(secili, yon); if (secili < kaydir(seritIlk, 14)) seritCiz(); secimCiz(); if (haftaBasi(secili) !== gorunenHafta()) haftayaGit(true); titre(); }
    if (!sakin.matches) for (const o of oynayan()) o.animate([bas, { transform: 'none', opacity: 1 }], { duration: git ? 220 : 160, easing: 'cubic-bezier(.2,.8,.3,1)' });
  };
  E.addEventListener('pointerup', bitir); E.addEventListener('pointercancel', bitir);
  E.addEventListener('click', e => { if (yut) { yut = false; e.stopPropagation(); e.preventDefault(); } }, true); // kaydırma kartı açmasın
}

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
    $('parcalar').innerHTML = h.map(p => `<span class="noktalar">${SAYFA_TUR[sayfa].map(t => `<span style="${renk(t)}">${Array.from({ length: 7 }, (_, n) => { const k = kaydir(p, n), l = puanlilar(k, t), var_ = l.length; return `<i class="${var_ ? 'yapildi' : ''} ${var_ && t === 'spor' && !l.some(x => x.hacim === 'Spor salonu') ? 'salonsuz' : ''} ${k > bugun ? 'gelecek' : ''} ${tarih(k).getMonth() !== ay ? 'komsu' : ''}">${var_ && sayfa === 'gider' ? '<svg viewBox="0 0 12 12"><path d="M3 6.3l2.1 2.1L9 4"/></svg>' : ''}</i>`; }).join('')}</span>`).join('')}</span>`).join('');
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

/* Gider sayfasının gün kısmı: o günün harcamaları, altında ayın kategorilere dağılımı */
const giderSatiri = x => `<button class="satir idman giderli" data-duzenle="${x.id}">${katSimge(x.kat)}<span><strong>${esc(x.not || x.kat)}</strong>${x.not ? `<small>${esc(x.kat)}</small>` : ''}</span><b>${eksi(x.tutar)} ₺</b></button>`;
function giderCiz() {
  const l = turdekiler(secili, 'gider'), d = tarih(haftaninGunu(haftaBasi(secili))), ay = ayGunleri(d.getFullYear(), d.getMonth()).flatMap(k => turdekiler(k, 'gider')), o = {};
  for (const x of ay) o[x.kat] = (o[x.kat] || 0) + x.tutar; const sirali = Object.entries(o).sort((p, q) => q[1] - p[1]);
  $('gunListe').innerHTML = (l.map(giderSatiri).join('') || '<p class="soluk">Bu gün harcama yok.</p>') + (l.length > 1 ? `<p class="gunToplam"><span>Toplam</span><b>${eksi(topla(l, x => x.tutar))} ₺</b></p>` : '')
    + (sirali.length ? `<h3>${buyukHarf(bicim(d, { month: 'long' }))} ayında nereye gitti</h3>` + sirali.map(([k, n]) => `<div class="cubuk" style="${renk('gider')}"><span>${katSimge(k)}${esc(k)}</span><i style="width:${n / sirali[0][1] * 100}%"></i><strong>${para(Math.round(n))}</strong></div>`).join('') : '');
}
/* İdman süresi: kayıtta dakika (dk) olarak durur, yazılmamışsa boştur */
const sureYaz = dk => [Math.floor(dk / 60) && Math.floor(dk / 60) + ' sa', dk % 60 && dk % 60 + ' dk'].filter(Boolean).join(' ');
const sureKisa = dk => (dk >= 60 ? `${Math.floor(dk / 60)}<sup>sa</sup>` : '') + (dk % 60 ? `${dk % 60}′` : ''); // ana ekran kartı: 2ˢᵃ30′
const saatYaz = dk => dk < 600 ? sureYaz(dk).replace(/ sa$/, ' saat') : Math.round(dk / 60) + ' saat'; // ay toplamı: 10 saatten sonra dakika yazılmaz
/* Süre kutusu: dokununca üstünde alarm kurar gibi kayan saat ve dakika tekeri açılır. Değer kutunun data-dk'sında durur. */
const TEKER = 44, TUR = 5, sureSecici = (dk, bos = 'Süre') => `<div class="sure" data-dk="${dk || ''}" data-bos="${bos}"><button type="button" class="sureKutu" aria-expanded="false" aria-label="Süre, ${dk ? sureYaz(dk) : 'yazılmadı'}">${dk ? sureYaz(dk) : `<span>${bos}</span>`}</button></div>`;
const sureOku = k => Number(k.querySelector('.sure')?.dataset.dk) || null;
const sonSure = x => kayitlar.filter(q => q.tur === 'spor' && q.dk > 0 && rutinAnahtar(q) === rutinAnahtar(x)).reduce((e, q) => !e || q.gun > e.gun || (q.gun === e.gun && q.ts > e.ts) ? q : e, null)?.dk;
const tekerYok = () => { const t = document.querySelector('.teker'); if (!t) return false; const k = t.parentNode.querySelector('.sureKutu'); k.setAttribute('aria-expanded', 'false'); t.remove(); return true; };
function sureDegis(e, dk) { e.dataset.dk = dk || ''; const k = e.querySelector('.sureKutu'); k.innerHTML = dk ? sureYaz(dk) : `<span>${e.dataset.bos}</span>`; k.setAttribute('aria-label', 'Süre, ' + (dk ? sureYaz(dk) : 'yazılmadı')); }
function tekerAc(e) {
  if (tekerYok()) return; document.activeElement?.blur?.();
  const dk = Math.round(Number(e.dataset.dk)) || 60, sa = Math.floor(dk / 60), m = dk % 60; // boşken 1 saatten başlar
  const l = { sa: Array.from({ length: Math.max(6, sa + 1) }, (_, n) => n), dk: Array.from({ length: 60 }, (_, n) => n) }, sec = { sa, dk: m };
  const t = document.createElement('div'); t.className = 'teker';
  t.innerHTML = Object.entries(l).map(([k, v]) => `<div class="tekerSutun" data-teker="${k}" tabindex="0" role="listbox" aria-label="${k === 'sa' ? 'Saat' : 'Dakika'}">${(k === 'dk' ? Array(TUR).fill(v).flat() : v).map(n => `<span role="option">${n}</span>`).join('')}</div><i>${k}</i>`).join('');
  e.append(t); e.querySelector('.sureKutu').setAttribute('aria-expanded', 'true'); sureDegis(e, dk);
  for (const c of t.querySelectorAll('.tekerSutun')) {
    const k = c.dataset.teker, isaretle = i => [...c.children].forEach((o, n) => { o.classList.toggle('sec', n === i); o.setAttribute('aria-selected', n === i); });
    // Dakika tekeri dönüp durur: 59'dan sonra yine 0 gelir. Durunca görünmeden ortadaki kopyaya geçer ki sonu hiç gelmesin.
    const orta = k === 'dk' ? 60 * (TUR >> 1) : 0, ortala = () => { c.scrollTop = (orta + sec[k]) * TEKER; isaretle(orta + sec[k]); }; ortala();
    if (orta) c.addEventListener('scrollend', () => { if (!f && Math.abs(Math.round(c.scrollTop / TEKER) - orta - sec[k]) >= 60) ortala(); });
    c.addEventListener('scroll', () => { const i = Math.max(0, Math.min(c.children.length - 1, Math.round(c.scrollTop / TEKER))), n = l[k][i % l[k].length]; if (n === sec[k]) return; sec[k] = n; isaretle(i); titre(); sureDegis(e, sec.sa * 60 + sec.dk); }, { passive: true });
    // Fareyle de tutup çekilebilsin (parmak kaydırması tarayıcınındır)
    let f = null; const birakF = () => { if (!f) return; const cekti = f.cekti; f = null; if (!cekti) return; c.scrollTo({ top: Math.round(c.scrollTop / TEKER) * TEKER, behavior: 'smooth' }); setTimeout(() => { c.style.scrollSnapType = ''; }, 260); };
    c.addEventListener('pointerdown', q => { if (q.pointerType === 'mouse' && !q.button) f = { y: q.clientY, s: c.scrollTop }; });
    c.addEventListener('pointermove', q => { if (!f) return; if (!f.cekti && Math.abs(q.clientY - f.y) > 4) { f.cekti = true; c.style.scrollSnapType = 'none'; c.setPointerCapture(q.pointerId); } if (f.cekti) c.scrollTop = f.s + f.y - q.clientY; });
    c.addEventListener('pointerup', birakF); c.addEventListener('pointercancel', birakF);
    c.addEventListener('click', q => { const i = [...c.children].indexOf(q.target.closest('span')); if (i >= 0) c.scrollTo({ top: i * TEKER, behavior: sakin.matches ? 'auto' : 'smooth' }); });
  }
  if (!sakin.matches) t.animate([{ transform: 'scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('.sure')) tekerYok(); }, true);
document.addEventListener('cancel', e => { if (e.cancelable && tekerYok()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // geri tuşu önce tekeri kapatır
document.addEventListener('focusin', e => { if (e.target.matches?.('#idmanD textarea')) $('idmanD').classList.add('yazi'); }); // klavye açılınca pencere yukarı çıkar, puan verilirken yerinden oynamaz
const idmanSatiri = x => `<button class="satir idman" data-duzenle="${x.id}">${turSimge(x.hacim)}<span><strong>${esc(x.ne)}${x.dk > 0 ? ` <small class="sureYazi">${sureYaz(Math.round(x.dk))}</small>` : ''}</strong>${x.not ? `<small>${esc(x.not)}</small>` : ''}</span><b>${x.skor || ''}</b></button>`;
const altBaslik = ad => `<div class="altUst"><button class="yuvarlak" data-geri aria-label="Geri"><svg viewBox="0 0 24 24"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></button><h1>${ad}</h1>`;
/* Puan seçici: bir çizgi, üstünde 1'den 10'a sayılar. Dokun ya da kaydır, bırakınca kaydolur. */
const puanSecici = (v, tur, ad) => `<div class="puanla ${v ? 'var' : ''}" role="slider" tabindex="0" aria-label="${ad}" aria-valuemin="1" aria-valuemax="10" ${v ? `aria-valuenow="${v}"` : ''} data-deger="${v || ''}" style="${renk(tur)};--n:${v || 1}"><div>${Array.from({ length: 10 }, (_, i) => `<i class="${v === i + 1 ? 'dolu' : ''}">${i + 1}</i>`).join('')}</div></div>`;
// Pencerelerin içinde duran puan kapsülü
const KAPSUL = 72, puanKapsul = (v, tur, ad) => `<div class="kapsul sabit" style="${renk(tur)}">${puanSecici(v, tur, ad).replace('<div>', '<b class="balon"></b><div>')}</div>`;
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

/* Beden sayfasının gün kısmı: üstte diyet (yeri hiç oynamasın), altında idmanlar. Diyette yazı ve puan. Yazı kendiliğinden saklanır, halkadan puan verilince gün tamamlanır. Görünüm hep aynıdır. */
// Günün yaklaşık besin değerleri, diyet kaydının içinde durur
const BESIN = [{ k: 'kal', ad: 'Kalori', hane: 5 }, { k: 'prot', ad: 'Protein', birim: 'g', hane: 4 }];
let taslak = null, degisti = false, taslakZ, sira = Promise.resolve();
function bedenCiz() {
  const x = turdekiler(secili, 'diyet').at(-1); taslak = null; popKapat();
  $('gunListe').innerHTML = `<div class="diyetGun"><div class="besinKart">${BESIN.map(b => `<div class="besin" data-besin="${b.k}"><span class="besinAd">${b.ad}<small></small></span>
      <label class="besinKutu"><textarea class="tek besinSayi" rows="1" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="?" aria-label="Yaklaşık ${b.ad.toLocaleLowerCase('tr')}">${x?.[b.k] || ''}</textarea>${b.birim ? `<i>${b.birim}</i>` : ''}</label>
      <label class="besinKutu ekKutu"><textarea class="tek besinEk" rows="1" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="Eklenecek ${b.ad.toLocaleLowerCase('tr')}"></textarea></label>
      <button class="besinArti" aria-label="${b.ad} ekle"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="arti" d="M12 5v14M5 12h14"/><path class="tik" d="M5.5 12.5l4.5 4.5 9-10"/></svg></button></div>`).join('')}
      <div class="besin skorSatir"><span class="besinAd">Genel skor</span><button id="puanHalka" class="${x?.skor ? 'dolu' : ''}" aria-label="Günün puanı, ${x?.skor || 'verilmedi'}">${x?.skor || '?'}</button></div></div>
    <div class="notKagit"><textarea id="diyetNot" aria-label="Günün notu" placeholder="Ne yedin, nasıl geçti?">${esc(x?.not)}</textarea><button id="diyetSil" class="cop" aria-label="Bu günün diyet kaydını sil" ${x ? '' : 'hidden'}>${COP}</button></div></div>
    <p id="diyetDurum" class="hata" role="alert"></p><div class="gunIdman">${turdekiler(secili, 'spor').map(idmanSatiri).join('') || '<p class="soluk">Bu gün idman yok.</p>'}</div>`;
}
/* Halkaya basılı tutunca halka öne fırlayıp kapsül gibi sağa uzar; parmak kaydıkça sayı değişir, bırakınca gün kaydolur.
   Kaydırmadan bırakılırsa kapsül açık kalır, sayıya dokunulabilir. Parmak iyice aşağı inerse vazgeçilir. */
const halkaYaz = v => { const h = $('puanHalka'); if (h) { h.textContent = v || '?'; h.classList.toggle('dolu', !!v); h.setAttribute('aria-label', `Günün puanı, ${v || 'verilmedi'}`); } };
const kayitliPuan = () => turdekiler(secili, 'diyet').at(-1)?.skor || 0;
let geriTusu = null; // Android geri tuşu (ve Esc) açık kapsülü kapatsın, sayfadan çıkmasın
function popKapat(geri) {
  const p = $('puanPop'), h = popKaynak; if (!p) return; geriTusu?.destroy(); geriTusu = null; if (geri) halkaYaz(kayitliPuan());
  const son = () => { p.remove(); if (h) h.style.opacity = ''; }, k = p.kaynak;
  p.removeAttribute('id'); p.classList.add('kapaniyor'); $('popAlt')?.remove();
  if (popDurum) { const d = popDurum; popDurum = null; clearTimeout(taslakZ); if (d.degisti) { sira = sira.then(() => diyetYaz(d)); sira.then(yenile); } }
  if (sakin.matches || (h && !h.isConnected && sayfa !== 'bugun')) return son();
  // Kapsül geri toplanıp açıldığı yere döner
  const o = { left: p.style.left, top: p.style.top, width: p.style.width, height: KAPSUL + 'px' };
  p.animate([o, { left: k.left + 'px', top: k.top + 'px', width: k.width + 'px', height: k.height + 'px' }], { duration: 230, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(son, son);
}
/* Kaynak: beden sayfasındaki halka (sağa uzar) ya da ana ekrandaki puan yuvarlağı (sola uzar) */
let popKaynak = null, popDurum = null;
function popAc(h) {
  if ($('puanPop')) return $('puanPop').firstChild;
  const ev = h.id === 'diyetKapsul', q = h.getBoundingClientRect(), g = $(ev ? 'kartlar' : 'gunListe').getBoundingClientRect(), sol = ev ? g.left : g.left + 4, en = ev ? g.width : g.width - 8, ust = ev ? g.top : q.top + (q.height - KAPSUL) / 2;
  const p = document.createElement('div'); popKaynak = h; popDurum = ev ? { gun: secili, skor: kayitliPuan() || null, not: turdekiler(secili, 'diyet').at(-1)?.not || '' } : null;
  p.id = 'puanPop'; p.className = 'kapsul'; p.kaynak = q; p.innerHTML = puanSecici(kayitliPuan(), 'diyet', 'Günün puanı');
  p.firstChild.insertAdjacentHTML('beforeend', '<b class="balon"></b>'); p.firstChild.append(p.querySelector('.puanla > div')); // sayılar son çocuk kalmalı
  Object.assign(p.style, { left: sol + 'px', width: en + 'px', top: ust + 'px', transformOrigin: ev ? 'calc(100% - 32px) 50%' : '50% 50%' });
  document.body.append(p); h.style.opacity = 0; puanGoster(p.firstChild, kayitliPuan());
  try { geriTusu = new CloseWatcher(); geriTusu.onclose = () => { geriTusu = null; popKapat(true); }; } catch {}
  if (!sakin.matches) {
    const bas = { left: q.left + 'px', width: q.width + 'px', height: q.height + 'px', top: q.top + 'px' };
    p.animate([
      { ...bas, transform: 'scale(1)', easing: 'cubic-bezier(.2,.8,.4,1)' }, { ...bas, transform: 'scale(1.12)', offset: .32, easing: 'cubic-bezier(.3,.9,.3,1.15)' },
      { left: sol + 'px', width: en + 'px', height: KAPSUL + 'px', top: ust + 'px', transform: 'scale(1)' }], { duration: 420 });
    p.firstChild.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], { duration: 420 });
  }
  if (ev) popNotAc();
  return p.firstChild;
}
// Ana ekranda kapsülle birlikte altında not kağıdı da açılır: önce not, sonra puan; puan verilince kaydolup kapanır
function popNotAc() {
  const p = $('puanPop'); if (!p || !popDurum || $('popAlt')) return;
  const a = document.createElement('div'); a.id = 'popAlt'; Object.assign(a.style, { left: p.style.left, width: p.style.width, top: parseFloat(p.style.top) + KAPSUL + 14 + 'px' });
  a.innerHTML = `<div class="notKagit"><textarea id="popNot" aria-label="Günün notu" placeholder="Ne yedin, nasıl geçti?">${esc(popDurum.not)}</textarea></div>`;
  document.body.append(a); if (!sakin.matches) a.animate([{ transform: 'translateY(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
  const n = $('popNot'), yaz = v => { p.classList.toggle('yazi', v); a.classList.toggle('yazi', v); };
  n.addEventListener('input', () => { if (popDurum) { popDurum.not = n.value; popDurum.degisti = true; clearTimeout(taslakZ); taslakZ = setTimeout(() => { if (popDurum?.degisti) { const d = { ...popDurum }; popDurum.yazildi = true; sira = sira.then(() => diyetYaz(d)); } }, 500); } });
  n.addEventListener('focus', () => yaz(true)); n.addEventListener('blur', () => yaz(false));
}
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('#puanHalka,#diyetKapsul');
  if (h && !e.button && !puanTut) { const p = popAc(h); puanTut = { e: p, eski: p.dataset.deger, halka: h, x0: e.clientX, alt: h.getBoundingClientRect().bottom + 110 }; try { h.setPointerCapture(e.pointerId); } catch {} p.classList.add('tutuk'); titre(); }
  else if ($('puanPop') && !e.target.closest?.('#puanPop,#popAlt')) popKapat(true);
}, true);
// Taslak sayfa açık kaldıkça durur: puan kaydedilirken yazılan yazı puanı ezmesin
const diyetPuanla = async v => {
  if (popDurum) { popDurum.skor = v; popDurum.degisti = true; return popKapat(); } // ana ekran: kapanırken kaydeder
  taslakAl().skor = v; await diyetSakla(); if (sayfa !== 'beden') return; popKapat(degisti); if (!degisti) halkaYaz(v);
  if (!degisti && !sakin.matches) $('puanHalka')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 260 });
};
const taslakAl = () => { degisti = true; const x = turdekiler(secili, 'diyet').at(-1); return taslak ??= { gun: secili, skor: x?.skor ?? null, kal: x?.kal ?? null, prot: x?.prot ?? null, not: $('diyetNot').value }; };
const diyetSakla = () => { clearTimeout(taslakZ); if (degisti) { degisti = false; const d = { ...taslak }; sira = sira.then(() => diyetYaz(d)); } return sira; };
async function diyetYaz(d) {
  const eski = turdekiler(d.gun, 'diyet').at(-1), not = d.not.trim(), durum = m => { if ($('diyetDurum')) $('diyetDurum').textContent = m; };
  const x = { ...eski, id: eski?.id ?? 'd' + d.gun.replace(/-/g, ''), gun: d.gun, ts: eski?.ts ?? Date.now(), tur: 'diyet', skor: d.skor, not };
  for (const { k } of BESIN) if (k in d) x[k] = d[k]; // ana ekrandaki puan penceresi besinlere dokunmaz
  const dolu = d.skor || not || BESIN.some(b => x[b.k]);
  try { if (dolu) await kaydet(x, null, true); else if (eski) await sil(eski, true); durum('');
    if (sayfa === 'beden' && !tutuyor) { const e = S.querySelector(`[data-sec="${d.gun}"]`); if (e) e.outerHTML = sayfacik(d.gun); baslikCiz(); }
    if ($('diyetSil') && secili === d.gun) $('diyetSil').hidden = !dolu; }
  catch { if (taslak?.gun === d.gun) degisti = true; durum('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
}
document.addEventListener('input', e => { if (e.target.id !== 'diyetNot') return; taslakAl().not = e.target.value; clearTimeout(taslakZ); taslakZ = setTimeout(diyetSakla, 500); });

/* Kalori ve protein: sayıya dokununca doğrudan yazılır; artıya basınca kutu "+" kutusuna döner, girilen sayı toplama eklenir.
   Klavyedeki Bitti, tik ya da başka yere dokunmak eklemeyi bitirir; kutu boşsa hiçbir şey değişmez. */
const besinBilgi = e => { const r = e.closest('.besin'); return { r, b: BESIN.find(q => q.k === r.dataset.besin), sayi: r.querySelector('.besinSayi'), ek: r.querySelector('.besinEk') }; };
function besinEkAc(e) { const { r, sayi, ek } = besinBilgi(e); r.querySelector('small').textContent = sayi.value ? '≈ ' + sayi.value : ''; ek.value = ''; r.classList.add('ekliyor'); ek.focus(); }
function besinEkBitir(e) {
  const { r, b, sayi, ek } = besinBilgi(e); if (!r.classList.contains('ekliyor')) return; r.classList.remove('ekliyor'); r.querySelector('small').textContent = '';
  const n = Number(ek.value); ek.value = ''; ek.blur(); if (!n) return;
  const v = Math.min(10 ** b.hane - 1, Number(sayi.value || 0) + n); sayi.value = v; taslakAl()[b.k] = v; diyetSakla(); titre();
  if (!sakin.matches) sayi.parentNode.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
}
document.addEventListener('input', e => {
  if (!e.target.matches?.('.besinSayi,.besinEk')) return; const { b } = besinBilgi(e.target), t = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, b.hane); if (t !== e.target.value) e.target.value = t;
  if (e.target.matches('.besinSayi')) { taslakAl()[b.k] = Number(t) || null; clearTimeout(taslakZ); taslakZ = setTimeout(diyetSakla, 500); }
});
document.addEventListener('pointerdown', e => { if (e.target.closest?.('.ekliyor .besinArti')) e.preventDefault(); }); // tike basınca klavye önce kapanmasın
document.addEventListener('mousedown', e => { if (e.target.closest?.('.ekliyor .besinArti')) e.preventDefault(); });
document.addEventListener('focusout', e => { if (e.target.matches?.('.besinEk')) besinEkBitir(e.target); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.matches?.('.besinEk')) { e.target.value = ''; besinEkBitir(e.target); } });

const SAYFALAR = ['bugun', 'yil', 'ay', 'beden', 'gider'], ESKI_SAYFA = { spor: 'beden', diyet: 'beden' };
let evAcik = false; // takvimi açık olan sayfa
function yenile() {
  if (tutuyor) birak(true);
  gruplandir(); const ev = TAKVIMLI.includes(sayfa); document.body.dataset.sayfa = sayfa;
  if (evAcik && evAcik !== sayfa) popKapat();
  $('ev').hidden = !ev; $('alt').hidden = ev;
  if (evAcik !== 'bugun') yaziciBoy = 0; // ana ekrana dönünce fiş yeniden çıkar
  ev ? bugunCiz(evAcik !== sayfa) : birimCiz();
  evAcik = ev && sayfa; $('alt').classList.toggle('tam', !!BIRIM[sayfa]);
}
let gecmis = [];
const yonlen = async () => {
  await diyetSakla(); const h = ESKI_SAYFA[location.hash.slice(1)] || location.hash.slice(1), once = sayfa; sayfa = SAYFALAR.includes(h) ? h : 'bugun';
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
const idmanAc = () => {
  const d = $('idmanD'), k = sayfa === 'bugun' && $('sporKart')?.getBoundingClientRect(), g = k && $('kartlar').getBoundingClientRect();
  d.classList.toggle('karttan', !!k); d.style.cssText = k ? `--ust:${k.top}px;--sol:${g.left}px;--en:${g.width}px` : '';
  idmanAdim(rutinler().length ? 'liste' : 'yeni', null, true); d.showModal();
  if (k && !sakin.matches) { // kart yerinden büyür, içindekiler sonra belirir
    const b = d.offsetHeight, u = d.offsetTop;
    d.animate([{ top: k.top + 'px', width: k.width + 'px', height: k.height + 'px' }, { top: k.top + 'px', width: k.width + 'px', height: k.height + 'px', transform: 'scale(1.03)', offset: .25 }, { top: u + 'px', width: g.width + 'px', height: b + 'px', transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.3,.9,.3,1.1)' });
    for (const o of d.children) o.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], { duration: 340 });
  } if (adimSimdi === 'yeni') $('rutinAd').focus(); };
function idmanAdim(adim, x, ilk) {
  const l = rutinler(), gun = secili === bugun ? 'bugün' : uzunTarih(secili), geri = adimSimdi && adim === 'liste'; adimSimdi = adim; idmanSecim = x || null; $('idmanD').classList.toggle('yazi', adim === 'yeni');
  $('rutinKaldir').hidden = adim !== 'puan';
  $('idmanGeri').hidden = adim === 'liste' || !l.length;
  $('idmanBaslik').innerHTML = adim === 'puan' ? `<small>${turSimge(x.hacim)}${esc(x.hacim)}</small><span>${esc(x.ne)}</span>` : adim === 'yeni' ? 'Yeni idman' : `İdman <small>${gun}</small>`;
  $('idmanIci').innerHTML = adim === 'liste'
    ? `<div class="rutinler">${l.map((o, i) => `<button data-rutin="${i}">${turSimge(o.hacim)}<span>${esc(o.ne)}</span></button>`).join('')}<button class="yeniRutin" data-adim="yeni" aria-label="Yeni idman"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>`
    : adim === 'puan'
    ? `<div class="notSure"><textarea id="idmanNot" rows="1" aria-label="İdman notu" placeholder="Not (istersen)"></textarea>${sureSecici(sonSure(x))}</div><h3>Nasıl geçti?</h3>${puanKapsul(0, 'spor', 'Nasıl geçti?')}`
    : `<form id="rutinForm" novalidate><label>Adı<textarea id="rutinAd" class="tek buyukYazi" rows="1" autocomplete="off" enterkeyhint="done">${esc(x?.ne)}</textarea></label><div><strong>Türü</strong><div class="secenek hacimler">${Object.keys(IDMAN_TUR).map(h => `<button type="button" data-hacim="${h}" aria-pressed="false">${turSimge(h)}${h}</button>`).join('')}</div></div><p class="hata" id="rutinHata" hidden></p><button class="ana">Kaydet</button></form>`;
  if (!ilk && !sakin.matches) $('idmanIci').animate([{ transform: `translateX(${geri ? -40 : 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
  if (adim === 'yeni' && !ilk) $('rutinAd').focus();
}
async function idmanPuanla(v) {
  if (!idmanSecim) return; const x = idmanSecim; idmanSecim = null;
  try { await kaydet({ id: yeniId(), gun: secili, ts: Date.now(), tur: 'spor', ne: x.ne, hacim: x.hacim, dk: sureOku($('idmanIci')), skor: v, not: $('idmanNot').value.trim() }); $('idmanD').close(); }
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

/* ───────── Harcama yazma: tutarı yaz, kategoriye dokun, kaydolsun ───────── */
let harcama = null;
function harcamaAc(x) {
  harcama = { x, gun: x?.gun ?? secili };
  $('harcamaBaslik').innerHTML = `Harcama <small>${harcama.gun === bugun ? 'bugün' : uzunTarih(harcama.gun)}</small>`; $('harcamaSil').hidden = !x;
  $('harcamaIci').innerHTML = `<form id="harcamaForm" novalidate><label class="tutar"><textarea id="h-tutar" class="tek" rows="1" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="0" aria-label="Tutar">${x ? String(x.tutar).replace('.', ',') : ''}</textarea><span>₺</span></label>
    <textarea id="h-not" class="tek" rows="1" autocomplete="off" enterkeyhint="done" aria-label="Not" placeholder="Not (istersen)">${esc(x?.not)}</textarea><p class="hata" id="harcamaHata" role="alert" hidden></p>
    <div class="etiketler" role="group" aria-label="Kategori">${kategoriler().map(k => `<button type="button" data-kat="${esc(k)}" aria-pressed="${x?.kat === k}">${katSimge(k)}<span>${esc(k)}</span></button>`).join('')}<button type="button" id="yeniKat" aria-label="Yeni kategori"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>
    <div id="katYeni" hidden><textarea id="katAd" class="tek" rows="1" autocomplete="off" enterkeyhint="done" aria-label="Yeni kategorinin adı" placeholder="Yeni kategorinin adı"></textarea></div><button hidden></button></form>`;
  $('harcamaD').showModal(); $('h-tutar').focus();
}
async function harcamaKaydet(kat) {
  if (!harcama) return; const h = harcama, tutar = sayiOku($('h-tutar').value), hata = m => { $('harcamaHata').textContent = m; $('harcamaHata').hidden = false; };
  if (!(tutar > 0)) { hata('Önce tutarı yaz.'); return $('h-tutar').focus(); } if (!kat) return hata('Kategori seç, kaydolsun.');
  for (const b of $('harcamaIci').querySelectorAll('[data-kat]')) b.setAttribute('aria-pressed', b.dataset.kat === kat); harcama = null; basiliyor = !h.x;
  try { await kaydet({ ...h.x, id: h.x?.id ?? yeniId(), gun: h.gun, ts: h.x?.ts ?? Date.now(), tur: 'gider', tutar, kat, not: $('h-not').value.trim() }); setTimeout(() => $('harcamaD').close(), sakin.matches ? 0 : 140); }
  catch { harcama = h; hata('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
}
$('harcamaD').addEventListener('submit', e => {
  e.preventDefault(); const ad = $('katYeni').hidden ? '' : $('katAd').value.trim(), ayni = ad && kategoriler().find(k => k.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'));
  harcamaKaydet(ayni || (ad && buyukHarf(ad)) || harcama?.x?.kat);
});
$('harcamaD').addEventListener('input', () => { $('harcamaHata').hidden = true; });
$('harcamaD').addEventListener('close', () => { harcama = null; $('harcamaIci').innerHTML = ''; });

/* ───────── Tek satırlık yazı alanları ─────────
   Chrome Android, her <input> için klavyenin üstüne şifre/kart/adres çubuğu koyuyor ve autocomplete="off" bunu
   durdurmuyor; <textarea> için koymuyor. Bu yüzden alanlar textarea, burada tek satırlık gibi davranıyorlar. */
const tekMi = e => e.target.matches?.('textarea.tek');
const tekBitti = el => { if (el.id === 'yapDuzen') yapDuzenBitir(); else if (el.matches('.besinEk')) besinEkBitir(el); else if (el.form) el.form.requestSubmit(); else el.blur(); };
document.addEventListener('keydown', e => { if (tekMi(e) && e.key === 'Enter' && !e.isComposing && !e.defaultPrevented) { e.preventDefault(); tekBitti(e.target); } });
document.addEventListener('beforeinput', e => { if (tekMi(e) && /^insert(LineBreak|Paragraph)$/.test(e.inputType)) { e.preventDefault(); tekBitti(e.target); } });
document.addEventListener('input', e => { if (tekMi(e) && /[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*[\r\n]+\s*/g, ' ').trimStart(); }, true);

document.addEventListener('focusout', e => { if (tekMi(e)) e.target.scrollLeft = 0; }); // uzun yazı başından görünsün

/* ───────── Kayıt formu (idman düzenleme) ───────── */
let formDurum = null;
function formAc(tur, x) {
  const T = TURLER[tur], gun = x?.gun ?? secili; formDurum = { tur, x, gun, secim: {} };
  $('formBaslik').innerHTML = `İdman <small>${gunAdi(gun) === 'Bugün' ? 'bugün' : uzunTarih(gun)}</small>`;
  $('form').innerHTML = T.alanlar.map(f => {
    const v = x?.[f.k];
    if (f.tip === 'secim') { formDurum.secim[f.k] = v ?? (f.zorunlu ? undefined : f.sec[0]); return `<div><strong>${f.ad}</strong><div class="secenek" data-alan="${f.k}">${(v != null && !f.sec.includes(v) ? [v, ...f.sec] : f.sec).map(s => `<button type="button" data-secenek="${esc(s)}" aria-pressed="${s === formDurum.secim[f.k]}">${esc(s)}</button>`).join('')}</div></div>`; }
    if (f.tip === 'sure') return '';
    if (f.tip === 'skor') { formDurum.secim[f.k] = v; return `<div><strong>${f.ad}</strong>${puanKapsul(v, tur, f.ad)}</div>`; }
    const alan = `<label>${f.ad}<textarea id="a-${f.k}" class="tek${f.zorunlu ? ' buyukYazi' : ''}${f.tip === 'sayi' ? ' sayi' : ''}" rows="1" autocomplete="off" enterkeyhint="done" ${f.tip === 'sayi' ? 'inputmode="decimal"' : ''}>${esc(f.tip === 'sayi' && v != null ? String(v).replace('.', ',') : v)}</textarea></label>`;
    return f.yaninda ? `<div class="notSure">${alan}<div><strong>Süre</strong>${sureSecici(x?.[f.yaninda], '?')}</div></div>` : alan;
  }).join('') + `<p class="hata" id="formHata" hidden></p><button class="ana">Kaydet</button>`;
  $('formSil').hidden = !x; $('formD').showModal(); $('form').querySelector('textarea').focus();
}
$('form').addEventListener('submit', async e => {
  e.preventDefault(); if (!formDurum) return;
  const { tur, x, gun, secim } = formDurum, v = { ...secim }; let hata = '';
  for (const f of TURLER[tur].alanlar) {
    if (f.tip === 'secim') { if (!v[f.k]) hata ||= 'Türünü seç.'; continue; }
    if (f.tip === 'sure') { v[f.k] = sureOku($('form')); continue; }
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
  && (x.tur !== 'spor' || (typeof x.ne === 'string' && (x.dk > 0 || (Number.isInteger(x.skor) && x.skor > 0 && x.skor <= 10)))) && (x.tur !== 'diyet' || ((x.skor == null || (Number.isInteger(x.skor) && x.skor > 0 && x.skor <= 10)) && [x.kal, x.prot].every(n => n == null || (Number.isInteger(n) && n >= 0 && n < 1e5)))) && (x.tur !== 'rutin' || typeof x.ne === 'string') && (x.tur !== 'yapilacak' || typeof x.metin === 'string') && (x.tur !== 'gider' || (x.tutar > 0 && typeof x.kat === 'string')) && (x.tur !== 'dusunce' || typeof x.metin === 'string'));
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
  else if (d.sayfa) { popKapat(); sayfaAc(d.sayfa); }
  else if (d.ekle) d.ekle === 'spor' ? idmanAc() : harcamaAc();
  else if (d.tik) yapTik(d.tik);
  else if (d.yapac) { yapAcik = d.yapac; yapCiz(); const g = $('yapDuzen'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }
  else if (d.yapsil) { yapAcik = null; await sil(yapBul(d.yapsil)); }
  else if (d.kat) harcamaKaydet(d.kat);
  else if (b.id === 'yeniKat') { $('katYeni').hidden = false; $('katAd').focus(); $('katYeni').scrollIntoView({ block: 'nearest' }); }
  else if (b.id === 'harcamaSil') { const x = harcama.x; $('harcamaD').close(); await sil(x); }
  else if (d.rutin) { const x = rutinler()[Number(d.rutin)]; x.hacim ? idmanAdim('puan', x) : idmanAdim('yeni', x); }
  else if (d.adim) idmanAdim(d.adim);
  else if (b.id === 'rutinKaldir') rutinKaldir();
  else if (d.hacim) { for (const q of b.parentNode.children) q.setAttribute('aria-pressed', q === b); $('rutinHata').hidden = true; }
  else if (b.matches('.sureKutu')) tekerAc(b.parentNode);
  else if (b.matches('.besinArti')) (b.parentNode.classList.contains('ekliyor') ? besinEkBitir : besinEkAc)(b);
  else if (b.id === 'diyetSil') { await diyetSakla(); const x = turdekiler(secili, 'diyet').at(-1); if (x) await sil(x); }
  else if ((b.id === 'puanHalka' || b.id === 'diyetKapsul') && !e.detail) popAc(b).focus(); // klavye
  else if (d.secenek) { const g = b.parentNode; formDurum.secim[g.dataset.alan] = d.secenek; for (const q of g.children) q.setAttribute('aria-pressed', q === b); if (formDurum.secim.skor) setTimeout(() => formDurum && $('form').requestSubmit(), 180); }
  else if (d.duzenle) { const x = kayitlar.find(k => k.id === d.duzenle); x.tur === 'gider' ? harcamaAc(x) : formAc(x.tur, x); }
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