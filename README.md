# GIFTERRA — Multiplayer Prototype

Prototipe browser yang dapat dimainkan untuk Enchanted Forest. Saat ini ada room multiplayer hingga **4 pemain**, pilihan karakter laki-laki/perempuan, musik ambient santai, kristal yang dapat dikoleksi, serta kontrol keyboard dan HP.

## Menjalankan secara lokal

Perlu Node.js 18 atau lebih baru.

```bash
npm install
npm start
```

Buka `http://localhost:3000`. Untuk mencoba multiplayer, buka URL yang sama di beberapa tab/perangkat pada jaringan yang sama, lalu masukkan kode room yang sama (contoh: `WONDER`). Maksimal empat pemain dapat berada dalam satu room. Untuk perangkat lain di Wi-Fi yang sama, gunakan alamat IP komputer yang menjalankan server, misalnya `http://192.168.1.10:3000`.

## Kontrol

- **PC:** WASD atau tombol panah untuk bergerak, Shift untuk berlari, E untuk mengambil kristal.
- **HP/tablet:** joystick di kiri untuk bergerak, tombol ✦ di kanan untuk mengambil kristal.
- Tombol **♫** menyalakan/mematikan melodi ambient yang dibuat di browser.

## Catatan penting

- Password `7700` pada layar masuk hanya gerbang antarmuka di browser, **bukan autentikasi aman**. Siapa pun yang dapat melihat kode sumber dapat menemukannya. Jangan gunakan ini untuk melindungi data atau akses privat. Perlindungan sungguhan memerlukan verifikasi password di server dan HTTPS.
- Multiplayer berjalan lewat WebSocket pada server Node.js ini. Untuk bermain melalui internet, deploy server ke host yang mendukung WebSocket dan HTTPS/WSS; membuka HTML statis saja tidak menyediakan multiplayer.
- Posisi pemain disinkronkan per room. Progress kristal saat ini hanya tersimpan di browser pemain dan belum disinkronkan antar pemain.
- Musik dibuat secara sintetis dengan Web Audio API, jadi tidak membutuhkan file lagu eksternal. Browser biasanya meminta interaksi pengguna sebelum audio dimainkan.
