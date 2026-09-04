import sharp from "sharp";
import { createApp } from "./app.js";
import { readConfig } from "./config.js";

// Render'ın düşük bellekli (512MB) instance'ında libvips'in kendi thread havuzu ve
// disk önbelleği paralel isteklerde belleği taşırıp OOM'a yol açabiliyordu (bkz. scan
// analiz akışındaki 502 hatası). Sıralı istek işlemeyle birlikte bunu da sınırla.
sharp.cache(false);
sharp.concurrency(1);

const config = readConfig();
const { app } = createApp({ config });

app.listen(config.PORT, () => {
  console.log(`Vitrivo API ${config.PUBLIC_BASE_URL} adresinde hazır.`);
});
