import { createApp } from "./app.js";
import { readConfig } from "./config.js";

const config = readConfig();
const { app } = createApp({ config });

app.listen(config.PORT, () => {
  console.log(`AI Foto API ${config.PUBLIC_BASE_URL} adresinde hazır.`);
});

