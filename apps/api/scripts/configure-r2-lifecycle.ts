import { PutBucketLifecycleConfigurationCommand } from "@aws-sdk/client-s3";
import { readConfig } from "../src/config.js";
import { createR2Client } from "../src/services/object-storage.js";

const config = readConfig();
if (!config.R2_BUCKET) throw new Error("R2_BUCKET ayarlanmamış.");
const client = createR2Client(config);
await client.send(new PutBucketLifecycleConfigurationCommand({
  Bucket: config.R2_BUCKET,
  LifecycleConfiguration: {
    Rules: [{
      ID: "delete-expired-user-images",
      Status: "Enabled",
      Filter: { Prefix: "users/" },
      Expiration: { Days: config.DATA_RETENTION_DAYS },
      AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 }
    }]
  }
}));
client.destroy();
console.log(`R2 yaşam döngüsü etkin: users/ altındaki görseller ${config.DATA_RETENTION_DAYS} gün sonra silinecek.`);
