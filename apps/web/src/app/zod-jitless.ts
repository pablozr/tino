import { z } from "zod";

// O zod testa `new Function` para acelerar a validação. O app desktop proíbe isso (CSP sem 'unsafe-eval')
// e o Chromium registra a violação mesmo com o erro tratado.
z.config({ jitless: true });
