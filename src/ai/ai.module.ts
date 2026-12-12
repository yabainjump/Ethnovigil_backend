import{Module}from'@nestjs/common';import{AuthModule}from'../auth/auth.module.js';import{AiController}from'./ai.controller.js';import{AiService}from'./ai.service.js';
import{AiExtractionController}from'./ai-extraction.controller.js';
import{AiExtractionService}from'./ai-extraction.service.js';
@Module({imports:[AuthModule],controllers:[AiController,AiExtractionController],providers:[AiService,AiExtractionService]})export class AiModule{}
