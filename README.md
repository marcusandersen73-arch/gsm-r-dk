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

| Tast | Funktion |
|---|---|
| **1** | Ring til DFL'en i din zone. Er der ingen DFL i zonen, ringes der til den DFL, der er online. Er der flere, vælger du én fra en liste. |
| **9** | Indtast tognummer og tryk **E**. Toget tilmeldes med det samme. |
| **0** | Skift zone: tast 2 cifre (fx 07) og tryk **E**. |
| **5** | Opkaldsmenu → *5 Indtast nummer*, *3 Sidst kaldte*, *4 Indgående opkald* |
| **6** eller **E** ved opkald | Svar |
| **9** eller **R** ved opkald | Afvis |
| **0** eller **R** under opkald | Læg på |
| **11** | Lydstyrke (▲/▼, E) |
| **12** | Invertér skærmen |
| **R** | Tilbage til grundbilledet |

På PC kan du også bruge tasterne 0–9, piletasterne, Enter, Backspace og Esc.

DFL kan altid ringe til dig fra sin liste. Har du tastet et tognummer, kan du også ringes op på **2 + tognummer + 01**, fx `20037301`.

### DFL – telefonen

- Telefonen viser de LKF'er, der er i din zone. Tryk **Ring** for at ringe til en af dem.
- Du kan også taste et nummer, fx `20037301`.
- DFL'ens eget nummer er **7 + zone (5 cifre) + 02**, fx `70000702`.

## Sådan virker det

- Hver PC kører programmet selv. Browseren må kun bruge mikrofonen på `localhost` eller på en HTTPS-adresse.
- **Mødesteder:** tre gratis, offentlige MQTT-servere (EMQX, HiveMQ og Mosquitto). Programmet bruger dem alle tre på én gang, så det virker videre, hvis én er nede. Alt, der sendes gennem dem, er krypteret med gruppekoden.
- **Talen** går direkte mellem de to enheder (WebRTC), når det kan lade sig gøre.
- **Reserve:** kommer der ikke en direkte forbindelse inden for 7 sekunder, sendes talen gennem mødestederne i stedet. Lyden er så i telefonkvalitet (8 kHz), og der står "via mødested". Brug gerne headset, så der ikke kommer ekko.

## Kilder

Radioens udseende og funktioner er lavet efter *Train Sim World 4 – DB BR 101 Expert Driver's Manual*, s. 180–213. Det er den tyske Funkwerk MESA 23-radio. Teksterne er oversat til dansk af mig. Det er ikke ordene fra en dansk radio. Numrene følger EIRENE SRS 16.1.0, kapitel 9.

**Ikke fra kilden:**

- Tasterne 1 (ring), 9 (tognummer) og 0 (zone) er lagt sådan efter dit ønske. I manualen er de 1 = primær fjernstyring, 9 = togdata og 0 = menu. Zonen findes heller ikke på den rigtige radio. På den rigtige radio sker det automatisk ud fra hvor toget er.
- Teksterne *„kan ikke nås"*, *„Optaget"*, *„Intet svar"* osv.
- Lydene.
- DFL-telefonens udseende.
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
