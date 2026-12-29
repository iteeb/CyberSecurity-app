import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { MlModule } from './ml/ml.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { UsersModule } from './users/users.module';
import { VulnerabilitiesModule } from './vulnerabilities/vulnerabilities.module';
import { FiguresModule } from './figures/figures.module';
import { SegmentationModule } from './segmentation/segmentation.module';
import { ChatModule } from './chat/chat.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // limite générale : 100 requêtes par minute et par adresse IP
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    // connexion à PostgreSQL (paramètres lus dans .env)
    TypeOrmModule.forRootAsync({
      useFactory: (): TypeOrmModuleOptions => {
        if (
          !process.env.DB_USER ||
          !process.env.DB_PASSWORD ||
          !process.env.DB_NAME
        ) {
          throw new Error(
            'DB_USER, DB_PASSWORD et DB_NAME sont obligatoires dans le fichier .env',
          );
        }
        return {
          type: 'postgres',
          host: process.env.DB_HOST ?? '127.0.0.1',
          port: Number(process.env.DB_PORT ?? 5432),
          username: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
          autoLoadEntities: true,
          // création automatique des tables : développement seulement (DB_SYNC=true)
          synchronize:
            (process.env.DB_SYNC ?? '').trim().toLowerCase() === 'true',
        };
      },
    }),
    UsersModule,
    AuthModule,
    VulnerabilitiesModule,
    MlModule,
    RecommendationsModule,
    FiguresModule,
    SegmentationModule,
    ChatModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
