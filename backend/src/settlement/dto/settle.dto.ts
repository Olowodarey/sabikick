import { ArrayMinSize, IsArray, IsEthereumAddress } from 'class-validator';

/** Final ranking (best first) used to compute the top-heavy split. */
export class SettleDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsEthereumAddress({ each: true })
  ranked!: string[];
}
