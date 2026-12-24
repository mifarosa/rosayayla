# Mağaza metinleri

Google Play ve App Store için Türkçe metinler. Karakter sınırları her dosyanın başında yazılı;
`node check-lengths.mjs` ile kontrol edilir.

| Dosya                   | Nereye                                                                     |
| ----------------------- | -------------------------------------------------------------------------- |
| `title.txt`             | Play: Uygulama adı (30) · App Store: Name (30)                             |
| `subtitle.txt`          | App Store: Subtitle (30)                                                   |
| `short-description.txt` | Play: Kısa açıklama (80)                                                   |
| `full-description.txt`  | Play: Tam açıklama (4000) · App Store: Description (4000)                  |
| `promotional-text.txt`  | App Store: Promotional Text (170)                                          |
| `keywords.txt`          | App Store: Keywords (100, virgülle ayrılmış)                               |
| `release-notes.txt`     | Play: Sürüm notları (500) · App Store: What's New (4000)                   |
| `privacy-policy.md`     | Gizlilik politikası; web'de `https://rosayayla.mifarosa.com/gizlilik.html` |

Kategori önerisi: Oyunlar → Strateji (ikincil: Masa oyunu). Yaş sınırı: Play'de "Hedef kitle"
13+ seç (reklam olduğu için 13 yaş altını hedefleme; çocuk hedefleyen uygulamalar Aileler
politikasına girer), App Store'da 9+ ya da 12+ (şiddet ve uygulama içi satın alma yok; reklam
var, reklam içeriği uygulamada "PG" ile sınırlı). Ekran görüntüleri: web sürümünden telefon boyutunda alınabilir
(`apps/client` → `pnpm build:web`, tarayıcıda 1080×1920 / 1290×2796).
