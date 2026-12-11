package com.algolab.ai;

import com.algolab.model.Api.ChatRequest;
import com.algolab.model.Api.ChatResponse;
import com.algolab.model.Api.GenerateDraftResult;
import com.algolab.model.Api.GenerateRequest;
import com.algolab.security.AppPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AiController {
    private final StrategyGenerationService generation;
    private final AssistantService assistant;

    public AiController(StrategyGenerationService generation, AssistantService assistant) {
        this.generation = generation;
        this.assistant = assistant;
    }

    @PostMapping("/api/strategies/generate")
    GenerateDraftResult generate(@AuthenticationPrincipal AppPrincipal p, @RequestBody GenerateRequest body) {
        return generation.generate(p.id(), body == null ? null : body.description());
    }

    @PostMapping("/api/assistant/chat")
    ChatResponse chat(@AuthenticationPrincipal AppPrincipal p, @RequestBody ChatRequest body) {
        return assistant.chat(p.id(), body);
    }
}
