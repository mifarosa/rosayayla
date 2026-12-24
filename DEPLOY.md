# RosaYayla — Yayına alma rehberi

Bu dosya, sunucuya ve mağazalara erişimi olmayan geliştiricinin (Claude) yapamadığı, senin elle
yapman gereken adımları **sırasıyla** anlatır. Hiçbir gizli değer (şifre, SSH anahtarı, token) repoya
girmez; hepsi GitHub Secrets'a eklenir.

## Mimari özet

```
tarayıcı / uygulama ──HTTPS──► Caddy (80/443, otomatik sertifika)
                                ├─ /            → /opt/rosayayla/web   (PWA statik dosyalar)
                                ├─ /ws/*        → 127.0.0.1:2567       (oyun sunucusu, WebSocket dahil)
                                └─ /health      → 127.0.0.1:2567
oyun sunucusu: systemd "rosayayla" servisi, Node 22, SQLite: /var/lib/rosayayla/rosayayla.sqlite
```

`deploy/` klasörü:

| Dosya               | Görevi                                                                     |
| ------------------- | -------------------------------------------------------------------------- |
| `Caddyfile`         | Alan adı, HTTPS, statik dosyalar, `/ws` ve `/health` yönlendirmesi         |
| `rosayayla.service` | systemd birimi (ayrı kullanıcı, bellek sınırı, sertleştirme)               |
| `install.sh`        | Tek seferlik kurulum: Node, pnpm, Caddy, swap, iptables 80/443, kullanıcı  |
| `update.sh`         | Her sürümde: dosyaları yerleştir, bağımlılık, yeniden başlat, sağlık testi |

GitHub Actions (`.github/workflows/deploy.yml`) `main` dalına her push'ta: test → web + sunucu
derlemesi → `rsync` ile sunucuya yükleme → `update.sh` → `https://<alan adı>/health` kontrolü.
İlk çalıştırmada `update.sh`, `install.sh`'ı kendisi çalıştırır; sunucuda elle komut yazman gerekmez
(SSH kullanıcısının şifresiz `sudo` yetkisi olmalı — Oracle'ın `ubuntu` kullanıcısında varsayılan olarak var).

## 1. DNS kaydı

`mifarosa.com` alan adını yönettiğin DNS panelinde:

| Tür | Ad          | Değer                         | TTL |
| --- | ----------- | ----------------------------- | --- |
| A   | `rosayayla` | Oracle sunucunun genel IPv4'ü | 300 |

Kontrol: `nslookup rosayayla.mifarosa.com` sunucu IP'sini göstermeli. (Cloudflare kullanıyorsan
kaydı ilk sertifika alınana kadar "DNS only" / gri bulut yap.)

## 2. Oracle Cloud ağ izinleri

Oracle konsolu → Networking → Virtual Cloud Networks → sunucunun VCN'i → Subnet → Security List
→ **Add Ingress Rules**:

| Kaynak CIDR | Protokol | Hedef port                 |
| ----------- | -------- | -------------------------- |
| `0.0.0.0/0` | TCP      | 80                         |
| `0.0.0.0/0` | TCP      | 443                        |
| `0.0.0.0/0` | UDP      | 443 (isteğe bağlı, HTTP/3) |

Sunucunun kendi `iptables` kurallarını `install.sh` açar.

## 3. Deploy için SSH anahtarı

Kendi bilgisayarında (sunucuda değil):

```bash
ssh-keygen -t ed25519 -N "" -C "github-deploy-rosayayla" -f rosayayla_deploy
```

Açık anahtarı sunucuya ekle (şu an sunucuya nasıl giriyorsan o anahtarla):

```bash
ssh-copy-id -i rosayayla_deploy.pub ubuntu@SUNUCU_IP
```

Sunucunun parmak izini al:

```bash
ssh-keyscan -H SUNUCU_IP
```

## 4. GitHub Secrets'a eklenecekler

Repo → Settings → Secrets and variables → Actions → **New repository secret**:

