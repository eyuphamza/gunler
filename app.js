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
  kategori: { ad: 'Kategori', gizli: 1 }, // harcama kategorisi: ad ve ikon. kaldirildi: listeden çıkarılmış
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
    serit: l => { const n = topla(l, x => x.tutar); return (n < 10000 ? eksi(Math.round(n)) : '-' + new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)) + '₺'; }, puan: x => x.tutar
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
// Kategori ikonları: Lucide (lucide.dev), ISC lisansı. "ad", ikon seçilince önerilen kategori adı.
const IKONLAR = [
  ['Yeme içme', [
    { k: 'fork-knife', ad: 'Restoran', c: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"/>' },
    { k: 'coffee', ad: 'Kahve', c: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>' },
    { k: 'cup-soda', ad: 'İçecek', c: '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>' },
    { k: 'glass-water', ad: 'Su', c: '<path d="M5.116 4.104A1 1 0 0 1 6.11 3h11.78a1 1 0 0 1 .994 1.105L17.19 20.21A2 2 0 0 1 15.2 22H8.8a2 2 0 0 1-2-1.79z"/><path d="M6 12a5 5 0 0 1 6 0 5 5 0 0 0 6 0"/>' },
    { k: 'hamburger', ad: 'Hamburger', c: '<path d="M12 16H4a2 2 0 1 1 0-4h16a2 2 0 1 1 0 4h-4.25"/><path d="M5 12a2 2 0 0 1-2-2 9 7 0 0 1 18 0 2 2 0 0 1-2 2"/><path d="M5 16a2 2 0 0 0-2 2 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 2 2 0 0 0-2-2"/><path d="m6.67 12 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2"/>' },
    { k: 'pizza', ad: 'Pizza', c: '<path d="m12 14-1 1"/><path d="m13.75 18.25-1.25 1.42"/><path d="M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12"/><path d="M18.8 9.3a1 1 0 0 0 2.1 7.7"/><path d="M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z"/>' },
    { k: 'sandwich', ad: 'Tost', c: '<path d="m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777"/><path d="M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25"/><path d="M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9"/><path d="m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2"/><rect width="20" height="4" x="2" y="11" rx="1"/>' },
    { k: 'egg-fried', ad: 'Kahvaltı', c: '<circle cx="11.5" cy="12.5" r="3.5"/><path d="M3 8c0-3.5 2.5-6 6.5-6 5 0 4.83 3 7.5 5s5 2 5 6c0 4.5-2.5 6.5-7 6.5-2.5 0-2.5 2.5-6 2.5s-7-2-7-5.5c0-3 1.5-3 1.5-5C3.5 10 3 9 3 8"/>' },
    { k: 'croissant', ad: 'Fırın', c: '<path d="M10.2 18H4.774a1.5 1.5 0 0 1-1.352-.97 11 11 0 0 1 .132-6.487"/><path d="M18 10.2V4.774a1.5 1.5 0 0 0-.97-1.352 11 11 0 0 0-6.486.132"/><path d="M18 5a4 3 0 0 1 4 3 2 2 0 0 1-2 2 10 10 0 0 0-5.139 1.42"/><path d="M5 18a3 4 0 0 0 3 4 2 2 0 0 0 2-2 10 10 0 0 1 1.42-5.14"/><path d="M8.709 2.554a10 10 0 0 0-6.155 6.155 1.5 1.5 0 0 0 .676 1.626l9.807 5.42a2 2 0 0 0 2.718-2.718l-5.42-9.807a1.5 1.5 0 0 0-1.626-.676"/>' },
    { k: 'cake-slice', ad: 'Tatlı', c: '<path d="M16 13H3"/><path d="M16 17H3"/><path d="m7.2 7.9-3.388 2.5A2 2 0 0 0 3 12.01V20a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-8.654c0-2-2.44-6.026-6.44-8.026a1 1 0 0 0-1.082.057L10.4 5.6"/><circle cx="9" cy="7" r="2"/>' },
    { k: 'ice-cream-cone', ad: 'Dondurma', c: '<path d="m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11"/><path d="M17 7A5 5 0 0 0 7 7"/><path d="M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4"/>' },
    { k: 'cookie', ad: 'Atıştırmalık', c: '<path d="M11 17h.01"/><path d="M11.496 2c.324-.016.558.292.529.615a4 4 0 0 0 4.235 4.368.713.713 0 0 1 .758.757 4 4 0 0 0 4.366 4.237c.323-.03.63.204.614.527a10 10 0 0 1-2.915 6.566A1 1 0 1 1 4.93 4.918 10 10 0 0 1 11.496 2"/><path d="M12 12h.01"/><path d="M16 16h.01"/><path d="M16 3h.01"/><path d="M21 4h.01"/><path d="M21 8h.01"/><path d="M7 14h.01"/><path d="M9 8h.01"/>' },
    { k: 'candy', ad: 'Şekerleme', c: '<path d="M10 7v10.9"/><path d="M14 6.1V17"/><path d="M16 7V3a1 1 0 0 1 1.707-.707 2.5 2.5 0 0 0 2.152.717 1 1 0 0 1 1.131 1.131 2.5 2.5 0 0 0 .717 2.152A1 1 0 0 1 21 8h-4"/><path d="M16.536 7.465a5 5 0 0 0-7.072 0l-2 2a5 5 0 0 0 0 7.07 5 5 0 0 0 7.072 0l2-2a5 5 0 0 0 0-7.07"/><path d="M8 17v4a1 1 0 0 1-1.707.707 2.5 2.5 0 0 0-2.152-.717 1 1 0 0 1-1.131-1.131 2.5 2.5 0 0 0-.717-2.152A1 1 0 0 1 3 16h4"/>' },
    { k: 'banana', ad: 'Meyve', c: '<path d="M4 13c3.5-2 8-2 10 2a5.5 5.5 0 0 1 8 5"/><path d="M5.15 17.89c5.52-1.52 8.65-6.89 7-12C11.55 4 11.5 2 13 2c3.22 0 5 5.5 5 8 0 6.5-4.2 12-10.49 12C5.11 22 2 22 2 20c0-1.5 1.14-1.55 3.15-2.11"/>' },
    { k: 'carrot', ad: 'Sebze', c: '<path d="M15 16a1 1 0 0 0-7-7q-4 4-5.987 12.385a.5.5 0 0 0 .602.602Q11 20 15 16l-3-3"/><path d="M15 9q4 4 7 0-3-4-7 0 4-4 0-7-4 3 0 7"/><path d="m8 15-2.58-2.58"/>' },
    { k: 'beef', ad: 'Et', c: '<path d="M16.4 13.7A6.5 6.5 0 1 0 6.28 6.6c-1.1 3.13-.78 3.9-3.18 6.08A3 3 0 0 0 5 18c4 0 8.4-1.8 11.4-4.3"/><path d="m18.5 6 1.754 3.5a6.48 6.48 0 0 1-1.854 8.2C15.4 20.2 11 22 7 22a3 3 0 0 1-2.68-1.66L2.4 16.5"/><circle cx="12.5" cy="8.5" r="2.5"/>' },
    { k: 'drumstick', ad: 'Tavuk', c: '<path d="M15.4 15.63a7.875 6 135 1 1 6.23-6.23 4.5 3.43 135 0 0-6.23 6.23"/><path d="m8.29 12.71-2.6 2.6a2.5 2.5 0 1 0-1.65 4.65A2.5 2.5 0 1 0 8.7 18.3l2.59-2.59"/>' },
    { k: 'fish', ad: 'Balık', c: '<path d="M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"/><path d="M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4"/><path d="m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98"/>' },
    { k: 'soup', ad: 'Çorba', c: '<path d="M11.248 3c.273.1.808.53.747 1.36-.05.83-.938 1.2-.989 2.02-.06.78.333 1.24.727 1.62"/><path d="M16.252 3c.268.1.794.53.745 1.36-.06.83-.923 1.2-.993 2.02-.05.78.338 1.24.725 1.62"/><path d="M19.5 12 22 6"/><path d="M4 12a1 1 0 0 0-.99 1.133A9 9 0 0 0 12 21a9 9 0 0 0 8.99-7.867A1 1 0 0 0 20 12z"/><path d="M6.252 3c.268.1.794.53.745 1.36-.06.83-.923 1.2-.993 2.02-.05.78.338 1.24.735 1.62"/><path d="M7 21h10"/>' },
    { k: 'salad', ad: 'Salata', c: '<path d="M19.496 12a2.5 2.5 0 0 0 .399-2.214A2 2 0 0 0 20.32 6.5 2 2 0 0 0 19 3a2 2 0 0 0-1.5.68 2 2 0 0 0-3.287.424 2.5 2.5 0 0 0-3.189 2.06A3 3 0 0 0 12 12l4-4"/><path d="M4 12a1 1 0 0 0-.99 1.133A9 9 0 0 0 12 21a9 9 0 0 0 8.99-7.867A1 1 0 0 0 20 12z"/><path d="M7 21h10"/><path d="M9.85 6.907A3.5 3.5 0 0 0 5.05 12"/>' },
    { k: 'chef-hat', ad: 'Yemekhane', c: '<path d="M10 11v5"/><path d="M14 11v5"/><path d="M6 12.65c0-.457-.316-.844-.727-1.041A4 4 0 0 1 7.52 4.034a1.53 1.53 0 0 0 1.367-.547 4 4 0 0 1 6.225 0 1.53 1.53 0 0 0 1.367.547 4 4 0 0 1 2.248 7.575c-.411.197-.727.584-.727 1.04V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M6 16h12"/>' },
    { k: 'beer', ad: 'Bira', c: '<path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6"/><path d="M13 12v6"/><path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/>' },
    { k: 'martini', ad: 'Kokteyl', c: '<path d="M12 12 4.207 4.207A.707.707 0 0 1 4.707 3h14.586a.707.707 0 0 1 .5 1.207z"/><path d="M12 12v10"/><path d="M7 22h10"/>' }
  ]],
  ['Yol', [
    { k: 'bus', ad: 'Otobüs', c: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2s-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>' },
    { k: 'train-front-tunnel', ad: 'Metro', c: '<path d="M2 22V12a10 10 0 1 1 20 0v10"/><path d="M15 6.8v1.4a3 2.8 0 1 1-6 0V6.8"/><path d="M10 15h.01"/><path d="M14 15h.01"/><path d="M10 19a4 4 0 0 1-4-4v-3a6 6 0 1 1 12 0v3a4 4 0 0 1-4 4Z"/><path d="m9 19-2 3"/><path d="m15 19 2 3"/>' },
    { k: 'train-front', ad: 'Tren', c: '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>' },
    { k: 'car-taxi-front', ad: 'Taksi', c: '<path d="M10 2h4"/><path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"/><path d="M7 14h.01"/><path d="M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2"/><path d="M19 18v2"/>' },
    { k: 'plane', ad: 'Uçak', c: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2"/>' },
    { k: 'ship', ad: 'Vapur', c: '<path d="M12 2v2"/><path d="M12 9.189V13"/><path d="M19 12V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M19.38 19A11.6 11.6 0 0 0 21 13l-8.188-3.639a2 2 0 0 0-1.624 0L3 13.001a11.6 11.6 0 0 0 2.81 7.76"/><path d="M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>' },
    { k: 'bike', ad: 'Bisiklet', c: '<path d="M12 17.5v-2.672a2 2 0 0 0-.586-1.414l-2.006-2.006a.5.5 0 0 1 .053-.754l3.116-2.337a.5.5 0 0 1 .716.123l1.113 1.67a2 2 0 0 0 1.664.89H17"/><circle cx="16" cy="5" r="1" fill="currentColor"/><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/>' },
    { k: 'scooter', ad: 'Scooter', c: '<path d="M21 4h-3.5l2 11.05"/><path d="M6.95 17h5.142c.523 0 .95-.406 1.063-.916a6.5 6.5 0 0 1 5.345-5.009"/><circle cx="19.5" cy="17.5" r="2.5"/><circle cx="4.5" cy="17.5" r="2.5"/>' },
    { k: 'motorbike', ad: 'Motosiklet', c: '<path d="m18 14-1-3"/><path d="m3 9 6 2a2 2 0 0 1 2-2h2a2 2 0 0 1 1.99 1.81"/><path d="M8 17h3a1 1 0 0 0 1-1 6 6 0 0 1 6-6 1 1 0 0 0 1-1v-.75A5 5 0 0 0 17 5"/><circle cx="19" cy="17" r="3"/><circle cx="5" cy="17" r="3"/>' },
    { k: 'car', ad: 'Araba', c: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>' },
    { k: 'fuel', ad: 'Benzin', c: '<path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5"/><path d="M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16"/><path d="M2 21h13"/><path d="M3 9h11"/>' },
    { k: 'circle-parking', ad: 'Otopark', c: '<path d="M9 12h4a2 2 0 0 0 0-4H9.5a.5.5 0 0 0-.5.5V16"/><circle cx="12" cy="12" r="10"/>' },
    { k: 'nfc', ad: 'Ulaşım kartı', c: '<path d="M6 8.32a7.43 7.43 0 0 1 0 7.36"/><path d="M9.46 6.21a11.76 11.76 0 0 1 0 11.58"/><path d="M12.91 4.1a15.91 15.91 0 0 1 .01 15.8"/><path d="M16.37 2a20.16 20.16 0 0 1 0 20"/>' }
  ]],
  ['Okul', [
    { k: 'graduation-cap', ad: 'Okul', c: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>' },
    { k: 'book-open', ad: 'Kitap', c: '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>' },
    { k: 'notebook-pen', ad: 'Defter', c: '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>' },
    { k: 'pencil-ruler', ad: 'Kırtasiye', c: '<path d="M13 7 8.7 2.7a2.41 2.41 0 0 0-3.4 0L2.7 5.3a2.41 2.41 0 0 0 0 3.4L7 13"/><path d="m8 6 2-2"/><path d="m18 16 2-2"/><path d="m17 11 4.3 4.3c.94.94.94 2.46 0 3.4l-2.6 2.6c-.94.94-2.46.94-3.4 0L11 17"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>' },
    { k: 'printer', ad: 'Çıktı', c: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>' },
    { k: 'presentation', ad: 'Kurs', c: '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>' },
    { k: 'languages', ad: 'Dil kursu', c: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>' },
    { k: 'clipboard-check', ad: 'Sınav', c: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>' },
    { k: 'landmark', ad: 'Harç', c: '<path d="M10 18v-7"/><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>' },
    { k: 'library', ad: 'Kütüphane', c: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>' },
    { k: 'backpack', ad: 'Çanta', c: '<path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M8 10h8"/><path d="M8 18h8"/><path d="M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>' },
    { k: 'flask-conical', ad: 'Laboratuvar', c: '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2"/><path d="M6.453 15h11.094"/><path d="M8.5 2h7"/>' }
  ]],
  ['Ev ve faturalar', [
    { k: 'key-round', ad: 'Kira', c: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>' },
    { k: 'bed-single', ad: 'Yurt', c: '<path d="M3 20v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8"/><path d="M5 10V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/><path d="M3 18h18"/>' },
    { k: 'building', ad: 'Aidat', c: '<path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M12 6h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M16 6h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/><path d="M8 6h.01"/><path d="M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/><rect x="4" y="2" width="16" height="20" rx="2"/>' },
    { k: 'zap', ad: 'Elektrik', c: '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z"/>' },
    { k: 'droplets', ad: 'Su faturası', c: '<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05"/><path d="M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>' },
    { k: 'flame', ad: 'Doğal gaz', c: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>' },
    { k: 'wifi', ad: 'İnternet', c: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>' },
    { k: 'smartphone', ad: 'Telefon', c: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>' },
    { k: 'spray-can', ad: 'Temizlik', c: '<path d="m12 19 8-3"/><path d="M14 6h-2"/><path d="M18 8.172V5a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3.172"/><path d="m20 11-8 3"/><path d="M20 20a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-9a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3z"/><path d="M4 10h.01"/><path d="M4 2h.01"/><path d="M4 6h.01"/><path d="M8 4h.01"/><path d="M8 8h.01"/>' },
    { k: 'washing-machine', ad: 'Çamaşır', c: '<path d="M3 6h3"/><path d="M17 6h.01"/><rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>' },
    { k: 'sofa', ad: 'Mobilya', c: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M4 18v2"/><path d="M20 18v2"/><path d="M12 4v9"/>' },
    { k: 'cooking-pot', ad: 'Mutfak', c: '<path d="M2 12h20"/><path d="M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="m4 8 16-4"/><path d="m8.86 6.78-.45-1.81a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.45 1.8"/>' },
    { k: 'lightbulb', ad: 'Ampul', c: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>' },
    { k: 'hammer', ad: 'Tamirat', c: '<path d="m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>' },
    { k: 'plant-pot', ad: 'Bitki', c: '<path d="M14 8.536V6a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V4a4 4 0 0 1-4 4 4 4 0 0 0-4 4 5 5 0 0 1-8-4 5 5 0 0 1 8 4c0 2 1 3 1 5"/><path d="m18 17-1.085 3.58A2 2 0 0 1 15 22H9.002a2 2 0 0 1-1.913-1.418L6 17"/><path d="M5 17h14"/>' }
  ]],
  ['Gezme ve eğlence', [
    { k: 'clapperboard', ad: 'Sinema', c: '<path d="m12.296 3.464 3.02 3.956"/><path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m6.18 5.276 3.1 3.899"/>' },
    { k: 'mic-vocal', ad: 'Konser', c: '<path d="m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12"/><path d="M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2s-2.775-3.369-1.5-4.5"/><circle cx="16" cy="7" r="5"/>' },
    { k: 'music', ad: 'Müzik', c: '<path d="M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19"/><circle cx="18" cy="16" r="3"/><circle cx="6" cy="19" r="3"/>' },
    { k: 'gamepad-2', ad: 'Oyun', c: '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5"/>' },
    { k: 'tv', ad: 'Dizi', c: '<path d="m17 2-5 5-5-5"/><rect width="20" height="15" x="2" y="7" rx="2"/>' },
    { k: 'drama', ad: 'Tiyatro', c: '<path d="M10 11h.01"/><path d="M14 6h.01"/><path d="M18 6h.01"/><path d="M6.5 13.1h.01"/><path d="M22 5c0 9-4 12-6 12s-6-3-6-12q0-3 6-3c6 0 6 1 6 3"/><path d="M17.4 9.9c-.8.8-2 .8-2.8 0"/><path d="M10.1 7.1C9 7.2 7.7 7.7 6 8.6c-3.5 2-4.7 3.9-3.7 5.6 4.5 7.8 9.5 8.4 11.2 7.4.9-.5 1.9-2.1 1.9-4.7"/><path d="M9.1 16.5c.3-1.1 1.4-1.7 2.4-1.4"/>' },
    { k: 'party-popper', ad: 'Parti', c: '<path d="M10 2.015a3 3 0 0 1 .836 3.216"/><path d="M14.53 8.849c0-.798.37-1.596 1.755-1.596 1.126 0 1.855-.515 1.855-1.684C18.153 2.948 20.6 2 22 2"/><path d="M15 2h.01"/><path d="M21 16h.01"/><path d="M22 11.764a3 3 0 0 0-4.246.247"/><path d="M22 7h.01"/><path d="M3.828 15.828 8.13 20.13"/><path d="m5.46 11.462 7.001 7"/><path d="M6 3h.01"/><path d="M6.591 8.465a1 1 0 0 1 1.585-.249l7.595 7.454a1 1 0 0 1-.341 1.646l-12.134 4.68A1 1 0 0 1 2 20.713L6.54 8.579z"/>' },
    { k: 'dices', ad: 'Masa oyunu', c: '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>' },
    { k: 'bowling', ad: 'Bowling', c: '<path d="M10 14h.01"/><path d="M11.09 6.07a8 8 0 1 0 .32 15.81"/><path d="M15 5c0 1.5 1 2 1 4s-2 4-2 7c0 3.057 1.11 4.945 1.633 5.666a.85.85 0 0 0 .696.334h3.257a.85.85 0 0 0 .68-.315C20.812 20.98 22 19.084 22 16c0-3-2-5-2-7s1-2.5 1-4a3 3 0 0 0-6 0"/><path d="M16 9h4"/><path d="M6 13h.01"/><path d="M9 10h.01"/>' },
    { k: 'trophy', ad: 'Maç', c: '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/>' },
    { k: 'ticket', ad: 'Bilet', c: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>' },
    { k: 'palette', ad: 'Hobi', c: '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>' },
    { k: 'camera', ad: 'Fotoğraf', c: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>' },
    { k: 'tent', ad: 'Kamp', c: '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>' },
    { k: 'palmtree', ad: 'Tatil', c: '<path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4"/><path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3"/><path d="M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35"/><path d="M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14"/>' },
    { k: 'hotel', ad: 'Otel', c: '<path d="M10 22v-6.57"/><path d="M12 11h.01"/><path d="M12 7h.01"/><path d="M14 15.43V22"/><path d="M15 16a5 5 0 0 0-6 0"/><path d="M16 11h.01"/><path d="M16 7h.01"/><path d="M8 11h.01"/><path d="M8 7h.01"/><rect x="4" y="2" width="16" height="20" rx="2"/>' },
    { k: 'luggage', ad: 'Valiz', c: '<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14"/><path d="M10 20h4"/><circle cx="16" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>' }
  ]],
  ['Kişisel', [
    { k: 'shirt', ad: 'Kıyafet', c: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23"/>' },
    { k: 'sport-shoe', ad: 'Ayakkabı', c: '<path d="m15 10.42 4.8-5.07"/><path d="M19 18h3"/><path d="M9.5 22 21.414 9.415A2 2 0 0 0 21.2 6.4l-5.61-4.208A1 1 0 0 0 14 3v2a2 2 0 0 1-1.394 1.906L8.677 8.053A1 1 0 0 0 8 9c-.155 6.393-2.082 9-4 9a2 2 0 0 0 0 4h14"/>' },
    { k: 'scissors', ad: 'Berber', c: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>' },
    { k: 'perfume-bottle', ad: 'Parfüm', c: '<path d="M5 22h6.072"/><path d="M15 5c8-1 8.328 7.676 5 9.536"/><path d="M15.802 10.308C14.776 9.465 14 8.496 14 7"/><path d="M2 2h.01"/><path d="M2 7h.01"/><path d="M5 4.5h.01"/><path d="M8.127 22A8 8 0 0 1 4 15a3 3 0 0 1 .879-2.121C6.879 10.879 10 10 10 7"/><circle cx="18" cy="18" r="4"/><rect x="9" y="2" width="6" height="5" rx="1"/>' },
    { k: 'gem', ad: 'Takı', c: '<path d="M10.5 3 8 9l4 13 4-13-2.5-6"/><path d="M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z"/><path d="M2 9h20"/>' },
    { k: 'watch', ad: 'Saat', c: '<path d="M12 10v2.2l1.6 1"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/><circle cx="12" cy="12" r="6"/>' },
    { k: 'glasses', ad: 'Gözlük', c: '<circle cx="6" cy="15" r="4"/><circle cx="18" cy="15" r="4"/><path d="M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2"/><path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2"/>' },
    { k: 'dumbbell', ad: 'Spor salonu', c: '<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/>' },
    { k: 'pill', ad: 'Eczane', c: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7"/><path d="m8.5 8.5 7 7"/>' },
    { k: 'stethoscope', ad: 'Doktor', c: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>' },
    { k: 'soap-dispenser-droplet', ad: 'Bakım', c: '<path d="M10.5 2v4"/><path d="M14 2H7a2 2 0 0 0-2 2"/><path d="M19.29 14.76A6.67 6.67 0 0 1 17 11a6.6 6.6 0 0 1-2.29 3.76c-1.15.92-1.71 2.04-1.71 3.19 0 2.22 1.8 4.05 4 4.05s4-1.83 4-4.05c0-1.16-.57-2.26-1.71-3.19"/><path d="M9.607 21H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h7V7a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/>' },
    { k: 'paw-print', ad: 'Evcil hayvan', c: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045q-.64-2.065-2.7-2.705A3.5 3.5 0 0 1 5.5 10Z"/>' }
  ]],
  ['Para ve diğer', [
    { k: 'shopping-bag', ad: 'Alışveriş', c: '<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>' },
    { k: 'gift', ad: 'Hediye', c: '<path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/><rect x="3" y="7" width="18" height="4" rx="1"/>' },
    { k: 'hand-heart', ad: 'Bağış', c: '<path d="M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16"/><path d="m14.45 13.39 5.05-4.694C20.196 8 21 6.85 21 5.75a2.75 2.75 0 0 0-4.797-1.837.276.276 0 0 1-.406 0A2.75 2.75 0 0 0 11 5.75c0 1.2.802 2.248 1.5 2.946L16 11.95"/><path d="m2 15 6 6"/><path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a1 1 0 0 0-2.75-2.91"/>' },
    { k: 'hand-coins', ad: 'Borç', c: '<path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9"/><circle cx="6" cy="5" r="3"/>' },
    { k: 'piggy-bank', ad: 'Birikim', c: '<path d="M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z"/><path d="M16 10h.01"/><path d="M2 8v1a2 2 0 0 0 2 2h1"/>' },
    { k: 'credit-card', ad: 'Kredi kartı', c: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/><path d="M6 14h2"/>' },
    { k: 'repeat', ad: 'Abonelik', c: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>' },
    { k: 'package', ad: 'Kargo', c: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>' },
    { k: 'laptop', ad: 'Bilgisayar', c: '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/><path d="M20.054 15.987H3.946"/>' },
    { k: 'headphones', ad: 'Kulaklık', c: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>' },
    { k: 'layout-grid', ad: 'Uygulama', c: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>' },
    { k: 'sparkles', ad: 'Yapay zekâ', c: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>' },
    { k: 'users', ad: 'Arkadaşlar', c: '<path d="M14 22v-1a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v1"/><path d="M22 16v-1a3 3 0 0 0-3-3h-4"/><circle cx="16" cy="5" r="3"/><circle cx="8" cy="11" r="3"/>' },
    { k: 'heart', ad: 'Sevgili', c: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>' },
    { k: 'siren', ad: 'Acil', c: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>' }
  ]]
];
const IKON_BUL = new Map(IKONLAR.flatMap(([, l]) => l.map(i => [i.k, i]))), IKON_AD = new Map([...IKON_BUL.values()].map(i => [i.ad.toLocaleLowerCase('tr'), i]));
let katKayit = new Map(); // kendi eklediğin ya da ikonunu değiştirdiğin kategoriler
const ETIKET = '<path d="M4 4h8l8 8-8 8-8-8z"/><path d="M8.5 8.5h.1"/>', katCizim = c => `<svg class="yog" viewBox="0 0 24 24" aria-hidden="true">${c || ETIKET}</svg>`;
const katSimge = k => katCizim(IKON_BUL.get(katKayit.get(k)?.ikon)?.c || KAT[k] || IKON_AD.get(String(k).toLocaleLowerCase('tr'))?.c);
const kategoriler = (kalsin) => {
  const n = new Map([...Object.keys(KAT), ...katKayit.keys()].map(k => [k, 0])); for (const x of kayitlar) if (x.tur === 'gider') n.set(x.kat, (n.get(x.kat) || 0) + 1);
  const sira = [...n.keys()].filter(k => k === kalsin || !katKayit.get(k)?.kaldirildi); return sira.slice().sort((a, b) => (a === 'Diğer') - (b === 'Diğer') || n.get(b) - n.get(a) || sira.indexOf(a) - sira.indexOf(b));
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
  katKayit = new Map(kayitlar.filter(x => x.tur === 'kategori').map(x => [x.ad, x]));
  for (const x of kayitlar.filter(x => !['rutin', 'yapilacak', 'kategori'].includes(x.tur)).sort((a, b) => a.ts - b.ts)) gunler.has(x.gun) ? gunler.get(x.gun).push(x) : gunler.set(x.gun, [x]);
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
// Gider takvimi: günün toplamı tek kapsülde
const giderRozeti = l => `<span class="rozetler giderde_"><span class="sPara">${l.length ? rozet('gider', TURLER.gider.serit(l), 'para') : ''}</span></span>`;
const sayfacik = k => {
  const d = tarih(k), l = gunKayitlari(k), gel = k > bugun;
  return `<button class="sayfacik ${k === secili ? 'secili' : ''} ${d.getDay() === 1 ? 'pzt' : ''} ${k === bugun ? 'bugun' : ''} ${gel ? 'gelecek' : ''}" data-sec="${k}" ${gel ? 'disabled' : ''} aria-pressed="${k === secili}" aria-label="${bicim(d, { day: 'numeric', month: 'long', weekday: 'long' })}">
    <span class="gunUst"><span>${bicim(d, { weekday: 'short' })}</span><b>${d.getDate()}</b></span>${sayfa === 'gider' ? giderRozeti(l.filter(x => x.tur === 'gider')) : rozetler(l, sayfa === 'beden', isGunleri.get(k))}</button>`;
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
const giderSatiri = x => `<button class="harcamaKart giderli" data-duzenle="${x.id}"><i>${katSimge(x.kat)}</i><span><strong>${esc(x.not || x.kat)}</strong>${x.not ? `<small>${esc(x.kat)}</small>` : ''}</span><b>${eksi(x.tutar)}<small>₺</small></b></button>`;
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
let harcama = null, katSec = null;
const katDugmeleri = secili => kategoriler(secili).map(k => `<button type="button" data-kat="${esc(k)}" aria-pressed="${secili === k}">${katSimge(k)}<span>${esc(k)}</span></button>`).join('') + '<button type="button" id="yeniKat" aria-label="Yeni kategori"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>';
const IKON_SEC = '<path d="M13.267 2.08a10 10 0 1 0 8.653 8.653"/><path d="M15 10V9"/><path d="M16 5h6"/><path d="M16.472 15a6 6 0 0 1-8.943 0"/><path d="M19 2v6"/><path d="M9 10V9"/>'; // ikon seçilmemişken görünen işaret
/* Kategori paneli: harcama penceresinin içinde açılır, yazılan tutar yerinde bekler. Önce yalnız ad görünür, ikon düğmesi menüyü açıp kapatır. ad verilirse o kategorinin ikonu değişir. */
function katPanelAc(ad) {
  if (!harcama) return; katPanelKapat(); document.activeElement?.blur?.(); katSec = { ad, ikon: katKayit.get(ad)?.ikon || null, oto: '', baslik: $('harcamaBaslik').innerHTML }; $('harcamaBaslik').textContent = ad ? 'Kategoriyi düzenle' : 'Yeni kategori'; $('harcamaD').classList.add('kategoride');
  $('harcamaIci').insertAdjacentHTML('beforeend', `<form id="katForm" novalidate><div class="katUst"><button type="button" id="katOnizle" aria-label="İkon seç" aria-expanded="false" aria-controls="ikonlar">${ad ? katSimge(ad) : katCizim(IKON_SEC)}</button><div class="katAlan">${ad ? `<strong>${esc(ad)}</strong>` : '<textarea id="katAd" class="tek" rows="1" maxlength="24" autocomplete="off" enterkeyhint="done" aria-label="Kategorinin adı" placeholder="Adı"></textarea>'}</div>${ad ? `<button type="button" class="cop" id="katSil" aria-label="Kategoriyi listeden kaldır">${COP}</button>` : ''}<button class="ana">${ad ? 'Tamam' : 'Ekle'}</button></div><p class="hata" id="katHata" role="alert" hidden></p>
    <div class="ikonlar" id="ikonlar" hidden>${IKONLAR.map(([b, l]) => `<h3>${b}</h3><div>${l.map(i => `<button type="button" data-ikon="${i.k}" aria-label="${i.ad}" aria-pressed="${katSec.ikon === i.k}">${katCizim(i.c)}</button>`).join('')}</div>`).join('')}</div></form>`);
  $('harcamaD').scrollTop = 0; $('katAd')?.focus();
}
function ikonMenu(ac) { const m = $('ikonlar'); m.hidden = !ac; $('katOnizle').setAttribute('aria-expanded', !!ac); if (!ac) { $('harcamaD').scrollTop = 0; return; } document.activeElement?.blur?.(); m.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' }); }
function katPanelKapat() { if (!katSec) return false; $('harcamaBaslik').innerHTML = katSec.baslik; katSec = null; $('katForm')?.remove(); $('harcamaD').classList.remove('kategoride'); return true; }
function ikonSec(k, yazidan) {
  const i = IKON_BUL.get(k), ad = $('katAd'); katSec.ikon = k; if (!yazidan) katSec.elle = true; $('katOnizle').innerHTML = katCizim(i?.c || IKON_SEC); if (i) { $('katOnizle').classList.remove('eksik'); $('katHata').hidden = true; } if (!yazidan) ikonMenu(false);
  for (const b of $('katForm').querySelectorAll('[data-ikon]')) b.setAttribute('aria-pressed', b.dataset.ikon === k);
  if (!yazidan && ad && (!ad.value.trim() || ad.value === katSec.oto)) { ad.value = katSec.oto = i.ad; $('katHata').hidden = true; }
}
const katYaz = (ad, ikon, kaldirildi) => { const e = katKayit.get(ad); return kaydet({ id: e?.id ?? yeniId(), gun: e?.gun ?? bugun, ts: e?.ts ?? Date.now(), tur: 'kategori', ad, ikon, kaldirildi }); };
const katYenile = (ad) => { const k = $('harcamaIci').querySelector('.etiketler'); if (!k) return; k.innerHTML = katDugmeleri(harcama?.x?.kat); const b = [...k.querySelectorAll('[data-kat]')].find(b => b.dataset.kat === ad); b?.classList.add('taze'); b?.scrollIntoView({ block: 'nearest' }); };
async function katTamam() {
  const yeni = !katSec.ad, yazi = katSec.ad || $('katAd').value.trim(), hata = m => { $('katHata').textContent = m; $('katHata').hidden = false; }; if (yeni && !katSec.ikon) {
    hata('Önce bir ikon seç.'); titre(); const o = $('katOnizle'); o.classList.add('eksik');
    if (!sakin.matches) o.animate([0, -5, 5, -4, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 320 }); return;
  }
  if (!yazi) { hata('Adını yaz.'); $('katAd').focus(); return; }
  const kucuk = t => t.toLocaleLowerCase('tr'), ad = [...kategoriler(), ...katKayit.keys()].find(k => kucuk(k) === kucuk(yazi)) || buyukHarf(yazi), ikon = katSec.ikon || katKayit.get(ad)?.ikon || null;
  try { await katYaz(ad, ikon, false); } catch { return hata('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
  katPanelKapat(); katYenile(ad); if (yeni && sayiOku($('h-tutar').value) > 0) harcamaKaydet(ad); // tutar yazılıysa yeni kategoriyle hemen kaydolur
}
async function katKaldir() {
  const ad = katSec.ad, ikon = katKayit.get(ad)?.ikon || null; await katYaz(ad, ikon, true); katPanelKapat(); katYenile();
  bildir('Kategori kaldırıldı, eski harcamalar duruyor', async () => { await katYaz(ad, ikon, false); katYenile(ad); });
}
function harcamaAc(x) {
  harcama = { x, gun: x?.gun ?? secili };
  $('harcamaBaslik').innerHTML = `Harcama <small>${harcama.gun === bugun ? 'bugün' : uzunTarih(harcama.gun)}</small>`; $('harcamaSil').hidden = !x;
  $('harcamaIci').innerHTML = `<form id="harcamaForm" novalidate><label class="tutar"><textarea id="h-tutar" class="tek" rows="1" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="0" aria-label="Tutar">${x ? String(x.tutar).replace('.', ',') : ''}</textarea><span>₺</span></label>
    <textarea id="h-not" class="tek" rows="1" autocomplete="off" enterkeyhint="done" aria-label="Not" placeholder="Not (istersen)">${esc(x?.not)}</textarea><p class="hata" id="harcamaHata" role="alert" hidden></p>
    <div class="etiketler" role="group" aria-label="Kategori">${katDugmeleri(x?.kat)}</div><button hidden></button></form>`;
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
  e.preventDefault(); e.target.id === 'katForm' ? katTamam() : harcamaKaydet(harcama?.x?.kat);
});
$('harcamaD').addEventListener('input', e => {
  $('harcamaHata').hidden = true; if (e.target.id !== 'katAd') return; $('katHata').hidden = true;
  // Yazılan ad bir ikonun adıyla başlıyorsa ikon kendiliğinden seçilir, elle seçtiysen karışmaz
  const t = e.target.value.trim().toLocaleLowerCase('tr'); if (katSec.elle) return; const i = t.length > 1 && [...IKON_AD].find(([ad]) => ad.startsWith(t) || t.startsWith(ad))?.[1]; ikonSec(i ? i.k : null, true);
});
$('harcamaD').addEventListener('contextmenu', e => { const b = e.target.closest('[data-kat]'); if (b) { e.preventDefault(); titre(); katPanelAc(b.dataset.kat); } }); // basılı tut: kategoriyi düzenle
$('harcamaD').addEventListener('cancel', e => { if (!e.cancelable || !katSec) return; e.preventDefault(); $('ikonlar').hidden ? katPanelKapat() : ikonMenu(false); });
$('harcamaD').addEventListener('close', () => { harcama = null; katSec = null; $('harcamaD').classList.remove('kategoride'); $('harcamaIci').innerHTML = ''; });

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
  else if (b.id === 'yeniKat') katPanelAc();
  else if (b.id === 'katSil') katKaldir();
  else if (b.id === 'katOnizle') ikonMenu($('ikonlar').hidden);
  else if (d.ikon) ikonSec(d.ikon);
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