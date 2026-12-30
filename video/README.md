# Video de A1Click - Barberías

Video vertical (1080 x 1920, unos 80 s) hecho con [Remotion](https://www.remotion.dev). Cada escena es código React; las pantallas son grabaciones reales de la app en modo demo (`public/clips`), y la voz es en español de Argentina (`public/voz`), con subtítulos sincronizados.

```
cd video
npm install
npm run studio   # vista previa en el navegador
npm run render   # exporta out/demo.mp4
```

- **Textos de la voz:** `guion.json`. Si cambiás uno, regenerá la voz (necesita Python y `pip install edge-tts`):
  ```
  python -m edge_tts --voice es-AR-TomasNeural --rate=+6% --text "..." --write-media public/voz/<escena>.mp3 --write-subtitles out/<escena>.srt
  ```
  y actualizá la duración y los subtítulos de esa escena en `src/voz.json`. Cada escena dura lo que dura su voz.
- **Títulos, WhatsApp del cierre y animaciones:** `src/Demo.jsx` (`WHATSAPP` arriba de todo; el logo animado es `A1Logo`).
