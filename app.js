'use strict';
{
/* ───────── Yardımcılar ───────── */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const anahtar = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tarih = k => { const [y, a, g] = k.split('-').map(Number); return new Date(y, a - 1, g); };
const kaydir = (k, n) => { const d = tarih(k); d.setDate(d.getDate() + n); return anahtar(d); };
// Biçimlendirici kurmak pahalıdır, her çeşidi bir kez kurulup saklanır; gün yazıları da hatırlanır. Takvimde gezerken akıcılığın çoğu buradan gelir.
const bicimler = new Map(), bicimYazi = new Map(), sayilar = new Map();
const bicim = (d, o) => {
  const a = JSON.stringify(o); let f = bicimler.get(a); if (!f) bicimler.set(a, f = new Intl.DateTimeFormat('tr-TR', o)); if (o.timeStyle) return f.format(d);
  const k = a + d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); let y = bicimYazi.get(k); if (y == null) { if (bicimYazi.size > 4000) bicimYazi.clear(); bicimYazi.set(k, y = f.format(d)); } return y;
};
const sayiBicim = o => { const a = JSON.stringify(o); let f = sayilar.get(a); if (!f) sayilar.set(a, f = new Intl.NumberFormat('tr-TR', o)); return f; };
const buyukHarf = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
const para = n => sayiBicim({ maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n) + ' ₺';
const ondalik = n => sayiBicim({ maximumFractionDigits: 1 }).format(n);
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
      { k: 'hacim', ad: 'Türü', tip: 'secim', zorunlu: 1, sec: ['Spor salonu', 'Ev idmanı', 'Yüzme', 'Açık hava'] },
      { k: 'not', ad: 'Not', tip: 'yazi', yaninda: 'dk' },
      { k: 'dk', ad: 'Süre', tip: 'sure' },
      { k: 'skor', ad: 'Nasıl geçti?', tip: 'skor' }],
    serit: l => enYogun(l).ne, puan: x => x.skor || 0,
    baslik: x => x.ne + (x.hacim && x.hacim !== x.ne ? `, ${x.hacim.toLocaleLowerCase('tr')}` : '') + (x.skor ? `, ${x.skor}/10` : ''),
    ozet: l => l.length ? `Bu ay ${l.length} idman yaptın` : 'Bu ay idman yok'
  },
  gider: {
    ad: 'Gider', ikon: '<path d="M5 3v18l3-2 2 2 2-2 2 2 2-2 3 2V3z"/><path d="M9 8h6M9 12h6"/>',
    serit: l => { const n = topla(l, x => x.tutar); return (n < 10000 ? eksi(Math.round(n)) : '-' + sayiBicim({ notation: 'compact', maximumFractionDigits: 1 }).format(n)) + '₺'; }, puan: x => x.tutar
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
  'Açık hava': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'
};
const turSimge = h => `<svg class="yog" viewBox="0 0 24 24" role="img" aria-label="${esc(h || 'Tür seçilmemiş')}">${IDMAN_TUR[h] || '<circle cx="12" cy="12" r="7" stroke-dasharray="3 3"/>'}</svg>`;
// Önceki sürümün yoğunluk türlerini yeni türlere çevirir, eskisini eskiHacim'de saklar
const turCevir = x => {
  const y = { Yoğun: 'Spor salonu', Orta: 'Spor salonu', Basit: 'Ev idmanı', Kardiyo: /yüz/i.test(x.ne) ? 'Yüzme' : 'Açık hava', Koşu: 'Açık hava' }[x.hacim]; if (!y) return null;
  return { ...x, hacim: y, eskiHacim: x.hacim, ...(x.tur === 'rutin' && y === 'Açık hava' && !x.ikon && { ikon: 'kosu' }) }; // koşular koşan adam ikonunu korur
};
// Haftalık takvimde öne çıkan idman: önce tür sırası, eşitse puan
/* İdman ikonları. Kas grupları ve hareketler bu uygulama için çizildi; kalanı Lucide (ISC) ve Tabler (MIT) setlerinden.
   kok: adda geçen kelime, ikon kendiliğinden gelsin diye ("=" tam eşleşme ister). */