| Secret adı        | Değer                                                                     | Zorunlu |
| ----------------- | ------------------------------------------------------------------------- | ------- |
| `SSH_HOST`        | Sunucunun genel IP'si (ya da `rosayayla.mifarosa.com`)                    | evet    |
| `SSH_USER`        | SSH kullanıcısı, genelde `ubuntu`                                         | evet    |
| `SSH_PRIVATE_KEY` | `rosayayla_deploy` dosyasının **tüm** içeriği (BEGIN/END satırları dahil) | evet    |
| `SSH_KNOWN_HOSTS` | `ssh-keyscan -H SUNUCU_IP` çıktısının tamamı                              | evet    |
| `SSH_PORT`        | SSH portu 22 değilse                                                      | hayır   |

İsteğe bağlı **Variable** (Secrets yanındaki "Variables" sekmesi):

| Variable adı | Değer                               |
| ------------ | ----------------------------------- |
| `DOMAIN`     | Varsayılan `rosayayla.mifarosa.com` |

Mobil uygulama derlemesi için (Aşama 5, bkz. aşağıda) ek olarak:

| Secret adı   | Değer                                                          | Zorunlu                                         |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------- |
| `EXPO_TOKEN` | expo.dev → Account settings → Access tokens'tan üretilen token | yalnızca EAS'i Actions'tan çalıştırmak istersen |

Secrets eksikse deploy iş akışı hata vermez, "secrets not configured" notuyla atlanır.

## 5. İlk yayın

1. Bu daldaki işi `main`'e birleştir (ya da Actions → **Deploy** → "Run workflow").
2. İş akışı bitince `https://rosayayla.mifarosa.com` açılmalı, `https://rosayayla.mifarosa.com/health`
   `{"ok":true,...}` döndürmeli.
3. Sertifika ilk istekte birkaç saniyede alınır. DNS yayılmadıysa son adım ("Public health check")
   kırmızı olabilir; DNS oturunca iş akışını yeniden çalıştır.

### Elle kurulum (Actions kullanmadan)

```bash
# kendi bilgisayarında, repo kökünde
pnpm install
EXPO_OFFLINE=1 pnpm --filter @rosayayla/client build:web
pnpm --filter @rosayayla/server build
mkdir -p release && cp -r apps/client/dist release/web && cp -r apps/server/dist release/server && cp -r deploy release/deploy
rsync -az --delete release/ ubuntu@SUNUCU_IP:rosayayla/
ssh ubuntu@SUNUCU_IP "bash ~/rosayayla/deploy/update.sh"
```

## 6. İşletme

| İş                | Komut (sunucuda)                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| Sunucu logları    | `journalctl -u rosayayla -f`                                                                                 |
| Caddy logları     | `sudo tail -f /var/log/caddy/rosayayla.log`, `journalctl -u caddy`                                           |
| Yeniden başlat    | `sudo systemctl restart rosayayla`                                                                           |
| Durum / bellek    | `systemctl status rosayayla`, `curl localhost:2567/health`                                                   |
| Ayar değiştir     | `/etc/rosayayla/server.env` (ör. `TURN_SECONDS=120`), sonra restart                                          |
| Veritabanı yedeği | `sudo sqlite3 /var/lib/rosayayla/rosayayla.sqlite ".backup /tmp/rosayayla.bak"` (`sudo apt install sqlite3`) |
| Eski sürüme dön   | Actions → Deploy → "Run workflow" ile eski bir commit/etiket seç                                             |

Sunucu yeniden başlarken süren oyunlar kaybolmaz: her tur sonunda SQLite'a yazılır, oyuncular
aynı oda koduyla (ya da uygulama otomatik yeniden bağlanırken) kaldıkları yerden devam eder.

Ayarlanabilir ortam değişkenleri: `TURN_SECONDS` (90), `RECONNECT_SECONDS` (120), `BOT_DELAY_MS` (900),
`EMPTY_ROOM_SECONDS` (300), `CREATE_PER_MINUTE` (10), `MESSAGES_PER_SECOND` (20), `LOG_LEVEL` (info).

## 7. Mobil uygulama (Android ve iOS)

Uygulama kimliği her iki platformda `com.mifarosa.rosayayla`. Yapılandırma `apps/client/app.config.ts`,
derleme profilleri `apps/client/eas.json`, mağaza metinleri `store/` klasöründe.

