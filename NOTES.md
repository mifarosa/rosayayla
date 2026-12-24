# RosaYayla — Geliştirme notları

Bu dosya projenin canlı defteridir: mimari kararlar, yapılanlar, açık sorular,
bilinen sorunlar ve sıradaki adımlar. Her aşamanın sonunda güncellenir.

## Durum özeti

| Aşama | Konu                                              | Durum    |
| ----- | ------------------------------------------------- | -------- |
| 1     | game-core, botlar, simülasyon, testler            | ✅ tamam |
| 2     | Expo istemci, botlara karşı tek kişilik oyun, PWA | ✅ tamam |
| 3     | Colyseus sunucu                                   | ✅ tamam |
| 4     | Yayına alma (Caddy, systemd, GitHub Actions)      | ✅ tamam |
| 5     | Mobil mağaza hazırlığı                            | ✅ tamam |

**Kaldığım yer / sıradaki adım:** Beş aşama tamam. Sıradaki işler senin elinde (DEPLOY.md):
DNS, Oracle güvenlik listesi, GitHub Secrets, `main`'e birleştirme; mağaza hesapları. Kod tarafında
öneriler aşağıda "Sonraki adımlar"da.

## Monorepo

```
packages/game-core/   pure TypeScript rules engine, config, bots, simulation, locales
apps/client/          Expo app: web (PWA) + iOS + Android
apps/server/          Node + Colyseus authoritative multiplayer server
deploy/               Caddyfile, systemd units, scripts
```

- pnpm workspaces (`node-linker=hoisted`, Expo/Metro ile en sorunsuz düzen).
- TypeScript `strict`, Vitest, ESLint (flat config) + Prettier, GitHub Actions CI
  (`pnpm lint && pnpm typecheck && pnpm test`).
- `game-core` derlenmez; `main` doğrudan `src/index.ts`'i gösterir. Metro, Vitest ve
  tsx TypeScript'i doğrudan okur; sunucu üretim derlemesi esbuild ile tek dosyaya paketlenir.
- `game-core/tsconfig.json` yalnızca `lib: ES2022` ve `types: []` kullanır: DOM ya da Node
  API'si kullanılırsa typecheck kırılır (bağımsızlık garantisi). Node'a özgü simülasyon
  CLI'ı `packages/game-core/scripts/` altında, kütüphane girişinin dışında.

## game-core mimarisi

### API (saf fonksiyonlar)

```ts
createGame({ players: {id,name}[], mode: 'full'|'basic', seed, config?, board?: 'random'|'starter' }) => GameState
getLegalActions(stateOrView, playerId) => Action[]
applyAction(state, action) => { ok: true, state, events } | { ok: false, error }   // error = id, ör. 'cannotAfford'
getPlayerView(state, playerId | null) => PlayerView
getWaitingPlayers(stateOrView) => PlayerId[]     // kimden hamle bekleniyor
filterEventsForSeat(events, seat)                // olaylardaki gizli bilgiyi ayıklar
botDecide(kind, view, seed) => Action
simulateGame(opts) / summarize(results, mode)
```

- `applyAction` girdiyi asla değiştirmez: state'in değişebilir kısımlarını klonlar
  (config ve harita paylaşılır, değişmez kabul edilir), aksiyonu uygular, olayları döner.
- Hata kodları id'dir; Türkçe karşılıkları `locales/tr.ts` → `errors`.
- `getLegalActions` hem tam state hem `PlayerView` ile çalışır (botlar yalnızca görünümü görür,
  hile yapamaz). Oyuncular arası takas açık uçludur: listede yalnızca "herkese 1:1" teklifler
  yer alır, ama `applyAction` her geçerli teklifi kabul eder.

### State şeması (özet)

Tamamen düz JSON (sınıf/Map/Set yok). Önemli alanlar:

