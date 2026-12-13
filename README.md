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

## Publicare pe Vercel

1. Intră pe [vercel.com](https://vercel.com), apasă **Add New Project** și importă repository-ul `VaidosMihai/Proiect_SerbareCraciun`.
2. Vercel citește automat `vercel.json` (`npm run build` -> folderul `dist/`) — apasă **Deploy**.
3. Ori de câte ori adaugi fișiere `.mp3` în `Melodii/` și faci push pe GitHub (sau le încarci direct din interfața GitHub), Vercel reconstruiește automat site-ul și actualizează lista de melodii.
