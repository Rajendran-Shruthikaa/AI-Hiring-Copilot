
import { Injectable, BadRequestException } from '@nestjs/common';

interface Position {
  id: number;
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

@Injectable()
export class PositionsService {
  private positions: Position[] = [];

  createPosition(title: string, description: string) {
    if (
      typeof title !== 'string' ||
      typeof description !== 'string' ||
      !title.trim() ||
      !description.trim()
    ) {
      throw new BadRequestException(
        'Job title and description are required',
      );
    }

    const position: Position = {
      id: this.positions.length + 1,
      title: title.trim(),
      description: description.trim(),
      status: 'Draft',
      createdAt: new Date().toISOString(),
    };

    this.positions.push(position);

    return position;
  }

  getAllPositions() {
    return this.positions;
  }
}