| Profil        | Ne üretir                                         | Online sunucu                        |
| ------------- | ------------------------------------------------- | ------------------------------------ |
| `development` | Geliştirme istemcisi (Android APK, iOS simülatör) | `http://localhost:2567` (geliştirme) |
| `preview`     | Test için dağıtılabilir APK / iOS ad-hoc          | `https://rosayayla.mifarosa.com/ws`  |
| `production`  | Mağaza paketi (Android AAB, iOS IPA)              | `https://rosayayla.mifarosa.com/ws`  |

### 7.1 Expo / EAS hesabı

1. <https://expo.dev> üzerinden ücretsiz hesap aç.
2. Bilgisayarında: `npm install -g eas-cli`, sonra `eas login`.
3. `cd apps/client && eas init` — Expo projesi oluşturur ve bir **project ID** verir. Bu ID gizli
   değildir; `EAS_PROJECT_ID` ortam değişkeni olarak verilir. En kolayı `eas.json` içinde `base.env`'e
   `"EAS_PROJECT_ID": "<id>"` satırını eklemek (ve hesabın bir organizasyonsa `"EXPO_OWNER": "<ad>"`).
   `eas init` `app.json`'a yazmaya çalışırsa: bu projede yapılandırma `app.config.ts`'te, ID'yi oraya
   değil ortam değişkenine ver.
4. Deneme APK'sı: `eas build --profile preview --platform android` — bittiğinde verilen bağlantıyla
   telefona kur.
5. (İsteğe bağlı) Derlemeleri GitHub Actions'tan tetiklemek istersen expo.dev → Account settings →
   Access tokens'tan token üret ve `EXPO_TOKEN` adıyla GitHub Secrets'a ekle. (Bu repoda böyle bir
   iş akışı yok; elle `eas build` yeterli.)

### 7.2 Google Play Console

1. <https://play.google.com/console> → geliştirici hesabı (tek seferlik 25 USD, kimlik doğrulama).
2. **Uygulama oluştur**: ad `RosaYayla`, varsayılan dil Türkçe, tür Oyun, ücretsiz.
3. Mağaza girişi: `store/title.txt`, `store/short-description.txt`, `store/full-description.txt`;
   simge 512×512 (`apps/client/public/icons/icon-512.png`), öne çıkan görsel 1024×500 ve en az 2 ekran
   görüntüsü.
4. Uygulama içeriği: gizlilik politikası URL'si `https://rosayayla.mifarosa.com/gizlilik.html`,
   **reklam var**, içerik derecelendirme anketi (şiddet yok), hedef kitle 13+, veri güvenliği formu:
   takma ad ve oyun verisi "uygulama işlevselliği" amacıyla toplanır; ayrıca AdMob için "Cihaz veya
   diğer kimlikler" (reklam kimliği) ve "Uygulama etkinliği", amaç "Reklam veya pazarlama", Google ile
   paylaşılır. Uygulama `AD_ID` iznini AdMob üzerinden zaten bildirir.
5. İlk paket: `eas build --profile production --platform android`, çıkan `.aab`'yi **Dahili test**
   kanalına elle yükle (Play ilk yüklemenin elle yapılmasını ister).
6. Sonraki sürümler için otomatik gönderim istersen: Play Console → Kurulum → API erişimi → hizmet
   hesabı oluştur, JSON anahtarını indir; bu dosya **gizlidir**, repoya koyma. `eas credentials` ile
   EAS'e yükle ya da `eas submit --platform android --profile production` sorduğunda yolunu ver.
   (`eas.json` → `submit.production.android`: dahili test kanalı, taslak.)

### 7.3 App Store Connect

1. <https://developer.apple.com/programs/> → Apple Developer Program üyeliği (yıllık 99 USD).
2. <https://appstoreconnect.apple.com> → Uygulamalarım → **+** → Yeni uygulama: platform iOS, ad
   `RosaYayla`, birincil dil Türkçe, paket kimliği `com.mifarosa.rosayayla` (yoksa
   developer.apple.com → Identifiers'ta oluştur ya da `eas build` sırasında EAS'in oluşturmasına izin
   ver), SKU `rosayayla`.
3. `eas build --profile production --platform ios` — EAS, Apple hesabınla giriş yapıp sertifika ve
   profil oluşturmayı önerir; kabul et (şifre ve iki adımlı doğrulama yalnızca kendi terminalinde
   girilir, hiçbir yere yazılmaz).
