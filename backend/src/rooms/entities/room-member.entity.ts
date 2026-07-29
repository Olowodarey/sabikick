import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Room } from './room.entity';

/** A wallet that has joined a private room. */
@Entity('room_members')
@Index(['address'])
export class RoomMember {
  @PrimaryColumn()
  roomId: string;

  @PrimaryColumn()
  address: string;

  @CreateDateColumn()
  joinedAt: Date;

  @ManyToOne(() => Room, (room) => room.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roomId' })
  room: Room;
}
