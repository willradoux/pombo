import { Body, Controller, Headers, Post } from '@nestjs/common';
import { z } from 'zod';
import { ApiKeysService } from './api-keys.service';
const schema = z.object({
  name: z.string().trim().min(1).max(80),
  senders: z.array(z.string().email()).min(1).max(10),
});
type CreateApiKey = z.infer<typeof schema>;

@Controller('admin/api-keys')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}
  @Post()
  create(
    @Headers('x-admin-key') key: string | undefined,
    @Body({ schema }) input: CreateApiKey,
  ) {
    return this.keys.create(key, input);
  }
}
