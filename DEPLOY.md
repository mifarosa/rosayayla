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
