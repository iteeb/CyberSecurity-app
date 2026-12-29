import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { ChatService } from './chat.service';

class ChatDto {
  @IsString() @MinLength(2) @MaxLength(500) question!: string;
}

// accessible à tout utilisateur connecté (le garde global exige un token)
@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  // 10 questions par minute : le modèle de langage est lent et coûteux
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  ask(@Body() dto: ChatDto) {
    return this.chat.ask(dto.question.trim());
  }
}
