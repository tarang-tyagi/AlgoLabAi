package com.algolab.ai;

import com.algolab.web.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;

/** Calls the Google Gemini Interactions API. The API key stays strictly on the server. */
public class GeminiLlmClient implements LlmClient {
    private static final Logger log = LoggerFactory.getLogger(GeminiLlmClient.class);
    static final URI INTERACTIONS_ENDPOINT = URI.create("https://generativelanguage.googleapis.com/v1beta/interactions");

    private final String apiKey;
    private final String model;
    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public GeminiLlmClient(String apiKey, String model, ObjectMapper mapper) {
        this.apiKey = apiKey;
        this.model = model;
        this.mapper = mapper;
    }

    @Override
    public boolean enabled() {
        return true;
    }

    static Map<String, Object> buildRequestBody(String model, String system, List<Message> messages, int maxTokens) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        if (system != null && !system.isBlank()) {
            body.put("system_instruction", system);
        }
        List<Map<String, Object>> input = messages.stream()
                .map(m -> Map.<String, Object>of(
                        "type", "assistant".equalsIgnoreCase(m.role()) ? "model_output" : "user_input",
                        "content", List.of(Map.of("type", "text", "text", m.content()))))
                .toList();
        body.put("input", input);
        body.put("store", false);
        body.put("generation_config", Map.of("max_output_tokens", maxTokens));
        return body;
    }

    static String extractReply(JsonNode root) {
        String status = root.path("status").asText("");
        if ("failed".equals(status) || "cancelled".equals(status)) {
            String errMsg = root.path("error").path("message").asText("");
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    errMsg.isBlank() ? "The AI request did not complete (status: " + status + ")." : "Gemini API error: " + errMsg);
        }

        StringBuilder text = new StringBuilder();
        JsonNode steps = root.path("steps");
        if (steps.isArray()) {
            for (JsonNode step : steps) {
                if (!"model_output".equals(step.path("type").asText())) continue;
                JsonNode content = step.path("content");
                if (content.isArray()) {
                    for (JsonNode item : content) {
                        if ("text".equals(item.path("type").asText()) && item.hasNonNull("text")) {
                            text.append(item.path("text").asText());
                        }
                    }
                }
            }
        }
        if (text.isEmpty()) {
            JsonNode outputs = root.path("outputs");
            if (outputs.isArray()) {
                for (JsonNode out : outputs) {
                    if ("text".equals(out.path("type").asText()) && out.hasNonNull("text")) {
                        text.append(out.path("text").asText());
                    }
                }
            }
        }
        if (text.isEmpty()) throw new ApiException(HttpStatus.BAD_GATEWAY, "The AI service returned an empty reply.");
        return text.toString();
    }

    @Override
    public String complete(String system, List<Message> messages, int maxTokens) {
        Map<String, Object> body = buildRequestBody(model, system, messages, maxTokens);

        try {
            HttpRequest request = HttpRequest.newBuilder(INTERACTIONS_ENDPOINT)
                    .timeout(Duration.ofSeconds(60))
                    .header("content-type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 429) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Gemini API rate limit reached. Wait a moment and try again.");
            }
            if (response.statusCode() == 400 || response.statusCode() == 401 || response.statusCode() == 403 || response.statusCode() == 404) {
                String detail = "";
                try {
                    detail = mapper.readTree(response.body()).path("error").path("message").asText("");
                } catch (Exception ignored) {
                    // ignore parse error
                }
                log.warn("Gemini API rejected request (model={}, status={}): {}", model, response.statusCode(), detail);
                String userMsg = detail.isBlank()
                        ? "The Gemini API key or model configuration was rejected. Check LLM_API_KEY and LLM_MODEL."
                        : "Gemini API rejected the request: " + detail;
                throw new ApiException(HttpStatus.BAD_GATEWAY, userMsg);
            }
            if (response.statusCode() != 200) {
                log.warn("Gemini API returned status {}", response.statusCode());
                throw new ApiException(HttpStatus.BAD_GATEWAY, "The AI service returned an error. Try again later.");
            }
            return extractReply(mapper.readTree(response.body()));
        } catch (ApiException e) {
            throw e;
        } catch (IOException e) {
            log.warn("Gemini API call failed: {}", e.getClass().getSimpleName());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "The AI service could not be reached. Try again later.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(HttpStatus.BAD_GATEWAY, "The AI request was interrupted.");
        }
    }
}
