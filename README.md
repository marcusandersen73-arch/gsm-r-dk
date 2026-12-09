# GSM-R – opkald mellem LKF og DFL

Et lille program til tale mellem rigtige mennesker på forskellige PC'er, også over internettet:

- **LKF** (lokomotivfører) får en GSM-R-radio i førerrummet.
- **DFL** får en almindelig telefon.
- **Supervisor** kan lytte med, bryde ind, afbryde opkald og se log og zoneoversigt.

Programmet er ikke koblet til noget spil. Det bruges bare ved siden af.

## Sådan kommer du i gang

1. Åbn **https://marcusandersen73-arch.github.io/gsm-r-dk/**. Det virker på PC, telefon og iPad, og der skal ikke installeres noget. På iPad kan du gemme siden via Safari > Del > Føj til hjemmeskærm.
2. Skriv en **gruppekode**. Alle der skal kunne ringe til hinanden, skal bruge den samme kode.
3. Skriv dit navn og vælg **LKF** eller **DFL**. DFL vælger sin **zone** (2 cifre, fx 01) her. LKF vælger zonen inde i radioen med tast **0**.
4. Tryk **Start** og tillad mikrofonen.

### LKF – radioen

Radioen ser ud som den danske GSM-R-radio i førerrummet. Knappernes placering og størrelse er målt på dit foto. Den skaleres, så den passer i vinduet.

- **⛶** øverst til højre giver fuld skærm. På iPhone gør du i stedet sådan: Safari > Del > Føj til hjemmeskærm.
- **☰** viser info, hvem der er online, og *Skift rolle*.
- Skærmen holdes tændt, mens radioen er åben.

