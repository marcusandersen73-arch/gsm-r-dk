# GSM-R – opkald mellem LKF og DFL

Et lille program til tale mellem rigtige mennesker på forskellige PC'er, også over internettet:

- **LKF** (lokomotivfører) får en GSM-R-radio i førerrummet.
- **DFL** får en almindelig telefon.

Programmet er ikke koblet til noget spil. Det bruges bare ved siden af.

## Sådan kommer du i gang

1. Åbn **https://marcusandersen73-arch.github.io/gsm-r/**. Det virker på PC, telefon og iPad, og der skal ikke installeres noget. På iPad kan du gemme siden via Safari > Del > Føj til hjemmeskærm.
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
| **4** | Indtast tognummer og tryk **✓ (14)**. Toget tilmeldes med det samme. |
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

- Nødopkald (299)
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
