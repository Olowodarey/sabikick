import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { Room } from './entities/room.entity';
import { RoomMember } from './entities/room-member.entity';
import { RoomInvite } from './entities/room-invite.entity';
import { Profile } from '../profile/profile.entity';
import { FantasyModule } from '../fantasy/fantasy.module';

/** Private friend leagues. Reuses the fantasy engine (FantasyService) + store
 *  for room-local scoring; never feeds the global General ranking. */
@Module({
  imports: [
    TypeOrmModule.forFeature([Room, RoomMember, RoomInvite, Profile]),
    FantasyModule,
  ],
  controllers: [RoomsController],
  providers: [RoomsService],
})
export class RoomsModule {}
