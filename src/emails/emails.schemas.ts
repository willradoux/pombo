import { z } from 'zod';
export const sendEmailSchema = z
  .object({
    from: z.string().email().max(320),
    to: z.array(z.string().email().max(320)).min(1).max(10),
    subject: z.string().trim().min(1).max(200),
    text: z.string().max(20000).optional(),
    html: z.string().max(20000).optional(),
  })
  .refine((v) => !!(v.text || v.html), { message: 'Provide text or html' });
export type SendEmail = z.infer<typeof sendEmailSchema>;
