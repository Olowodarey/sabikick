import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { RoomMember } from './room-member.entity';
import { RoomInvite } from './room-invite.entity';

/**
 * A private friend league. `id` is the short shareable invite code. Rooms are
 * walled off from the global ranking — their boards are room-local only.
 */
@Entity('rooms')
export class Room {
  /** Short invite code. */
  @PrimaryColumn()
  id: string;

  @Column()
  name: string;

  /** FIVE_ASIDE | CLASSIC */
  @Column()
  format: string;

  @Column()
  ownerAddress: string;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => RoomMember, (member) => member.room)
  members: RoomMember[];

  @OneToMany(() => RoomInvite, (invite) => invite.room)
  invites: RoomInvite[];
}
