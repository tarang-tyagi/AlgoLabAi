package com.algolab.ai;

import java.util.List;

/** Server-side model access. Keys never leave the server and the model never executes anything. */
public interface LlmClient {
    record Message(String role, String content) {}

    boolean enabled();

    /** Returns the model's text reply. Throws ApiException with a user-safe message on failure. */
    String complete(String system, List<Message> messages, int maxTokens);
}
