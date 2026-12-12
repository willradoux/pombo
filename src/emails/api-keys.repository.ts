import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class ApiKeysRepository {
  constructor(private readonly db: DatabaseService) {}
  async create(id: string, name: string, hash: string, senders: string[]) {
    await this.db.query(
      'INSERT INTO "ApiKey"(id,name,hash,senders) VALUES($1,$2,$3,$4)',
      [id, name, hash, senders],
    );
  }
}