| Tast | Funktion |
|---|---|
| **)1(** (øverst) eller **1** | Ring til DFL'en i din zone. Er der ingen DFL i zonen, ringes der til den DFL, der er online. Er der flere, vælger du én fra en liste. |
| **4** | Indtast tognummer og tryk **✓ (14)**. Toget tilmeldes (det tager et par sekunder). Når pilen er vendt, afmelder samme tast. Tognummeret huskes ikke efter afmelding eller genindlæsning. |
| **0** | Skift zone: tast 2 cifre (fx 07) og tryk **✓ (14)**. |
| **5** | Indtast et nummer og ring op |
| **✓ (14)** | OK. Svarer også et opkald. |
| **X (11)** | Tilbage, slet et ciffer. Afviser også et opkald og lægger på. |
| **▲ / ▼** | Lydstyrke (vises med kilen til højre på skærmen) |
| **12** (kile) | Lydstyrke: tryk, brug ▲/▼, og tryk ✓ |
| **13** (sol) | Skift mellem lys og mørk skærm |
| **R** | Tilbage til grundbilledet, eller læg på |

På PC kan du også bruge tasterne 0–9, piletasterne, Enter (✓) og Backspace/Esc (X).

**Dit radionummer:** hver LKF får automatisk et 3-cifret nummer første gang, og det bliver ved med at være det samme på den enhed. Det står på radioen som *LKF 482* (der hvor den rigtige radio viser funktionskoden FK), og andre kan ringe direkte til det. Får to LKF'er samme nummer, får den ene automatisk et nyt.

DFL kan altid ringe til dig fra sin liste. Har du tastet et tognummer, kan du også ringes op på **2 + tognummer + 01**, fx `20037301`.

### DFL har forrang

Ringer DFL til en LKF, der taler med en anden LKF, står der ikke *optaget*. DFL-opkaldet kommer igennem, og LKF-samtalen sættes på hold. Den anden LKF ser *Sat på hold*. Når DFL-opkaldet er slut, fortsætter LKF-samtalen af sig selv (*Samtale genoptaget*). Mens samtalen er på hold, står der *1 opkald på hold* på radioen. Det svarer til GSM-R-prioriteterne (eMLPP), hvor driftsopkald går foran.

### Nødopkald (den røde knap øverst til venstre)

- Der startes et gruppeopkald (gruppe 299) til **alle LKF og DFL i samme zone**. Alle hører nødlyden (sounds/emergency.mp4 fra din video).
- **Kun den, der trykkede, og DFL kan tale.** Alle andre kan kun lytte. Der står *Kun lyt* på deres radio.
- Samtaler i zonen, der er i gang, **sættes på hold**, og deltagerne kommer med i nødopkaldet. Bagefter fortsætter samtalen af sig selv.
- Man kan ikke forlade et nødopkald, man modtager. Det afsluttes af den, der startede det (**0** eller **R**), eller af DFL (*Afslut nødopkald*). Det står i manualen s. 207.
- Skærmen er lavet efter din video: *Nødopkald!*, gruppe og zone, hvem det er fra, og det store nødsymbol.

### DFL – telefonen

DFL har en moderne smartphone med en telefon-app. Den har altid samme størrelse og bliver kun gjort mindre, hvis vinduet er for lille.

- **Kontakter:** lokomotivførerne i din zone og i andre zoner. Tryk på den grønne knap for at ringe.
- **Seneste:** udgående, indgående og ubesvarede opkald. Ubesvarede står med rødt. Tryk for at ringe tilbage.
- **Tastatur:** tast et nummer, fx `20037301` (2 + tognummer + 01).
- **Indgående opkald:** *Besvar* eller *Afvis*.
- **Under en samtale:** *Lyd fra*, *Tastatur* og den røde knap for at lægge på.
- **Nødopkald:** rød skærm med *Afslut nødopkald*.
- DFL'ens eget nummer er **7 + zone (5 cifre) + 02**, fx `70000102`.
- **Køreplansbog:** knappen *📖 Køreplaner* øverst til højre åbner en bog med to sider ad gangen. Side 1 er indholdsfortegnelsen (tryk på et tog for at slå op), og derefter følger køreplanerne side for side. Knappen vises kun, når en supervisor har slået køreplaner til.

## Køreplaner

Køreplaner er **slået fra som standard**. En supervisor slår dem til for alle med knappen *Køreplaner* i supervisor-bjælken.

- **LKF:** Når et tognummer er tilmeldt, kommer køreplanen op som et papir ved siden af radioen (radioen rykker til højre). Den ser ud som en tjenestekøreplan: tognummer, togart, hastighed, stationer med ankomst/afgang og stationskoder. Gennemkørende og tekniske stationer står kun med afgang. Lange køreplaner deles i flere ark. Hastighedsnedsættelser og andre generelle ting står på en gul seddel ved siden af. *Åbn i ny fane* viser samme ark på en side for sig (kan printes).
- **DFL:** samme køreplaner i en bog (se ovenfor).
- **Nye køreplaner** lægges ind i `public/js/timetable.js` (objektet `PLANS`, tognummeret uden foranstillede nuller som nøgle). Hver station er `[navn, kode, ankomst, afgang]`, hvor ankomst er `null` for gennemkørende stationer. Tider skrives `tt:mm` eller `tt:mm½`.
- Der findes foreløbig kun en testplan: tog 42 (IC, MF, 180 km/t, København H – Odense).

## Sådan virker det

- Hver PC kører programmet selv. Browseren må kun bruge mikrofonen på `localhost` eller på en HTTPS-adresse.
- **Mødesteder:** tre gratis, offentlige MQTT-servere (EMQX, HiveMQ og Mosquitto). Programmet bruger dem alle tre på én gang, så det virker videre, hvis én er nede. Alt, der sendes gennem dem, er krypteret med gruppekoden.
- **Talen** går direkte mellem de to enheder (WebRTC), når det kan lade sig gøre.
- **Reserve:** kommer der ikke en direkte forbindelse inden for 7 sekunder, sendes talen gennem mødestederne i stedet. Lyden er så i telefonkvalitet (8 kHz), og der står "via mødested". Brug gerne headset, så der ikke kommer ekko.

## Kilder

Radioens **udseende** er lavet efter dit billede af den danske GSM-R-radio. **Funktionerne** er lavet efter *Train Sim World 4 – DB BR 101 Expert Driver's Manual*, s. 180–213 (Funkwerk MESA 23). Teksterne er oversat til dansk af mig. Det er ikke ordene fra en dansk radio. Numrene følger EIRENE SRS 16.1.0, kapitel 9.

**Ikke fra kilden:**

- Hvad tasterne gør. 1, 4, 0, )1(, ▲▼ og solen (lys/mørk) er sat efter dit ønske. At X betyder tilbage/læg på, ✓ betyder OK, og kilen lydstyrke, er mit gæt ud fra symbolerne.
- Zonen findes ikke på den rigtige radio. Der sker det automatisk ud fra hvor toget er.
- Teksterne *„kan ikke nås"*, *„Optaget"*, *„Intet svar"* osv.
- Lydene. Undtagelsen er opringningslyden, når LKF ringer til DFL: den er din egen optagelse (sounds/ringback-lkf.wav).
- DFL-telefonens udseende: en almindelig smartphone, ikke en kopi af et bestemt mærke.
- Ikonerne er tegnet efter manualens billeder, men er ikke præcise kopier.

## Endnu ikke lavet

- Gruppeopkald
- Zub, højttaler og intercom
- Telefonbog
- Rangierfunk


## Fejlfinding

| Problem | Løsning |
|---|---|
| „Mødesteder: 0 af 3" | Tjek internetforbindelsen. Nogle firma- og skolenet blokerer port 8084, 8884 og 8081. |
| Ingen lyd | Tjek at browseren har lov til at bruge mikrofonen (ikonet i adresselinjen). |
| Kan ikke se hinanden | I skal have præcis den samme gruppekode. |

## Til udvikleren (Marcus)

- Ret koden i `public/`, commit, og kør:

  ```powershell
  node tools/publish.mjs
  ```

  Så får alle den nye udgave på linket inden for et par minutter. Åbne sider opdaterer sig selv, dog aldrig midt i et opkald.
- Uden internetadgang til GitHub kan programmet stadig køres lokalt med **Start GSM-R.bat** (`http://localhost:8090/`).

## Hosting

Siden er helt statisk (tale går via WebRTC, mødested via offentlige MQTT-servere), så den kan ligge hvor som helst på HTTPS.

**GitHub Pages (automatisk):** Gå til *Settings → Pages → Source: GitHub Actions*. Derefter bygger og udgiver `.github/workflows/pages.yml` siden ved hver push til `main`. Adressen er `https://<bruger>.github.io/gsm-r-dk/`.

**Cloudflare Pages:** *Workers & Pages → Create → Pages → Connect to Git* og vælg repoet. Build command: *(tom)*, output directory: `public`. Eller *Upload assets* og træk indholdet af `public/` ind. Med Wrangler: `npx wrangler deploy` (bruger `wrangler.jsonc`).

## Optagelse af opkald

- Den der joiner gruppen først er **vært** (overtages af den næste, hvis værten går). Værten vælger under ☰ en **modtager** blandt dem, der er online. Alle optagelser sendes automatisk til modtageren. Er modtageren ikke online, går de til værten.
- Det er den, der ringer op, der optager (ét opkald = én fil). Ved nødopkald optager den, der trykkede på den røde knap, og får alle talere med.
- Filen sendes automatisk direkte til modtageren (peer-to-peer) og gemmes på modtagerens pc, fx `2026-12-03_19-56-50_opkald_482-DFL01_3s.webm`. Modtageren kan under ☰ vælge en mappe (Chrome/Edge); ellers downloades filerne.
- Er modtageren ikke online, venter filen hos afsenderen og sendes senere. Luk ikke siden, før ventende filer er sendt.
- En rød "Opkald optages"-markering vises for alle. Værten kan slå optagelse til/fra under ☰.
- Filerne ligger kun på modtagerens pc. Vil du have dem i GitHub, lægger modtageren dem selv i et **privat** repo.

### Gem optagelserne i Google Drev med Google-login (klient-ID)

Modtageren logger ind med sin egen Google på siden, og filerne havner i hendes Drev (mappen *GSM-R optagelser*). Der skal bruges et gratis klient-ID:

1. https://console.cloud.google.com → opret et projekt → *Library* → slå **Google Drive API** til.
2. *Google Auth Platform → Branding/Audience*: *External*, og tilføj modtagerens Gmail som *Test user*.
3. *Clients → Create client → Web application*. Skriv sidens adresse (`https://marcusandersen73-arch.github.io`) under *Authorized JavaScript origins*, og kopiér klient-ID'et.
4. På siden: ☰ → *Online drev – Google Drev med Google-login* → indsæt klient-ID'et. Modtageren trykker *Forbind Google Drev* og logger ind.

Loginnet gælder omkring en time ad gangen; udløber det, gemmes filerne som download, indtil modtageren trykker *Forbind igen*. Siden kan kun se de filer, den selv opretter.

### Gem optagelserne direkte i Google Drev (uden Google Cloud)

Ejeren af Drevet laver et lille script i sit eget Drev, og den første i gruppen indsætter scriptets link under ☰. Derefter sender hver optagelse sig selv direkte til mappen *GSM-R optagelser* i ejerens Drev, også selvom ejerens egen pc er slukket.

1. Gå til https://script.google.com, tryk *Nyt projekt*, og slet den kode, der står der.
2. Indsæt:

```js
function child(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var folder = child(DriveApp.getRootFolder(), 'GSM-R optagelser');
  (d.path || []).forEach(function (n) { folder = child(folder, String(n)); }); // gruppekode / session / opkald
  if (d.replace) { var old = folder.getFilesByName(d.name); while (old.hasNext()) old.next().setTrashed(true); }
  folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.data), d.type, d.name));
  return ContentService.createTextOutput('ok');
}
```

3. *Deploy → New deployment → ⚙ Web app*. *Execute as:* **Me**, *Who has access:* **Anyone**. Tryk *Deploy*, giv tilladelse (*Advanced → Go to … (unsafe)*), og kopiér **Web app URL** (ender på `/exec`).
4. På siden: ☰ → *Gem lydfiler som* → *Online drev* → indsæt linket → *Send testfil*. Filen skal dukke op i Drev.

Linket er hemmeligt: del det kun med gruppen. Alle med linket kan lægge filer i mappen. Ændrer du scriptet senere, skal du udgive en ny version: *Deploy → Manage deployments → ✏️ → Version: New version → Deploy*. Så beholder du det samme link.

**Mapper på Drev:** Hver optagelse lægges i *GSM-R optagelser / gruppekode / session / opkald*. Gruppekoden er det, man skriver på startsiden. Sessionen er mappen med tidspunktet, hvor gruppens vært kom ind (fx `2026-12-09 15-10`). Hvert opkald får sin egen mappe (fx `15-32-10 opkald LKF482-DFL01`). Et ældre script uden `path` lægger stadig alt i den ene mappe.
Supervisoren gemmer desuden løbende `opkaldslog.csv` og `zoneoversigt.txt` i sessionens mappe (en fil med samme navn erstattes).

## Supervisor

- På startsiden vælges rollen **Supervisor**. Funktionerne låses op med en kode, som kun Marcus kender. En supervisor får både GSM-R-radioen og telefonen (skifteknapper øverst).
- **Lyt med:** Hvert opkald (og nødopkald) i en hvilken som helst zone ringer ind som et normalt opkald på radioen og telefonen. *Svar* lytter med, *Afvis* springer over. Kommer der flere, står de i kø. Man hører begge sider, og man kan **bryde ind** (tast 0 i radioen, *SET* i telefonen).
- **Et andet opkald imens:** Mens man lytter, vises det næste opkald i køen på skærmen (og i bjælken: *N venter – tag næste*). ✓ tager det, og det man lyttede til, kommer bagerst i køen.
- **Auto nød:** *Auto nød: til* (bjælken) tager nødopkald automatisk. Lytter man til et almindeligt opkald, skiftes der til nødopkaldet, og det andet opkald står i køen.
- **Afbryd opkald:** Supervisoren kan lægge på for et hvilket som helst opkald, også nødopkald.
- **Opkaldslog:** *Opkaldslog* i bjælken viser tid, zone, hvem der ringede til hvem og hvor længe (nødopkald i rødt). Loggen gælder sessionen.
- **Zoner:** *Zoner* viser alle LKF og DFL online, zone for zone, med navn, tognummer og nummer. 📞 betyder, at de er i opkald.
- **Køreplaner:** *Køreplaner: til/fra* slår køreplaner til for alle LKF og DFL.
- Log og zoneoversigt gemmes også på Drev (se *Mapper på Drev*).
- Den der ringer op (eller trykker den røde nødknap), sender lyden til supervisoren, så opkaldet skal have en åben side. **Bemærk:** siden kører i brugerens egen browser, så koden holder kun almindelige brugere ude og er ikke en rigtig sikkerhed.
