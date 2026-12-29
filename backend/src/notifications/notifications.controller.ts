import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { CurrentUser } from '../auth/decorators';
import type { PublicUser } from '../users/users.service';
import { NotificationsService } from './notifications.service';

class ListDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(50) limit: number = 20;
}

// chaque utilisateur ne voit et ne modifie que SES notifications (l'identifiant vient du token, jamais de l'URL)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: PublicUser, @Query() q: ListDto) {
    return this.notifications.list(user.id, q.limit);
  }

  @Post('read-all')
  @HttpCode(204)
  async readAll(@CurrentUser() user: PublicUser) {
    await this.notifications.markAllRead(user.id);
  }

  @Post(':id/read')
  @HttpCode(204)
  async read(
    @CurrentUser() user: PublicUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    await this.notifications.markRead(user.id, id);
  }
}
