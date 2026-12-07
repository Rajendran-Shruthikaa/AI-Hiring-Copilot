import { Injectable } from '@nestjs/common';
import {
  createClient,
  SupabaseClient,
} from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config();

@Injectable()
export class SupabaseService {
  private readonly supabaseUrl: string;
  private readonly supabaseKey: string;
  private readonly supabaseSecretKey: string;

  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_KEY;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !key || !secretKey) {
      throw new Error(
        'Supabase environment variables are missing',
      );
    }

    this.supabaseUrl = url;
    this.supabaseKey = key;
    this.supabaseSecretKey = secretKey;
  }

  getClient(accessToken?: string): SupabaseClient {
    return createClient(
      this.supabaseUrl,
      this.supabaseKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          headers: accessToken
            ? { Authorization: `Bearer ${accessToken}` }
            : {},
        },
      },
    );
  }

  getAdminClient(): SupabaseClient {
    return createClient(
      this.supabaseUrl,
      this.supabaseSecretKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );
  }
}