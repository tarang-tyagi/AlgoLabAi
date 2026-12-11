package com.algolab.ai;

import com.algolab.config.AppProperties;
import com.algolab.web.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;

@Configuration
public class LlmConfig {
    @Bean
    LlmClient llmClient(AppProperties props, ObjectMapper mapper) {
        String key = props.llm().apiKey();
        if (key == null || key.isBlank()) {
            return new LlmClient() {
                @Override
                public boolean enabled() {
                    return false;
                }

                @Override
                public String complete(String system, List<Message> messages, int maxTokens) {
                    throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI features are not configured on this server.");
                }
            };
        }
        String provider = props.llm().provider() == null ? "gemini" : props.llm().provider().trim().toLowerCase(Locale.ROOT);
        String model = props.llm().model();
        if ("anthropic".equals(provider)) {
            return new AnthropicLlmClient(key, model == null || model.isBlank() ? "claude-sonnet-5-5" : model, mapper);
        }
        return new GeminiLlmClient(key, model == null || model.isBlank() ? "gemini-3.5-flash-lite" : model, mapper);
    }
}
