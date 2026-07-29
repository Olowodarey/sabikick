import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

/**
 * Database connection (Postgres via TypeORM). `autoLoadEntities` picks up every
 * entity registered by a feature module's `TypeOrmModule.forFeature([...])`, so
 * there's no central entity list to keep in sync.
 *
 * `synchronize` auto-creates/updates tables from the entities — convenient in
 * dev, unsafe in prod. It's on unless NODE_ENV=production (override with
 * DB_SYNCHRONIZE=true|false).
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        url: process.env.DATABASE_URL,
        autoLoadEntities: true,
        synchronize: process.env.DB_SYNCHRONIZE
          ? process.env.DB_SYNCHRONIZE === 'true'
          : process.env.NODE_ENV !== 'production',
      }),
    }),
  ],
})
export class DatabaseModule {}
