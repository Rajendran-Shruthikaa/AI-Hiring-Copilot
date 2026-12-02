import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { PositionsController } from './positions/positions.controller';
import { PositionsService } from './positions/positions.service';

@Module({
  imports: [],
  controllers: [
    AppController,
    PositionsController,
  ],
  providers: [
    PositionsService,
  ],
})
export class AppModule {}
