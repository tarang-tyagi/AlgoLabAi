package com.algolab.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.algolab.ai.LlmClient.Message;
import com.algolab.web.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class GeminiLlmClientTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void buildsInteractionsApiPayloadWithoutUnsupportedSamplingParams() throws Exception {
        Map<String, Object> body = GeminiLlmClient.buildRequestBody(
                "gemini-3.5-flash-lite",
                "Be concise.",
                List.of(
                        new Message("user", "Hello"),
                        new Message("assistant", "Hi there"),
                        new Message("user", "Explain RSI")
                ),
                1200);

        JsonNode json = mapper.valueToTree(body);
        assertEquals("gemini-3.5-flash-lite", json.path("model").asText());
        assertEquals("Be concise.", json.path("system_instruction").asText());
        assertFalse(json.path("store").asBoolean(true));
        assertEquals(1200, json.path("generation_config").path("max_output_tokens").asInt());
        assertTrue(json.path("generation_config").path("temperature").isMissingNode());

        JsonNode input = json.path("input");
        assertEquals(3, input.size());
        assertEquals("user_input", input.get(0).path("type").asText());
        assertEquals("model_output", input.get(1).path("type").asText());
        assertEquals("user_input", input.get(2).path("type").asText());
        assertEquals("Explain RSI", input.get(2).path("content").get(0).path("text").asText());
    }

    @Test
    void extractsModelOutputFromStepsIgnoringThoughts() throws Exception {
        String payload = """
                {
                  "id": "int_123",
                  "status": "completed",
                  "steps": [
                    {
                      "type": "thought",
                      "content": [{"type": "thought", "text": "Internal reasoning"}]
                    },
                    {
                      "type": "model_output",
                      "content": [{"type": "text", "text": "RSI measures momentum."}]
                    }
                  ]
                }
                """;
        assertEquals("RSI measures momentum.", GeminiLlmClient.extractReply(mapper.readTree(payload)));
    }

    @Test
    void throwsOnFailedStatusOrEmptyOutput() throws Exception {
        String failed = """
                {
                  "status": "failed",
                  "error": {"message": "Model not supported for this key"}
                }
                """;
        ApiException ex = assertThrows(ApiException.class, () -> GeminiLlmClient.extractReply(mapper.readTree(failed)));
        assertTrue(ex.getMessage().contains("Model not supported for this key"));

        String empty = """
                {
                  "status": "completed",
                  "steps": []
                }
                """;
        assertThrows(ApiException.class, () -> GeminiLlmClient.extractReply(mapper.readTree(empty)));
    }
}