4. `eas submit --platform ios --profile production` ile TestFlight'a gönder.
5. Mağaza sayfası: `store/title.txt`, `store/subtitle.txt`, `store/promotional-text.txt`,
   `store/full-description.txt`, `store/keywords.txt`; gizlilik politikası URL'si yukarıdaki; uygulama
   gizliliği: "Kullanıcı içeriği / Oyun içeriği — uygulama işlevselliği, kimlikle ilişkilendirilmez";
   AdMob için "Tanımlayıcılar → Cihaz kimliği", "Kullanım verileri → Reklam verileri", "Konum →
   Yaklaşık konum (IP)" — üçüncü taraf reklamcılık, **izleme için kullanılır**; yaş derecelendirmesi
   9+ ya da 12+; şifreleme sorusu: hayır (`ITSAppUsesNonExemptEncryption: false`
   zaten ayarlı). Ekran görüntüleri: 6,9" (1290×2796) ve 13" iPad.

### 7.3a Reklamlar (Google AdMob)

Reklam yalnızca iOS ve Android uygulamasında var, web sürümünde yok. Yerleşim: menü ekranlarının
(ana menü, oyun kurulumu, kurallar, online, sonuç) altında uyarlanabilir şerit; bitmiş bir oyunun
sonuç ekranından çıkarken tam ekran reklam (ilk biten oyun reklamsız, iki tam ekran reklam arası en
az 5 dakika). Oyun sırasında hiç reklam yok. Kurallar `apps/client/src/ads/policy.ts`'te.

1. <https://admob.google.com> → hesap aç (ödeme ve vergi bilgileri AdMob'da girilir).
2. **Uygulamalar → Uygulama ekle**: iOS ve Android için ayrı ayrı `RosaYayla`. Her biri bir
   **uygulama kimliği** verir (`ca-app-pub-…~…`).
3. Her uygulamada iki **reklam birimi** oluştur: "Banner" ve "Geçiş reklamı (Interstitial)". Her
   biri `ca-app-pub-…/…` biçiminde bir kimlik verir.
4. **Gizlilik ve mesajlar**: GDPR mesajı oluştur (Avrupa için zorunlu) ve iOS için "IDFA açıklama
   mesajı"nı aç; uygulama bu mesajları açılışta kendisi gösterir.
5. Bu kimlikler gizli değildir (uygulamanın içinde yer alırlar). EAS'te `production` ortamına
   değişken olarak ekle (expo.dev → proje → Environment variables, ya da
   `eas env:create --environment production`):

   | Değişken                                 | Değer                          |
   | ---------------------------------------- | ------------------------------ |
   | `ADMOB_ANDROID_APP_ID`                   | Android uygulama kimliği (`~`) |
   | `ADMOB_IOS_APP_ID`                       | iOS uygulama kimliği (`~`)     |
   | `EXPO_PUBLIC_ADMOB_ANDROID_BANNER`       | Android banner birimi (`/`)    |
   | `EXPO_PUBLIC_ADMOB_ANDROID_INTERSTITIAL` | Android geçiş birimi (`/`)     |
   | `EXPO_PUBLIC_ADMOB_IOS_BANNER`           | iOS banner birimi (`/`)        |
   | `EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL`     | iOS geçiş birimi (`/`)         |

   Bunlar yoksa geliştirme ve `preview` derlemeleri Google'ın test reklamlarını gösterir; bir
   `production` derlemesi reklamsız çıkar (derleme günlüğünde uyarı görünür).

6. **app-ads.txt**: AdMob → Uygulamalar → app-ads.txt'deki satırı
   `apps/client/public/app-ads.txt` dosyasına koy ve mağaza sayfasındaki geliştirici web sitesi
   olarak `https://rosayayla.mifarosa.com` ver; dosya sitenin kökünde yayınlanır.
7. Kendi telefonunda gerçek reklamlara tıklama (hesap kapatılabilir). Test için `preview` derlemesi
   kullan ya da AdMob'da cihazını test cihazı olarak ekle.

### 7.4 Sürüm yükseltme

Mağaza sürüm numarası `app.config.ts` → `VERSION`. Derleme numaraları (`versionCode`/`buildNumber`)
EAS tarafından uzakta tutulur ve `production` profilinde otomatik artar.