const SPOR_IKONLAR = [
  ['Salon günleri', [
    { k: 'itis', ad: 'İtiş günü', kok: 'itiş push', c: '<circle cx="10" cy="5.2" r="3.3"/><path d="M10 5.2h.01"/><path d="M10 8.5v5M6.5 13.5h8.5l3 2.5v4.5M3 17h11.5M5.5 17v3.5M12.5 17v3.5"/><circle cx="3.8" cy="13.2" r="1.5"/>' },
    { k: 'cekis', ad: 'Çekiş günü', kok: 'çekiş pull barfiks', c: '<path d="M3 3h18M7 3v3.5l5 4.5 5-4.5V3M12 11v5.5l-2.5 2 1 3M12 16.5l2.5 2-1 3"/><circle cx="12" cy="6.2" r="1.7"/>' },
    { k: 'bacak', ad: 'Bacak günü', kok: 'bacak leg', c: '<path d="M7 2.5c-.6 4 0 6.5 1.3 9.3.5 1.1.4 2.3 0 3.7-.4 1.7-.6 3.5-.6 6h9.1c.7 0 1.2-.5 1.2-1.1 0-1.2-1.1-1.7-2.6-2-1.2-.3-1.8-.9-1.7-1.9.1-1.6 1.2-2.9 1.3-5 .1-1.3-.2-2-.1-3.2.2-2 .9-3.5 1-5.8"/>' },
    { k: 'biceps-flexed', ad: 'Kol günü', kok: '=kol biceps pazu kollar', c: '<path d="M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1"/><path d="M15 14a5 5 0 0 0-7.584 2"/><path d="M9.964 6.825C8.019 7.977 9.5 13 8 15"/>' },
    { k: 'gogus', ad: 'Göğüs günü', kok: 'göğüs', c: '<path d="M8.5 2.5c0 1.8-.8 2.4-2.8 3C3.8 6.1 3 7.3 3 9.5V13M15.5 2.5c0 1.8.8 2.4 2.8 3 1.9.6 2.7 1.8 2.7 4V13M6.5 10.5v11M17.5 10.5v11M6.5 11c0 2.6 1.3 4 3 4s2.5-1.2 2.5-3c0 1.8.8 3 2.5 3s3-1.4 3-4M12 8v4"/>' },
    { k: 'sirt', ad: 'Sırt günü', kok: 'sırt', c: '<path d="M9.5 2.5v2L4 7.5l2.8 6.5.7 7.5M14.5 2.5v2L20 7.5l-2.8 6.5-.7 7.5M12 8v11.5M7.8 9.5c.3 2.2 1.7 3.5 4.2 4 2.5-.5 3.9-1.8 4.2-4"/>' },
    { k: 'omuz', ad: 'Omuz günü', kok: 'omuz', c: '<path d="M3 3.5h18M4.5 1.8v3.4M19.5 1.8v3.4M7.5 3.5V8l4.5 3.5L16.5 8V3.5M12 11.5v5L9.5 22M12 16.5l2.5 5.5"/><circle cx="12" cy="7" r="1.7"/>' },
    { k: 'karin', ad: 'Karın günü', kok: 'karın =abs plank', c: '<path d="M5.5 2.5c0 4 1.2 5.5 1.2 9s-1.2 5-1.2 10M18.5 2.5c0 4-1.2 5.5-1.2 9s1.2 5 1.2 10M12 4.5v13M9.3 8.5h5.4M9.3 13h5.4M12 20.5h.01"/>' }
  ]],
  ['Salonda ve evde', [
    { k: 'squat', ad: 'Squat', kok: 'squat', c: '<circle cx="8.3" cy="8.5" r="3"/><path d="M8.3 8.5h.01"/><circle cx="13" cy="4.2" r="1.7"/><path d="M9.5 11.2L7 15.5h7L12.5 21.5H16"/>' },
    { k: 'sinav', ad: 'Şınav', kok: 'şınav', c: '<path d="M2.5 20.5h19M3.5 18.5l13.5-6.5M16.5 12.5l.5 6"/><circle cx="19.7" cy="9.7" r="1.8"/>' },
    { k: 'mekik', ad: 'Mekik', kok: 'mekik', c: '<path d="M2.5 20.5h19M8.5 11.5l3.5 7L16 12l3.5 6.5M9 12.8l5 .2"/><circle cx="6.7" cy="8.2" r="1.8"/>' },
    { k: 'dumbbell', ad: 'Dambıl', kok: 'dambıl', c: '<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/>' },
    { k: 'weight', ad: 'Ağırlık', kok: 'ağırlık', c: '<circle cx="12" cy="5" r="3"/><path d="M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z"/>' },
    { k: 'person-standing', ad: 'Tüm vücut', kok: '=tüm =full', c: '<path d="M12 8v6"/><path d="m16 21-.59-1.27A32.6 32.6 0 0 0 12 14a32.6 32.6 0 0 0-3.41 5.73L8 21"/><path d="M5 6s3.5 2 7 2 7-2 7-2"/><circle cx="12" cy="4" r="1" fill="currentColor"/>' },
    { k: 'heart-pulse', ad: 'Kardiyo', kok: 'kardiyo', c: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>' },
    { k: 'treadmill', ad: 'Koşu bandı', kok: '=bant =bandı', c: '<path d="M9 4a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M3 14l4 1l.5 -.5"/><path d="M12 18v-3l-3 -2.923l.75 -5.077"/><path d="M6 10v-2l4 -1l2.5 2.5l2.5 .5"/><path d="M21 22a1 1 0 0 0 -1 -1h-16a1 1 0 0 0 -1 1"/><path d="M18 21l1 -11l2 -1"/>' },
    { k: 'stairs-up', ad: 'Merdiven', kok: 'merdiven', c: '<path d="M22 6h-5v5h-5v5h-5v5h-5"/><path d="M6 10v-7"/><path d="M3 6l3 -3l3 3"/>' },
    { k: 'jump-rope', ad: 'İp atlama', kok: '=ip', c: '<path d="M6 14v-6a3 3 0 1 1 6 0v8a3 3 0 0 0 6 0v-6"/><path d="M16 5a2 2 0 0 1 2 -2a2 2 0 0 1 2 2v3a2 2 0 0 1 -2 2a2 2 0 0 1 -2 -2l0 -3"/><path d="M4 16a2 2 0 0 1 2 -2a2 2 0 0 1 2 2v3a2 2 0 0 1 -2 2a2 2 0 0 1 -2 -2l0 -3"/>' },
    { k: 'stretching', ad: 'Esneme', kok: 'esneme', c: '<path d="M14 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M5 20l5 -.5l1 -2"/><path d="M18 20v-5h-5.5l2.5 -6.5l-5.5 1l1.5 2"/>' },
    { k: 'yoga', ad: 'Yoga', kok: 'yoga', c: '<path d="M4 20h4l1.5 -3"/><path d="M17 20l-1 -5h-5l1 -7"/><path d="M4 10l4 -1l4 -1l4 1.5l4 1.5"/><path d="M10.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>' },
    { k: 'exercise-ball', ad: 'Pilates', kok: 'pilates', c: '<path d="M21.167 12a9.166 9.166 0 0 1 -9.167 9.167a9.166 9.166 0 0 1 -9.167 -9.167a9.166 9.166 0 0 1 9.167 -9.167a9.166 9.166 0 0 1 9.167 9.167"/><path d="M18.282 5.324c-.747 4.313 -4.506 7.593 -9.032 7.593a9.14 9.14 0 0 1 -6.283 -2.49"/><path d="M20.993 10.213c-1.941 4.297 -6.264 7.287 -11.285 7.287a12.3 12.3 0 0 1 -5.976 -1.536"/><path d="M4.35 6.947a6.42 6.42 0 0 0 10.268 -3.734"/>' },
    { k: 'hand-fist', ad: 'Boks', kok: 'boks', c: '<path d="M12.035 17.012a3 3 0 0 0-3-3l-.311-.002a.72.72 0 0 1-.505-1.229l1.195-1.195A2 2 0 0 1 10.828 11H12a2 2 0 0 0 0-4H9.243a3 3 0 0 0-2.122.879l-2.707 2.707A4.83 4.83 0 0 0 3 14a8 8 0 0 0 8 8h2a8 8 0 0 0 8-8V7a2 2 0 1 0-4 0v2a2 2 0 1 0 4 0"/><path d="M13.888 9.662A2 2 0 0 0 17 8V5a2 2 0 1 0-4 0"/><path d="M9 5a2 2 0 1 0-4 0v5"/><path d="M9 7V4a2 2 0 1 1 4 0v3.268"/>' },
    { k: 'karate', ad: 'Karate', kok: 'karate taekwondo', c: '<path d="M3 9l4.5 1l3 2.5"/><path d="M13 21v-8l3 -5.5"/><path d="M8 4.5l4 2l4 1l4 3.5l-2 3.5"/><path d="M15.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>' },
    { k: 'gymnastics', ad: 'Jimnastik', kok: 'jimnastik', c: '<path d="M5 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M13 21l1 -9l7 -6"/><path d="M3 11h6l5 1"/><path d="M11.5 8.5l4.5 -3.5"/>' }
  ]],
  ['Dışarıda ve suda', [
    { k: 'kosu', ad: 'Koşu', kok: 'koşu', c: '<circle cx="15.5" cy="4.5" r="1.8"/><path d="M7 9.5l4.5-2 3 1.5-2.5 5 3.5 2.5-.5 5M11.5 14l-2 3.5H5M14.5 9l2 2.5H20"/>' },
    { k: 'walk', ad: 'Yürüyüş', kok: 'yürüyüş', c: '<path d="M11 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M7 21l3 -4"/><path d="M16 21l-2 -4l-3 -3l1 -6"/><path d="M6 12l2 -3l4 -1l3 3l3 1"/>' },
    { k: 'bike', ad: 'Bisiklet', kok: 'bisiklet', c: '<path d="M12 17.5v-2.672a2 2 0 0 0-.586-1.414l-2.006-2.006a.5.5 0 0 1 .053-.754l3.116-2.337a.5.5 0 0 1 .716.123l1.113 1.67a2 2 0 0 0 1.664.89H17"/><circle cx="16" cy="5" r="1" fill="currentColor"/><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/>' },
    { k: 'ball-football', ad: 'Halı saha', kok: 'futbol =halı', c: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45"/><path d="M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45"/>' },
    { k: 'ball-basketball', ad: 'Basketbol', kok: 'basket', c: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M5.65 5.65l12.7 12.7"/><path d="M5.65 18.35l12.7 -12.7"/><path d="M12 3a9 9 0 0 0 9 9"/><path d="M3 12a9 9 0 0 1 9 9"/>' },
    { k: 'ball-volleyball', ad: 'Voleybol', kok: 'voleybol', c: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M12 12a8 8 0 0 0 8 4"/><path d="M7.5 13.5a12 12 0 0 0 8.5 6.5"/><path d="M12 12a8 8 0 0 0 -7.464 4.928"/><path d="M12.951 7.353a12 12 0 0 0 -9.88 4.111"/><path d="M12 12a8 8 0 0 0 -.536 -8.928"/><path d="M15.549 15.147a12 12 0 0 0 1.38 -10.611"/>' },
    { k: 'ball-tennis', ad: 'Tenis', kok: 'tenis', c: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M6 5.3a9 9 0 0 1 0 13.4"/><path d="M18 5.3a9 9 0 0 0 0 13.4"/>' },
    { k: 'trekking', ad: 'Doğa yürüyüşü', kok: 'doğa', c: '<path d="M10 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M7 21l2 -4"/><path d="M13 21v-4l-3 -3l1 -6l3 4l3 2"/><path d="M10 14l-1.827 -1.218a2 2 0 0 1 -.831 -2.15l.28 -1.117a2 2 0 0 1 1.939 -1.515h1.439l4 1l3 -2"/><path d="M17 12v9"/><path d="M16 20h2"/>' },
    { k: 'mountain', ad: 'Tırmanış', kok: 'tırmanış', c: '<path d="M9.895 2.553a1 1 0 0 0-1.777-.021l-.061.135-6 17A1 1 0 0 0 3 21h18a1 1 0 0 0 .942-1.336l-5-14a1 1 0 0 0-1.717-.296l-1.208 1.993a1 1 0 0 1-1.752-.067z"/>' },
    { k: 'skateboarding', ad: 'Kaykay', kok: 'kaykay', c: '<path d="M5.5 15h3.5l.75 -1.5"/><path d="M14 19v-5l-2.5 -3l2.5 -4"/><path d="M8 8l3 -1h4l1 3h3"/><path d="M17.5 21a.5 .5 0 1 0 0 -1a.5 .5 0 0 0 0 1"/><path d="M3 18c0 .552 .895 1 2 1h14c1.105 0 2 -.448 2 -1"/><path d="M6.5 21a.5 .5 0 1 0 0 -1a.5 .5 0 0 0 0 1"/><path d="M14.007 4a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>' },
    { k: 'ice-skating', ad: 'Paten', kok: 'paten', c: '<path d="M5.905 5h3.418a1 1 0 0 1 .928 .629l1.143 2.856a3 3 0 0 0 2.207 1.83l4.717 .926a2.084 2.084 0 0 1 1.682 2.045v.714a1 1 0 0 1 -1 1h-13.895a1 1 0 0 1 -1 -1.1l.8 -8a1 1 0 0 1 1 -.9"/><path d="M3 19h17a1 1 0 0 0 1 -1"/><path d="M9 15v4"/><path d="M15 15v4"/>' },
    { k: 'mountain-snow', ad: 'Kayak', kok: 'kayak', c: '<path d="m4.557 12.585 3.161 3.1a1 1 0 0 0 1.475-.082l1.835-2.248a1 1 0 0 1 1.49-.068l1.407 1.438a1 1 0 0 0 1.347.076l3.821-3.114"/><path d="M9.895 2.553a1 1 0 0 0-1.777-.021l-.06.135-6 17A1 1 0 0 0 3.001 21h18a1 1 0 0 0 .941-1.336l-5-14a1 1 0 0 0-1.717-.296l-1.208 1.993a1 1 0 0 1-1.752-.067z"/>' },
    { k: 'swimming', ad: 'Yüzme', kok: 'yüzme', c: '<path d="M14 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M6 11l4 -2l3.5 3l-1.5 2"/><path d="M3 16.75a2.4 2.4 0 0 0 1 .25a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 1 -.25"/>' },
    { k: 'waves-ladder', ad: 'Havuz', kok: 'havuz', c: '<path d="M19 5a2 2 0 0 0-2 2v11"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M7 13h10"/><path d="M7 9h10"/><path d="M9 5a2 2 0 0 0-2 2v11"/>' },
    { k: 'kayak', ad: 'Kürek', kok: 'kürek kano', c: '<path d="M18 17a1 1 0 0 0-1 1v1a2 2 0 1 0 2-2z"/><path d="M20.97 3.61a.45.45 0 0 0-.58-.58C10.2 6.6 6.6 10.2 3.03 20.39a.45.45 0 0 0 .58.58C13.8 17.4 17.4 13.8 20.97 3.61"/><path d="m6.707 6.707 10.586 10.586"/><path d="M7 5a2 2 0 1 0-2 2h1a1 1 0 0 0 1-1z"/>' },
    { k: 'sailboat', ad: 'Yelken', kok: 'yelken', c: '<path d="M10 2v15"/><path d="M7 22a4 4 0 0 1-4-4 1 1 0 0 1 1-1h16a1 1 0 0 1 1 1 4 4 0 0 1-4 4z"/><path d="M9.159 2.46a1 1 0 0 1 1.521-.193l9.977 8.98A1 1 0 0 1 20 13H4a1 1 0 0 1-.824-1.567z"/>' }
  ]],
  ['Diğer', [
    { k: 'trophy', ad: 'Maç', kok: '=maç', c: '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/>' },
    { k: 'medal', ad: 'Yarış', kok: 'yarış', c: '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>' },
    { k: 'flame', ad: 'Yoğun idman', kok: '', c: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>' },
    { k: 'timer', ad: 'HIIT', kok: 'hiit', c: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>' },
    { k: 'target', ad: 'Hedef', kok: '', c: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>' },
    { k: 'zap', ad: 'Kısa idman', kok: '', c: '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z"/>' },
    { k: 'swords', ad: 'Eskrim', kok: '', c: '<path d="m13 19 6-6"/><path d="M14.5 17.5 3.586 6.586A2 2 0 0 1 3 5.172V3h2.172a2 2 0 0 1 1.414.586L17.5 14.5"/><path d="m14.828 6.172 2.586-2.586A2 2 0 0 1 18.828 3H21v2.172a2 2 0 0 1-.586 1.414l-2.586 2.586"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="m5 14 4 4"/><path d="m5 21-2-2"/><path d="M7.5 16.5 4 20"/>' },
    { k: 'bow-arrow', ad: 'Okçuluk', kok: '', c: '<path d="M17 3h4v4"/><path d="M18.575 11.082a13 13 0 0 1 1.048 9.027 1.17 1.17 0 0 1-1.914.597L14 17"/><path d="M7 10 3.29 6.29a1.17 1.17 0 0 1 .6-1.91 13 13 0 0 1 9.03 1.05"/><path d="M7 14a1.7 1.7 0 0 0-1.207.5l-2.646 2.646A.5.5 0 0 0 3.5 18H5a1 1 0 0 1 1 1v1.5a.5.5 0 0 0 .854.354L9.5 18.207A1.7 1.7 0 0 0 10 17v-2a1 1 0 0 0-1-1z"/><path d="M9.707 14.293 21 3"/>' }
  ]]
];
const SPOR_IKON = new Map(SPOR_IKONLAR.flatMap(([, l]) => l.map(i => [i.k, i])));
// Kısa süre listede duran eski ikonların yeni karşılığı
for (const [e, y] of Object.entries({ 'arrow-up-from-line': 'itis', 'arrow-down-to-line': 'cekis', volleyball: 'ball-volleyball', footprints: 'walk', 'sport-shoe': 'kosu', waves: 'swimming', goal: 'ball-football', activity: 'heart-pulse', trees: 'trekking', route: 'kosu', 'rotate-cw': 'timer' })) SPOR_IKON.set(e, SPOR_IKON.get(y));
const SPOR_KOK = new Map([...new Set(SPOR_IKON.values())].flatMap(i => i.kok.split(' ').filter(Boolean).map(k => [k, i.k])));
// "Bacak günü" → bacak. Adda ilk tanınan kelime kazanır.
const addanIkon = ad => { for (const s of ad.toLocaleLowerCase('tr').split(/[^a-zçğıöşü0-9]+/)) for (const [k, i] of SPOR_KOK) if (k[0] === '=' ? s === k.slice(1) : s.startsWith(k)) return i; return null; };
let rutinIkon = new Map(); // ad|tür → ikon
const sporCizim = i => `<svg class="yog" viewBox="0 0 24 24" aria-hidden="true">${SPOR_IKON.get(i).c}</svg>`;
// Seçilen ikon, yoksa addan tanınan, o da yoksa türününki. 'tur': türün ikonu özellikle istenmiş
const idmanSimge = x => { const i = rutinIkon.get(rutinAnahtar(x)) || addanIkon(x.ne); return SPOR_IKON.has(i) ? sporCizim(i) : turSimge(x.hacim); };
const enYogun = l => { const p = x => ({ 'Spor salonu': 4, Yüzme: 3, 'Açık hava': 2, 'Ev idmanı': 1 }[x.hacim] || 0) * 100 + (x.skor || 0); return l.reduce((a, b) => p(b) > p(a) ? b : a); };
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
const katSimge = k => katCizim(IKON_BUL.get(katKayit.get(k)?.ikon)?.c || KAT[katKayit.get(k)?.ikon] || KAT[k] || IKON_AD.get(String(k).toLocaleLowerCase('tr'))?.c);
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
  rutinIkon = new Map(kayitlar.filter(x => x.tur === 'rutin' && x.ikon).map(x => [rutinAnahtar(x), x.ikon]));
  katKayit = new Map(kayitlar.filter(x => x.tur === 'kategori').map(x => [x.ad, x]));
  for (const x of kayitlar.filter(x => !['rutin', 'yapilacak', 'kategori'].includes(x.tur)).sort((a, b) => a.ts - b.ts)) gunler.has(x.gun) ? gunler.get(x.gun).push(x) : gunler.set(x.gun, [x]);
};
const kaydet = async (x, blob, sessiz) => {
  await islem(['kayit', 'foto'], 'readwrite', t => { t.objectStore('kayit').put(x); if (blob) t.objectStore('foto').put(blob, x.id); });
  kayitlar = kayitlar.filter(k => k.id !== x.id).concat(x);
  sessiz ? gruplandir() : yenile(); yedekPlanla(); navigator.storage?.persist?.().catch(() => {});
};
// Birden çok kaydı tek işlemde yazar ve siler: ya hepsi olur ya hiçbiri
const topluYaz = async (yaz, silId = []) => {
  await islem('kayit', 'readwrite', t => { const k = t.objectStore('kayit'); for (const i of silId) k.delete(i); for (const x of yaz) k.put(x); });
  const g = new Set([...silId, ...yaz.map(x => x.id)]); kayitlar = kayitlar.filter(x => !g.has(x.id)).concat(yaz); yenile(); yedekPlanla();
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
  const r = s.slice(0, n).map(x => rozet('spor', idmanSimge(x))); if (s.length > n) r.push(rozet('spor', '+' + (s.length - n)));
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
    <span class="idmanlar">${l.map(x => `<span>${idmanSimge(x)}<span class="kartAd">${esc(x.ne)}</span><span class="surePuan ${x.dk > 0 ? 'sureli' : ''}">${x.dk > 0 ? `<small aria-label="${sureYaz(Math.round(x.dk))}">${sureKisa(Math.round(x.dk))}</small>` : ''}<b>${x.skor || ''}</b></span></span>`).join('')}</span></button>
    <button class="idmanArti" data-ekle="spor" aria-label="İdman ekle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>${l.length > 3 ? `<small class="dahasi">${l.length - 3} idman daha</small>` : ''}</div>
    <div class="silindir ${n ? 'dolu' : ''}" style="${renk('diyet')}"><button class="diyetAc" data-sayfa="beden" aria-label="Beden, diyet${dy?.kal ? `, yaklaşık ${dy.kal} kalori` : ''}">${dy?.kal ? `<span class="kartKal ${dy.kal > 9999 ? 'uzun' : ''}"><b><i>≈</i>${dy.kal}</b><small>kcal</small></span>` : ikon('diyet')}</button><button id="diyetKapsul" aria-label="${n ? `Diyet ${n} puan, değiştir` : 'Diyeti puanla'}">${n || '?'}</button></div></div>`;
};
/* Gider: ekranın alt kenarından uzanan fiş. Harcamalar kadar uzar; yenisi yazılınca adım adım yukarı çıkar. */
let yaziciBoy = 0, basiliyor = false, yaziciAn = null;
function yaziciCiz() {
  const l = turdekiler(secili, 'gider'), k = $('fis'), dolu = l.length > 0;
  k.classList.toggle('bos', !dolu); k.setAttribute('aria-label', dolu ? `Gider, toplam ${para(topla(l, x => x.tutar))}` : 'Gider, harcama yok');
  const y_ = dolu ? `<ul>${l.map(x => `<li><span>${esc(x.not || x.kat)}</span><b>${eksi(x.tutar)}</b></li>`).join('')}</ul><div class="cizgi"><span>+</span></div><div class="fisToplam"><span>Toplam</span><b>${eksi(topla(l, x => x.tutar))} ₺</b></div>` : ikon('gider'); if (k.yazi === y_ && !basiliyor && yaziciBoy && !yaziciAn) return; k.innerHTML = k.yazi = y_;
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
  const q = surme.q ??= S.getBoundingClientRect(), i = Math.max(0, Math.min(6, Math.floor((x - q.left - 12) / (q.width - 24) * 7))), k = kaydir(surme.hafta, i), yeni = k > bugun ? bugun : k;
  if (yeni !== secili && yeni >= surme.hafta) { secili = yeni; secimAkit(); titre(); }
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

// Parmak gezerken işi karelere böler: gün hemen büyür, kartlar ve fiş bir sonraki karede gelir. Arada yeni gün seçilirse eskisi hiç çizilmez.
let secimKare = 0;
const secimIsaretle = () => { S.querySelector('.secili')?.classList.remove('secili'); S.querySelector(`[data-sec="${secili}"]`)?.classList.add('secili'); };
const secimAkit = () => { if (sayfa === 'beden') return secimCiz(); secimIsaretle(); cancelAnimationFrame(secimKare); secimKare = requestAnimationFrame(() => { secimKare = requestAnimationFrame(secimCiz); }); };
// Seçim değişince yalnızca gereken yerler çizilir
function secimCiz() {
  cancelAnimationFrame(secimKare); secimIsaretle();
  $('ozetBaslik').innerHTML = `<span class="${secili === bugun ? 'bugunEtiket' : ''}">${gunAdi(secili)}</span> <small>${uzunTarih(secili)}</small>`;
  if (sayfa === 'beden') { diyetSakla(); bedenCiz(); return baslikCiz(); }
  if (sayfa === 'gider') { giderCiz(); return baslikCiz(); }
  $('kartlar').innerHTML = bedenKarti(); yapCiz(); yaziciCiz();
  baslikCiz();
}
function bugunCiz(git) { seritCiz(git); secimCiz(); }

/* Yapılacaklar: açık işler bitene kadar bugünde durur, tik atılan iş bitirildiği güne yazılır */
let yapAcik = null, yapCiziliyor = false; // düzenlenen iş; liste yeniden kurulurken odağın kalkması düzenlemeyi bitirmesin
function yapCiz(yeniId_) {
  const acik = $('yapDuzen'), yazi = acik && acik === document.activeElement ? acik.value : null, ayniIs = acik?.dataset.is;
  const hepsi = kayitlar.filter(x => x.tur === 'yapilacak').sort((a, b) => a.ts - b.ts), bg = secili === bugun;
  const l = [...(bg ? hepsi.filter(x => !x.bitti) : []), ...hepsi.filter(x => x.bitti === secili)]; $('yapForm').hidden = !bg;
  yapCiziliyor = true; $('yapListe').innerHTML = l.map(x => `<li class="${x.bitti ? 'bitti' : ''} ${x.id === yeniId_ ? 'yeni' : ''}"><button class="kutu" data-tik="${x.id}" role="checkbox" aria-checked="${!!x.bitti}" aria-label="${esc(x.metin)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>${yapAcik === x.id
    ? `<textarea id="yapDuzen" data-is="${x.id}" class="tek" rows="1" enterkeyhint="done" autocomplete="off" aria-label="İşi düzenle">${esc(x.metin)}</textarea><button class="cop" data-yapsil="${x.id}" aria-label="İşi sil">${COP}</button>`
    : `<button class="metin" data-yapac="${x.id}">${esc(x.metin)}</button>`}</li>`).join('');
  yapCiziliyor = false; const g = $('yapDuzen'); if (g && yazi != null && g.dataset.is === ayniIs) { g.value = yazi; g.focus(); } // yazılan iş arkadan gelen bir kayıtla silinmesin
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
$('yapListe').addEventListener('focusout', e => { if (!yapCiziliyor && e.target.id === 'yapDuzen' && !e.relatedTarget?.closest?.('[data-yapsil]')) yapDuzenBitir(); });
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
  } else if (kaydiracAy !== h[0] + bugun) { kaydiracAy = h[0] + bugun; $('parcalar').innerHTML = h.map(p => `<span class="kareler">${Array.from({ length: 7 }, (_, n) => { const k = kaydir(p, n); return `<u data-kare="${k}" class="${n > 4 ? 'sonu' : ''} ${k > bugun ? 'gelmedi' : ''}"></u>`; }).join('')}</span>`).join(''); } // analizdeki karelerin aynısı: hafta sonu kırmızı, gelmeyen gün soluk
  for (const e of $('parcalar').querySelectorAll('u')) e.classList.toggle('su', e.dataset.kare === secili); // seçili gün uzar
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
  secili = k; titre(); secimAkit(); mercekSec();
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

/* Gider sayfasının gün kısmı: o günün harcamaları. Ayın dağılımı analizde. */
const giderSatiri = x => `<button class="harcamaKart giderli" data-duzenle="${x.id}"><i>${katSimge(x.kat)}</i><span><strong>${esc(x.not || x.kat)}</strong>${x.not ? `<small>${esc(x.kat)}</small>` : ''}</span><b>${eksi(x.tutar)}<small>₺</small></b></button>`;
function giderCiz() {
  const l = turdekiler(secili, 'gider');
  $('gunListe').innerHTML = (l.map(giderSatiri).join('') || '<p class="soluk">Bu gün harcama yok.</p>') + (l.length > 1 ? `<p class="gunToplam"><span>Toplam</span><b>${eksi(topla(l, x => x.tutar))} ₺</b></p>` : '');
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
const idmanSatiri = x => `<button class="satir idman" data-duzenle="${x.id}">${idmanSimge(x)}<span><strong>${esc(x.ne)}${x.dk > 0 ? ` <small class="sureYazi">${sureYaz(Math.round(x.dk))}</small>` : ''}</strong>${x.not ? `<small>${esc(x.not)}</small>` : ''}</span><b>${x.skor || ''}</b></button>`;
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
  taslakAl().skor = v; await diyetSakla(); if (sayfa !== 'beden') { taslak = null; return; } popKapat(degisti); if (!degisti) halkaYaz(v);
  if (!degisti && !sakin.matches) $('puanHalka')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 260 });
};
const taslakAl = () => { const x = turdekiler(secili, 'diyet').at(-1); degisti = true; return taslak ??= { gun: secili, skor: x?.skor ?? null, kal: x?.kal ?? null, prot: x?.prot ?? null, not: $('diyetNot')?.value ?? x?.not ?? '' }; }; // puan verilip hemen çıkılırsa kağıt artık yoktur, kayıttaki not korunur
const diyetSakla = () => { clearTimeout(taslakZ); if (degisti && taslak) { degisti = false; const d = { ...taslak }; sira = sira.then(() => diyetYaz(d)); } return sira; };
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

/* ───────── Analiz ─────────
   Beden ve gider sayfalarının öteki yüzü. Üstte aylar kaydırılır, ortadaki ay sayılır; altında tanıdık haftalık takvim durur.
   Bir güne ya da alttaki hafta tarihine dokununca yalnız o sayılır, tekrar dokununca ay geri gelir. Aşağıda seçilen soru yanıtlanır,
   bir satıra dokununca takvim de yalnız onu gösterir. Veri girilmemiş gün sıfır sayılmaz, boş kalır. */
const AZ_SAYFA = { 'gider-analiz': 'gider', 'spor-analiz': 'spor', 'diyet-analiz': 'diyet' };
const kisaSayi = n => sayiBicim(n >= 1000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(n);
const ortalama = (l, k) => l.length ? topla(l, x => x[k]) / l.length : 0, birHane = n => sayiBicim({ maximumFractionDigits: 1 }).format(n);
const OLCU = { // diyette satırlar kalem değil ölçü
  skor: { ad: 'Genel skor', yaz: birHane, sade: birHane, ikon: () => ikon('diyet') },
  kal: { ad: 'Kalori', sade: n => para(Math.round(n)).replace(' ₺', ''), yaz: n => '≈ ' + para(Math.round(n)).replace(' ₺', ''), ikon: () => sporCizim('flame') },
  prot: { ad: 'Protein', sade: n => Math.round(n) + ' g', yaz: n => '≈ ' + Math.round(n) + ' g', ikon: () => katCizim(IKON_BUL.get('drumstick').c) }
};
const ANALIZ = {
  gider: { ad: 'Gider', sorular: ['Kategoriye göre', 'Zamana göre'], bos: 'harcama yok', deger: x => x.tutar, anahtar: x => x.kat, baslik: x => x.kat, simge: x => katSimge(x.kat), yaz: n => para(Math.round(n)), kisa: n => kisaSayi(n) + ' ₺', deg: o => para(Math.round(o.v)), ac: l => azHarcamalar(l), alt: o => o.n + ' harcama', toplam: l => para(Math.round(topla(l, x => x.tutar))), satir: giderSatiri },
  spor: { ad: 'Spor', sorular: ['İdmana göre', 'Türe göre', 'Zamana göre'], bos: 'idman yok', deger: () => 1, anahtar: (x, s) => s === 1 ? x.hacim || '' : rutinAnahtar(x), baslik: (x, s) => s === 1 ? x.hacim || 'Türü yok' : x.ne, simge: (x, s) => s === 1 ? turSimge(x.hacim) : idmanSimge(x), yaz: n => n + ' kez', kisa: n => n, deg: o => azKezYaz(o), ac: (l, s) => s === 1 ? azTurIci(l) : azIdmanlar(l), alt: o => o.dk ? saatYaz(Math.round(o.dk)) : '', toplam: l => { const dk = Math.round(topla(l, x => Number(x.dk) || 0)); return `${l.length} idman${dk ? ', ' + saatYaz(dk) : ''}`; }, satir: idmanSatiri },
  diyet: { ad: 'Diyet', sorular: ['Güne göre', 'Haftaya göre'], bos: 'diyet kaydı yok', toplam: l => new Set(l.map(x => x.gun)).size + ' gün' }
};
let azGrafik = 'pasta', azGrafikZaman = 'sutun', azGrafikDiyet = 'cizgi', azDilimler = new Map(), azBoylar = new Map(), azPastaZ = 0; // azGrafik: giderin kategorileri, pasta ya da sutun; azGrafikZaman: gider ve sporda zamana göre, sutun ya da cizgi; son çizilen hâli, yenisi oradan akar
let az = null, azHazir = null; // azHazir: sayfa çizilince geçiş animasyonuna haber verir
const ayBasi = (ay, n = 0) => { const [y, m] = ay.split('-').map(Number); return anahtar(new Date(y, m - 1 + n, 1)); }, ayKay = (ay, n) => ayBasi(ay, n).slice(0, 7), enKucuk = (p, q) => p < q ? p : q, enBuyuk = (p, q) => p > q ? p : q;
// Seçili zaman ve karşılaştırılacağı önceki zaman; içinde bulunduğumuz dönem, öncekinin aynı kadar günüyle karşılaştırılır
function azAralik() {
  const son = kaydir(ayBasi(az.ay, 1), -1), y = az.ay.slice(0, 4);
  if (az.yil) return [`${y}-01-01`, enKucuk(`${y}-12-31`, bugun)];
  if (az.gun) return [az.gun, az.gun];
  if (az.hafta && az.tam) return [az.hafta, kaydir(az.hafta, 6)];
  return az.hafta ? [enBuyuk(az.hafta, az.ay + '-01'), enKucuk(kaydir(az.hafta, 6), son)] : [az.ay + '-01', son];
}
function azOnceki() {
  const [p, q] = azAralik(), s = enKucuk(q, bugun);
  if (az.yil) { const y = Number(az.ay.slice(0, 4)) - 1; return [`${y}-01-01`, `${y}-${q.slice(5) === '02-29' ? '02-28' : q.slice(5)}`]; }
  if (az.hafta) return [kaydir(p, -7), kaydir(s, -7)];
  const o = ayKay(az.ay, -1), oSon = kaydir(az.ay + '-01', -1); return [o + '-01', q > bugun ? enKucuk(`${o}-${s.slice(8)}`, oSon) : oSon];
}
const aralikYaz = ([p, q]) => p === q ? uzunTarih(p) : p.slice(0, 7) === q.slice(0, 7) ? `${Number(p.slice(8))}-${uzunTarih(q)}` : q <= kaydir(p, 6) ? [p, q].map(k => bicim(tarih(k), { day: 'numeric', month: 'short' })).join(' - ') : `${uzunTarih(p)} - ${uzunTarih(q)}`;
const azBosluk = { hafta: null, gun: null };
// İki aya yayılan hafta gezerken yalnız o aydaki günleriyle durur; üstüne dokununca (az.tam) yedi günüyle açılır
const azBolunen = h => h.slice(0, 7) !== kaydir(h, 6).slice(0, 7), azAcikHafta = k => !!az.tam && !!az.hafta && haftaBasi(k) === az.hafta;
// Takvimde bir günün rozetleri: giderde toplam kapsülü, sporda idman ikonları, diyette seçili ölçü
const azGunIci = l => {
  if (!l?.length) return ''; if (az.tur === 'gider') return rozet('gider', TURLER.gider.serit(l), 'para');
  if (az.tur === 'diyet') { const v = l.at(-1)[az.kalem]; return rozet('diyet', az.kalem === 'skor' ? v : az.kalem === 'kal' ? para(v).replace(' ₺', '') : v + 'g', az.kalem === 'skor' ? '' : 'para'); }
  const r = l.slice(0, l.length > 2 ? 1 : 2).map(x => rozet('spor', az.soru === 1 ? turSimge(x.hacim) : idmanSimge(x))); if (l.length > 2) r.push(rozet('spor', '+' + (l.length - 1))); return r.join('');
};
/* Giderin kategorileri grafik olarak: pasta ya da sütun. Altında kategoriler listelenir; satıra ya da grafiğe dokununca o kategorinin harcamaları satırın altında açılır */
const GRAFIK = { pasta: ['Pasta grafiği', '<path d="M11 4.5a8 8 0 1 0 8.5 8.5H11z"/><path d="M15 3.5A7 7 0 0 1 20.5 9H15z"/>'], sutun: ['Sütun grafiği', '<path d="M5.5 19.5V5M12 19.5v-9M18.5 19.5v-5"/>'], cizgi: ['Çizgi grafiği', '<path d="M3.5 17l5.5-6 4.5 3.5 7-8.5"/>'], fark: ['Önceki dönemle karşılaştır', '<path d="M8 19.5V5M4.5 8.5L8 5l3.5 3.5M16 4.5V19M12.5 15.5L16 19l3.5-3.5"/>'] };
/* Analizin düzeni: takvim ve filtre hangi kayıtların sayılacağını, sekme neye göre gruplanacağını, düğmeler nasıl çizileceğini seçer */
const azZamanli = () => ANALIZ[az.tur].sorular[az.soru] === 'Zamana göre';
const azTurler = () => [...(az.tur === 'diyet' || azZamanli() ? ['sutun', 'cizgi'] : az.tur === 'gider' ? ['pasta', 'sutun'] : ['sutun']), ...(az.gun ? [] : ['fark'])];
const azTurDugmeleri = (l, secili) => l.length < 2 ? '' : `<div class="azGrafikTur" role="group" aria-label="Grafik türü">${l.map(k => `<button data-azgrafik="${k}" aria-pressed="${secili === k}" aria-label="${GRAFIK[k][0]}"><svg viewBox="0 0 24 24" aria-hidden="true">${GRAFIK[k][1]}</svg></button>`).join('')}</div>`;
// Kategoriler mavinin tonlarıyla ayrılır: en çok harcanan en koyu. Karşılaştırmada hepsi aynı mavidir
let katTonlari = new Map();
const katTon = k => { const t = katTonlari.get(k) ?? 100; return `--ton:color-mix(in srgb,var(--r) ${t}%,var(--bg));--tonI:${t > 76 ? 'var(--ri)' : 'var(--ink)'}`; }, yuzde = n => '%' + (n >= .1 ? Math.round(n * 100) : n >= .001 ? birHane(n * 100) : '<0,1');
// Açık satırın kayıtları; gün yalnız değişince yazılır
const azKayitlar = (l, son) => { let gun = ''; return l.slice().sort((a, b) => a.gun < b.gun ? 1 : a.gun > b.gun ? -1 : a.ts - b.ts).map(x => `<button data-duzenle="${x.id}"><time>${x.gun === gun ? '' : bicim(tarih(gun = x.gun), { day: 'numeric', month: 'short', weekday: 'short' })}</time><span>${esc(x.not || '')}</span><b>${son(x)}</b></button>`).join(''); };
const azHarcamalar = l => azKayitlar(l, x => para(x.tutar)) || '<p class="soluk">Bu aralıkta harcama yok.</p>';
const azIdmanlar = l => azKayitlar(l, x => (x.dk > 0 ? sureYaz(Math.round(x.dk)) : '') + (x.skor ? ` <i class="azPuan">${x.skor}</i>` : '')) || '<p class="soluk">Bu aralıkta idman yok.</p>';
// Türün altında idman idman sayılar; dokununca o türe süzülmüş listede o idman açılır
const azTurIci = l => { const m = new Map(); for (const x of l) { const k = rutinAnahtar(x), o = m.get(k) || { x, n: 0, dk: 0 }; o.n++; o.dk += Number(x.dk) || 0; if (x.ts > o.x.ts) o.x = x; m.set(k, o); } return [...m].sort((a, b) => b[1].n - a[1].n || b[1].dk - a[1].dk).map(([k, o]) => `<button class="azIdman" data-azidman="${esc(k)}">${idmanSimge(o.x)}<span>${esc(o.x.ne)}</span><b>${azKezYaz(o)}</b></button>`).join('') || '<p class="soluk">Bu aralıkta idman yok.</p>'; };
const azKezYaz = o => (o.dk ? `<small>${saatYaz(Math.round(o.dk))}</small>` : '') + o.n + ' kez';
const azKatSatiri = (k, ad, simge, deger, ic) => `<li><button class="azKat" data-azkalem="${esc(k)}" aria-expanded="${az.kalem === k}" style="${katTon(k)}"><i>${simge}</i><span>${esc(ad)}</span><b>${deger}</b><svg class="azOk" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>${az.kalem === k || azAcilan?.kapanan === k ? `<div class="azHarcamalar">${ic()}</div>` : ''}</li>`;
const azEksik = (A, soru) => ({ k: az.kalem, v: 0, o: 0, f: 0, n: 0, dk: 0, x: kayitlar.find(x => x.tur === az.tur && A.anahtar(x, soru) === az.kalem) || { ne: '', kat: az.kalem } }); // seçili ama bu aralıkta hiç yok
let azHat = '', azAcilan = null; // az önce açılan ya da kapanan satır, yalnız o hareket eder
function azGrafikYaz(g, A, l, soru, yok) { // yok: karşılaştırma istendi ama önceki dönem boş
  const tip = yok ? 'fark' : az.tur === 'spor' ? 'sutun' : azGrafik, ad = o => esc(A.baslik(o.x, soru));
  const d = g.filter(o => o.v > 0), n = d.length, en = d[0]?.v || 1, top = topla(d, o => o.v) || 1, sec = d.some(o => o.k === az.kalem), ek = o => `data-azkalem="${esc(o.k)}" aria-pressed="${az.kalem === o.k}" aria-label="${ad(o)}, ${A.yaz(o.v)}"`;
  katTonlari = new Map(d.map((o, i) => [o.k, n < 2 ? 100 : Math.round(100 - 66 * i / (n - 1))]));
  const W = Math.min(640, innerWidth) - 46, slot = Math.max(26, Math.min(52, W / (n || 1))), sol = Math.max(0, (W - n * slot) / 2), carpar = d.some((o, i) => sol + (i + 1) * slot > W - 104 && o.v / en > .72); // sağ üstteki düğmelere değmesin
  const cizim = yok || (tip === 'pasta'
    ? `<svg class="azPasta" viewBox="-110 -110 220 220" role="group" aria-label="Kategorilerin payı">${d.map((o, i) => `<g class="azDilim ${sec && az.kalem !== o.k ? 'geri' : ''} ${n < 2 ? 'tek' : ''}" style="${katTon(o.k)}" role="button" tabindex="0" data-yazi="${esc(ad(o))} <b>${yuzde(o.v / top)}</b>" ${ek(o)}><path class="dilim"/><g class="im">${A.simge(o.x, soru).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></g>`).join('')}</svg>`
    : `<div class="azSutunlar ${n * 26 > W ? 'kayar' : ''} ${carpar ? 'alcak' : ''}" role="group" aria-label="Sütun grafiği">${d.map(o => `<button class="${sec && az.kalem !== o.k ? 'geri' : ''}" style="${katTon(o.k)}" ${ek(o)}>${slot >= 40 || az.kalem === o.k ? `<b class="${slot < 52 ? 'dar' : ''}">${A.kisa(o.v)}</b>` : ''}<em style="height:calc((100% - 44px)*${(o.v / en).toFixed(4)})"></em>${A.simge(o.x, soru)}</button>`).join('')}</div>`);
  const satirlar = az.kalem != null && !g.some(o => o.k === az.kalem) ? [...g, azEksik(A, soru)] : g;
  const satir = o => azKatSatiri(o.k, A.baslik(o.x, soru), A.simge(o.x, soru), A.deg(o), () => A.ac(l.filter(x => A.anahtar(x, soru) === o.k), soru));
  return `<div class="azGrafik">${cizim}${azTurDugmeleri(azTurler(), tip)}</div>` + `<ul class="azKatlar">${satirlar.map(satir).join('')}</ul>`;
}
/* Zamana göre (gider, spor): ölçeği takvim belirler. Yılda ay ay; ayda gider gün gün, spor hafta hafta; haftada gün gün.
   Satır açılınca o günün ya da haftanın kayıtları, yılda o ayın dökümü görünür. */
function azZamanYaz(hepsi, A, fark) {
  const spor = az.tur === 'spor', tur = azDilimTuru(), say = l => topla(l, A.deger), al = (p, q) => hepsi.filter(x => x.gun >= p && x.gun <= q), kisaAd = d => tur === 'gun' ? bicim(tarih(d.p), { day: 'numeric', month: 'long', weekday: 'short' }) : d.uzun;
  if (az.gun) { const l = al(az.gun, az.gun); return `<div class="azHarcamalar azDuz">${azZamanIci(l, 'gun')}</div>`; }
  let N = azOlcuDilimleri(); const asil = N.filter(d => !d.dis);
  if (fark) N = asil.map((d, i) => { const q = enKucuk(d.q, bugun); if (tur === 'hafta') return { ...d, op: kaydir(d.p, -7 * asil.length), oq: kaydir(q, -7 * asil.length) }; if (az.hafta) return { ...d, op: kaydir(d.p, -7), oq: kaydir(d.p, -7) };
    if (tur === 'ay') { const y = Number(d.p.slice(0, 4)) - 1, son = kaydir(ayBasi(`${y}${d.p.slice(4, 7)}`, 1), -1); return { ...d, op: y + d.p.slice(4), oq: q < d.q ? enKucuk(y + q.slice(4), son) : son }; }
    const o = ayKay(az.ay, -1) + d.p.slice(7), var_ = o <= kaydir(az.ay + '-01', -1); return { ...d, op: var_ ? o : null, oq: o }; });
  for (const d of N) { d.l = al(d.p, d.q); d.v = say(d.l); d.ol = fark && d.op ? al(d.op, d.oq) : []; d.o = say(d.ol); }
  const eskiVar = N.some(d => d.ol.length), kiyas = fark && eskiVar, once = [N[0].op, N.findLast(d => d.op)?.oq], simdi = [N[0].p, enKucuk(N.at(-1).q, bugun)], hafta = tur === 'hafta', ad1 = hafta ? `Önceki ${asil.length} hafta` : fark ? azDonemAd(once) : '', ad2 = hafta ? `Seçili ${asil.length} hafta` : azDonemAd(simdi);
  if (!N.some(d => !d.dis && d.l.length) && !kiyas) return '';
  const sec = az.kalem, isim = kiyas ? `<i class="once"></i>${ad1}<i></i>${ad2}` : `${{ ay: 'Aylık', hafta: 'Haftalık', gun: 'Günlük' }[tur]} ${spor ? 'idman' : 'harcama'}`, kisa = (v, n) => spor ? v : n > 7 && n <= 12 ? kisaSayi(v >= 1e4 ? Math.round(v / 1e3) * 1e3 : v) : kisaSayi(v) + ' ₺', yaz = v => spor ? v + ' idman' : A.yaz(v);
  const cizim = fark && !eskiVar ? `<p class="soluk azYok">${hafta ? ad1 : ad1 + ' için'} ${hafta ? 'boş, karşılaştıracak kayıt yok.' : 'karşılaştıracak kayıt yok.'}</p>`
    : azZamanSvg({ N, v: N.map(d => d.v), o: kiyas ? N.map(d => d.o) : null, isim, yaz: (v, i) => yaz(v) + (kiyas ? `</b>, önce <b>${yaz(N[i].o)}` : ''), kisa, cizgi: !kiyas && azGrafikZaman === 'cizgi', kirp: !spor, hepsiYazili: 12, sec, tik: true });
  const R = asil.length ? N.filter(d => !d.dis && (d.l.length || (kiyas && d.ol.length))) : [];
  const satir = d => { const acik = sec === d.p, f = Math.round(d.v - d.o), sag = kiyas ? f ? (f > 0 ? '↑ ' : '↓ ') + yaz(Math.abs(f)) : 'aynı' : `<small>${spor ? azSureToplam(d.l) : d.l.length + ' harcama'}</small>${yaz(d.v)}`; const eskiAd = tur === 'ay' ? `${d.uzun} ${d.op?.slice(0, 4)}` : d.op ? aralikYaz([d.op, d.oq]) : '', yeniAd = tur === 'ay' ? `${d.uzun} ${d.p.slice(0, 4)}` : aralikYaz([d.p, enKucuk(d.q, bugun)]);
    return `<li><button class="azKat azZamanSatiri" data-azkalem="${d.p}" aria-expanded="${acik}"><span>${kisaAd(d)}</span><b>${sag}</b><svg class="azOk" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>${acik || azAcilan?.kapanan === d.p ? `<div class="azHarcamalar">${kiyas ? `<h4><span>${yeniAd}</span><b>${yaz(d.v)}</b></h4>${d.l.length ? azZamanIci(d.l, tur) : ''}${d.op ? `<h4><span>${eskiAd}</span><b>${yaz(d.o)}</b></h4>${d.ol.length ? azZamanIci(d.ol, tur) : ''}` : ''}` : azZamanIci(d.l, tur)}${tur === 'ay' ? `<button class="azDaha" data-azay="${d.p.slice(0, 7)}">Bu aya git</button>` : ''}</div>` : ''}</li>`; };
  return `<div class="azGrafik">${cizim}${azTurDugmeleri(azTurler(), fark ? 'fark' : azGrafikZaman)}</div><ul class="azKatlar">${R.reverse().map(satir).join('')}</ul>`;
}
const azSureToplam = l => { const dk = topla(l, x => Number(x.dk) || 0); return dk ? saatYaz(Math.round(dk)) : ''; };
// Günde ve haftada kayıtlar tek tek, ayda kategori ya da idman dökümü
function azZamanIci(l, tur) {
  const spor = az.tur === 'spor'; if (!l.length) return `<p class="soluk">${spor ? 'İdman' : 'Harcama'} yok.</p>`;
  if (tur === 'ay') { const A = ANALIZ[az.tur], m = new Map(); for (const x of l) { const k = A.anahtar(x, 0), o = m.get(k) || { x, n: 0, v: 0, dk: 0 }; o.n++; o.v += A.deger(x); o.dk += Number(x.dk) || 0; if (x.ts > o.x.ts) o.x = x; m.set(k, o); } return [...m.values()].sort((a, b) => b.v - a.v).map(o => `<p class="azDokum">${A.simge(o.x, 0)}<span>${esc(A.baslik(o.x, 0))}</span><b>${A.deg(o)}</b></p>`).join(''); }
  if (!spor) return l.slice().sort((a, b) => a.ts - b.ts).map(x => `<button class="azIdman" data-duzenle="${x.id}">${katSimge(x.kat)}<span>${esc(x.kat)}${x.not ? ` <small>${esc(x.not)}</small>` : ''}</span><b>${para(x.tutar)}</b></button>`).join('');
  let gun = ''; return l.slice().sort((a, b) => a.gun < b.gun ? 1 : a.gun > b.gun ? -1 : a.ts - b.ts).map(x => `<button data-duzenle="${x.id}" ${tur === 'gun' ? 'class="azIdman"' : ''}>${tur === 'gun' ? idmanSimge(x) : `<time>${x.gun === gun ? '' : bicim(tarih(gun = x.gun), { day: 'numeric', month: 'short', weekday: 'short' })}</time>`}<span>${esc(x.ne)}${x.not ? ` <small>${esc(x.not)}</small>` : ''}</span><b>${x.dk > 0 ? sureYaz(Math.round(x.dk)) : ''}${x.skor ? ` <i class="azPuan">${x.skor}</i>` : ''}</b></button>`).join('');
}
/* Filtre: zamanı takvim seçer, gruplamayı sekmeler; filtre neyin sayılacağını belirler. Kapatılan şey takvimden, toplamdan, grafikten ve listeden birlikte çıkar.
   Kapatılanlar tutulur (f.tur, f.idman, f.kat), böylece sonradan eklenen bir kategori kendiliğinden görünür. Analizden çıkınca sıfırlanır. */
const azFiltreBos = () => ({ tur: new Set(), idman: new Set(), kat: new Set(), az: null, cok: null, olcu: { skor: [null, null], kal: [null, null], prot: [null, null] } });
const azSirala = ([p, q]) => p != null && q != null && p > q ? [q, p] : [p, q], azSinir = f => azSirala([f.az, f.cok]), azSinirYaz = ([a, b], yaz) => a != null && b != null ? `${yaz(a)}-${yaz(b)}` : a != null ? `en az ${yaz(a)}` : b != null ? `en çok ${yaz(b)}` : '';
const azGecer = x => { const f = az.f; if (x.tur === 'spor') return !f.tur.has(x.hacim || '') && !f.idman.has(rutinAnahtar(x)); if (x.tur === 'diyet') return Object.entries(f.olcu).every(([k, s]) => { const [p, q] = azSirala(s); return (p == null && q == null) || (x[k] > 0 && (p == null || x[k] >= p) && (q == null || x[k] <= q)); }); const [p, q] = azSinir(f); return !f.kat.has(x.kat) && (p == null || x.tutar >= p) && (q == null || x.tutar <= q); };
const azFiltreli = () => { const f = az.f; return !!(f.tur.size || f.idman.size || f.kat.size || f.az != null || f.cok != null || Object.values(f.olcu).flat().some(v => v != null)); };
const azFiltreGruplari = () => {
  const say = (l, k) => { const m = new Map(); for (const x of l) { const a = k(x), o = m.get(a) || { k: a, x, n: 0 }; o.n++; if (x.ts > o.x.ts) o.x = x; m.set(a, o); } return [...m.values()].sort((a, b) => b.n - a.n); }, l = kayitlar.filter(x => x.tur === az.tur);
  return az.tur === 'diyet' ? [] : az.tur === 'gider' ? [{ id: 'kat', ad: 'Kategori', l: say(l, x => x.kat).map(o => ({ k: o.k, ad: o.k })) }]
    : [{ id: 'tur', ad: 'Tür', l: say(l, x => x.hacim || '').map(o => ({ k: o.k, ad: o.k || 'Türü yok' })) }, { id: 'idman', ad: 'İdman', l: say(l.filter(x => !az.f.tur.has(x.hacim || '')), rutinAnahtar).map(o => ({ k: o.k, ad: o.x.ne })) }];
};
const azFiltreOzeti = () => {
  const p = azFiltreGruplari().map(g => { const c = az.f[g.id], yok = g.l.filter(o => c.has(o.k)), var_ = g.l.filter(o => !c.has(o.k)), ad = l => l.map(o => o.ad).join(', '), cins = g.ad.toLocaleLowerCase('tr'); return !yok.length ? '' : !var_.length ? `${g.ad} seçilmedi` : var_.length <= 2 && var_.length <= yok.length ? `Yalnız ${ad(var_)}` : yok.length <= 2 ? `${ad(yok)} hariç` : `${yok.length} ${cins} hariç`; }), [a, b] = azSinir(az.f);
  if (a != null || b != null) p.push(a != null && b != null ? `${para(a).replace(' ₺', '')}-${para(b)}` : a != null ? `en az ${para(a)}` : `en çok ${para(b)}`); for (const [k, s] of Object.entries(az.f.olcu)) { const y = azSinirYaz(azSirala(s), OLCU[k].sade); if (y) p.push(`${OLCU[k].ad} ${y}`); } return p.filter(Boolean).join(', ');
};
// Panel yalnız içeriği değişince kurulur, tutar yazarken imleç yerinde kalır
function azFiltreCiz() {
  const P = $('azFiltre'), acik = az.panel, dolu = azFiltreli(), once = P.acik; P.hidden = !acik && !dolu; P.className = acik ? 'acik' : 'ozet';
  const y = acik ? azFiltreGruplari().filter(g => g.l.length).map(g => `<div class="azFBas"><h3>${g.ad}</h3><button data-azhep="${g.id}">${g.l.some(o => az.f[g.id].has(o.k)) ? 'Tümünü seç' : 'Hiçbiri'}</button></div><div class="azFSec" role="group" aria-label="${g.ad}">${g.l.map(o => `<button data-azsec="${esc(o.k)}" data-azgrup="${g.id}" aria-pressed="${!az.f[g.id].has(o.k)}">${esc(o.ad)}</button>`).join('')}</div>`).join('') + (az.tur === 'gider' ? '<div class="azFBas"><h3>Tutar</h3></div><div class="azFTutar"><label><textarea id="azEnAz" class="tek" rows="1" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="en az" aria-label="En az tutar"></textarea>₺</label><span>ile</span><label><textarea id="azEnCok" class="tek" rows="1" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="en çok" aria-label="En çok tutar"></textarea>₺</label><span>arası</span></div>' : az.tur === 'diyet' ? Object.entries(OLCU).map(([k, o]) => `<div class="azFTutar azFOlcu"><strong>${o.ad}</strong>${['en az', 'en çok'].map((y, i) => `<label><textarea class="tek" data-azolcu="${k}" data-uc="${i}" rows="1" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="${y}" aria-label="${o.ad}, ${y}"></textarea></label>`).join('<span>ile</span>')}</div>`).join('') : '') : dolu ? `<button id="azFAc">${esc(azFiltreOzeti())}</button><button id="azFSil">Temizle</button>` : '';
  if (P.yazi !== y) { const kay = P.scrollTop; P.innerHTML = P.yazi = y; P.scrollTop = kay; }
  for (const [id, v] of [['azEnAz', az.f.az], ['azEnCok', az.f.cok]]) if ($(id) && $(id) !== document.activeElement) $(id).value = v == null ? '' : String(v).replace('.', ',');
  for (const e of P.querySelectorAll('[data-azolcu]')) if (e !== document.activeElement) { const v = az.f.olcu[e.dataset.azolcu][e.dataset.uc]; e.value = v == null ? '' : String(v).replace('.', ','); }
  P.acik = acik; if (acik && !once && !sakin.matches) P.animate([{ height: 0, opacity: 0 }, { height: P.offsetHeight + 'px', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
const azTutarOku = v => { v = v.trim().replace(/\s|₺/g, ''); if (!v) return null; v = /^\d{1,3}(\.\d{3})+(,\d*)?$/.test(v) ? v.replace(/\./g, '') : v; const n = Number(v.replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const azDonemAd = ([p, q]) => az.yil ? q.endsWith('12-31') ? p.slice(0, 4) : `${aralikYaz([p, q])} ${p.slice(0, 4)}` : !az.hafta && q === kaydir(ayBasi(p.slice(0, 7), 1), -1) ? buyukHarf(bicim(tarih(p), { month: 'long' })) : aralikYaz([p, q]);
/* Diyet: satırlar kalem değil ölçüdür, hep üçü de durur ve ortalaması yazar. Seçili ölçü takvimde ve grafikte görünür, satırı açılınca günleri, haftaları ya da ayları sıralanır.
   Girilmemiş gün sıfır sayılmaz: çizgi üstünden geçer, sütunu olmaz. */
const azDilimTuru = () => az.yil ? 'ay' : az.hafta || az.gun ? 'gun' : az.tur === 'spor' || (az.tur === 'diyet' && az.soru === 1) ? 'hafta' : 'gun';
function azOlcuDilimleri() { // grafikteki dilimler; ay başında boş kalmasın diye en az on dört gün ya da altı hafta görünür
  const N = [], tur = azDilimTuru(), ayIlk = az.ay + '-01', son = enKucuk(kaydir(ayBasi(az.ay, 1), -1), bugun);
  if (tur === 'ay') for (let i = 0; i < 12; i++) { const p = ayBasi(az.ay.slice(0, 4) + '-01', i); if (p <= bugun) N.push({ p, q: kaydir(ayBasi(p.slice(0, 7), 1), -1), kisa: buyukHarf(bicim(tarih(p), { month: 'short' })), uzun: buyukHarf(bicim(tarih(p), { month: 'long' })) }); }
  else if (tur === 'hafta') { // iki aya yayılan hafta ay sınırında ayrılır: başlıkta hangi ay yazıyorsa yalnız onun günleri sayılır
    const b = haftaBasi(son), aySon = kaydir(ayBasi(az.ay, 1), -1), ekle = (p, q, dis) => N.push({ p, q, kisa: p === q ? String(Number(p.slice(8))) : `${Number(p.slice(8))}-${Number(q.slice(8))}`, uzun: aralikYaz([p, q]), dis });
    for (let k = enKucuk(haftaBasi(ayIlk), kaydir(b, -35)); k <= b; k = kaydir(k, 7)) { const q = kaydir(k, 6); if (q < ayIlk) ekle(k, q, true); else { if (k < ayIlk) ekle(k, kaydir(ayIlk, -1), true); ekle(enBuyuk(k, ayIlk), enKucuk(q, aySon), false); } }
  }
  else { const [p, q] = az.hafta ? azAralik() : [enKucuk(ayIlk, kaydir(son, -13)), son]; for (let k = p; k <= q && k <= bugun; k = kaydir(k, 1)) N.push({ p: k, q: k, kisa: az.hafta ? bicim(tarih(k), { weekday: 'short' }) : String(Number(k.slice(8))), uzun: bicim(tarih(k), { day: 'numeric', month: 'short', weekday: 'short' }), dis: !az.hafta && k < ayIlk }); }
  return N;
}
/* Zaman çizimi, üç sayfada ortak. v: dilimlerin değeri (null: girilmemiş), o: önceki dönem, arkada soluk ve geniş durur.
   kirp: bir iki gün ötekilerin çok üstündeyse (kira gibi) sütunu tepeden kesilir, üstünde gerçek tutarı yazar; kesilmese diğer günler okunmaz. */
function azZamanSvg({ N, v, o, isim, yaz, kisa, cizgi, tavan, yuzer, kirp, hepsiYazili = 7, enAzYaz, sec, tik }) {
  const n = N.length, olcu = !!enAzYaz, dolu = v.map((x, i) => i).filter(i => v[i] != null && (olcu || cizgi || v[i] > 0 || o?.[i] > 0)), W = Math.min(640, innerWidth) - 46, H = 162, ust = 52, tab = H - 26, degerler = [...dolu.map(i => v[i]), ...(o || [])].filter(x => x > 0);
  let en = tavan || Math.max(1, ...degerler), sinir = Infinity; if (kirp && !cizgi) { const s = degerler.sort((a, b) => b - a); for (let i = 0; i < Math.min(4, s.length - 3); i++) if (s[i] > 2.5 * s[i + 1]) { sinir = s[i + 1]; en = sinir * 1.35; } }
  const enAz = Math.min(...dolu.map(i => v[i])), dip = yuzer && cizgi && dolu.length ? Math.max(0, enAz - Math.max(en - enAz, en * .1) * .5) : 0;
  const X = i => n < 2 ? W / 2 : cizgi ? 18 + i * (W - 36) / (n - 1) : (i + .5) * W / n, Y = x => ust + (1 - (Math.min(x, en) - dip) / (en - dip || 1)) * (tab - ust), f = x => x.toFixed(1), yol = dolu.map((i, s) => `${s ? 'L' : 'M'}${f(X(i))} ${f(Y(v[i]))}`).join('');
  const sira = dolu.filter(i => v[i] > 0), buyuk = sira.reduce((a, i) => a < 0 || (v[i] > v[a] && v[i] <= sinir) || v[a] > sinir ? i : a, -1), kucuk = enAzYaz ? dolu.reduce((a, i) => a < 0 || v[i] < v[a] ? i : a, -1) : -1, tumu = !o && n <= hepsiYazili, kesik = i => v[i] > sinir;
  const yazili = i => v[i] > 0 && (tumu || kesik(i) || (i === buyuk && !dolu.some(k => kesik(k) && Math.abs(k - i) < 4)) || (i === kucuk && Math.abs(kucuk - buyuk) > 3)), ara = n > 12 ? 5 : 1, gen = Math.min(26, W / n * .66), sinif = i => `${N[i].dis ? 'dis' : ''} ${sec && sec !== N[i].p ? 'geri' : ''}`;
  const sutun = (i, x, g, c, ek = '') => `<rect class="${c}" x="${f(X(i) - g / 2)}" y="${f(x > 0 ? Y(x) : tab)}" width="${f(g)}" height="${f(x > 0 ? Math.max(2, tab - Y(x)) : 0)}" rx="${f(Math.min(4, g / 4))}" ${ek}/>${x > sinir ? `<path class="kesik" d="M${f(X(i) - g / 2 - 2)} ${ust + 14}l${f(g + 4)} -6"/>` : ''}`;
  return `<p class="azIsaret">${isim}</p><svg class="azCizgi" ${tik ? 'data-tik' : ''} viewBox="0 0 ${W} ${H}" style="width:${W}px;height:${H}px" role="img" aria-label="${isim.replace(/<[^>]*>/g, ' ')}"><rect width="${W}" height="${H}" fill="transparent" stroke="none"/><path class="taban" d="M0 ${tab}H${W}"/>${cizgi && dolu.length > 1 ? `${dip ? '' : `<path class="alan" d="${yol}L${f(X(dolu.at(-1)))} ${tab}L${f(X(dolu[0]))} ${tab}Z"/>`}<path class="hat" pathLength="1" d="${yol}"/>` : ''}<g class="${cizgi ? '' : 'azCubuk'}" data-imza="${[...v, ...(o || [])].join()}" style="transform-origin:0 ${tab}px">${dolu.map(i => { const y = `data-k="${N[i].p}" data-yazi="${N[i].uzun} <b>${yaz(v[i], i)}</b>"`, c = `nokta ${sinif(i)}`; return cizgi ? `<circle class="${c}" cx="${f(X(i))}" cy="${f(Y(v[i]))}" r="${n > 12 ? 2.8 : 3.5}" ${y}/>` : o ? sutun(i, o[i], gen, `once ${sinif(i)}`) + sutun(i, v[i], gen * .5, c, y) : sutun(i, v[i], gen, c, y); }).join('')}</g>${dolu.filter(yazili).map(i => { const y = kisa(v[i], n), pay = y.toString().length * 3.2; return `<text class="deger ${sinif(i)} ${n > 7 && !olcu ? 'dar' : ''}" x="${f(Math.max(pay, Math.min(W - pay, X(i))))}" y="${f(cizgi && n > 12 && i === kucuk && kucuk !== buyuk ? Math.min(tab - 2, Y(v[i]) + 15) : Y(v[i]) - 8)}">${y}</text>`; }).join('')}${N.map((d, i) => (ara === 1 || Number(d.kisa) % ara === 0 || d.kisa === '1') ? `<text class="${d.dis ? 'dis' : ''}" x="${f(X(i))}" y="${H - 5}">${d.kisa}</text>` : '').join('')}</svg>`;
}
function azOlcuGrafik(hepsi) {
  const o = OLCU[az.kalem], N = azOlcuDilimleri(), skor = az.kalem === 'skor', v = N.map(d => { const l = hepsi.filter(x => x.gun >= d.p && x.gun <= d.q && x[az.kalem] > 0); return l.length ? ortalama(l, az.kalem) : null; });
  return azZamanSvg({ N, v, isim: `${o.ad}, ${{ ay: 'aylık', hafta: 'haftalık', gun: 'günlük' }[azDilimTuru()]}`, yaz: o.yaz, kisa: o.sade, cizgi: azGrafikDiyet === 'cizgi', tavan: skor ? 10 : 0, yuzer: !skor, hepsiYazili: skor ? 12 : 7, enAzYaz: true });
}
// Açılan ölçünün altı: gün satırı o günün sayfasına, hafta ve ay satırı takvimde o haftaya ya da aya götürür
function azOlcuIci(l, k) {
  const o = OLCU[k], tur = azDilimTuru(), v = l.filter(x => x[k] > 0).sort((a, b) => a.gun < b.gun ? 1 : -1), bos = '<p class="soluk">Bu aralıkta girilmemiş.</p>'; if (!v.length) return bos;
  const kisalt = (r, cins) => az.hepsi || r.length < 5 ? r.join('') : r.slice(0, 3).join('') + `<button class="azDaha" data-azdaha>${r.length - 3} ${cins} daha</button>`; // öteki ölçüler ekranda kalsın
  if (tur === 'gun') return kisalt(v.map(x => `<button data-git="${x.gun}"><time>${bicim(tarih(x.gun), { day: 'numeric', month: 'short', weekday: 'short' })}</time><span>${esc(x.not || '')}</span><b>${o.sade(x[k])}</b></button>`), 'gün');
  const ay = v[0].gun.slice(0, 7), m = new Map(); for (const x of v) { const g = tur === 'ay' ? x.gun.slice(0, 7) : haftaBasi(x.gun); m.has(g) ? m.get(g).push(x) : m.set(g, [x]); }
  return kisalt([...m].map(([g, l]) => `<button class="azDilimSatiri" ${tur === 'ay' ? `data-azay="${g}"` : `data-azhafta="${g}"`}><span>${tur === 'ay' ? buyukHarf(bicim(tarih(g + '-01'), { month: 'long' })) : aralikYaz([enBuyuk(g, ay + '-01'), enKucuk(kaydir(g, 6), kaydir(ayBasi(ay, 1), -1))])}</span><b><small>${l.length} gün</small>${o.sade(ortalama(l, k))}</b></button>`), tur === 'ay' ? 'ay' : 'hafta');
}
function azDiyetYaz(hepsi, l, fark, simdi, once) {
  const icinde = ([p, q]) => hepsi.filter(x => x.gun >= p && x.gun <= q), lS = fark ? icinde(simdi) : l, lO = fark ? icinde(once) : [], yok = fark && !lO.length, dug = azTurDugmeleri(azTurler(), fark ? 'fark' : azGrafikDiyet), ort = (l, k) => { const v = l.filter(x => x[k] > 0); return v.length ? ortalama(v, k) : 0; }, R = Object.entries(OLCU).map(([k, o]) => ({ k, o, v: ort(lS, k), e: ort(lO, k), n: lS.filter(x => x[k] > 0).length }));
  const cizim = az.gun ? '' : yok ? `<div class="azGrafik"><p class="soluk azYok">${azDonemAd(once)} için karşılaştıracak kayıt yok.</p>${dug}</div>`
    : fark ? `<div class="azGrafik azFark"><p class="azIsaret"><i class="once"></i>${azDonemAd(once)}<i></i>${azDonemAd(simdi)}</p><div class="azSutunlar azOlculer" role="group" aria-label="Ortalamaların karşılaştırması">${R.map(({ k, o, v, e }) => `<button class="${az.kalem === k ? '' : 'geri'}" style="--ton:var(--r)" data-azkalem="${k}" aria-pressed="${az.kalem === k}" aria-label="${o.ad}, önce ${e ? o.sade(e) : 'yok'}, şimdi ${v ? o.sade(v) : 'yok'}"><span>${[[e, 'once'], [v, '']].map(([x, c]) => `<u>${x ? `<b>${o.sade(x)}</b><em class="${c}" style="height:calc((100% - 20px)*${(x / Math.max(v, e)).toFixed(4)})"></em>` : ''}</u>`).join('')}</span>${o.ikon()}</button>`).join('')}</div>${dug}</div>`
    : `<div class="azGrafik">${azOlcuGrafik(hepsi)}${dug}</div>`;
  const deger = ({ o, v, e, n }) => fark && !yok ? !v || !e ? '–' : o.sade(v) === o.sade(e) ? 'aynı' : (v > e ? '↑ ' : '↓ ') + o.sade(Math.abs(v - e)) : v ? (az.gun ? '' : `<small>${n} gün</small>`) + o.yaz(v) : '<small>girilmemiş</small>–';
  const ici = ({ k, o, v, e }) => fark && !yok ? [[simdi, lS, v], [once, lO, e]].map(([a, l, x]) => `<h4><span>${azDonemAd(a)}</span><b>${x ? o.sade(x) : '–'}</b></h4>${x ? azOlcuIci(l, k) : ''}`).join('') : azOlcuIci(l, k);
  return cizim + `<p class="azOrtBas">${az.gun ? 'O günün değerleri' : fark && !yok ? 'Günlük ortalamanın farkı' : 'Günlük ortalama'}</p><ul class="azKatlar">${R.map(r => { const sec = az.kalem === r.k, acik = sec; /* seçili ölçü hep açıktır, neyin grafiği olduğu buradan anlaşılır */ return `<li><button class="azKat ${sec ? 'secili' : ''}" data-azkalem="${r.k}" aria-pressed="${sec}" aria-expanded="${acik}" style="--ton:${sec ? 'var(--r)' : 'color-mix(in srgb,var(--r) 24%,var(--bg))'};--tonI:${sec ? 'var(--ri)' : 'var(--ink)'}"><i>${r.o.ikon()}</i><span>${r.o.ad}</span><b>${deger(r)}</b><svg class="azOk" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>${acik || azAcilan?.kapanan === r.k ? `<div class="azHarcamalar">${ici(r)}</div>` : ''}</li>`; }).join('')}</ul>`;
}
// Önceki dönemle karşılaştırma: her kategoride soluk sütun önceki, koyu sütun şimdiki; satırda yalnız fark, açılınca iki dönemin harcamaları
function azFarkYaz(r, A, simdi, once, lSimdi, lOnce, soru) {
  const isim = o => esc(A.baslik(o.x, soru)), bu = (l, o) => l.filter(x => A.anahtar(x, soru) === o.k);
  if (az.kalem != null && !r.some(o => o.k === az.kalem)) r = [...r, azEksik(A, soru)];
  katTonlari = new Map(); const ad = azDonemAd;
  const W = Math.min(640, innerWidth) - 46, n = r.length, en = Math.max(1, ...r.map(o => Math.max(o.v, o.o))), sec = az.kalem != null, sutun = v => `style="height:${(Math.max(0, v) / en * 100).toFixed(2)}%"`;
  return `<div class="azGrafik azFark"><p class="azIsaret"><i class="once"></i>${ad(once)}<i></i>${ad(simdi)}</p><div class="azSutunlar ${n * 30 > W ? 'kayar' : ''}" role="group" aria-label="Kategorilerin karşılaştırması">${r.map(o => `<button class="${sec && az.kalem !== o.k ? 'geri' : ''}" style="${katTon(o.k)}" data-azkalem="${esc(o.k)}" aria-pressed="${az.kalem === o.k}" aria-label="${isim(o)}, ${ad(simdi)} ${A.yaz(o.v)}, ${ad(once)} ${A.yaz(o.o)}"><span><em class="once" ${sutun(o.o)}></em><em ${sutun(o.v)}></em></span>${A.simge(o.x, soru)}</button>`).join('')}</div>${azTurDugmeleri(azTurler(), 'fark')}</div>`
    + `<ul class="azKatlar">${r.map(o => azKatSatiri(o.k, A.baslik(o.x, soru), A.simge(o.x, soru), o.f ? (o.f > 0 ? '↑ ' : '↓ ') + A.yaz(Math.abs(o.f)) : 'aynı', () => [[simdi, lSimdi, o.v], [once, lOnce, o.o]].map(([a, l, v]) => `<h4><span>${ad(a)}</span><b>${A.yaz(v)}</b></h4>${v ? A.ac(bu(l, o), soru) : ''}`).join(''))).join('')}</ul>`;
}
// Dokunulan satır yumuşakça açılır, kapanan toplanır; açılan ekranın altında kalıyorsa görünür yere çekilir
function azSatirOynat() {
  const o = azAcilan, G = $('azGovde'); azAcilan = null; if (!o) return; const egri = { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' };
  for (const b of G.querySelectorAll('.azKat')) {
    const k = b.dataset.azkalem, ac = k === o.acilan, kap = k === o.kapanan, h = b.nextElementSibling; if (!ac && !kap) continue;
    if (!sakin.matches) b.querySelector('.azOk').animate([{ transform: `rotate(${ac ? 0 : 180}deg)` }, { transform: `rotate(${ac ? 180 : 0}deg)` }], egri);
    if (!h) continue; const boy = h.offsetHeight;
    if (kap) { if (sakin.matches) h.remove(); else h.animate([{ height: boy + 'px' }, { height: 0 }], egri).onfinish = () => h.remove(); continue; }
    const once = o.kapanan != null && [...G.querySelectorAll('.azKat')].find(e => e.dataset.azkalem === o.kapanan), fazla = once && once.compareDocumentPosition(b) & 4 ? once.nextElementSibling?.offsetHeight || 0 : 0;
    if (az.tur === 'diyet') { // ölçü değişince grafik de değişir: satır ekranda kalacak kadar yukarı dönülür
      const q = G.getBoundingClientRect(), alt = b.getBoundingClientRect().bottom - fazla - q.top + G.scrollTop, yer = Math.max(0, alt - (q.height - 76)); setTimeout(() => G.scrollTo({ top: yer, behavior: sakin.matches ? 'instant' : 'smooth' }), sakin.matches ? 0 : 230);
      if (!sakin.matches) h.animate([{ height: 0 }, { height: boy + 'px' }], egri); continue;
    }
    const q = G.getBoundingClientRect(), r = b.getBoundingClientRect(), tas = r.bottom - fazla + Math.min(boy, o.grafikten ? 40 : 130) - (q.bottom - 76); if (tas > 0) setTimeout(() => G.scrollBy({ top: Math.min(tas, r.top - fazla - q.top - 4), behavior: sakin.matches ? 'instant' : 'smooth' }), sakin.matches ? 0 : 230);
    if (!sakin.matches) h.animate([{ height: 0 }, { height: boy + 'px' }], egri);
  }
}
// Dilimler ve sütunlar yeni yerlerine eski yerlerinden akar
function azGrafikOynat(hemen) {
  cancelAnimationFrame(azPastaZ); hemen ||= sakin.matches; const P = $('azGovde').querySelector('.azPasta'), C = $('azGovde').querySelector('.azSutunlar');
  if (C) { const eski = azBoylar; azBoylar = new Map(); azDilimler = new Map(); for (const e of C.querySelectorAll('em')) { const k = e.closest('button').dataset.azkalem + (e.matches('.once') ? '|once' : ''), h = e.offsetHeight, o = eski.get(k) ?? 0; azBoylar.set(k, h); if (!hemen && Math.abs(h - o) > 1) e.animate([{ height: o + 'px' }, { height: h + 'px' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' }); } return; }
  azBoylar = new Map();
  if (!P) { // çizgi yalnız değişince soldan sağa çizilir
    azDilimler = new Map(); const h = $('azGovde').querySelector('.azCizgi .hat'), c = $('azGovde').querySelector('.azCubuk'), yol = h?.getAttribute('d') || c?.dataset.imza || ''; if (c && !hemen && yol !== azHat) c.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' }); if (h && !hemen && yol !== azHat) h.animate([{ strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDasharray: 1, strokeDashoffset: 0 }], { duration: 380, easing: 'ease-out' }); azHat = yol; return;
  }
  const E = [...P.querySelectorAll('.azDilim')], v = azPay(E.map(e => e.dataset.azkalem)), eski = azDilimler, bos = !eski.size; let a = 0;
  const yol = E.map((e, i) => { const k = e.dataset.azkalem, q = { a, b: a += v[i], o: e.getAttribute('aria-pressed') === 'true' ? 1 : 0 }, orta = (q.a + q.b) / 2; return { k, e, q, p: eski.get(k) || (bos ? { a: 0, b: 0, o: 0 } : { a: orta, b: orta, o: 0 }) }; });
  const ciz = t => { azDilimler = new Map(yol.map(({ k, e, p, q }) => { const x = { a: p.a + (q.a - p.a) * t, b: p.b + (q.b - p.b) * t, o: p.o + (q.o - p.o) * t }; azDilimCiz(e, x); return [k, x]; })); };
  if (hemen || yol.every(({ p, q }) => Math.abs(p.a - q.a) + Math.abs(p.b - q.b) + Math.abs(p.o - q.o) < .001)) return ciz(1);
  const t0 = performance.now(), sure = bos ? 420 : 300, adim = s => { const t = Math.min(1, Math.max(0, (s - t0) / sure)); ciz(1 - (1 - t) ** 3); if (t < 1) azPastaZ = requestAnimationFrame(adim); }; ciz(0); azPastaZ = requestAnimationFrame(adim);
}
const azPay = l => { const [p, q] = azAralik(), m = new Map(l.map(k => [k, 0])); for (const x of kayitlar) if (x.tur === 'gider' && azGecer(x) && x.gun >= p && x.gun <= q && m.has(x.kat)) m.set(x.kat, m.get(x.kat) + x.tutar); const t = topla([...m.values()], x => x) || 1; return l.map(k => m.get(k) / t); };
function azDilimCiz(e, { a, b, o }) { // a ve b turun kaçta kaçı, o ne kadar öne çıktığı
  const R = 98, [d, im] = e.children, A = a * 2 * Math.PI, B = Math.min(b, a + .99999) * 2 * Math.PI, n = (r, t) => `${(r * Math.sin(t)).toFixed(2)} ${(-r * Math.cos(t)).toFixed(2)}`, orta = (A + B) / 2, pay = b - a, tam = pay > .999, r = tam ? 0 : R * (pay > .4 ? .55 : .68), boy = pay > .14 ? 1.25 : 1;
  d.setAttribute('d', `M0 0L${n(R, A)}A${R} ${R} 0 ${B - A > Math.PI ? 1 : 0} 1 ${n(R, B)}Z`); e.setAttribute('transform', `translate(${n(tam ? 0 : 9 * o, orta)})`);
  im.style.opacity = pay < .06 ? 0 : 1; im.setAttribute('transform', `translate(${n(r, orta)}) scale(${boy}) translate(-12 -12)`);
}
let azSurukle = false, azKare = 0, azOlcum = new Map(); // azOlcum: parmak gezerken yerinden oynamayan bölümlerin ölçüsü
const azOlc = (ad, f) => { if (!azSurukle) return f(); const k = ad + !!az.yil + innerWidth; let v = azOlcum.get(k); if (v === undefined) azOlcum.set(k, v = f()); return v; };
function analizCiz(ilk) {
  const tur = AZ_SAYFA[sayfa], A = ANALIZ[tur], D = tur === 'diyet';
  if (az?.tur !== tur) { az = { tur, ay: secili.slice(0, 7), ...azBosluk, yil: false, f: azFiltreBos(), soru: 0, kalem: D ? 'skor' : null, gor: haftaBasi(secili) }; ilk = true; }
  if (az.soru < 0) az.soru = 0;
  const E = $('analiz'), Z = !D && azZamanli(), govde = ilk ? 0 : $('azGovde')?.scrollTop || 0, fark = !!az.fark && !az.gun, soru = Z ? 0 : az.soru;
  const hepsi = kayitlar.filter(x => x.tur === tur && azGecer(x)), [p, q] = azAralik(), icinde = ([p, q], l) => l.filter(x => x.gun >= p && x.gun <= q), l = icinde([p, q], hepsi);
  if (!D && az.kalem != null && (Z ? az.gun || !azOlcuDilimleri().some(d => !d.dis && d.p === az.kalem) : !hepsi.some(x => A.anahtar(x, soru) === az.kalem))) az.kalem = null; // filtreyle çıkarılan seçili kalmaz
  const uyan = D ? hepsi.filter(x => x[az.kalem] > 0) : az.kalem == null || Z ? hepsi : hepsi.filter(x => A.anahtar(x, soru) === az.kalem), olc = l => D ? ortalama(l, az.kalem) : topla(l, A.deger);
  const gunluk = new Map(), aylik = new Map(), ekle = (m, k, x) => m.has(k) ? m.get(k).push(x) : m.set(k, [x]); for (const x of uyan) { ekle(gunluk, x.gun, x); ekle(aylik, x.gun.slice(0, 7), x); }
  // Üst satır: yılın on iki ayı; gelmeyen aylar soluk durur, geçmişin hepsi açıktır
  const buAy = bugun.slice(0, 7), yil = az.ay.slice(0, 4), ustYazi = Array.from({ length: 12 }, (_, i) => { const m = `${yil}-${String(i + 1).padStart(2, '0')}`, l = aylik.get(m), ad = bicim(tarih(m + '-01'), { month: 'long' }); return `<button data-azay="${m}" class="${l ? 'dolu' : ''}" ${m > buAy ? 'disabled' : ''} aria-label="${ad} ${yil}"><span class="kisa">${buyukHarf(bicim(tarih(m + '-01'), { month: 'short' }))}</span><span class="uzun">${buyukHarf(ad)}</span></button>`; }).join('');
  // Hafta hafta ayın günleri
  const gunler_ = ayGunleri(Number(az.ay.slice(0, 4)), Number(az.ay.slice(5)) - 1), haftalar = [...new Set(gunler_.map(haftaBasi))]; if (!haftalar.includes(az.gor)) az.gor = az.ay === buAy ? haftaBasi(bugun) : haftaBasi(az.ay + '-15'); // ay, ortasındaki haftayla açılır
  const t = tarih(az.ay + '-01'), baslik = az.yil ? az.ay.slice(0, 4) : az.gun || az.hafta ? aralikYaz([p, q]) : `${buyukHarf(bicim(t, { month: 'long' }))} <small>${az.ay.slice(0, 4)}</small>`;
  const bos = `<p class="soluk azBos">Bu ${az.yil ? 'yıl' : az.gun ? 'gün' : az.hafta ? 'hafta' : 'ay'} ${azFiltreli() ? 'bu filtreyle ' + A.bos : A.bos}.</p>`;
  // Satırlar
  const grupla = l => { const m = new Map(); for (const x of l) { const k = A.anahtar(x, soru), o = m.get(k) || { k, x, n: 0, v: 0, dk: 0 }; o.n++; o.v += A.deger(x); o.dk += Number(x.dk) || 0; if (x.ts > o.x.ts) o.x = x; m.set(k, o); } return [...m.values()].sort((p, q) => q.v - p.v || q.dk - p.dk); };
  let ic, grafik = false;
  if (D) {
    const on = azOnceki(); grafik = l.length > 0 || (fark && icinde(on, hepsi).length > 0); ic = grafik ? azDiyetYaz(hepsi, l, fark, [p, enKucuk(q, bugun)], on) : bos;
  } else if (Z) {
    ic = azZamanYaz(hepsi, A, fark); grafik = !!ic; ic ||= bos;
  } else if (fark) {
    const on = azOnceki(), eski = grupla(icinde(on, hepsi)), yeni = grupla(icinde([p, enKucuk(q, bugun)], hepsi)), e = new Map(eski.map(o => [o.k, o])), y = new Map(yeni.map(o => [o.k, o]));
    const r = [...new Set([...y.keys(), ...e.keys()])].map(k => ({ k, x: (y.get(k) || e.get(k)).x, v: y.get(k)?.v || 0, o: e.get(k)?.v || 0 })).map(o => ({ ...o, f: Math.round(o.v - o.o) })).sort((a, b) => Math.abs(b.f) - Math.abs(a.f) || b.v - a.v);
    const simdi = [p, enKucuk(q, bugun)];
    grafik = eski.length + yeni.length > 0;
    ic = !grafik ? bos : eski.length ? azFarkYaz(r, A, simdi, on, icinde(simdi, hepsi), icinde(on, hepsi), soru) : azGrafikYaz(yeni, A, l, soru, `<p class="soluk azYok">${aralikYaz(on)}${az.yil ? ' ' + on[0].slice(0, 4) : ''} arasında karşılaştıracak kayıt yok.</p>`);
  } else {
    const g = grupla(l); grafik = g.length > 0; ic = grafik ? azGrafikYaz(g, A, l, soru) : bos;
  }
  if (ilk || !$('azAylar')) {
    E.style.cssText = renk(tur); E.innerHTML = `<header><button class="yuvarlak" data-geri aria-label="Geri"><svg viewBox="0 0 24 24"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></button><h1>${A.ad} <span class="bugunEtiket">Analiz</span></h1><div id="azYillar"><button data-azyilkay="-1" aria-label="Önceki yıl"><svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg></button><button id="azYil"></button><button data-azyilkay="1" aria-label="Sonraki yıl"><svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg></button></div></header>
      <div id="azAylar" role="group" aria-label="Ay seç"></div><div id="azAyCizgi" aria-hidden="true"><i></i></div><div id="azTakvim" role="group" aria-label="Günler"></div><div id="azHaftalar" role="group" aria-label="Haftalar"></div>
      <div class="ozetUst azBaslik"></div><div id="azSorular" role="group" aria-label="Gruplama"></div><div id="azFiltre" hidden></div><div id="azGovde"></div>
      <div id="azMercek" aria-hidden="true"><i></i></div><button class="azDugme azKapat" data-geri aria-label="Analizi kapat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  }
  const K = $('azAylar'), T = $('azTakvim'), H = $('azHaftalar'); E.classList.toggle('yilda', az.yil);
  if (K.yazi !== ustYazi) K.innerHTML = K.yazi = ustYazi;
  for (const e of K.children) e.setAttribute('aria-pressed', !az.yil && e.dataset.azay === az.ay);
  $('azYil').textContent = yil; $('azYil').setAttribute('aria-pressed', az.yil); $('azYil').setAttribute('aria-label', `${yil} yılının tümü`); E.querySelector('[data-azyilkay="1"]').disabled = yil >= bugun.slice(0, 4);
  // Takvim yalnızca içeriği değişince yeniden kurulur, seçim değişince aynı günler üstünde akar
  const gunYazi = haftalar.map(h => `<div class="haftaSayfa">${Array.from({ length: 7 }, (_, n) => { const k = kaydir(h, n), g = tarih(k), dis = k.slice(0, 7) !== az.ay && !azAcikHafta(k), gel = k > bugun; return `<button class="sayfacik ${k === bugun ? 'bugun' : ''} ${gel || dis ? 'gelecek' : ''}" data-azgun="${k}" ${gel || dis ? 'disabled' : ''} aria-label="${bicim(g, { day: 'numeric', month: 'long', weekday: 'long' })}"><span class="gunUst"><span>${bicim(g, { weekday: 'short' })}</span><b>${g.getDate()}</b></span><span class="rozetler giderde_"><span class="sPara">${dis ? '' : azGunIci(gunluk.get(k))}</span></span></button>`; }).join('')}</div>`).join('');
  if (!ilk && T.yazi !== gunYazi && T.dataset.ay === az.ay && T.dataset.haftalar === haftalar.join() && T.dataset.bugun === bugun) { // aynı ay: günler ve çizgi yerinde kalır, yalnız rozetler yenilenir
    T.yazi = gunYazi; for (const e of T.querySelectorAll('.sayfacik')) { const k = e.dataset.azgun, r = e.querySelector('.sPara'), acik = k.slice(0, 7) === az.ay || azAcikHafta(k), y = acik ? azGunIci(gunluk.get(k)) : ''; e.disabled = !acik || k > bugun; e.classList.toggle('gelecek', e.disabled); if (r.yazi !== y) r.innerHTML = r.yazi = y; }
  } else if (ilk || T.yazi !== gunYazi) {
    const yon = !ilk && T.dataset.ay !== az.ay && (T.dataset.ay < az.ay ? 1 : -1); T.innerHTML = T.yazi = gunYazi; T.dataset.haftalar = haftalar.join(); T.dataset.ay = az.ay; T.dataset.bugun = bugun; T.hedef = null; T.scrollLeft = haftalar.indexOf(az.gor) * T.clientWidth;
    H.innerHTML = `<i style="width:${100 / haftalar.length}%;transform:translateX(${haftalar.indexOf(az.gor) * 100}%)"></i>` + haftalar.map(h => `<button data-azhafta="${h}" ${enBuyuk(h, az.ay + '-01') > bugun ? 'disabled' : ''}><span class="azKap"></span></button>`).join('');
    if (yon && !sakin.matches) for (const e of [T, H]) e.animate([{ transform: `translateX(${46 * yon}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
  for (const e of H.querySelectorAll('button')) { // haftanın günleri: o aydakiler, bütün açılınca yedisi
    const g = Array.from({ length: 7 }, (_, n) => kaydir(e.dataset.azhafta, n)).filter(k => k.slice(0, 7) === az.ay || azAcikHafta(k)), y = g.map(k => `<u data-kare="${k}" class="${[0, 6].includes(tarih(k).getDay()) ? 'sonu' : ''} ${k > bugun ? 'gelmedi' : ''}"></u>`).join('');
    if (e.yazi !== y) { e.firstElementChild.innerHTML = e.yazi = y; e.setAttribute('aria-label', aralikYaz([g[0], g.at(-1)])); }
  }
  E.dataset.kap = az.gun ? 'gun' : az.hafta ? 'hafta' : az.yil ? 'yil' : 'ay';
  for (const e of T.querySelectorAll('.sayfacik')) { const v = e.dataset.azgun === az.gun; e.classList.toggle('secili', v); e.setAttribute('aria-pressed', v); }
  for (const e of H.querySelectorAll('button')) e.setAttribute('aria-pressed', e.dataset.azhafta === az.hafta);
  for (const e of H.querySelectorAll('u')) e.classList.toggle('su', e.dataset.kare === az.gun);
  azTakvimGit(az.gor);
  E.querySelector('.azBaslik').innerHTML = `<h2>${baslik}</h2><span class="${tur === 'spor' ? 'uzunca' : ''}">${az.yil || !l.length ? '' : A.toplam(l).replace(/ /g, '\u00a0').replace(',\u00a0', ', ')}</span><button id="azBugun" hidden>Bugüne dön</button>`;
  $('azSorular').hidden = !A.sorular.length; $('azSorular').innerHTML = (D && az.yil ? '<button data-azsoru="0" aria-pressed="true">Aya göre</button>' : '') + A.sorular.map((s, i) => D && (az.yil || (i && (az.hafta || az.gun))) ? '' : `<button data-azsoru="${i}" aria-pressed="${az.soru === i || (D && !i && !!(az.hafta || az.gun))}">${s}</button>`).join('') + `<button id="azFiltreAc" class="${azFiltreli() ? 'dolu' : ''}" aria-expanded="${!!az.panel}" aria-controls="azFiltre" aria-label="Filtre"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M7 12h10M10 17.5h4"/></svg></button>`; azFiltreCiz();
  azMercekGit(ilk); azBugunCiz(); cancelAnimationFrame(azKare); // parmak gezerken önce mercek ve başlık, ardından grafik ve liste; arada kalan günler hiç çizilmez
  const govdeCiz = () => { if (!$('azGovde')) return; $('azGovde').innerHTML = ic; $('azGovde').scrollTop = govde; if (grafik) { azGrafikOynat(ilk); azSatirOynat(); } else { azAcilan = null; cancelAnimationFrame(azPastaZ); azDilimler = new Map(); azBoylar = new Map(); } };
  if (azSurukle && !ilk) azKare = requestAnimationFrame(() => { azKare = requestAnimationFrame(govdeCiz); }); else govdeCiz();
}
const azGorunen = () => { const T = $('azTakvim'), h = T.dataset.haftalar.split(','); return h[Math.max(0, Math.min(h.length - 1, Math.round(T.scrollLeft / T.clientWidth)))]; };
// Bugünden uzaklaşınca çıkar; hangi ölçekteysen onun bugününe döner: bu yıl, bu ay, bu hafta ya da bugün
function azBugunCiz() {
  const b = $('azBugun'); if (!b) return; const hb = haftaBasi(bugun), ay = bugun.slice(0, 7);
  b.hidden = $('azMercek').classList.contains('tut') || (az.yil ? az.ay.slice(0, 4) === ay.slice(0, 4) : az.gun ? az.gun === bugun : az.hafta ? az.hafta === hb && az.ay === ay : az.ay === ay && az.gor === hb);
}
const azBuguneDon = () => azDegis({ ay: bugun.slice(0, 7), gor: haftaBasi(bugun), ...(az.gun && { gun: bugun }), ...(az.hafta && { hafta: haftaBasi(bugun), tam: true }) });
function azHaftaYeri() { azBugunCiz(); const H = $('azHaftalar'), b = [...H.querySelectorAll('button')], i = b.findIndex(e => e.dataset.azhafta === az.gor); H.firstElementChild.style.transform = `translateX(${i * 100}%)`; b.forEach((e, n) => e.classList.toggle('gorunen', n === i)); }
const azYilAc = () => ({ yil: true, ...azBosluk });
const azAyaGec = k => ({ ay: k, yil: false, ...azBosluk, ...(k !== az.ay && { gor: '' }) }), AZ_ILK = '2000-01'; // takvimin gittiği en eski ay
const azYilKay = n => { const ay = enKucuk(ayKay(az.ay, 12 * n), bugun.slice(0, 7)); return ay < AZ_ILK || (n > 0 && ay.slice(0, 4) === az.ay.slice(0, 4)) ? null : { ay, ...azBosluk, gor: '' }; };
/* Moda geçiş: düğmeden sayfa renginde bir dalga yayılıp ekranı örter, altında yeni sayfa kurulur, sonra dalga çekilir; kapatınca düğmeye toplanır.
   Telefon kasmasın diye yalnız küçük bir daire büyütülür: hareketi ekran kartı yürütür, sayfa dalga boyunca yeniden boyanmaz. */
let azGecisNo = 0;
async function azGecis(b, f, cikis) {
  if (sakin.matches || !b) return f();
  const no = ++azGecisNo, once = sayfa, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)), D = 240, tam = `scale(${(2.5 * R / D).toFixed(2)})`, kucuk = `scale(${(r.width / D).toFixed(2)})`;
  const d = document.createElement('div'), h = document.createElement('i'), egri = 'cubic-bezier(.35,.05,.3,1)'; d.className = 'azDalga'; d.style.cssText = `--d:${getComputedStyle(b).backgroundColor}`; h.style.cssText = `left:${x - D / 2}px;top:${y - D / 2}px;width:${D}px;height:${D}px`; d.append(h);
  document.querySelectorAll('.azDalga').forEach(e => e.remove()); document.body.append(d); titre();
  const kur = () => new Promise(ok => { azHazir = ok; setTimeout(ok, 900); f(); }), kare = () => new Promise(ok => requestAnimationFrame(() => setTimeout(ok))), oynat = (e, k, sure, easing) => e.animate(k, { duration: sure, easing, fill: 'forwards' }).finished;
  try {
    if (cikis) { h.style.transform = tam; await oynat(d, [{ opacity: 0 }, { opacity: 1 }], 90, 'ease-out'); await kur(); await kare(); await oynat(h, [{ transform: tam }, { transform: kucuk }], 300, egri); }
    else { await oynat(h, [{ transform: kucuk }, { transform: tam }], 340, egri); if (sayfa === once) await kur(); await kare(); await oynat(d, [{ opacity: 1 }, { opacity: 0 }], 150, 'ease-out'); }
  } catch { if (sayfa === once && no === azGecisNo) f(); } finally { d.remove(); }
}
function analizAc(tur, b) { az = null; azGecis(b, () => sayfaAc(tur + '-analiz')); }
/* Mercek: ekranda hep tek bir tane vardır, seçili yılın, ayın, haftanın ya da günün üstünde durur.
   Yeri, büyümekte olan gün ve aylar için son hâllerine göre hesaplanır; yarı yolda yeni yer verilirse oradan devam eder. */
function azMercekYeri(kap = $('analiz').dataset.kap) {
  const E = $('analiz'), yer = e => { let x = 0, y = 0, o = e; while (o && o !== E) { x += o.offsetLeft; y += o.offsetTop; o = o.offsetParent; } return { x, y, w: e.offsetWidth, h: e.offsetHeight }; };
  const esnek = (ad, kutu, sira, n, buyuk, ic) => { const [sol, ara, en] = azOlc('e' + ad, () => { const c = getComputedStyle(kutu), s = parseFloat(c.paddingLeft) || 0; return [s, parseFloat(c.columnGap) || 0, kutu.clientWidth - s - (parseFloat(c.paddingRight) || 0)]; }), bir = (en - ara * (n - 1) - ic * n) / (n - 1 + buyuk); return [sol + sira * (bir + ic + ara), bir * buyuk + ic]; };
  if (kap === 'gun') { const T = $('azTakvim'), t = azOlc('T', () => yer(T)), [x, w] = esnek('T', T.firstElementChild, Math.round((tarih(az.gun) - tarih(haftaBasi(az.gun))) / 864e5), 7, 1.45, 4); return { ...t, x: t.x + x, w }; }
  if (kap === 'ay') { const K = $('azAylar'), t = azOlc('K', () => ({ ...yer(K), h: K.firstElementChild.offsetHeight })), [x, w] = esnek('K', K, Number(az.ay.slice(5)) - 1, 12, 3.3, 0); return { ...t, x: t.x + x, w }; }
  return yer(kap === 'yil' ? $('azYil') : $('azHaftalar').querySelector('[aria-pressed=true] .azKap'));
}
function azMercekGit(hemen) {
  if (!az.yil) { const a = azMercekYeri('ay'), c = $('azAyCizgi'), i = c.firstElementChild, sol = azOlc('C', () => c.offsetLeft); i.style.transition = hemen ? 'none' : ''; i.style.left = a.x - sol + 'px'; i.style.width = a.w + 'px'; } // aylarla günlerin arasındaki çizgide seçili ay
  const E = $('analiz'), m = $('azMercek'), q = azMercekYeri(), tur = m.dataset.kap, kap = E.dataset.kap, once = tur !== kap ? m.getBoundingClientRect() : null; hemen ||= !tur || sakin.matches; m.dataset.kap = kap; const elde = m.classList.contains('tut');
  const yeni = `${q.x}|${q.y}|${q.w}|${q.h}`; if (m.yer === yeni) return; m.yer = yeni; const uzak = tur !== kap;
  m.style.transition = hemen ? 'none' : ''; m.classList.toggle('uzak', uzak); Object.assign(m.style, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' });
  if (hemen || elde) return; const ic = m.firstElementChild; ic.getAnimations().forEach(a => a.id === 'yol' && a.cancel());
  if (!uzak) { ic.animate([{ transform: 'none' }, { transform: 'scale(1.07,.95)' }, { transform: 'none' }], { id: 'yol', duration: 240, easing: 'ease-out' }); return; }
  // Uzağa giderken önce yerinden kalkar, yolda hafif uzar, konunca oturur
  const golge = o => `0 ${8 * o}px ${18 * o}px color-mix(in srgb,var(--r) ${Math.round(45 * o)}%,transparent)`;
  ic.animate([{ transform: 'none', filter: 'none', boxShadow: golge(0) }, { transform: 'scale(1.1)', boxShadow: golge(1), offset: .18 }, { transform: 'scale(.97,1.14)', boxShadow: golge(1), offset: .52 }, { transform: 'scale(1.06,.97)', boxShadow: golge(.4), offset: .84 }, { transform: 'none', boxShadow: golge(0) }], { id: 'yol', duration: 480, easing: 'ease-in-out', composite: 'replace' });
  // Üstünden geçtiği yazıları büyütür
  const k = E.getBoundingClientRect(), x0 = once.left + once.width / 2, y0 = once.top + once.height / 2, dx = k.left + q.x + q.w / 2 - x0, dy = k.top + q.y + q.h / 2 - y0, boy = dx * dx + dy * dy; if (boy < 900) return;
  for (const e of E.querySelectorAll('#azAylar .kisa,#azTakvim .gunUst b,#azTakvim .rozet,#azHaftalar .azKap')) {
    const o = e.getBoundingClientRect(), x = o.left + o.width / 2 - x0, y = o.top + o.height / 2 - y0, t = (x * dx + y * dy) / boy; if (!o.width || o.left < 0 || o.right > innerWidth || t < .08 || t > .9 || Math.hypot(x - t * dx, y - t * dy) > 30) continue;
    e.animate([{ transform: 'none' }, { transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 230, delay: 20 + 300 * t, easing: 'ease-in-out' });
  }
}
let azEn = innerWidth; addEventListener('resize', () => { if (!az || !$('azMercek')) return; if (innerWidth !== azEn) { azEn = innerWidth; analizCiz(true); } else azMercekGit(true); }); // telefon yan çevrilince grafik de yeni ene göre çizilir
function azDegis(f) { titre(); if ('hafta' in f) az.tam = false; Object.assign(az, f); analizCiz(); }
function azTakvimGit(h) {
  const T = $('azTakvim'); if (azSurukle && T.git === h + T.dataset.haftalar) return; T.git = h + T.dataset.haftalar; const x = T.dataset.haftalar.split(',').indexOf(h) * T.clientWidth; az.gor = h; azHaftaYeri();
  if (Math.abs(T.scrollLeft - x) < 2) T.hedef = null; else if (T.hedef !== x) { T.hedef = x; T.scrollTo({ left: x, behavior: sakin.matches ? 'instant' : 'smooth' }); }
}
// Bir önceki ya da sonraki hafta; ay bitince komşu aya geçer
function azKomsu(n) {
  const h = kaydir(az.gor, 7 * n); if ($('azTakvim').dataset.haftalar.split(',').includes(h)) return { gor: h };
  const ay = ayKay(az.ay, n); if (ay > bugun.slice(0, 7) || ay < AZ_ILK) return null; 
  const g = haftaBasi(n > 0 ? ay + '-01' : kaydir(ayBasi(ay, 1), -1)); return { ay, gor: az.tam && g === az.hafta ? h : g }; // bütün görülen hafta komşu ayda yeniden gelmez
}
// Günü o haftanın, o ayın ve bugünün içinde tutar
const azSikistir = (k, { gor = az.gor, ay = az.ay }) => { const p = enBuyuk(gor, ay + '-01'), q = enKucuk(enKucuk(kaydir(gor, 6), kaydir(ayBasi(ay, 1), -1)), bugun); return p > q ? null : enBuyuk(p, enKucuk(k, q)); };
const azGunYap = k => ({ gun: k, hafta: null });
function azTikla(d, b) {
  if (d.azay) { if (d.azay !== az.ay || az.yil || az.gun || az.hafta) azDegis(azAyaGec(d.azay)); }
  else if (d.azyilkay) { const f = azYilKay(Number(d.azyilkay)); if (f) azDegis(f); }
  else if (d.azgun) azDegis(az.gun === d.azgun ? azBosluk : { ay: d.azgun.slice(0, 7), gor: haftaBasi(d.azgun), ...azGunYap(d.azgun) });
  else if (d.azhafta) { const kapat = az.hafta === d.azhafta && (az.tam || !azBolunen(d.azhafta)); azDegis({ hafta: kapat ? null : d.azhafta, tam: !kapat, gun: null, gor: d.azhafta }); }
  else if (d.azsoru) azDegis({ soru: Number(d.azsoru), ...(az.tur !== 'diyet' && { kalem: null }) });
  else if ('azdaha' in d) azDegis({ hepsi: true });
  else if (d.azkalem != null && az.tur === 'diyet') { if (az.kalem !== d.azkalem) azAcilan = { kapanan: az.kalem, acilan: d.azkalem, grafikten: !!b.closest('.azGrafik') }; if (azAcilan || az.hepsi) azDegis({ kalem: d.azkalem, hepsi: false }); }
  else if (d.azkalem != null) { azAcilan = { kapanan: az.kalem, acilan: az.kalem === d.azkalem ? null : d.azkalem, grafikten: !!b.closest('.azGrafik') }; azDegis({ kalem: az.kalem === d.azkalem ? null : d.azkalem }); }
  else if (b.id === 'azFiltreAc' || b.id === 'azFAc') azDegis({ panel: !az.panel });
  else if (b.id === 'azFSil') azDegis({ f: azFiltreBos() });
  else if (d.azgrup) { const c = az.f[d.azgrup]; c.has(d.azsec) ? c.delete(d.azsec) : c.add(d.azsec); azDegis({}); }
  else if (d.azhep) { const l = azFiltreGruplari().find(g => g.id === d.azhep).l, c = az.f[d.azhep]; if (l.some(o => c.has(o.k))) for (const o of l) c.delete(o.k); else for (const o of l) c.add(o.k); azDegis({}); }
  else if (d.azidman) azDegis({ soru: 0, kalem: d.azidman });
  else if (d.azgrafik === 'fark') azDegis({ fark: true });
  else if (d.azgrafik) { const ad = az.tur === 'diyet' ? 'azGrafikDiyet' : azZamanli() ? 'azGrafikZaman' : az.tur === 'gider' ? 'azGrafik' : ''; if (ad === 'azGrafikDiyet') azGrafikDiyet = d.azgrafik; else if (ad === 'azGrafikZaman') azGrafikZaman = d.azgrafik; else if (ad) azGrafik = d.azgrafik; if (ad) ayarYaz(ad, d.azgrafik).catch(() => {}); azDegis({ fark: false }); }
  else if (b.id === 'azBugun') azBuguneDon();
  else if (b.id === 'azYil') azDegis(az.yil ? { yil: false } : azYilAc()); else return false;
  return true;
}
{ const E = $('analiz'); let z = 0, t0 = null, g = null, yut = false;
  const gecis = n => { if (!sakin.matches) $('azGovde').animate([{ transform: `translateX(${40 * n}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' }); };
  const diren = (e, n) => { if (!sakin.matches) e.animate([{ transform: 'none' }, { transform: `translateX(${-14 * n}px)` }, { transform: 'none' }], { duration: 240, easing: 'ease-out' }); };
  // Takvim tekerlekle ya da çizgiden kaydırılınca seçim görünen haftaya geçer
  E.addEventListener('scroll', e => {
    const T = e.target; if (!az || T.id !== 'azTakvim') return; clearTimeout(z);
    if (T.hedef != null) { if (Math.abs(T.scrollLeft - T.hedef) < 2) T.hedef = null; } else { const h = azGorunen(); if (h !== az.gor) { az.gor = h; azHaftaYeri(); } }
    z = setTimeout(() => {
      if (!az || !$('azTakvim') || g) return; T.hedef = null;
      if (az.hafta && az.hafta !== az.gor) az.gor <= bugun ? azDegis({ hafta: az.gor }) : azTakvimGit(az.hafta);
      else if (az.gun && haftaBasi(az.gun) !== az.gor) { const k = azAyniGun({ gor: az.gor }); k ? azDegis({ gun: k }) : azTakvimGit(haftaBasi(az.gun)); }
    }, 140);
  }, { capture: true, passive: true });
  for (const o of ['touchstart', 'wheel']) E.addEventListener(o, e => { const k = e.target.closest('#azTakvim'); if (k) k.hedef = null; }, { passive: true });
  const azAyniGun = f => azSikistir(kaydir(f.gor, Math.round((tarih(az.gun) - tarih(haftaBasi(az.gun))) / 864e5)), f);

  /* Tek parmak, üç satır: parmak hangi satırdaysa (ay, gün, hafta) altındaki seçilir, kaldırmadan satırdan satıra geçilir.
     Kısa fiske komşuya götürür. */
  const satirBul = (x, y) => {
    const Y = azOlc('Y', () => $('azYil').getBoundingClientRect()); if (y < Y.bottom && x > Y.left - 8 && x < Y.right + 8) return 'yil'; if (az.yil) return g.bolge === 'yil' && y < Y.bottom + 8 ? 'yil' : 'ay';
    const T = azOlc('Tq', () => $('azTakvim').getBoundingClientRect()), pay = (ust, alt) => g.bolge === ust ? 7 : g.bolge === alt ? -7 : 0; // sınırda titremesin
    return y < T.top + pay('ay', 'gun') ? 'ay' : y < T.bottom + 4 + pay('gun', 'hafta') ? 'gun' : 'hafta';
  };
  const gez = (x, y) => {
    const b = satirBul(x, y); g.bolge = b;
    if (b === 'yil') { if (!az.yil) { Object.assign(az, g.soru); azDegis(azYilAc()); } return; }
    const ay = b === 'ay', kutu = $(ay ? 'azAylar' : b === 'gun' ? 'azTakvim' : 'azHaftalar'), q = azOlc('q' + b, () => kutu.getBoundingClientRect()), h = $('azTakvim').dataset.haftalar.split(','), bol = ay ? 12 : b === 'gun' ? 7 : h.length, ic = b === 'gun' ? 12 : 0, i = Math.max(0, Math.min(bol - 1, Math.floor((x - q.left - ic) / (q.width - 2 * ic) * bol)));
    if (ay) { const k = enKucuk(`${az.ay.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`, bugun.slice(0, 7)); if (k !== az.ay || az.yil || az.gun || az.hafta) azDegis({ ...azAyaGec(k), ...g.soru }); }
    else if (b === 'gun') { const k = azSikistir(kaydir(az.gor, i), {}); if (k && k !== az.gun) azDegis(azGunYap(k)); return; } // kenarda beklemek haftayı da yılı da değiştirmez
    else { const k = h.slice(0, i + 1).filter(k => enBuyuk(k, az.ay + '-01') <= bugun).at(-1); if (k && k !== az.hafta) azDegis({ hafta: k, gun: null, gor: k, ...g.soru }); return; }
  };
  // Aylarda kısa fiske bir ay ileri ya da geri gider, yıl bitince komşu yıla geçer; yıl görünümünde yılı değiştirir
  const ayKaydir = (n, e) => { const ay = ayKay(az.ay, n), f = az.yil ? azYilKay(n) : ay > bugun.slice(0, 7) || ay < AZ_ILK ? null : azAyaGec(ay); if (!f) return diren(e, n); azDegis(f); gecis(n); };
  const haftaFiske = n => {
    const f = azKomsu(n), T = $('azTakvim'); if (!f) return diren(T, n); 
    if (az.gun) { const k = azAyniGun(f); if (!k) return diren(T, n); Object.assign(f, { gun: k }); } else if (az.hafta) { if (f.gor > bugun) return diren(T, n); f.hafta = f.gor; }
    azDegis(f); if (az.gun || az.hafta || f.ay) gecis(n);
  };
  const birak = () => { if (g) clearTimeout(g.bekle); g = t0 = null; azSurukle = false; if ($('azMercek')?.classList.contains('tut')) { $('azMercek').classList.remove('tut'); azBugunCiz(); } };
  E.addEventListener('pointerdown', e => {
    yut = false; if (e.button || !e.isPrimary) return; birak(); const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, an: performance.now(), id: e.pointerId }, yer = q => e.target.closest(q);
    const K = yer('#azTakvim,#azAylar,#azHaftalar'); if (K) g = { ...p, K, bolge: { azAylar: 'ay', azTakvim: 'gun', azHaftalar: 'hafta' }[K.id], soru: { soru: az.soru, kalem: az.kalem } }; else if (yer('#azGovde,.azBaslik') && !yer('.azSutunlar.kayar,.azDilim,.azCizgi')) t0 = p;
  });
  E.addEventListener('pointermove', e => {
    if (!az) return; if (e.pointerType === 'mouse' && !e.buttons) return;
    if (g) {
      g.x = e.clientX; g.y = e.clientY;
      if (!g.acik) {
        const dx = Math.abs(g.x - g.x0), dy = Math.abs(g.y - g.y0); if (Math.hypot(dx, dy) < 8) return; g.acik = yut = true; try { g.K.setPointerCapture(e.pointerId); } catch {}
        const basla = () => { if (g && az) { azOlcum.clear(); g.sec = azSurukle = true; $('azMercek').classList.add('tut'); gez(g.x, g.y); } }; // yana hızlı hareket fiske olabilir, biraz beklenir
        if (dy > dx || g.bolge === 'hafta') basla(); else g.bekle = setTimeout(basla, Math.max(0, 170 - (performance.now() - g.an)));
      }
      if (g?.sec) gez(g.x, g.y);
    } else if (t0 && e.pointerType === 'mouse' && Math.abs(e.clientX - t0.x) > 8) yut = true;
  });
  E.addEventListener('pointercancel', birak);
  E.addEventListener('pointerup', e => {
    const G = g, t = t0; birak(); if (!az) return;
    if (G) { const x = e.clientX - G.x0; if (G.acik && !G.sec && Math.abs(x) > 20) { const n = x < 0 ? 1 : -1; G.bolge === 'ay' ? ayKaydir(n, $('azAylar')) : haftaFiske(n); } return; }
    // Alttaki listeyi yana kaydırınca önceki ya da sonraki aya (güne, haftaya, yıla) geçer
    if (!t) return; const x = e.clientX - t.x, y = e.clientY - t.y; if (Math.abs(x) < 60 || Math.abs(x) < 2 * Math.abs(y)) return; yut = true;
    const n = x < 0 ? 1 : -1, gun = az.gun && kaydir(az.gun, n); if (!gun && !az.hafta) return ayKaydir(n, $('azGovde')); let f;
    if (gun) f = { gun, ay: gun.slice(0, 7), gor: haftaBasi(gun) }; else { f = azKomsu(n); if (f) f.hafta = f.gor; }
    if (!f || (f.gun || f.hafta) > bugun || (f.ay || az.ay) < AZ_ILK) return diren($('azGovde'), n); azDegis(f); gecis(n);
  });
  E.addEventListener('click', e => { if (yut) { yut = false; e.preventDefault(); e.stopPropagation(); } }, true); // sürükleme dokunma sayılmaz
  E.addEventListener('dragstart', e => e.preventDefault());
  let tz = 0; E.addEventListener('input', e => { const o = e.target.dataset.azolcu, k = o ? e.target.dataset.uc : { azEnAz: 'az', azEnCok: 'cok' }[e.target.id]; if (!k) return; clearTimeout(tz); tz = setTimeout(() => { if (!az || !e.target.isConnected) return; const v = azTutarOku(e.target.value), h = o ? az.f.olcu[o] : az.f; if (h[k] !== v) { h[k] = v; analizCiz(); } }, 250); });
  // Pastanın ya da çizginin üstünde gezen parmak ya da fare, altındaki dilimin yüzdesini, en yakın noktanın sayısını gösterir
  let yz = 0, gezen = null;
  const yuzdeGizle = ms => { clearTimeout(yz); yz = setTimeout(() => { $('azYuzde')?.classList.remove('acik'); for (const e of E.querySelectorAll('.ustunde')) e.classList.remove('ustunde'); }, ms); };
  const yuzdeGoster = (x, y, parmak) => {
    let k = document.elementFromPoint(x, y)?.closest?.('.azDilim,.azCizgi'); if (!k) return yuzdeGizle(0); clearTimeout(yz); let yer = null;
    if (k.matches('.azCizgi')) { const orta = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top]; }; k = [...k.querySelectorAll('.nokta')].reduce((a, b) => Math.abs(orta(b)[0] - x) < Math.abs(orta(a)[0] - x) ? b : a); yer = orta(k); }
    let t = $('azYuzde'); if (!t) { t = document.createElement('div'); t.id = 'azYuzde'; t.setAttribute('aria-hidden', 'true'); E.append(t); }
    const yazi = k.dataset.yazi; if (t.yazi !== yazi) t.innerHTML = t.yazi = yazi; t.classList.add('acik');
    for (const e of E.querySelectorAll('.azDilim,.nokta')) e.classList.toggle('ustunde', e === k);
    const w = t.offsetWidth / 2 + 6; t.style.left = Math.max(w, Math.min(innerWidth - w, yer ? yer[0] : x)) + 'px'; t.style.top = (yer ? yer[1] - 7 : y - (parmak ? 52 : 16)) + 'px';
  };
  E.addEventListener('pointerdown', e => { gezen = e.isPrimary && !e.button && e.target.closest('.azDilim,.azCizgi') ? { x: e.clientX, y: e.clientY } : null; if (gezen) yuzdeGoster(e.clientX, e.clientY, e.pointerType !== 'mouse'); });
  E.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' ? !e.buttons || gezen : gezen) yuzdeGoster(e.clientX, e.clientY, e.pointerType !== 'mouse'); // basılı tutup gezmek seçim sayılmaz
    if (gezen && Math.hypot(e.clientX - gezen.x, e.clientY - gezen.y) > 8) yut = true;
  });
  for (const o of ['pointerup', 'pointercancel']) E.addEventListener(o, e => { if (gezen && e.pointerType !== 'mouse') yuzdeGizle(yut ? 500 : 1100); gezen = null; });
  E.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') yuzdeGizle(0); });
  // Pasta dilimleri düğme değil çizimdir, dokunuşu ve klavyesi burada
  const dilim = e => { const k = az && e.target.closest('.azDilim'); if (k) { e.preventDefault(); azTikla({ azkalem: k.dataset.azkalem }, k); } };
  // Zaman grafiğinde dokunulan sütunun satırı açılır; sütunlar ince olduğundan en yakını seçilir
  E.addEventListener('click', e => { const c = az && e.target.closest('.azCizgi[data-tik]'); if (!c) return; const u = o => { const r = o.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - e.clientX); }, l = [...c.querySelectorAll('.nokta:not(.dis)')].sort((a, b) => u(a) - u(b)); if (l[0] && u(l[0]) < 22 && $('azGovde').querySelector(`.azKat[data-azkalem="${l[0].dataset.k}"]`)) azTikla({ azkalem: l[0].dataset.k }, c); });
  E.addEventListener('click', dilim); E.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') dilim(e); });
}

const SAYFALAR = ['bugun', 'yil', 'ay', 'beden', 'gider', ...Object.keys(AZ_SAYFA)], ESKI_SAYFA = { spor: 'beden', diyet: 'beden' };
let evAcik = false; // takvimi açık olan sayfa
function yenile() {
  if (tutuyor) birak(true);
  gruplandir(); const ev = TAKVIMLI.includes(sayfa); document.body.dataset.sayfa = sayfa;
  if (evAcik && evAcik !== sayfa) popKapat();
  const an = sayfa in AZ_SAYFA; $('ev').hidden = !ev; $('alt').hidden = ev || an; $('analiz').hidden = !an; if (!an) { az = null; $('analiz').innerHTML = ''; }
  if (evAcik !== 'bugun') yaziciBoy = 0; // ana ekrana dönünce fiş yeniden çıkar
  ev ? bugunCiz(evAcik !== sayfa) : an ? analizCiz() : birimCiz();
  evAcik = ev && sayfa; $('alt').classList.toggle('tam', !!BIRIM[sayfa]);
}
let gecmis = [];
const yonlen = async () => {
  await diyetSakla(); const h = ESKI_SAYFA[location.hash.slice(1)] || location.hash.slice(1), once = sayfa; sayfa = SAYFALAR.includes(h) ? h : 'bugun';
  const i = gecmis.lastIndexOf(sayfa); gecmis = sayfa === 'bugun' ? ['bugun'] : i >= 0 ? gecmis.slice(0, i + 1) : [...gecmis, sayfa];
  $('alt').scrollTop = 0; yenile(); azHazir?.(); azHazir = null;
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
const AYAR_IKON = '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg>', TAMAM_IKON = '<svg viewBox="0 0 24 24"><path d="M5.5 12.5l4.5 4.5 9-10"/></svg>';
// Hızlı seçim listelerindeki ayar düğmesi: liste düzenleme moduna geçer, seçilen öge kaydolmak yerine düzenlenir
const modDugmesi = (id, acik, ad) => `<button type="button" class="modDugme" id="${id}" aria-pressed="${!!acik}" aria-label="${acik ? 'Düzenlemeyi bitir' : ad}">${acik ? TAMAM_IKON : AYAR_IKON}</button>`;
const MOD_BASLIK = 'Düzenle <small>birini seç</small>';
let idmanSecim = null, adimSimdi = '', idmanMod = false, rutSec = null;
const idmanAc = () => {
  const d = $('idmanD'), k = sayfa === 'bugun' && $('sporKart')?.getBoundingClientRect(), g = k && $('kartlar').getBoundingClientRect();
  d.classList.toggle('karttan', !!k); d.style.cssText = k ? `--ust:${k.top}px;--sol:${g.left}px;--en:${g.width}px` : '';
  idmanMod = false; idmanAdim(rutinler().length ? 'liste' : 'yeni', null, true); d.showModal();
  if (k && !sakin.matches) { // kart yerinden büyür, içindekiler sonra belirir
    const b = d.offsetHeight, u = d.offsetTop;
    d.animate([{ top: k.top + 'px', width: k.width + 'px', height: k.height + 'px' }, { top: k.top + 'px', width: k.width + 'px', height: k.height + 'px', transform: 'scale(1.03)', offset: .25 }, { top: u + 'px', width: g.width + 'px', height: b + 'px', transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.3,.9,.3,1.1)' });
    for (const o of d.children) o.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], { duration: 340 });
  } if (adimSimdi === 'yeni') $('rutinAd').focus(); };
function idmanAdim(adim, x, ilk) {
  const l = rutinler(), gun = secili === bugun ? 'bugün' : uzunTarih(secili), geri = adimSimdi && adim === 'liste'; adimSimdi = adim; idmanSecim = x || null; $('idmanD').classList.toggle('yazi', adim === 'yeni' || adim === 'duzen'); $('idmanD').classList.toggle('duzenModu', idmanMod && adim === 'liste');
  rutSec = adim === 'yeni' || adim === 'duzen' ? { ikon: (x && rutinIkon.get(rutinAnahtar(x))) || null, eski: adim === 'duzen' ? x : null } : null;
  $('rutinKaldir').hidden = adim !== 'puan' && adim !== 'duzen';
  $('idmanGeri').hidden = adim === 'liste' || !l.length;
  $('idmanBaslik').innerHTML = adim === 'puan' ? `<small>${idmanSimge(x)}${esc(x.hacim)}</small><span>${esc(x.ne)}</span>` : adim === 'yeni' ? 'Yeni idman' : adim === 'duzen' ? 'İdmanı düzenle' : idmanMod ? MOD_BASLIK : `İdman <small>${gun}</small>`;
  $('idmanIci').innerHTML = adim === 'liste'
    ? `<div class="rutinler">${l.map((o, i) => `<button data-rutin="${i}">${idmanSimge(o)}<span>${esc(o.ne)}</span></button>`).join('')}<span class="ekler"><button class="yeniRutin" data-adim="yeni" aria-label="Yeni idman"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>${l.length ? modDugmesi('idmanModu', idmanMod, 'İdmanları düzenle') : ''}</span></div>`
    : adim === 'puan'
    ? `<div class="notSure"><textarea id="idmanNot" rows="1" aria-label="İdman notu" placeholder="Not (istersen)"></textarea>${sureSecici(sonSure(x))}</div><h3>Nasıl geçti?</h3>${puanKapsul(0, 'spor', 'Nasıl geçti?')}`
    : `<form id="rutinForm" novalidate><div class="katUst"><button type="button" class="ikonSecici" id="rutinIkonu" aria-label="İkon seç" aria-expanded="false" aria-controls="rutinIkonlar"></button><div class="katAlan"><textarea id="rutinAd" class="tek" rows="1" autocomplete="off" enterkeyhint="done" aria-label="İdmanın adı" placeholder="Adı">${esc(x?.ne)}</textarea></div></div>
      <div class="ikonlar" id="rutinIkonlar" hidden>${SPOR_IKONLAR.map(([b, l]) => `<h3>${b}</h3><div>${l.map(i => `<button type="button" data-sporikon="${i.k}" aria-label="${i.ad}">${sporCizim(i.k)}</button>`).join('')}</div>`).join('')}<h3>Türünün ikonu</h3><div><button type="button" data-sporikon="tur" aria-label="Türünün ikonu"></button></div></div>
      <div><strong>Türü</strong><div class="secenek hacimler">${Object.keys(IDMAN_TUR).map(h => `<button type="button" data-hacim="${h}" aria-pressed="${x?.hacim === h}">${turSimge(h)}${h}</button>`).join('')}</div></div><p class="hata" id="rutinHata" role="alert" hidden></p><button class="ana">${adim === 'duzen' ? 'Tamam' : 'Kaydet'}</button></form>`;
  if (rutSec) rutinIkonCiz();
  if (!ilk && !sakin.matches) $('idmanIci').animate([{ transform: `translateX(${geri ? -40 : 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
  if (adim === 'yeni' && !ilk) $('rutinAd').focus();
}
function rutinIkonCiz() {
  const f = $('rutinForm'), tur = turSimge(f.querySelector('[data-hacim][aria-pressed=true]')?.dataset.hacim), i = rutSec.ikon || addanIkon($('rutinAd').value) || 'tur', c = SPOR_IKON.get(i);
  $('rutinIkonu').innerHTML = c ? sporCizim(i) : tur;
  for (const b of f.querySelectorAll('[data-sporikon]')) { if (b.dataset.sporikon === 'tur') b.innerHTML = tur; b.setAttribute('aria-pressed', c ? SPOR_IKON.get(b.dataset.sporikon) === c : b.dataset.sporikon === 'tur'); }
}
function rutinIkonSec(k) { const ad = $('rutinAd'), c = SPOR_IKON.get(k); rutSec.ikon = k; if (c && (!ad.value.trim() || ad.value === rutSec.oto)) { ad.value = rutSec.oto = c.ad; $('rutinHata').hidden = true; } rutinIkonCiz(); rutinMenu(false); }
$('idmanD').addEventListener('input', e => { if (e.target.id === 'rutinAd') rutinIkonCiz(); }); // ad yazıldıkça ikon kendiliğinden gelir, seçildiyse değişmez
function rutinMenu(ac) { $('rutinIkonlar').hidden = !ac; $('rutinIkonu').setAttribute('aria-expanded', !!ac); if (!ac) { $('idmanD').scrollTop = 0; return; } document.activeElement?.blur?.(); const m = $('rutinIkonlar'), b = m.querySelector('[aria-pressed=true]'); m.scrollTop = b && b.dataset.sporikon !== 'tur' ? b.offsetTop - m.offsetTop - m.clientHeight / 2 : 0; }
/* Düzenleme: ad ve tür değişince o idmanın bütün geçmiş kayıtları da değişir ki sayfalarda ikiye bölünmesin */
async function rutinDegistir(x, ne, hacim, ikon) {
  const ad = q => q.ne.trim().toLocaleLowerCase('tr'), eski = rutinAnahtar(x), yeni = rutinAnahtar({ ne, hacim }), tekTur = !rutinler().some(o => o.hacim && ad(o) === ad(x) && rutinAnahtar(o) !== eski);
  const ayni = q => rutinAnahtar(q) === eski || (tekTur && !q.hacim && ad(q) === ad(x)), r = kayitlar.filter(q => q.tur === 'rutin' && (ayni(q) || rutinAnahtar(q) === yeni)), ana = r.find(q => rutinAnahtar(q) === yeni) || r[0];
  await topluYaz([{ id: ana?.id ?? yeniId(), gun: ana?.gun ?? bugun, ts: ana?.ts ?? Date.now(), tur: 'rutin', ne, hacim, ikon, kaldirildi: false }, ...kayitlar.filter(q => q.tur === 'spor' && ayni(q)).map(q => ({ ...q, ne, hacim }))], r.filter(q => q !== ana).map(q => q.id));
}
async function idmanPuanla(v) {
  if (!idmanSecim) return; const x = idmanSecim; idmanSecim = null;
  try { await kaydet({ id: yeniId(), gun: secili, ts: Date.now(), tur: 'spor', ne: x.ne, hacim: x.hacim, dk: sureOku($('idmanIci')), skor: v, not: $('idmanNot').value.trim() }); $('idmanD').close(); }
  catch { idmanSecim = x; bildir('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
}
const rutinYaz = (o, kaldirildi) => { const e = kayitlar.find(x => x.tur === 'rutin' && rutinAnahtar(x) === rutinAnahtar(o)); return kaydet({ id: e?.id ?? yeniId(), gun: e?.gun ?? bugun, ts: e?.ts ?? Date.now(), tur: 'rutin', ne: o.ne, hacim: o.hacim, ikon: 'ikon' in o ? o.ikon : e?.ikon ?? null, kaldirildi }); };
async function rutinKaldir() {
  const x = idmanSecim; if (!x) return; await rutinYaz(x, true); idmanAdim(rutinler().length ? 'liste' : 'yeni');
  bildir('Rutin kaldırıldı, geçmiş idmanlar duruyor', async () => { await rutinYaz(x, false); if ($('idmanD').open) idmanAdim('liste'); });
}
$('idmanD').addEventListener('submit', async e => {
  e.preventDefault(); const hacim = $('idmanIci').querySelector('[data-hacim][aria-pressed=true]')?.dataset.hacim, ne = $('rutinAd').value.trim() || (hacim === 'Yüzme' ? hacim : '');
  const hata = !ne ? 'Adını yaz.' : !hacim ? 'Türünü seç.' : ''; $('rutinHata').textContent = hata; $('rutinHata').hidden = !hata; if (hata) { if (!ne) $('rutinAd').focus(); return; }
  const { eski, ikon } = rutSec, k = rutinAnahtar({ ne, hacim });
  if (eski && k !== rutinAnahtar(eski) && rutinler().some(o => rutinAnahtar(o) === k)) { $('rutinHata').textContent = 'Bu ad ve türde bir idman zaten var.'; $('rutinHata').hidden = false; return; }
  try { eski ? await rutinDegistir(eski, ne, hacim, ikon) : await rutinYaz({ ne, hacim, ...(ikon && { ikon }) }, false); idmanAdim('liste'); const i = rutinler().findIndex(o => rutinAnahtar(o) === rutinAnahtar({ ne, hacim })); const b = $('idmanIci').querySelector(`[data-rutin="${i}"]`); b?.scrollIntoView({ block: 'nearest' }); b?.classList.add('taze'); }
  catch { $('rutinHata').textContent = 'Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'; $('rutinHata').hidden = false; }
});
// Geri tuşu önce listeye döner, listedeyken pencereyi kapatır
$('idmanD').addEventListener('cancel', e => { 
  if (!e.cancelable) return; const geri = f => { e.preventDefault(); f(); };
  if (rutSec && !$('rutinIkonlar').hidden) geri(() => rutinMenu(false)); else if (adimSimdi !== 'liste' && rutinler().length) geri(() => idmanAdim('liste')); else if (idmanMod && adimSimdi === 'liste') geri(idmanModDegis);
});
function idmanModDegis() { idmanMod = !idmanMod; titre(); idmanAdim('liste', null, true); }
$('idmanD').addEventListener('close', () => { adimSimdi = ''; idmanSecim = null; $('idmanIci').innerHTML = ''; });

/* ───────── Harcama yazma: tutarı yaz, kategoriye dokun, kaydolsun ───────── */
let harcama = null, katSec = null, harcamaMod = false;
const katDugmeleri = secili => kategoriler(secili).map(k => `<button type="button" data-kat="${esc(k)}" aria-pressed="${secili === k}">${katSimge(k)}<span>${esc(k)}</span></button>`).join('') + '<span class="ekler"><button type="button" id="yeniKat" aria-label="Yeni kategori"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>' + modDugmesi('harcamaModu', harcamaMod, 'Kategorileri düzenle') + '</span>';
const harcamaBasligi = () => { $('harcamaBaslik').innerHTML = harcamaMod ? MOD_BASLIK : `Harcama <small>${harcama.gun === bugun ? 'bugün' : uzunTarih(harcama.gun)}</small>`; $('harcamaD').classList.toggle('duzenModu', harcamaMod); };
function harcamaModDegis() { harcamaMod = !harcamaMod; titre(); document.activeElement?.blur?.(); harcamaBasligi(); katYenile(); }
const IKON_SEC = '<path d="M13.267 2.08a10 10 0 1 0 8.653 8.653"/><path d="M15 10V9"/><path d="M16 5h6"/><path d="M16.472 15a6 6 0 0 1-8.943 0"/><path d="M19 2v6"/><path d="M9 10V9"/>'; // ikon seçilmemişken görünen işaret
/* Kategori paneli: harcama penceresinin içinde açılır, yazılan tutar yerinde bekler. Önce yalnız ad görünür, ikon düğmesi menüyü açıp kapatır. ad verilirse o kategorinin ikonu değişir. */
function katPanelAc(ad) {
  if (!harcama) return; katPanelKapat(); document.activeElement?.blur?.(); katSec = { ad, ikon: ad ? katIkonu(ad) : null, oto: '', elle: !!ad }; $('harcamaBaslik').textContent = ad ? 'Kategoriyi düzenle' : 'Yeni kategori'; $('harcamaD').classList.add('kategoride'); $('katSil').hidden = !ad;
  $('harcamaIci').insertAdjacentHTML('beforeend', `<form id="katForm" novalidate><div class="katUst"><button type="button" class="ikonSecici" id="katOnizle" aria-label="İkon seç" aria-expanded="false" aria-controls="ikonlar">${ad ? katSimge(ad) : katCizim(IKON_SEC)}</button><div class="katAlan"><textarea id="katAd" class="tek" rows="1" maxlength="24" autocomplete="off" enterkeyhint="done" aria-label="Kategorinin adı" placeholder="Adı">${esc(ad)}</textarea></div><button class="ana">${ad ? 'Tamam' : 'Ekle'}</button></div><p class="hata" id="katHata" role="alert" hidden></p>
    <div class="ikonlar" id="ikonlar" hidden>${IKONLAR.map(([b, l]) => `<h3>${b}</h3><div>${l.map(i => `<button type="button" data-ikon="${i.k}" aria-label="${i.ad}" aria-pressed="${katSec.ikon === i.k}">${katCizim(i.c)}</button>`).join('')}</div>`).join('')}</div></form>`);
  $('harcamaD').scrollTop = 0; if (!ad) $('katAd').focus();
}
function ikonMenu(ac) { const m = $('ikonlar'); m.hidden = !ac; $('katOnizle').setAttribute('aria-expanded', !!ac); if (!ac) { $('harcamaD').scrollTop = 0; return; } document.activeElement?.blur?.(); m.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' }); }
function katPanelKapat() { if (!katSec) return false; katSec = null; harcamaBasligi(); $('katSil').hidden = true; $('katForm')?.remove(); $('harcamaD').classList.remove('kategoride'); return true; }
function ikonSec(k, yazidan) {
  const i = IKON_BUL.get(k), ad = $('katAd'); katSec.ikon = k; if (!yazidan) katSec.elle = true; $('katOnizle').innerHTML = katCizim(i?.c || IKON_SEC); if (i) { $('katOnizle').classList.remove('eksik'); $('katHata').hidden = true; } if (!yazidan) ikonMenu(false);
  for (const b of $('katForm').querySelectorAll('[data-ikon]')) b.setAttribute('aria-pressed', b.dataset.ikon === k);
  if (!yazidan && ad && (!ad.value.trim() || ad.value === katSec.oto)) { ad.value = katSec.oto = i.ad; $('katHata').hidden = true; }
}
const katIkonu = ad => katKayit.get(ad)?.ikon || (Object.hasOwn(KAT, ad) ? ad : IKON_AD.get(ad.toLocaleLowerCase('tr'))?.k) || null; // hazır kategorinin ikonu kendi adıyla anılır
/* Ad değişince o kategorideki bütün harcamalar yeni ada geçer */
async function katDegistir(eski, ad, ikon) {
  const e = katKayit.get(eski), h = ad !== eski && katKayit.get(ad), yeni = { id: h?.id ?? (ad === eski ? e?.id : null) ?? yeniId(), gun: bugun, ts: Date.now(), tur: 'kategori', ad, ikon, kaldirildi: false }, yaz = [yeni], silId = [];
  if (ad !== eski) {
    if (Object.hasOwn(KAT, eski)) yaz.push({ id: e?.id ?? yeniId(), gun: bugun, ts: Date.now(), tur: 'kategori', ad: eski, ikon: null, kaldirildi: true }); else if (e) silId.push(e.id);
    yaz.push(...kayitlar.filter(x => x.tur === 'gider' && x.kat === eski).map(x => ({ ...x, kat: ad }))); if (harcama?.x?.kat === eski) harcama.x = { ...harcama.x, kat: ad };
  }
  await topluYaz(yaz, silId);
}
const katYaz = (ad, ikon, kaldirildi) => { const e = katKayit.get(ad); return kaydet({ id: e?.id ?? yeniId(), gun: e?.gun ?? bugun, ts: e?.ts ?? Date.now(), tur: 'kategori', ad, ikon, kaldirildi }); };
const katYenile = (ad) => { const k = $('harcamaIci').querySelector('.etiketler'); if (!k) return; k.innerHTML = katDugmeleri(harcama?.x?.kat); const b = [...k.querySelectorAll('[data-kat]')].find(b => b.dataset.kat === ad); b?.classList.add('taze'); b?.scrollIntoView({ block: 'nearest' }); };
async function katTamam() {
  const yeni = !katSec.ad, yazi = $('katAd').value.trim(), hata = m => { $('katHata').textContent = m; $('katHata').hidden = false; }; if (yeni && !katSec.ikon) {
    hata('Önce bir ikon seç.'); titre(); const o = $('katOnizle'); o.classList.add('eksik');
    if (!sakin.matches) o.animate([0, -5, 5, -4, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 320 }); return;
  }
  if (!yazi) { hata('Adını yaz.'); $('katAd').focus(); return; }
  const kucuk = t => t.toLocaleLowerCase('tr');
  if (!yeni) {
    const eski = katSec.ad, ad = yazi === eski ? eski : [...katKayit.keys()].find(k => k !== eski && kucuk(k) === kucuk(yazi)) || buyukHarf(yazi);
    if (ad !== eski && kategoriler().some(k => k !== eski && kucuk(k) === kucuk(ad))) { hata('Bu adda bir kategori zaten var.'); return; }
    try { await katDegistir(eski, ad, katSec.ikon); } catch { return hata('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
    katPanelKapat(); katYenile(ad); return;
  }
  const ad = [...kategoriler(), ...katKayit.keys()].find(k => kucuk(k) === kucuk(yazi)) || buyukHarf(yazi), ikon = katSec.ikon || katKayit.get(ad)?.ikon || null;
  try { await katYaz(ad, ikon, false); } catch { return hata('Kaydedilemedi. Telefonda boş yer olup olmadığına bak.'); }
  katPanelKapat(); katYenile(ad); if (!harcamaMod && sayiOku($('h-tutar').value) > 0) harcamaKaydet(ad); // tutar yazılıysa yeni kategoriyle hemen kaydolur
}
async function katKaldir() {
  const ad = katSec.ad, ikon = katKayit.get(ad)?.ikon || null; await katYaz(ad, ikon, true); katPanelKapat(); katYenile();
  bildir('Kategori kaldırıldı, eski harcamalar duruyor', async () => { await katYaz(ad, ikon, false); katYenile(ad); });
}
function harcamaAc(x) {
  harcama = { x, gun: x?.gun ?? secili };
  harcamaMod = false; harcamaBasligi(); $('harcamaSil').hidden = !x;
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
$('harcamaD').addEventListener('cancel', e => { if (!e.cancelable || (!katSec && !harcamaMod)) return; e.preventDefault(); if (!katSec) return harcamaModDegis(); $('ikonlar').hidden ? katPanelKapat() : ikonMenu(false); });
$('harcamaD').addEventListener('close', () => { harcama = null; katSec = null; harcamaMod = false; $('katSil').hidden = true; $('harcamaD').classList.remove('kategoride', 'duzenModu'); $('harcamaIci').innerHTML = ''; });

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
    else { v[f.k] = el.value.trim(); if (f.zorunlu && !v[f.k]) secim.hacim === 'Yüzme' ? v[f.k] = secim.hacim : hata ||= 'İdmanın adını yaz.'; }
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
  else if ('geri' in d) az ? azGecis($('analiz').querySelector('.azKapat'), geriGit, true) : geriGit();
  else if (d.analiz) analizAc(d.analiz, b);
  else if (az && azTikla(d, b)) return;
  else if (d.ay) { bakilan = new Date(...d.ay.split('-').map(Number), 1); sayfaAc('ay'); }
  else if (d.kay) { const e = $('birim'); e.scrollTo({ left: e.clientWidth * (1 + Number(d.kay)), behavior: sakin.matches ? 'instant' : 'smooth' }); }
  else if (d.git) { secili = d.git; sayfaAc(gecmis.findLast(t => t !== 'bugun' && TAKVIMLI.includes(t)) || 'bugun'); }
  else if (d.sayfa) { popKapat(); sayfaAc(d.sayfa); }
  else if (d.ekle) d.ekle === 'spor' ? idmanAc() : harcamaAc();
  else if (d.tik) yapTik(d.tik);
  else if (d.yapac) { yapAcik = d.yapac; yapCiz(); const g = $('yapDuzen'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }
  else if (d.yapsil) { yapAcik = null; await sil(yapBul(d.yapsil)); }
  else if (d.kat) harcamaMod ? katPanelAc(d.kat) : harcamaKaydet(d.kat);
  else if (b.id === 'harcamaModu') harcamaModDegis();
  else if (b.id === 'idmanModu') idmanModDegis();
  else if (b.id === 'rutinIkonu') rutinMenu($('rutinIkonlar').hidden);
  else if (d.sporikon) rutinIkonSec(d.sporikon);
  else if (b.id === 'yeniKat') katPanelAc();
  else if (b.id === 'katSil') katKaldir();
  else if (b.id === 'katOnizle') ikonMenu($('ikonlar').hidden);
  else if (d.ikon) ikonSec(d.ikon);
  else if (b.id === 'harcamaSil') { const x = harcama.x; $('harcamaD').close(); await sil(x); }
  else if (d.rutin) { const x = rutinler()[Number(d.rutin)]; idmanMod ? idmanAdim('duzen', x) : x.hacim ? idmanAdim('puan', x) : idmanAdim('yeni', x); }
  else if (d.adim) idmanAdim(d.adim);
  else if (b.id === 'rutinKaldir') rutinKaldir();
  else if (d.hacim) { for (const q of b.parentNode.children) q.setAttribute('aria-pressed', q === b); $('rutinHata').hidden = true; rutinIkonCiz(); }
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
// Gece yarısı geçince gün değişir: uygulama öne gelince ya da açık dururken. Yazı yazılırken, pencere açıkken ya da parmak ekrandayken beklenir.
const gunDegisti = () => { if (anahtar(new Date()) === bugun) return; const eski = bugun; bugun = anahtar(new Date()); if (secili === eski) secili = bugun; yenile(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { diyetSakla(); if (yedekZ) yedekle().catch(() => {}); } else gunDegisti(); });
let dokunuyor = false; for (const o of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(o, () => { dokunuyor = o === 'pointerdown'; }, true);
setInterval(() => { if (!document.hidden && !dokunuyor && !document.querySelector('dialog[open],#puanPop') && !document.activeElement?.matches?.('textarea')) gunDegisti(); }, 20000);

/* ───────── Açılış ───────── */
async function yukle() {
  kayitlar = await islem('kayit', 'readonly', t => t.objectStore('kayit').getAll());
  const cevrilen = kayitlar.map(turCevir).filter(Boolean);
  if (cevrilen.length) {
    await islem('kayit', 'readwrite', t => { for (const x of cevrilen) t.objectStore('kayit').put(x); });
    const m = new Map(cevrilen.map(x => [x.id, x])); kayitlar = kayitlar.map(x => m.get(x.id) || x);
    const var_ = new Set(kayitlar.filter(x => x.tur === 'rutin').map(rutinAnahtar)), yeni = new Map(cevrilen.filter(x => x.tur === 'spor' && x.hacim === 'Açık hava' && !var_.has(rutinAnahtar(x)) && !addanIkon(x.ne)).map(x => [rutinAnahtar(x), { id: yeniId(), gun: x.gun, ts: x.ts, tur: 'rutin', ne: x.ne.trim(), hacim: x.hacim, ikon: 'kosu', kaldirildi: false }]));
    if (yeni.size) { await islem('kayit', 'readwrite', t => { for (const x of yeni.values()) t.objectStore('kayit').put(x); }); kayitlar.push(...yeni.values()); }
  }
  yonlen();
}
(async () => {
  try {
    klasor = await ayarOku('klasor') || null; cihaz = await ayarOku('cihaz');
    if (!cihaz) { cihaz = Math.random().toString(36).slice(2, 6); await ayarYaz('cihaz', cihaz); }
    izin = klasor ? await klasor.queryPermission({ mode: 'readwrite' }) : null;
    sonYedek = await ayarOku('sonYedek') || 0; sonDegisim = await ayarOku('sonDegisim') || 0; azGrafik = await ayarOku('azGrafik') === 'sutun' ? 'sutun' : 'pasta'; azGrafikZaman = await ayarOku('azGrafikZaman') === 'cizgi' ? 'cizgi' : 'sutun'; azGrafikDiyet = await ayarOku('azGrafikDiyet') === 'sutun' ? 'sutun' : 'cizgi';
    await yukle(); yedekHatirlat();
  } catch { await yonlen(); $('uyari').hidden = false; $('uyari').textContent = 'Bu pencerede veri saklanamıyor.'; }
  if (!onizleme && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}