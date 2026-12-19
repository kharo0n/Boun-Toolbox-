# BOUN Toolbox backend yol haritası

> Taslak. Özellikler ve akışlar henüz konuşuluyor; bu belge kesinleşen kararları toplar. Geliştirmeye başlanmadı.

Site bugün tamamen statik: ders verisi `src/data/allCourses.json` olarak koda gömülü, notlar ve program yalnızca tarayıcıda (localStorage). Bu belge, Supabase üzerine kurulacak backend'in neyi, hangi sırayla yapacağını anlatır.

Supabase projesi: **boun-toolbox** (X Akademi organizasyonu, Frankfurt, ücretsiz plan).

## Kesinleşen kararlar

| Konu | Karar |
|---|---|
| Giriş | E-posta bağlantısı (şifresiz). **Yalnızca `@std.bogazici.edu.tr` adresleri.** |
| Bildirim kanalı | E-posta ve tarayıcı bildirimi; öğrenci hangisini istediğini seçer. |
| Tarama zamanı | BUIS **yalnızca ders seçim dönemlerinde** taranır (yılda ~10 gün). Dönemler [akademik takvimden](https://akademiktakvim.bogazici.edu.tr) okunur. |
| Bildirim olayları | Akademik takvimdeki kayıt olayları (kayıt açılışı, consent kapanışı, ekle-bırak vb.) ve BUIS'teki değişiklikler (saatler açıklandı, kontenjan açıldı). |
| Ders geçmişi | Son 3–4 yıl (6–8 güz/bahar dönemi ve yaz okulları). |
| Gizlilik | [gizlilik-metni.md](gizlilik-metni.md) taslağı. |

## Hedefler

1. Ders verisi BUIS'ten kendiliğinden gelsin; commit ya da yeniden yayın gerekmesin.
2. Öğrenci e-posta bağlantısıyla giriş yapıp programını ve notlarını telefon ile bilgisayar arasında taşıyabilsin.
3. **Kontenjan takibi:** öğrenci istediği dersleri takip listesine eklesin, doluluğu görsün, "yer açıldı" alarmı kursun.
4. **Bildirimler:** akademik takvim hatırlatmaları, "ders saatleri açıklandı", "kontenjan açıldı".
5. **Final sınav takvimi:** sınav tarihleri programda görünsün, aynı güne düşen finaller için uyarı çıksın.
6. **Ders geçmişi:** bir dersin son 3–4 yılda hangi dönemlerde, hangi hocayla, hangi saatlerde açıldığı.
7. **Takvime ekleme:** program ve finaller Google Calendar ve iCloud Calendar'a eklenebilsin.
8. **Program paylaşma:** program bir bağlantıyla paylaşılsın; arkadaşlarla ortak boş saatler görülsün.

## Kaynaklar (giriş yapmadan)

Herkese açık sayfalarda kontrol edildi (18 Aralık 2026):

| Kaynak | İçerik |
|---|---|
| BUIS `schedule.aspx?p=semester` | Yayındaki dönemler. Eski dönemler de seçilebiliyor; ders geçmişi buradan doldurulur. |
| BUIS `scripts/sch.asp?donem=…&bolum=…` | Bölüm bölüm şubeler: kod, ad, kredi, AKTS, hoca, gün, saat, derslik, **final tarihi ve yeri**, ders veriliş şekli, zorunlu olduğu bölümler. |
| BUIS `scripts/quotasearch.asp?abbr=…&code=…&section=…&donem=…` | Bir şubenin **bölüm bazlı kontenjanı ve o anki kayıtlı sayısı**. |
| `akademiktakvim.bogazici.edu.tr/tr/events_all?page=N` | Tüm akademik takvim olayları: tarih, başlık, tür (Kayıt, İdari, Eğitim-Öğretim, Başvuru, YADYOK). Yeniden eskiye sıralı, sayfalı; makine okunur bir akış (API, iCal) bulunamadı, sayfalar okunur. |

Giriş gerektiren hiçbir şey (not dökümü, öğrenci adına işlem) backend'e taşınmaz; öğrencinin BUIS şifresi hiçbir zaman sunucuya gelmez. Not aktarımı kopyala-yapıştırla kalır.

## Akademik takvim ve tarama dönemleri

Örnek: 2027 Bahar dönemi takvimi (18 Aralık 2026'da okundu).

| Tarih | Olay | Backend ne yapar |
|---|---|---|
| 16 Aralık | Bahar derslerinin gün/saat değişikliklerinin bildirilmesi için son gün | Saatlerin bundan sonra BUIS'e girmesi beklenir; "saatler açıklandı" yoklaması başlar. |
| 8 Ocak 10:00 | Kayıt ödeme sisteminin açılışı | Hatırlatma. |
| 12 Ocak 17:00 | Birimlerin kota girişleri için son gün | Kontenjanlar bundan sonra anlamlı; kontenjan taraması hazır. |
| **13 Ocak 10:00** | **Akademik kayıt sisteminin açılışı** (çevrimiçi kayıt dönemi) | Tam tarama + takip edilen şubelerin kontenjan taraması başlar. Bir gün önce ve açılışta hatırlatma. |
| 14 Ocak | Danışmanla görüşme günü | Hatırlatma. |
| 15 Ocak 14:00 | Consent sisteminin öğrenciye kapanışı | Birkaç saat önce hatırlatma; consent'i bekleyen dersleri olanlara özel. |
| 16 Ocak 23:59 | Kayıt sisteminin danışmana kapanışı | Tarama durur. |
| 18 Ocak | Derslerin başlaması | Takvim aboneliği bu tarihten itibaren tekrarlar. |
| **25 Ocak 10:00** | **Ekle-bırak dönemi açılışı** | Tarama yeniden başlar. |
| 27 Ocak 14:00 / 23:59 | Ekle-bırak consent kapanışı / öğrenciye kapanış | Hatırlatma; tarama 28 Ocak'ta durur. |

**Tarama kuralı:** BUIS yalnızca "Kayıt" türündeki kayıt ve ekle-bırak pencerelerinde taranır (bu dönem için 13–16 ve 25–28 Ocak, yaklaşık 7 gün; güz ve yaz okulu ile yılda ~10–15 gün). Bunun dışındaki tek istisna, **"saatler açıklandı" yoklaması**: gün/saat bildirim son gününden kayıt açılışına kadar günde bir, tek bir bölüm sayfasına bakılır (günde 1 istek); saatler göründüğünde bir kez tam tarama yapılır ve bildirim gider. İstenirse bu yoklama da kaldırılabilir; o zaman saatler kayıt açılışında gelir.

**Takvimin okunması:** akademik takvim sayfaları haftada bir okunur (~25 sayfa). Olaylar başlıklarına göre eşlenir (ör. "akademik kayıt sisteminin açılışı" → kayıt penceresi başlangıcı). Eşlenemeyen yeni bir başlık çıkarsa tarama dönemi tahmin edilmez; yöneticiye bildirim düşer.

## Mezuniyete doğru: durum, repeat'ten çıkış, ders önerileri

> Taslak; konuşuluyor. Kurallar [Boğaziçi Üniversitesi Lisans Eğitim-Öğretim Yönetmeliği](https://www.lexpera.com.tr/mevzuat/yonetmelikler/bogazici-universitesi-lisans-egitim-ogretim-yonetmeligi)nden (2026 değişiklikleri dahil) alındı; uygulamada her öneri "danışman onayı gerekir" notuyla ve ilgili madde bağlantısıyla gösterilir.

### Yönetmelikteki kurallar (motorun uygulayacakları)

| Konu | Kural | Madde |
|---|---|---|
| Normal statü | GNO en az 2.00 | 29 |
| Sınamalı | Bir yarıyıl sonunda GNO < 2.00. Ortalama yarıyıl kredisinin üstünde ders alamaz. | 30/1, 30/4 |
| Başarısız ("repeat") | GNO < 2.00 **ve** DNO iki yarıyıl üst üste < 2.00 | 30/1 |
| Repeat'ten çıkış | GNO'yu 2.00 veya üstüne çıkarmak | 30/3 |
| Repeat'teyken ders yükü | Ortalama yarıyıl kredisini aşamaz; F tekrarları + DD/DC tekrarları + **en çok iki yeni ders**. Tekrar edilebilecek derslerin kredisi 15'in altındaysa yönetim kurulu kararıyla daha fazla yeni ders (15 krediyi geçmeden). Kredi yükü danışman onayıyla 11'e inebilir. Son sınıftaysa iki yeni ders sınırı yok. | 30/5–7 |
| Repeat'teyken yaz okulu | F, DD, DC tekrarı; en çok iki yeni ders; toplam en çok üç ders veya on kredi | 30/5 |
| Yaz okulu ve statü | Yaz DNO'su başarı denetimine girmez ama GNO'ya girer; güz başındaki statü yaz sonundaki GNO'ya göre belirlenir | 30/2 |
| F tekrarı | Zorunlu dersten F: ilk açıldığında tekrar zorunlu. Seçmeliden F: aynı ders veya yerine geçen bir dersle. | 27/1–2 |
| DD/DC tekrarı | İsteğe bağlı; en çok **altı ders**, her biri bir kez, ilk alınıştan sonraki **dört yarıyıl içinde**, **yarıyılda en çok bir tane** (repeat öğrencilerine bu sınırlar yok) | 27/3 |
| Tekrarda geçerli not | Son alınan not, eskisinden düşük olsa bile | 27/4 |
| Ortalama hesabı | Kredi ağırlıklı; üçüncü haneden yuvarlama; P/F, kredisiz ve W ortalamaya girmez | 28 |
| Kredi yükü | En az 15 (danışmanla 13); ortalama yarıyıl kredisi = mezuniyet kredisi / 8, yuvarlanır; en fazla +8 kredi fazla yük | 17 |
| İlk iki yarıyıl | Bu yarıyılların dersleri ilk açıldıklarında alınır, ertelenemez | 16/2 |
| Mezuniyet | Tüm dersler en az DD veya P; GNO en az 2.00; son yarıyıl Üniversitede | 31/1 |
| Mezuniyet istisnaları | GNO ≥ 2.00 ve tek eksik bir F ise sınavla tamamlama imkânı; tüm kredileri bitmiş ama GNO < 2.00 ise DD/DC'ler sınırsız tekrar edilebilir | 31/2 |
| Onur listesi | Normal sürede, disiplin cezası olmadan: GNO 3.00–3.49 onur, 3.50 ve üstü yüksek onur | 33 |

### Ekranlar

1. **Durum kartı:** GNO, son iki DNO, statü (normal / sınamalı / repeat), statüye göre bu dönemki sınırlar (en çok kaç kredi, kaç yeni ders), mezuniyete kalan zorunlu dersler ve krediler, onur listesine uzaklık.
2. **Repeat'ten çıkış / hedef GNO:** "Bu dönem GNO'yu 2.00'ye çıkarmak için ne gerekiyor?" Tekrar edilen dersin eski notunun yerini yeni not aldığı için her tekrarın getirisi `kredi × (yeni not − eski not)`; yeni bir ders ise paydaya kredi ekler. Motor en az çabayla hedefe ulaşan birkaç senaryo üretir. Örnek: "MATH 101 (4 kr, FF) ve EC 101 (3 kr, DD) tekrarı; ikisinden CC alırsan GNO 1.87 → 2.04."
3. **Ders önerileri** (bu dönem hangi dersler, hangi sırayla):
   1. Zorunlu: zorunlu derslerden F tekrarları, ilk iki yarıyılın alınmamış dersleri.
   2. En çok getirisi olanlar: GNO'yu en çok yükselten DD/DC tekrarları (4 yarıyıl ve 6 ders sınırları kontrol edilir).
   3. Müfredatta sıradaki dersler.

   Her öneri, bu dönem açılıyor mu (ders verisi), programdaki derslerle çakışıyor mu ve statü sınırlarına sığıyor mu diye süzülür. Tek tıkla Ders Programı'na eklenir.
4. **Ne olur simülatörü:** dersleri ve beklediğin notları seç; dönem sonu DNO, GNO ve statü ("bir sonraki dönem repeat'ten çıkıyorsun / sınamalıya düşüyorsun") anında hesaplanır.
5. **Mezuniyet kontrol listesi:** yönetmelik 31. maddedeki koşullar tek tek, tamamlananlar işaretli.

### Eylem planı: "şunu al, şunu yap"

Beş ekranın çıktısı tek bir **dönem eylem planında** toplanır: sıralı, işaretlenebilir, her maddesi bir düğmeyle yapılabilen bir liste. Örnek, repeat'teki bir öğrenci için 2027 Bahar:

> **Hedef:** GNO 1.87 → en az 2.00. Aşağıdaki notlarla 2.04 olur ve güz başında normal statüye dönersin.
>
> 1. **MATH 102'yi tekrar al** (zorunlu, F; ilk açıldığında alınmak zorunda, md. 27/1). Şube 02, Salı–Perşembe 10:00, kontenjanda 8 yer var. Hedef not: en az CC. `[Programa ekle]` `[Kontenjan alarmı]`
> 2. **EC 101'i tekrar al** (DD). CC alırsan GNO'ya en çok katkıyı bu yapar (+0.06). `[Programa ekle]`
> 3. **HIST 105'i alma.** DD'si var ama 4 yarıyıl sınırı geçti, tekrar edemezsin (md. 27/3).
> 4. **En çok 2 yeni ders al** (md. 30/5). Müfredatta sıradakiler: AD 220, AD 230. AD 220 consent istiyor. `[Programa ekle]`
> 5. **Toplam en çok 18 kredi.** Şu an programında 16 var.
> 6. **13 Ocak 10:00:** kayıt açılıyor. Önce MATH 102'yi kaydet; kontenjanı en hızlı dolan o.
> 7. **15 Ocak 14:00'e kadar** AD 220 için consent iste.
> 8. **14 Ocak danışman görüşmesi:** bu planı götür. `[PDF indir]` `[Bağlantı paylaş]`
> 9. **Yaz okulu yedeği:** bu dönem hedef tutmazsa yazda EC 102 tekrarı ile 2.00'a çıkabilirsin (yaz DNO'su statüyü değil GNO'yu etkiler, md. 30/2).

**Gerçekçi olması için kullanılanlar:**

- **Bu dönem açılıyor mu, hangi şubeler, çakışıyor mu, kaç yer var:** ders programı ve kontenjan verisi.
- **Ne zaman açılıyor:** ders geçmişi. "Bu ders yalnızca güzde açılıyor; bu dönem almazsan bir yıl bekler" uyarısı buradan gelir.
- **Hedef not ulaşılabilir mi:** öğrencinin kendi not geçmişi. Gereken not, öğrencinin ortalamasının çok üstündeyse planda daha az riskli bir seçenek öne çıkar: daha çok tekrar, daha az yeni ders.
- **Kurallar:** yönetmelik sınırları (kredi, yeni ders sayısı, 4 yarıyıl, 6 ders), ön koşullar (veri toplandıkça), consent gereksinimi.
- **Tarihler:** akademik takvimden kayıt, consent, danışman ve ekle-bırak.
- **İsteğe bağlı hoca bilgisi:** aynı dersin birden çok şubesi varsa, hoca yorumlarına bağlantı (aşağıda).

**Mezuniyete kadar plan:** aynı motor, kalan dönemleri de taslak olarak doldurur. Dönem dönem hangi zorunlular, hangi seçmeliler, kaç kredi; derslerin hangi dönemde açıldığı ders geçmişinden gelir. Her dönem sonunda notlar girilince plan yeniden hesaplanır.

**Sınırlar:** Plan bir öneridir; kayıt yapmaz, BUIS'e bir şey göndermez. Her maddede yönetmelik maddesi ve "danışmanınla teyit et" notu görünür. Motorun bilmediği bir durumda (yönetim kurulu kararı, özel izin) "bunu danışmanına sor" der, tahmin etmez.

### Hoca ve ders yorumları (Boğaziçi Çim)

[bogazicicim.com](https://bogazicicim.com) (Boğaziçi Çim) ayrı bir öğrenci projesi. Hoca, ders ve kulüp yorumları, forum, WhatsApp grupları ve kendi ders programı aracı var. 18 Aralık 2026'da bakıldı:

- **Forum ve yorumlar giriş arkasında.** Herkese açık bir API yok.
- **`robots.txt` kuralları:** arama dizinine izin veriyor (`search=yes`). Yapay zekâ eğitimini yasaklıyor (`ai-train=no`). Kullanım "yalnızca referans" (`use=reference`).
- **Geliştiricisi:** GitHub'da `y4z1c1`, bir Boğaziçi öğrencisi.

Bu yüzden yorumlar kazınmaz ve asistana verilmez. Giriş arkasındaki içeriği bir hesapla çekmek sitenin izni olmadan yapılamaz. Yorumlar da kullanıcıların yazdığı içerik ve adı geçen hocalar hakkında kişisel veri.

| Yol | Ne olur | İzin |
|---|---|---|
| **1. Bağlantı (önerilen başlangıç)** | Ders kartında, şube satırında ve eylem planında "Boğaziçi Çim'de yorumlar →" bağlantısı. Yorumlar orada okunur. | Gerekmez |
| **2. İş birliği** | Geliştiriciden bir API veya gömme izni istenir. Örneğin ders/hoca başına ortalama puan, yorum sayısı ve bağlantı. Karşılığında Toolbox'ın kontenjan ve ders geçmişi verisi onlara açılabilir. İki proje birbirine bağlantı verir. | Yazılı izin; asistana verilecekse ayrıca açıkça |
| 3. Kendi yorum sistemi | Toolbox'ta yorum yazılır. | Moderasyon, şikâyet ve kaldırma akışı, KVKK, hakaret riski. Boğaziçi Çim'in yaptığını tekrar eder; önerilmez. |

**Karar (18 Aralık 2026):** bağlantıyla başlanır.

- **Nerede:** Ders Programı'nda ders kartı ve şube satırı, eylem planındaki her ders maddesi, ders geçmişi sayfası. Yeni sekmede açılır.
- **Adresler** (18 Aralık 2026'da girişli oturumda doğrulandı):

  | Sayfa | Adres | Toolbox'ta nerede |
  |---|---|---|
  | Ders | `/courses/EC101` (kod boşluksuz) | Ders kartı: "Bu dersin yorumları ↗" |
  | Ders + hoca | `/courses/EC101/ad-soyad` | Şube satırı: "Bu şubenin hocası için yorumlar ↗" |
  | Hoca | `/teachers/ad-soyad` | Hoca adına tıklanınca |

- **Hoca adından adres:** BUIS'teki hoca adları Çim'dekiyle aynı biçimde (`AD SOYAD` biçiminde). Adres için küçük harfe çevrilir, Türkçe harfler sadeleşir (ş→s, ı/İ→i, ö→o, ü→u, ç→c, ğ→g), boşluklar `-` olur, noktalar kalır (`SİNAN S.IŞIK` → `sinan-s.isik`). `STAFF` için hoca bağlantısı gösterilmez, yalnızca ders bağlantısı. Boşluk-nokta karışık adlarda (`FAHRETTİN F. ÇAKIR`) adres tutmayabilir; böyle bir durumda ders bağlantısı yine çalışır.
- **Hesap gerekir.** Giriş yapmamış öğrenci giriş sayfasına düşer ve girişten sonra ders sayfasına dönmez. Bağlantının yanında "Boğaziçi Çim hesabı gerekir" notu olur.
- **Toolbox, Çim'den hiçbir şey çekmez;** yalnızca bağlantı verir. Gizlilik metninde değişiklik gerekmez.

### Hoca puanları ve "revaçta" HSS/UNRE dersleri

> Konuşuluyor. Amaç: Ders Programı'nda her şubenin yanında hocanın ne kadar önerildiği, ayrıca "HSS/UNRE için hangi dersler iyi ve revaçta" bölümü.

**Boğaziçi Çim'de ne var** (18 Aralık 2026, girişli oturumda bakıldı): ders + hoca sayfasında her yorum "Öneriyor / Nötr / Önermiyor" olarak işaretli ve sayfanın başında üç sayı var. Örneğin 29 yorumdan 21'i öneriyorsa **%72 öneriyor** gösterilir (uydurma sayılarla örnek). Yorum metinleri serbest; içinde "yoklama yok", "curve", "HSS olarak aldım" gibi bilgiler geçiyor.

**İki ayrı soru, iki ayrı veri:**

| Soru | Veri | Kimin |
|---|---|---|
| **İyi mi?** (hoca ne kadar öneriliyor) | Öneriyor / Nötr / Önermiyor sayıları | Boğaziçi Çim; yalnızca izinle |
| **Revaçta mı?** (öğrenciler alıyor mu, ne kadar hızlı doluyor) | Kontenjan ve kayıtlı sayıları, dolma hızı, kaç dönemdir açılıyor | Toolbox'un kendi verisi (BUIS'ten) |

"Revaçta" kısmı için kimseden izin gerekmez: kayıt penceresindeki kontenjan taramasından her şubenin doluluk oranı ve **kaç saatte dolduğu** çıkar. Ders geçmişiyle birlikte "son 3 dönemde hep ilk gün doldu" gibi bilgiler verilebilir. Kontenjan taraması şimdilik yalnızca takip edilen şubeler için düşünülmüştü; bu bölüm için HSS listesindeki tüm şubeler de taranır. HSS listesi BUIS'te her dönem yayınlanıyor.

**"İyi mi" kısmı için yollar:**

1. **Boğaziçi Çim ile iş birliği (önerilen).** Geliştiriciden ders + hoca başına yalnızca toplu sayılar istenir: öneriyor / nötr / önermiyor ve yorum sayısı. Yorum metni istenmez. Günde bir kez çekilir. Her rakamın yanında "Boğaziçi Çim" kaynağı ve bağlantısı durur; öğrenciler Çim'e yönlenir, onlar için de iyi. İzin gelene kadar yalnızca bağlantı gösterilir.
2. **Toolbox'ta kendi tek tıklık değerlendirmesi.** Dönem bitince, programındaki dersler için "Bu hocayla bu dersi önerir misin? Öneririm / Nötr / Önermem". Yorum metni yok, yalnızca giriş yapmış `@std` öğrencileri, ders başına bir oy. Moderasyon gerektirmez ama ilk dönemler veri az olur. Çim'den izin gelmezse yedek yol.
3. **Çim'i izinsiz okuyup kaynak göstererek yayınlamak: yapılmaz.** Kaynak göstermek izin yerine geçmez. İçerik giriş arkasında; Çim'in [kullanım koşullarına](https://bogazicicim.com/terms) göre yorumlar yazanlara ait ve Çim'e yalnızca kendi hizmetinde gösterme izni verilmiş. Sayıları toplu çekmek veri tabanı hakkı, haksız rekabet ve KVKK (adı geçen hocalar) açısından risk; ayrıca Çim erişimi her an kesebilir. Veriyi göstermeyip yalnızca öneri sıralamasında kullanmak da aynı kapsamda: sorun gösterimde değil, verinin izinsiz toplanması ve işlenmesinde.

**Gösterim kuralları (hangi yolla olursa olsun):**

- En az **5 değerlendirme** yoksa yüzde gösterilmez, "az değerlendirme" yazar.
- Yüzdenin yanında her zaman sayı durur ("%72 · 29 değerlendirme") ve kaynak bağlantısı.
- Sıralama yalnızca ders listelerinde yapılır; "en kötü hocalar" gibi bir liste olmaz.
- `STAFF` ya da eşleşmeyen hoca için yalnızca ders bağlantısı.
- Hocalar adına itiraz/kaldırma için bir iletişim adresi.

**Ekranlar:**

1. **Ders Programı, şube satırı:** `Ad Soyad · %72 öneriyor (29) ↗` ve doluluk: `Kontenjan 450 / 438 · geçen dönem 3 saatte doldu`.
2. **"HSS/UNRE seç" sayfası:**
   - Filtreler: bu dönem açık, programındaki derslerle çakışmıyor, gün/saat, kredi, finali var mı, dil.
   - Sıralama: "en çok önerilen" (Çim verisi, en az 5 değerlendirme), "en revaçta" (doluluk, dolma hızı), "boş yeri olan".
   - Her satırda: ders, hoca, öneri yüzdesi, doluluk, saatler, `[Programa ekle]` `[Kontenjan alarmı]` `[Yorumlar ↗]`.
3. **Eylem planı ve asistan:** seçmeli önerirken bu sıralamayı kullanır ("programına sığan, %80+ önerilen 3 HSS: …"). Asistan yorum metinlerini okumaz; yalnızca sayıları kullanır.

**UNRE:** UNRE için resmî bir liste yok, bölüm dışı herhangi bir ders sayılıyor (bölüm kurallarına göre değişir). Sayfa UNRE modunda öğrencinin kendi bölümünün kodlarını dışarıda bırakır. Bölüm kuralları eklendikçe süzme daralır.

### Gereken veri ve eksikler

- **Not dökümü:** mevcut BUIS yapıştırma aktarımından (dönem bilgisi dahil; 4 yarıyıl kuralı için gerekli). Hesapta saklama isteğe bağlı.
- **Müfredat:** `public/data.json`'daki bölüm müfredatları ve sürümleri.
- **Bu dönemin dersleri:** ders verisi.
- **Eksik: ön koşullar.** BUIS ders programında yok; bölüm sayfalarından ya da ders tanımlarından toplanması gerekir. Olmadan öneriler "ön koşulu kontrol et" uyarısıyla çıkar.
- **Eksik: bölüme özel kurallar** (seçmeli kategorileri, Üniversitede tamamlanması gereken kredi oranı vb.); bölüm bölüm eklenir.

## Asistan (sohbet botu)

> Fikir aşamasında. Önce "Mezuniyete doğru" motoru yapılır; asistan onun üstüne kurulur.

**Ne yapar:**
- **Okulla ilgili soruları yanıtlar:** yönetmelik, kayıt kuralları, akademik takvim, bölüm müfredatları, sık sorulan sorular. Her yanıtta kaynak ve madde numarası gösterilir; kaynaklarda olmayan bir şeyi uydurmaz, "bilmiyorum, şuraya sor" der.
- **Hesap işini kendisi yapmaz:** GNO, statü ve ders önerilerini yukarıdaki motordan alır (araç çağrısı). Dil modelleri sayı hesabında hata yapabildiği için hesap hep motorda kalır.
- **"Şunu yap" komutları:** "MATH 102'yi programıma ekle", "CMPE 150 için kontenjan alarmı kur", "repeat'ten çıkmak için bu dönem ne almalıyım?" Değişiklik yapan her komut, uygulanmadan önce bir onay düğmesiyle gösterilir.
- **BUIS'te hiçbir işlem yapmaz,** öğrenci adına kayıt olmaz.

**Bilgi kaynakları:**
- Lisans Eğitim-Öğretim Yönetmeliği ve Senato esasları
- Akademik takvim
- Bölüm müfredat ve kayıt kuralı sayfaları
- [Akademik danışmanlık SSS](https://advising.bogazici.edu.tr/en/pages/faq-undergraduate-students/3430)

Belgeler parçalara bölünüp Supabase'de (pgvector) aranabilir tutulur; belgeler değişince yeniden işlenir.

**Dil modeli seçenekleri:**

| Seçenek | Maliyet | Not |
|---|---|---|
| Google Gemini API (ücretsiz katman) | Ücretsiz, günlük/dakikalık sınırlar | Ücretsiz katmanda girdiler Google tarafından ürün geliştirmede kullanılabiliyor; not verisi gönderilmemeli. |
| Groq (açık modeller, ör. Llama) | Ücretsiz katman, sınırlı | Hızlı; Türkçe kalitesi modele göre değişir. |
| OpenRouter ücretsiz modelleri | Ücretsiz, düşük günlük sınır | Model ve veri politikası sağlayıcıya göre değişir. |
| Cloudflare Workers AI | Günlük ücretsiz kota | Küçük modeller. |
| Claude API (ör. Haiku) | Ücretli (kullanım başına, düşük) | Türkçe ve araç kullanımı güçlü; ücretsiz değil. |

Arama için gereken metin vektörleri Supabase Edge Functions'taki yerleşik `gte-small` modeliyle ücretsiz üretilebilir.

**Kısıtlar:**
- Yalnızca giriş yapmış `@std.bogazici.edu.tr` kullanıcıları
- Kişi başı günlük mesaj sınırı
- Asistana gönderilen verinin gizlilik metnine eklenmesi
- Notların dil modeline gönderilmesi için ayrı onay; mümkünse yalnızca özet (GNO, statü, ders listesi) gönderilir
- "Resmî değildir, danışmanınla teyit et" uyarısı

## Mimari

- **Veritabanı (Postgres):** dersler, şubeler, kontenjan ölçümleri, akademik takvim olayları, kullanıcı verisi.
- **Auth:** e-posta bağlantısı; `@std.bogazici.edu.tr` dışındaki adresler kayıt aşamasında reddedilir.
- **Edge Functions:** BUIS ve akademik takvim tarayıcıları, bildirim gönderici, takvim (ICS) akışı.
- **Zamanlayıcı:** `pg_cron` + `pg_net` fonksiyonları tetikler; tarama işleri önce "şu an tarama penceresi mi?" diye `calendar_events` tablosuna bakar.
- **Site:** herkese açık veriyi Supabase'den okur (yalnızca okuma izni olan anahtarla). Koda gömülü JSON, backend kararlı hâle gelene kadar yedek olarak kalır.

### Tablolar (taslak)

| Tablo | İçerik | Erişim |
|---|---|---|
| `semesters` | `id` (2026/2027-2), ad, ders başlangıç/bitiş, saatlerin açıklandığı an | herkes okur |
| `calendar_events` | akademik takvim olayı: tarih/saat, başlık, tür, eşlendiği rol (kayıt açılışı, consent kapanışı …) | herkes okur |
| `sections` | dönem, şube kodu, ad, kredi, AKTS, hoca, gün/saat/derslik, final tarihi ve yeri, LAB/P.S., zorunlu bölümler, ilk/son görülme | herkes okur |
| `quota_snapshots` | şube, bölüm, statü, kontenjan, kayıtlı, ölçüm zamanı | herkes okur |
| `plans` | kullanıcı, dönem, seçili şubeler, güncellenme | yalnızca sahibi |
| `grades` | kullanıcı, bölüm, notlar, müfredat seçimi | yalnızca sahibi; isteğe bağlı (açık rıza) |
| `watches` | kullanıcı, dönem, ders veya şube, tür (`hours`, `quota`), eşik | yalnızca sahibi |
| `notification_settings` | kanal tercihleri, hangi takvim olayları için hatırlatma, tarayıcı bildirimi abonelikleri | yalnızca sahibi |
| `shared_plans` | paylaşım bağlantısı, sahibi, dönem, şubeler | bağlantıyı bilen okur |
| `calendar_feeds` | kullanıcıya özel gizli takvim adresi | yalnızca sahibi |

### Zamanlanmış işler

| İş | Ne zaman | Not |
|---|---|---|
| Akademik takvim okuma | Haftada bir | ~25 sayfa; tarama pencerelerini ve hatırlatmaları günceller. |
| "Saatler açıklandı" yoklaması | Gün/saat bildirim son günü → kayıt açılışı, günde bir | Tek istek; saatler görünürse tam tarama tetiklenir. |
| Ders programı taraması | Kayıt ve ekle-bırak pencerelerinde günde iki kez | Bölümler gruplara bölünür (fonksiyon süre sınırı). Değişiklikler bildirim kuyruğuna düşer. |
| Kontenjan taraması | Kayıt ve ekle-bırak pencerelerinde; yalnızca takip edilen şubeler, 15 dakikada bir | BUIS'e saniyede en fazla 1 istek. |
| Takvim hatırlatmaları | Olaydan önce (ör. bir gün önce, birkaç saat önce) | Öğrencinin seçtiği olaylar için. |
| Ders geçmişi | Bir kez geriye dönük (son 3–4 yıl), sonra her dönemin kayıt penceresi sonunda | |
| Bildirim gönderimi | Kuyruk dolunca | Aynı olay için tekrar göndermez; günlük üst sınır. |

### Takvime ekleme

Her kullanıcıya gizli bir takvim adresi (`…/calendar/<gizli-anahtar>.ics`) verilir:

- **Google Calendar:** "URL ile ekle".
- **iCloud Calendar:** "Takvim aboneliği".

İçerik: haftalık dersler (derslerin başlamasından dönem sonuna tekrarlayan), finaller ve istenirse akademik takvimdeki kayıt olayları. Abonelik olduğu için program değişince takvim kendiliğinden güncellenir. Hesabı olmayanlar için tek seferlik `.ics` indirme de olur. Ders başlangıç/bitiş tarihleri akademik takvimden alınır.

## Aşamalar

Kayıt penceresi 13 Ocak 2027'de açılıyor. Sıra, kayıtta en çok işe yarayanı öne alır.

1. **Veri hattı:** akademik takvim okuma, `sections` tablosu, pencere içi tarama, site veriyi Supabase'den okur, final tarihleri ve sınav çakışması uyarısı, tek seferlik `.ics` indirme.
2. **Hesaplar:** `@std.bogazici.edu.tr` ile giriş; program ve notların hesapla eşitlenmesi (tarayıcıdaki mevcut veri ilk girişte hesaba taşınır); program paylaşma bağlantısı ve ortak boş saatler.
3. **Kontenjan takibi ve bildirimler:** "Kontenjan takibi" sayfası (ders ekle, doluluk ve geçmişi gör, alarm kur); akademik takvim hatırlatmaları; "saatler açıklandı" bildirimi; e-posta ve tarayıcı bildirimi; takvim aboneliği.
4. **Ders geçmişi:** son 3–4 yılın içe aktarılması; ders sayfasında dönem, hoca ve saat geçmişi.
5. **Mezuniyete doğru:** durum kartı, repeat'ten çıkış ve hedef GNO, ders önerileri, simülatör, mezuniyet kontrol listesi.
6. **Asistan:** yönetmelik ve takvim bilgisiyle soru yanıtlama, motor üzerinden öneri, onaylı "şunu yap" komutları.

## Senden gerekecekler

- **E-posta gönderimi:** Resend (ya da benzeri) için ücretsiz bir hesap ve API anahtarı. Supabase'in kendi e-postası saatte birkaç gönderimle sınırlı; giriş bağlantıları ve bildirimler için yetmez. Kendi alan adından göndermek için bir alan adı gerekir.
- **Vercel ayarları:** Supabase adresi ve herkese açık anahtarın Vercel'e ortam değişkeni olarak eklenmesi.
- **Gizlilik metni:** [taslaktaki](gizlilik-metni.md) köşeli parantezli alanların doldurulması ve bir hukukçuya gösterilmesi.

## Açık sorular

- "Saatler açıklandı" yoklaması (kayıt öncesi günde 1 istek) kalsın mı?
- Hangi takvim olayları için varsayılan olarak hatırlatma gitsin; öğrenci listeden mi seçsin?
- Asistan için hangi dil modeli; ücretsiz katmanın veri politikası kabul edilebilir mi?
- Ön koşullar nereden toplanacak?
- Boğaziçi Çim geliştiricisiyle iş birliği için iletişime geçilecek mi? (Toplu öneri sayıları için.)
- Çim'den izin gelmezse Toolbox'ta tek tıklık değerlendirme açılsın mı?
- Akış ve yeni özellik konuşmasından çıkacaklar.
