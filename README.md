# Günler

Tamamen telefonda çalışan kişisel takvim: diyet, spor, gider.

## Telefona kurma (GitHub Pages)

1. GitHub'da yeni bir **public** depo aç (ücretsiz hesapta Pages için public gerekir). Depoda yalnızca kod durur, kayıtların oraya gitmez.
2. Bu klasördeki bütün dosyaları deponun köküne yükle.
3. **Settings > Pages > Deploy from a branch > main / (root)** seçip kaydet.
4. Birkaç dakika sonra `https://KULLANICI.github.io/DEPO/` adresini telefonda Chrome ile aç.
5. Chrome menüsünden **Ana ekrana ekle > Yükle** de.
6. Uygulamada sağ üstteki düğmeden yedek klasörünü seç.

Kayıtlar siteye bağlıdır: adres değişirse önce yedek al, yeni adreste geri yükle.

## Bilgisayarda deneme

`python3 -m http.server 8000`, ardından `http://localhost:8000`

## Dosyalar

- `app.js`: bütün mantık. Yeni bir takip alanı için en üstteki `TURLER` nesnesinden başla.
- `style.css`: görünüm ve renkler.
- `sw.js`: internetsiz çalışma. Dosyaları her değiştirdiğinde içindeki `SURUM` değerini artır, yoksa telefon eski sürümü gösterir.

## Yedek klasörünün yapısı

- `gunler-TARİH-CİHAZ.json`: o günün kayıtları, son 14 dosya saklanır
- `foto/`: fotoğraflar. Uygulamadan silinen fotoğraflar burada kalır.
