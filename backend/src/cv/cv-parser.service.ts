
import { Injectable, BadRequestException } from '@nestjs/common';

@Injectable()
export class CvParserService {
  parseCv(text: string) {
    if (typeof text !== 'string' || !text.trim()) {
      throw new BadRequestException('CV text is required');
    }

    const supportedSkills = [
      'JavaScript',
      'TypeScript',
      'React',
      'Angular',
      'NestJS',
      'Node.js',
      'HTML',
      'CSS',
      'SQL',
      'Python',
      'Java',
      'Git',
      'PostgreSQL',
      'Supabase',
    ];

    const detectedSkills = supportedSkills.filter((skill) => {
      const escaped = skill.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&',
      );

      const pattern = new RegExp(`\\b${escaped}\\b`, 'i');

      return pattern.test(text);
    });

    return {
      status: 'Processed',
      extractedSkills: detectedSkills,
      wordCount: text.trim().split(/\s+/).length,
      processingMethod: 'Keyword extraction',
      requiresHumanReview: true,
    };
  }
}