- `config` — çözümlenmiş tam config (state ile birlikte taşınır, kural kodu sadece buradan okur).
- `rng` — mulberry32 durumu (tek 32-bit tamsayı), `seed` — gizli.
- `hexes[]` `{terrain, number}`, `harbors[]` `{edge, type}`.
- `buildings[vertex]` `{owner, type: house|mansion|dairy} | null`, `paths[edge]` `seat | null`.
- `wolves[]` — kurtların bulunduğu arazi indeksleri (0. kurt kalıcı; Kurt Sürüsü'nde 2. eklenir).
- `players[]` `{id, name, resources, devCards, newDevCards, playedDevCards, playedDogs, freePathsTurn, freePathsSeason}`.
- `bank`, `devDeck` (gizli sıra), `eventDeck` (gizli sıra), `eventDiscard`.
- `phase: setup|roll|main|gameOver`, `setup {order, step, expect, lastHouse}`, `current`, `round`, `turn`, `dice`.
- `pending[]` — bekleyen kararlar: `discard`, `pick`, `moveWolf`, `placeFountain`.
  Baştaki ardışık `discard` (ya da `pick`) kalemleri paralel çözülebilir; diğerleri sırayla.
- `tradeOffer` — açık oyuncu teklifi (`from, give, get, to[], rejected[]`).
- `seasonState {index, season, event, blockedHexes, headman, imece[]}` (basic modda null).
- `awards {longestPath, strongestFold}`, `winner`.

Oyuncular dışarıda `PlayerId` (string) ile, state içinde koltuk indeksi (`Seat`) ile anılır.

### Action tipleri

`buildHouse{vertex}`, `buildPath{edge}`, `upgradeMansion{vertex}`, `upgradeDairy{vertex}`,
`buyDevCard`, `playDevCard{play}` (shepherdDog{hex,victim} | pickaxe | abundance{resources[2]} |
marketDay{resource}), `rollDice`, `discard{resources}`, `moveWolf{hex,victim}`,
`pickResource{resource}`, `bankTrade{give,get}`, `dairyTrade{get}`, `caravanTrade`,
`offerTrade{give,get,to[]}`, `respondTrade{accept}`, `cancelTrade`, `contributeImece{resource}`,
`placeFountain{hex}`, `endTurn`. Hepsi `player: PlayerId` taşır.

### Koordinat sistemi

- Sivri tepeli (pointy-top) altıgenler, axial `(q, r)`. Satır uzunlukları config'ten
  (`board.rowLengths`, varsayılan 3-4-5-6-5-4-3); komşu satırlar 1 farklı olmalı, satırlar ortalanır.
- Her köşe, tam olarak bir (belki harita dışı) altıgenin üst (`N`) ya da alt (`S`) köşesi olarak
  kanonik adlandırılır; köşe/kenar indeksleri bu sırayla üretilir ve `getTopology()` ile
  layout başına önbelleğe alınır (state'te saklanmaz, her zaman yeniden türetilebilir).
- Varsayılan harita: 30 arazi, 80 köşe, 109 kenar, 38 kıyı kenarı.
- Hanlar kıyı halkasına eşit aralıkla dizilir (köşe paylaşmazlar).

### Rastgelelik

Bütün rastgelelik state içindeki mulberry32'den gelir. Botlar kendi kararlarını
`hash(seed, step, seat)` ile türetilmiş ayrı bir RNG ile verir; böylece oyun RNG'sine
dokunmazlar ve tamamen deterministiktirler. Aynı seed + aynı hamleler = birebir aynı oyun (testli).

### Kural yorumları ve varsayımlar (config'ten ayarlanabilir)

- **Tur akışı:** zar atıldıktan sonra takas ve inşa serbestçe karışabilir (ayrı alt fazlar yok).
  Gelişim kartı zardan önce ya da sonra, turda en fazla 1 (`maxDevCardsPerTurn`).
- **Kurt:** kurt, bulunduğu araziden başka bir araziye (bozkır dahil) taşınmalı; komşu yapısı ve
  kartı olan bir rakip varsa birinden çalmak zorunludur.
- **Banka kıtlığı:** bankada her kaynaktan `bankPerResource = 24` kart var (30 araziye göre 19'dan
  artırıldı). Bir kaynak herkese ödenemiyorsa o kaynaktan kimse almaz; tek alıcı varsa kalan verilir.
- **Mandıra takası:** 2 koyun → koyun dışı 1 kaynak, kendi turunda (zar sonrası) sınırsız.
- **Peynir:** mandıraya komşu meranın her üretiminde (kurt/mevsim/olay engellemiyorsa) 2 seçim.
  Banka o an boşsa seçim düşer.
- **Kazma Kürek:** 2 bedava patika, yalnız o tur geçerli. **Gezgin Usta:** 1 bedava patika, mevsim sonuna kadar.
- **Bereketli Yağmur / Köy Çeşmesi +1:** yapı başına +1 (konak da +1 alır, 2 katlanmaz).
- **Mevsim çarpanı:** temel üretim × mevsim çarpanı (konak ilkbaharda merada 4 koyun).
- **Mevsim başlangıcı:** turlar 0. koltukla başlar; her 2 turda (8 tur ≈ bir yıl) mevsim değişir.
  Mevsim başı etkileri (olay kartı, Bahar Şenliği seçimleri, Ağır Kış ödemeleri, Düğün…) yeni
  turun ilk oyuncusunun zarından önce çözülür.
- **Olay çekme yöntemi:** destenin üstünden başlanır ve mevsime uyan ilk kart açılır; uymayan
  kartlar destede yerlerini korur. Destede uyan kart yoksa atılanlar desteye karıştırılıp yeniden
  aranır; yine yoksa o mevsim olay yok. En fazla çeşme sayısına ulaşıldıysa İmece "uymaz" sayılır.
- **Kurt Sürüsü:** 7 gelince önce 0. kurt, sonra 2. kurt taşınır (aynı araziye konamaz), iki ayrı
  çalma. Çoban Köpeği yalnız 0. kurdu taşır. Mevsim bitince 2. kurt kalkar.
- **Ağır Kış:** buğdayı olan 1 buğday öder; olmayan ama kartı olan istediği 1 kartı atar.
- **Düğün:** "sırası önce gelen" = o anki turun ilk oyuncusundan başlayan oturma sırası.
  Verenler: görünür puanı en yüksek 2 oyuncu; eşitlikte elinde çok kart olan, sonra oturma sırası.
- **Muhtar:** her turunun başında (zardan önce) 1 seçim; bankayla 2:1 (hanlardan iyi değilse).
- **İmece:** katkı kendi turunda (zar sonrası), birer birer, bankaya gider. Mevsim sonunda ≥2 veren
  varsa çeşme kurulur; yeri katkıcılar arasında görünür puanı en düşük olan seçer.
- **Kazanma:** yalnız kendi sırasında, her aksiyondan sonra ve tur başında kontrol edilir; puan
  kartları alındığı an sayılır.
- **Takas teklif sınırı:** turda en fazla 3 teklif (`maxTradeOffersPerTurn`), spam'e karşı.
- **Teklif sırasında:** teklif açıkken sıradaki oyuncu yalnızca teklifi geri çekebilir;
  hedefler kabul/ret verir; ilk kabul eden takası yapar.

## Botlar

`packages/game-core/src/bots/`: tek bir parametreli sezgisel karar fonksiyonu + profiller.

| Bot            | Açıklama                                                                     |
| -------------- | ---------------------------------------------------------------------------- |
| `random`       | Yasal aksiyonlardan rastgele (inşaya ağırlıklı)                              |
| `greedy`       | En çok puan/üretim getiren inşaat, hedefe doğru banka/han/oyuncu takası      |
| `dairyFocused` | Mera/koyun ağırlıklı yerleşim, mandırayı tercih eder                         |
| `easy`         | %30 gürültü, zayıf yerleşim, teklif yapmaz, rastgele cevap verir             |
| `normal`       | `greedy` + az gürültü, ilk 3 yerden birini seçer                             |
| `hard`         | En iyi yerleşim, sıkı takas cevabı (lideri beslemez), En Uzun Patika peşinde |

Botlar teklif yapar (fazlalıktan 1 → eksikten 1) ve gelen tekliflere hedef eksiklerine göre cevap verir.

## Simülasyon

```bash
pnpm sim --games 5000 --players 4 --mode full --bots greedy,greedy,dairyFocused,greedy [--rotate] [--config '{"winPoints":12}'] [--board starter] [--seed x] [--workers 4]
```

Worker thread'lerle paralel; 4 çekirdekte 5000 oyun ≈ 33 sn. Çıktı terminale ve
`sim-results/*.json` dosyasına yazılır. `--rotate` botların oturma yerini her oyunda kaydırır
(strateji etkisini koltuk etkisinden ayırmak için).

## Aşama 1 raporu — simülasyon ve denge gözlemleri

Ölçümler (her biri 2000–5000 oyun, varsayılan config):

| Senaryo                                     | Ort. tur             | Kazanma oranı                                     |
| ------------------------------------------- | -------------------- | ------------------------------------------------- |
| full, 4×greedy                              | 11.9 (p10 9, p90 16) | koltuk 1: **33.6%**, 2: 23.3%, 3: 22.0%, 4: 21.2% |
| full, 3×greedy + dairyFocused (döndürmeli)  | 11.6                 | dairyFocused **48.7%**, greedy 17.1%              |
| basic, 3×greedy + dairyFocused (döndürmeli) | 11.2                 | dairyFocused **63.0%**; koltuklar ≈ %25 eşit      |
| full, easy/normal/hard/normal (döndürmeli)  | 11.4                 | easy 12.6%, normal 23.1%, hard 41.3%              |
| full, peynir = 1 seçim                      | 13.1                 | dairyFocused 33.0%, greedy 22.4%                  |
| full, 4×greedy, winPoints = 12              | 14.0                 | koltuk 1: 33.8%                                   |
| full, 3 oyuncu, 2×greedy + dairyFocused     | 14.5                 | dairyFocused 52.5%                                |
| full, olaylar kapalı (4×greedy)             | 11.8                 | koltuk 1: 27.6%                                   |

Kaynak üretimi (oyun başına ort., full): kereste 37.6, kerpiç 37.8, koyun 40.3, buğday 37.7,
bakır 34.5; ayrıca peynirden ≈29 bedava seçim. Mevsim başına üretim: ortalama 16.2/tur; Ağır Kış
7.2 (kış zaten 3 araziyi durduruyor), Bahar Şenliği/Bereketli Yağmur ≈21, Kuraklık ≈16.

**Gözlemler**

1. **Mandıra çok güçlü.** Mandıra odaklı strateji, 3 açgözlü rakibe karşı %49 (full) / %63 (basic)
   kazanıyor (adil pay %25). Sebep peynir: meranın her üretiminde 2 bedava seçim, ilkbaharda mera
   2 kat ürettiği için daha da güçlü. Peyniri 1 seçime düşürünce oran %33'e iniyor; hâlâ biraz
   üstün ama makul. → **Öneri:** `dairy.cheesePicks = 1` (ya da mandıra puanını 0'a indirmek).
   "Mandıra seçilmeye değer mi?" — şu haliyle fazlasıyla evet; açgözlü botlar bile ~1 mandıra kuruyor.
2. **Oyun kısa.** Botlar 10 puana ortalama 11–12 turda (≈48 oyuncu sırası) ulaşıyor. Büyük harita
   ve mevsim çarpanları bol kaynak üretiyor. İnsanlar daha yavaş oynar ama 10 puan bu harita için
   düşük kalıyor. → **Öneri:** `winPoints = 12` (14 tur civarı; 3 tam yıl) ya da peynir düzeltmesiyle
   birlikte 11.
3. **Full modda 1. koltuk avantajı** (%33.6). Basic modda yok; olaylar kapatılınca %27.6'ya iniyor.
   Mevsim başı etkileri (Bahar Şenliği, Gezgin Usta, Muhtar seçimi, İmece) ve kışın ucuz yapılar
   her zaman önce 1. koltuğa yarıyor. → **Öneri:** mevsimi "tur" yerine "oyuncu sırası" sayısıyla
   değiştirmek ya da her yeni mevsimi bir önceki mevsimi bitirenin solundaki oyuncuyla başlatmak.
   (Kodda değiştirmedim; karar gerekiyor.)
4. **Zorluklar ayrışıyor:** easy < normal < hard net sıralı (12.6 / 23.1 / 41.3).
5. **En Güçlü Ağıl** nadiren veriliyor (%5–25 oyun); 14 Çoban Köpeği var ama oyun kısa sürdüğü için
   az kart alınıyor. Oyun uzarsa doğal olarak artar.
6. **Olay kartları:** Düğün ve Muhtar zayıf oyuncuya yardım ediyor ama kazandırmıyor (yararlananın
   kazanma oranı %18–25). Ağır Kış ekonomiyi en çok yavaşlatan kart.

## İstemci mimarisi (Aşama 2)

- Expo SDK 58, Expo Router (rotalar `apps/client/src/app/`), react-native-svg, Reanimated 4,
  Zustand, AsyncStorage. Web çıktısı `output: single`; `scripts/pwa.mjs` manifest/meta ekler ve
  Workbox ile `sw.js` üretir (`/ws`, `/health`, `/api` hariç her şey önbellekte → çevrimdışı tek kişilik).
- `GameController` arayüzü (`src/game/controller.ts`): ekran yalnızca `view`, `dispatch`, `log`
  vb. görür. Tek kişilik sürüm `localGame.ts` (zustand store, bot zamanlayıcı, otomatik kayıt
  `rosayayla.save.v1`); Aşama 3'te online sürüm aynı arayüzü uygular.
- Tahta: tek SVG; kaydırma/yakınlaştırma/dokunma RN `PanResponder` + `Animated` transform ile
  (gesture-handler 3'ün eski API'si kaldırıldığı için). Dokunma hedefi `geometry.ts` ters dönüşümü
  ve `nearestTarget` ile bulunur. Web'de test kancası: `globalThis.__rosaBoardTargets()`.
- Tüm görseller (logo, ikonlar, arazi motifleri, kaynak glifleri, kurt, çeşme) elle yazılmış SVG.
  PNG ikonlar `scripts/make-icons.mjs` ile `assets/logo.svg`'den üretilir.
- **Temalar (23.12.2026):** Ayarlar → Görünüm'den seçilen üç tema: `kilim`, `tabletop`
  (Masa üstü, varsayılan) ve `night` (Gece yaylası). Seçim `rosayayla.settings.v1` içinde `theme`
  olarak saklanır.
  - `src/theme/themes.ts`: her temanın anlamsal paleti (`c.bg`, `c.panel`, `c.ink`, `c.primary`…),
    arazi/kaynak/oyuncu renkleri, fontları ve köşe yarıçapı. Eski `theme/colors.ts` kaldırıldı.
  - `useTheme()` etkin temayı verir; `makeStyles(t => ({…}))` her tema için bir kez
    `StyleSheet` üretip önbelleğe alır. Arayüz parçaları için `useUiStyles()` (`ui.tsx`).
  - `components/Text.tsx`: RN `Text` yerine kullanılır; `fontWeight`'i temanın font ailesine
    çevirir (`display` başlık fontu). Fontlar `@expo-google-fonts` (Rubik, Nunito + Fraunces,
    Outfit), `_layout.tsx` içinde `useFonts` ile yüklenir; yüklenene kadar boş ekran.
  - Tahta çizimi `components/board/skins.tsx`: tema başına deniz/arka plan, karo, sayı pulu,
    liman ve kurt. Karolar S=33 yarıçaplı yerel kutuda çizilir, `K = UNIT/S` ile ölçeklenir.
    Dokunma/yakınlaştırma kodu temadan bağımsız.
  - Oyun ekranı (24.12.2026, tek elle dikey oyun için yeniden düzenlendi):
    - Üst: mevsim çubuğu (kayıt butonu `open-log`) ve tüm temalarda aynı yükseklikte (~54 px)
      oyuncu çipleri (`player-<seat>`): baş harf, ad, `puan/winPoints`, eldeki kart sayısı;
      ödül/bot/muhtar simgeleri yalnızca geçerliyse. Sırası gelen oyuncunun çipi renkli çerçeveli.
    - Tahta arada kalan tüm alanı alır (iPhone 13'te ~300 → ~370 px; köşe hedefleri arası en
      az 19–23 → 28 px). Son hamle tahtanın altında 3 sn'lik bir balonda (`last-move`).
    - Alt panel (`ActionPanel`): durum satırı (zar + `status` + sağda ana buton), el (`hand`,
      kaynak değişince `+N`/`−N` rozeti), araç satırı. Ana buton zar atılabiliyorsa `roll`
      (arkasında nabız gibi atan hale), kendi ana turunda `end-turn`; kurulumda ve rakip
      turunda gizli.
    - Araç satırı: tek dokunuşla inşa `build-path|house|mansion|dairy` (oyuncu renginde parça +
      maliyet; tekrar dokununca iptal), `trade`, `cards`. "Kart al" (`build-devCard`) Kartlar
      penceresinde. Eski İnşa penceresi kaldırıldı; maliyetler `dialogs.tsx` → `buildOptions`.
  - Web'de `accessibilityState` HTML'e yansımıyor; seçim durumları için `aria-checked` kullan.
- **Reklamlar (24.12.2026):** `react-native-google-mobile-ads` (AdMob), yalnızca iOS/Android.
  - `src/ads/`: `index.ts`/`AdBanner.tsx`/`units.ts` web taslakları (hiçbir şey yüklemez, SDK web
    paketine girmez); `*.native.ts(x)` gerçek kod. `policy.ts` saf sıklık kuralları (testli),
    `store.ts` geçmişi `rosayayla.ads.v1` anahtarında tutar.
  - Açılışta `_layout.tsx` → `startAds()`: UMP onayı (GDPR/KVKK formu, iOS'ta ATT) →
    `maxAdContentRating: PG` → `initialize()`. Onay yoksa reklam istenmez.
  - Şerit: `Screen footer={<AdBanner />}` ana menü, kurulum, kurallar, online ve sonuç ekranlarında.
    Oyun ekranında, öğreticide ve lobide yok.
  - Tam ekran: yalnızca bitmiş bir oyunun sonuç ekranından çıkarken, ilk biten oyun hariç, en az 5
    dakika arayla. Yarım bırakılan oyun sayılmaz.
  - Birim kimlikleri `EXPO_PUBLIC_ADMOB_*`; `__DEV__` ya da `EXPO_PUBLIC_ADMOB_TEST=1` (preview) test
    birimleri kullanır. Uygulama kimlikleri `ADMOB_*_APP_ID` (yoksa Google örnek kimliği). Kurulum
    adımları `DEPLOY.md` 7.3a.
- **Metro (`metro.config.js`):** Colyseus SDK Node'a özgü `ws` paketini içe aktarıyor; telefonda
  global `WebSocket` olduğu için `ws` boş modülle değiştirilir. Bu olmadan iOS/Android JS paketi
  hiç derlenmiyordu (`npx expo export --platform android|ios` ile denetle).
- Testler: `apps/client/test/` (Vitest: geometri, skor, log), `apps/client/e2e/` (Playwright:
  kurulum + bir tur + bot turları; service worker ile çevrimdışı açılış). CI'da `e2e-web` işi.
  Yerelde: `pnpm --filter @rosayayla/client build:web && pnpm --filter @rosayayla/client e2e`
  (bu ortamda `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `EXPO_OFFLINE=1`).

## Sunucu mimarisi (Aşama 3)

- `apps/server`: Node 22 + Colyseus 0.18 (`@colyseus/core`, `@colyseus/ws-transport`), zod,
  better-sqlite3. Üretimde esbuild ile tek dosya (`dist/main.js`); yalnızca better-sqlite3 harici
  (`dist/package.json` → sunucuda `npm install --omit=dev`).
- Tek oda tipi `game` (`src/GameRoom.ts`). Colyseus şema/state senkronu **kullanılmıyor**: istemciye
  yalnızca mesaj gidiyor (`room`: lobi/koltuk bilgisi, `game`: `getPlayerView` + o oyuncuya
  filtrelenmiş olaylar, `error`: hata kimliği). Mesaj tipleri `game-core/src/protocol.ts`'de ortak.
- HTTP: `GET /health`, `POST /api/rooms` (oda kur → 6 haneli kod), `POST /api/rooms/:code/open`
  (oda canlı değilse SQLite'tan geri yükler). Oda kimliği = oda kodu; istemci `joinById(code, {name, token})`.
  Matchmaker'ın `create/joinOrCreate` uçları süreç başına rastgele bir iç anahtarla kapalı; odalar private.
- Kimlik: istemci cihazda rastgele bir `token` üretir (AsyncStorage `rosayayla.online.v1`); sunucu
  koltukta yalnızca sha256'sını tutar. Aynı token'la gelen herkes koltuğunu geri alır (sayfa yenileme,
  ağ kopması, sunucu yeniden başlatma). İleride hesap sistemi gelirse token yerine kullanıcı kimliği
  konur. Colyseus'un `allowReconnection`'ı bu yüzden kullanılmıyor; istemci kopunca kendisi
  üstel beklemeyle yeniden `open + joinById` yapar.
- Kopan oyuncu: `RECONNECT_SECONDS` (120) içinde dönmezse koltuğa `normal` bot oturur
  (`takenOver`), oyuncu dönünce koltuk geri verilir. Bilerek ayrılan (`leave`) oyuncunun yerine bot hemen geçer.
  Bağlı olmayan oyuncuya gelen takas teklifleri beklemeden reddedilir.
- Tur süresi `TURN_SECONDS` (90): bekleyen insan oyuncular için durum (tur, faz, bekleyen karar,
  teklif) her değiştiğinde yeniden başlar; dolunca `autoDecide` (game-core) oynar: teklifi reddeder,
  zar atar, turu bitirir; atma/kurt/seçim/kurulum yerleşimi rastgele yasal hamle.
- Botlar yalnızca odada en az bir insan bağlıyken oynar (boş oda bedava CPU harcamaz).
  Boş oda `EMPTY_ROOM_SECONDS` (300) sonra bellekten atılır; oyun SQLite'ta durur, kodla tekrar açılır.
- SQLite (`DB_PATH`): `games` (bitmemiş oyunlar; her tur sonunda ve oyun başında yazılır),
  `results` (bitmiş oyun özetleri). 14 günden eski bitmemiş oyunlar açılışta silinir.
- Güvenlik/sağlamlık: her mesaj zod ile doğrulanır, `player` alanı istemciden alınmaz (koltuktan
  doldurulur); istemci başına saniyede `MESSAGES_PER_SECOND` (20) mesaj sınırı (aşan bağlantı kapatılır);
  IP başına dakikada `CREATE_PER_MINUTE` (10) oda kurma (Caddy'nin `X-Forwarded-For` başlığıyla).
  Loglar tek satır JSON (journald).
- Not: Colyseus oda saati (`this.clock`) state/simülasyon döngüsü olmadan ilerlemiyor; bu yüzden
  zamanlayıcılar düz `setTimeout`, mesaj sınırı da kendi `RateLimiter`'ımız.
- İstemci: `src/game/onlineGame.ts` (zustand), `src/app/online.tsx` (takma ad, oda kur, kodla katıl,
  son odaya dön; `/online?code=XXXXXX` paylaşım bağlantısı), `src/app/room.tsx` (lobi + oyun + sonuç).
  Sunucu adresi `EXPO_PUBLIC_SERVER_URL`; tanımsızsa web üretiminde `${origin}/ws`, geliştirmede
  `http://localhost:2567`. Paylaşım bağlantısı tabanı `EXPO_PUBLIC_WEB_URL`.

### Bellek ölçümü (Aşama 3)

`apps/server/scripts/load-test.ts` ile, paketlenmiş sunucu (`node dist/main.js`) üzerinde 10 oda × 4
gerçek WebSocket istemcisi, 400 ms düşünme süresiyle 60 sn oynadı:

| Durum                      | RSS   | Heap  |
| -------------------------- | ----- | ----- |
| Boşta                      | 74 MB | 20 MB |
| 10 oda / 40 istemci (tepe) | 94 MB | 25 MB |

1 GB RAM'li E2.1.Micro için rahat; Node'a `--max-old-space-size=256` verilebilir (systemd biriminde).

### Sunucu testleri

`apps/server/test/online.test.ts` (gerçek sunucu + `@colyseus/sdk` istemcileri): 3 istemci + 1 bot
tam oyun (bitişe kadar) ve gizli bilgi sızıntı kontrolü (her alınan görünümde başkalarının eli,
kartları, gizli puanı, RNG/deste yok; çalma/kart alma olayları filtreli), geçersiz/sırasız mesajlar,
kopma → bot devralma → geri dönme, tur süresi dolunca otomatik oynama, yeniden başlatma sonrası geri
yükleme, oda kurma hız sınırı ve `/health`. Tarayıcıda: `apps/client/e2e/online.spec.ts` (iki ayrı
tarayıcı aynı odada, paylaşım bağlantısıyla katılım, sırayla yerleşim).

## Yayına alma (Aşama 4)

- Tek alan adı: `rosayayla.mifarosa.com`. Caddy statik PWA'yı sunar, `/ws/*`'ı (önek kesilerek)
  ve `/health`'i oyun sunucusuna (127.0.0.1:2567) yönlendirir; sertifika otomatik.
- `deploy/install.sh` (tek seferlik, idempotent): Node 22 (NodeSource), pnpm, Caddy (resmî apt deposu),
  2 GB swap, iptables 80/443 (Oracle Ubuntu imajındaki REJECT kuralının önüne), `rosayayla` sistem
  kullanıcısı, dizinler, systemd birimi ve Caddy ortam dosyası.
- `deploy/update.sh`: `~/rosayayla/{web,server,deploy}`'den `/opt/rosayayla`'ya kopyalar, `package.json`
  değiştiyse `npm install --omit=dev` (better-sqlite3), birim/Caddyfile değiştiyse yeniden yükler,
  servisi yeniden başlatır, 30 sn içinde `/health` bekler. Kurulum yoksa önce `install.sh`'ı çalıştırır.
- `.github/workflows/deploy.yml`: `main` push veya elle → test → derleme → rsync (SSH) → `update.sh`
  → genel `/health` kontrolü. Secrets yoksa atlanır (kırmızı olmaz). Gerekli secrets: DEPLOY.md §4.
- Doğrulanamayanlar (bu ortamda sunucu/systemd/Caddy yok, GitHub indirmeleri kapalı): betikler yalnızca
  `bash -n` ile, Caddyfile elle kontrol edildi. `/ws` önek kesme davranışı yerelde
  `apps/client/scripts/serve.mjs` proxy'siyle (aynı yönlendirme) e2e testinde doğrulandı.

## Mobil (Aşama 5)

- `apps/client/app.config.ts` (app.json'ın yerine): ad RosaYayla, `com.mifarosa.rosayayla`, simge/splash
  kendi SVG'lerimizden (`assets/logo.svg` → `scripts/make-icons.mjs`), Android'de gereksiz izinler
  kapalı, iOS şifreleme beyanı `false`. EAS proje kimliği ve sahibi ortam değişkeninden
  (`EAS_PROJECT_ID`, `EXPO_OWNER`) — `eas init` sonrası eklenecek.
- `apps/client/eas.json`: `development` (dev client), `preview` (APK, canlı sunucu),
  `production` (AAB/IPA, canlı sunucu `https://rosayayla.mifarosa.com/ws`, otomatik derleme numarası).
- `expo prebuild --platform android` bu ortamda sorunsuz üretildi (sonra silindi); gerçek EAS
  derlemesi hesap gerektirdiği için yapılmadı.
- `store/`: Türkçe başlık, alt başlık, kısa/uzun açıklama, tanıtım metni, anahtar kelimeler, sürüm
  notları, gizlilik politikası (`node store/check-lengths.mjs` karakter sınırlarını denetler). Gizlilik
  sayfası web'de `/gizlilik.html`.

## Sonraki adımlar (öneriler)

1. Denge: mandıra stratejisi hâlâ biraz güçlü (%35); gerekirse mandıra puanı 0 ya da yükseltme maliyeti artırılabilir.
2. Online: ev sahibine harita seçimi, odada kısa sohbet/emoji, seyirci modu (`getPlayerView(state, null)` hazır).
3. İstemci: HUD'daki emojileri SVG glife çevirmek, ses efektleri, RN bileşen testleri.
4. Hesap sistemi: cihaz token'ı yerine kullanıcı kimliği (sunucuda koltuk eşleşmesi zaten tek alandan).

## Denge güncellemesi (22.12.2026)

Kullanıcı kararıyla `dairy.cheesePicks = 1`, `winPoints = 12`. 3000'er oyunluk simülasyon (4 oyuncu,
full, oturma sırası döndürülerek):

| Kurulum                       | Ortalama tur | Sonuç                                  |
| ----------------------------- | ------------ | -------------------------------------- |
| 3×greedy + dairyFocused       | 15.6         | dairyFocused %34.5 (önce %48.7)        |
| easy / normal / hard / normal | 15.0         | easy %10.0 · normal %23.9 · hard %42.2 |

Koltuk avantajı sürüyor: 1. koltuk %31–34, 4. koltuk %19–21.

### Mevsim başlangıcı döndürüldü (22.12.2026)

`seasons.rotateStart = true` (varsayılan): her mevsim `roundsPerSeason` tur + 1 sıra sürer (4 kişide 9
sıra), böylece her yeni mevsim ve köy olayı bir sonraki koltukla başlar. Sınır `seasonState.endsAtTurn`
ile tutulur; bu alan olmayan eski kayıtlar ve `rotateStart: false` eski kurala (tur başında değişim)
göre çalışır. 3000'er oyun, full, 4 oyuncu, oturma döndürülerek:

| Kurulum                       | Ortalama tur | Koltuk 1 / 2 / 3 / 4        | Strateji                               |
| ----------------------------- | ------------ | --------------------------- | -------------------------------------- |
| 4×greedy                      | 15.4         | 27.3 / 25.5 / 24.4 / 22.8 % | —                                      |
| 3×greedy + dairyFocused       | 15.4         | 26.6 / 26.4 / 24.1 / 22.9 % | dairyFocused %35.0                     |
| easy / normal / hard / normal | 14.9         | 26.3 / 25.8 / 24.9 / 23.0 % | easy %10.4 · normal %23.7 · hard %42.3 |

Kalan ~%4'lük fark, zara ilk çıkmanın doğal avantajı (temel modda da benzerdi).

## Açık sorular

1. ~~Mandıra peyniri 2 mi 1 mi?~~ Karar: **1** (22.12.2026).
2. ~~Kazanma puanı?~~ Karar: **12** (22.12.2026).
3. ~~Mevsim başlangıcı hep 1. koltukta mı?~~ Karar: koltuk döner (`rotateStart`, 22.12.2026).
4. Kurt bozkıra geri konabilir mi? (Şu an evet.)
5. Kurt Sürüsü'nde Çoban Köpeği hangi kurdu taşır? (Şu an 0. kurt.)
6. Bereketli Yağmur ve Köy Çeşmesi bonusu yapı başına mı, oyuncu başına mı? (Şu an yapı başına.)
7. "Sırası önce gelen" eşitliği: o anki turun ilk oyuncusundan sayılıyor. Farklı bir referans istenirse config'e alınabilir.
8. Banka kaynak adedi (24) — 30 araziye göre seçildi.
9. Tur süresi turun tamamı için değil, her "bekleme durumu" için 90 sn (ör. zar atıldıktan sonra
   sayaç yeniden başlar). Tüm tur için tek sayaç istenirse `GameRoom.updateTurnTimer` anahtarı
   sadeleştirilebilir.
10. Online maçlarda harita hep rastgele; ev sahibine harita seçimi eklenebilir.

## Bilinen sorunlar

- İstemcide bileşen testleri (render) yok; React Native test ortamı yerine saf yardımcılar ve
  Playwright e2e test ediliyor.
- Bot teklifleri insana geldiğinde oyun cevap bekler (bilinçli). Online'da tur süresi dolunca
  otomatik reddedilir; bağlı olmayan oyuncuya gelen teklif hemen reddedilir.
- Online'da tüm insanlar ayrılırsa botlar durur; oyun SQLite'ta bekler (14 gün).
- Deploy betikleri ve Caddyfile gerçek sunucuda denenmedi (bu ortamda erişim yok); ilk yayında
  `journalctl -u rosayayla` ve Actions loglarına bakmak gerekebilir.
- Web'de bazı HUD ikonları emoji; ileride SVG glife çevrilebilir.

- Bot karar fonksiyonu durumsuz olduğu için teorik olarak takas ping-pong'una girebilir; simülasyon
  sürücüsü tur başına 150 aksiyonda turu zorla bitirir (5000 oyunda gözlenmedi).
