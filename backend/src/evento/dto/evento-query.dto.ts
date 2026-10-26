import { IsDateString, IsOptional } from 'class-validator';

export class EventoQueryDto {
  @IsOptional() @IsDateString()
  desde?: string;

  @IsOptional() @IsDateString()
  hasta?: string;
}
