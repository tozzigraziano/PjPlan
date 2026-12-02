import { z } from 'zod';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
