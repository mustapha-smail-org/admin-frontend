// Prints a new ADMIN_TOTP_SECRET and the otpauth:// URI to add to an authenticator app.
import { Secret, TOTP } from "otpauth";

const secret = new Secret({ size: 20 });
console.log(`ADMIN_TOTP_SECRET=${secret.base32}`);
console.log(new TOTP({ issuer: "Paname Spot", label: "admin", secret }).toString());
