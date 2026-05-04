# Firma Takip Pro - JSON Dataset Yönetimi Güncellemesi

Bu sürümde JSON verilerinin üst üste binmesini engelleyen dataset/liste yönetimi eklendi.

## Yeni Özellikler

- Yeni JSON Yükle: Her JSON dosyasını ayrı bir liste olarak içe aktarır.
- Aktif Listeye Ekle: Seçili JSON listesinin üstüne veri ekler.
- Aktif JSON Listesi: Yüklenen farklı JSON listeleri arasında geçiş sağlar.
- Tüm JSON Verilerini Temizle: Tüm listeleri ve kayıtları sıfırlar.
- Eski veri uyumluluğu: Önceki `{ lastId, companies }` yapısı otomatik olarak yeni yapıya taşınır.

## Kurulum

```bash
npm install
npm start
```

## Windows Build

```bash
npm run build:win
```

## Dosya Yerleşimi

Güncellenen uygulama dosyaları `src/` klasöründedir:

```text
src/main.js
src/preload.js
src/renderer.js
src/index.html
src/styles.css
```
