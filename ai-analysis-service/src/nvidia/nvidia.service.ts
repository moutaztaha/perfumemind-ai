import { Injectable } from '@nestjs/common';
import { AiProviderService } from './ai-provider.service';

@Injectable()
export class NvidiaService extends AiProviderService {}
export type NvidiaCompletionOptions = any;
export type NvidiaEmbeddingOptions = any;
