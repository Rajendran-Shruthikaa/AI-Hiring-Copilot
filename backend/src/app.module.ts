import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { PositionsController } from './positions/positions.controller';
import { PositionsService } from './positions/positions.service';
import { SupabaseService } from './supabase/supabase.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard } from './auth/auth.guard';
import { ApplicationsController } from './applications/applications.controller';
import { ApplicationsService } from './applications/applications.service';
import { CvController } from './cv/cv.controller';
import { CvParserService } from './cv/cv-parser.service';
import { CvStorageService } from './cv/cv-storage.service';
import { CvProcessingService } from './cv/cv-processing.service';
import { CvMatchingService } from './cv/cv-matching.service';
import { ScreeningController } from './screening/screening.controller';
import { ScreeningService } from './screening/screening.service';
import { AiController } from './ai/ai.controller';
import { AiService } from './ai/ai.service';

@Module({
  imports: [],
  controllers: [
    AppController,
    PositionsController,
    AuthController,
    ApplicationsController,
    CvController,
    ScreeningController,
    AiController,
  ],
  providers: [
    PositionsService,
    SupabaseService,
    AuthService,
    AuthGuard,
    ApplicationsService,
    CvParserService,
    CvStorageService,
    CvProcessingService,
    CvMatchingService,
    ScreeningService,
    AiService,
  ],
})
export class AppModule {}