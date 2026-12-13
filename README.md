# Serbare de Crăciun — Player MP3

Aplicație web simplă pentru redarea melodiilor la serbarea de Crăciun, cu un tabel cu două coloane: butonul verde **Play** și denumirea **Melodia Nr. X** (editabilă direct în pagină).

## Cum se folosește

1. **Adaugă melodiile**: Copiază fișierele `.mp3` în folderul `Proiect_SerbareCraciun\Melodii\`.
2. **Pornește aplicația**: Dă dublu-click pe `porneste.bat` (sau rulează `node server.js` în acest folder și deschide `http://127.0.0.1:3005` în browser).
3. **Alternativ (fără server)**: Poți deschide direct `index.html` în browser și să apeși **„Alege folderul Melodii”** pentru a selecta folderul cu fișiere `.mp3`.

## Funcționalități

- Detectează automat toate fișierele `.mp3` din folderul `Melodii`.
- Potrivire automată după număr: `1.mp3` devine **Melodia Nr. 1**, `2.mp3` devine **Melodia Nr. 2**, ..., `10.mp3` devine **Melodia Nr. 10**, în ordine crescătoare exactă.
- Afișează un tabel cu 2 coloane: buton verde **▶ Play / ⏸ Pauză** și **Melodia Nr. X** (cu numele fișierului dedesubt).
- Poți redenumi fiecare melodie direct în tabel (numele se salvează local în browser).
- Buton **⏹ Stop** și bară de derulare pentru melodia aflată în redare.
- **Mod serbare**: când o melodie se termină, se oprește automat și pregătește melodia următoare din listă (fără să pornească singură).

## Telecomandă pe telefon (Wi-Fi / Hotspot + cod QR)

Funcționează fără internet, cu telefonul și laptopul conectate la aceeași rețea Wi-Fi (sau cu laptopul conectat la Hotspot-ul telefonului):

1. Conectează telefonul și laptopul la aceeași rețea Wi-Fi sau pornește **Hotspot** pe telefon și conectează laptopul la el.
2. Pornește aplicația pe laptop cu dublu-click pe `porneste.bat` (dacă Windows Firewall întreabă pentru Node.js, apasă **Allow / Permite**).
3. Pe pagina de pe laptop, apasă butonul **„📱 Telecomandă telefon (QR)”** și scanează codul QR cu camera telefonului.
4. Pe telefon apar patru butoane mari, colorate distinct:
   - **▶ PLAY / ⏸ PAUZĂ** (verde) — pornește sau pune pe pauză melodia pregătită; la finalul melodiei, următoarea melodie este selectată automat și pregătită pentru următoarea apăsare.
   - **⏹ STOP** (roșu) — oprește redarea și resetează melodia curentă la început.
   - **⏮ ANTERIOARĂ** (portocaliu) — oprește redarea și revine la melodia anterioară.
   - **⏭ URMĂTOAREA** (albastru) — oprește redarea și selectează melodia următoare.

## Publicare pe Vercel

1. Intră pe [vercel.com](https://vercel.com), apasă **Add New Project** și importă repository-ul `VaidosMihai/Proiect_SerbareCraciun`.
2. Vercel citește automat `vercel.json` (`npm run build` -> folderul `dist/`) — apasă **Deploy**.
3. Ori de câte ori adaugi fișiere `.mp3` în `Melodii/` și faci push pe GitHub (sau le încarci direct din interfața GitHub), Vercel reconstruiește automat site-ul și actualizează lista de melodii.
