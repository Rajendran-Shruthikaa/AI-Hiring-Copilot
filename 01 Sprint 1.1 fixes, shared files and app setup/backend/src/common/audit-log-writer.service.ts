// AUDIT LOG writer (SYS-02): who did what, and when. Table: audit_logs.
import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { SupabaseService } from '../database-connection/database-connection.service';

// Important actions are saved in the history log (table "audit_logs")
@Injectable()
export class AuditService {
  constructor(
    private readonly supabaseService: SupabaseService,
  ) {}

  // Add one line to the history log
  async log(
    userId: string | null,
    action: string,
    entityType: string,
    entityId: string | null,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    const { error } = await this.supabaseService
      .getAdminClient()
      .from('audit_logs')
      .insert({
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: entityId,
        details,
      });

    if (error) {
      console.error('Audit logging failed:', action, error.code);

      throw new InternalServerErrorException(
        'The action could not be recorded in the audit log',
      );
    }
  }
}
