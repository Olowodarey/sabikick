import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Room } from './room.entity';

/**
 * A pending/answered invite to a private room. The invitee accepts (becomes a
 * member) or rejects. Rooms are invite-only — non-members/non-invitees can't
 * see them.
 */
@Entity('room_invites')
@Index(['inviteeAddress', 'status'])
export class RoomInvite {
  @PrimaryColumn()
  roomId: string;

  @PrimaryColumn()
  inviteeAddress: string;

  /** PENDING | ACCEPTED | REJECTED */
  @Column({ default: 'PENDING' })
  status: string;

  @Column()
  invitedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Room, (room) => room.invites, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roomId' })
  room: Room;
}
