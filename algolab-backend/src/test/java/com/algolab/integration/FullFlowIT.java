package com.algolab.integration;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.algolab.model.Api.*;
import com.algolab.validation.StrategyValidatorTest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Full flow against a real PostgreSQL (Testcontainers) and synthetic CSV data. Requires Docker. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class FullFlowIT {
    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws IOException {
        Path dir = Files.createTempDirectory("algolab-test-data");
        Files.writeString(dir.resolve("instruments.csv"), "symbol,name,market,currency\nSYN1,Synthetic test series,NASDAQ,USD\n");
        StringBuilder csv = new StringBuilder("timestamp,open,high,low,close,volume\n");
        LocalDate day = LocalDate.parse("2022-01-03");
        for (int i = 0; i < 400; i++) {
            double close = 100 + 10 * Math.sin(i / 10.0) + i * 0.05;
            csv.append(day).append(',').append(close).append(',').append(close + 1).append(',').append(close - 1).append(',').append(close).append(",1000\n");
            day = day.plusDays(1);
        }
        Files.writeString(dir.resolve("SYN1_1d.csv"), csv.toString());
        registry.add("algolab.market-data.csv-dir", dir::toString);
        registry.add("server.servlet.session.cookie.secure", () -> "false");
        registry.add("algolab.llm.api-key", () -> "");
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;

    private String body(Object o) throws Exception {
        return mapper.writeValueAsString(o);
    }

    private MockHttpSession signup(String email) throws Exception {
        MvcResult r = mvc.perform(post("/api/auth/signup").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(body(new SignupRequest("Test User", email, "correct-horse-1", true))))
                .andExpect(status().isOk()).andReturn();
        return (MockHttpSession) r.getRequest().getSession(false);
    }

    private String id(MvcResult r) throws Exception {
        return mapper.readTree(r.getResponse().getContentAsString()).get("id").asText();
    }

    @Test
    void signUpGenerateApproveBacktestAndReadResults() throws Exception {
        String email = "user-" + UUID.randomUUID() + "@example.test";
        mvc.perform(get("/api/strategies")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/strategies/validate").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden()); // no CSRF token

        MockHttpSession session = signup(email);
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email));

        StrategyConfig config = StrategyValidatorTest.valid();
        mvc.perform(post("/api/strategies/validate").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body(new ValidateRequest(config))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(true));

        // An invalid configuration can be saved as a draft but never as approved.
        StrategyConfig invalid = new StrategyConfig("", "", "", "NYSE", "1d", "other", new ConditionGroup("AND", List.of()), config.exit(),
                config.stopLoss(), config.takeProfit(), config.positionSizing(), 10000.0, 10.0);
        mvc.perform(post("/api/strategies").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body(new StrategyWrite(invalid, "approved"))))
                .andExpect(status().isUnprocessableEntity());

        MvcResult review = mvc.perform(post("/api/strategies").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(body(new StrategyWrite(config, "needs_review")))).andExpect(status().isOk()).andReturn();
        BacktestRequest request = new BacktestRequest(id(review), "SYN1", "NASDAQ", "1d", "2022-02-01", "2023-01-31",
                new SimulationSettings(10000.0, new PositionSizing("percent_equity", 100.0), 10.0, 5.0, "next_bar_open", null));
        mvc.perform(post("/api/backtests").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body(request)))
                .andExpect(status().isUnprocessableEntity()); // not approved

        MvcResult approved = mvc.perform(post("/api/strategies").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(body(new StrategyWrite(config, "approved")))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("approved")).andReturn();
        BacktestRequest ok = new BacktestRequest(id(approved), "SYN1", "NASDAQ", "1d", "2022-02-01", "2023-01-31", request.settings());
        MvcResult run = mvc.perform(post("/api/backtests").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body(ok)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("completed")).andExpect(jsonPath("$.illustrative").value(false))
                .andExpect(jsonPath("$.metrics.tradeCount").isNumber()).andExpect(jsonPath("$.engineVersion").isNotEmpty()).andReturn();
        String runId = id(run);

        mvc.perform(get("/api/backtests/" + runId + "/trades").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$").isArray());
        mvc.perform(get("/api/backtests/" + runId + "/equity-curve").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$[0].equity").isNumber());
        mvc.perform(get("/api/backtests").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(runId));

        // Another user cannot see this run or strategy.
        MockHttpSession other = signup("other-" + UUID.randomUUID() + "@example.test");
        mvc.perform(get("/api/backtests/" + runId).session(other)).andExpect(status().isNotFound());
        mvc.perform(get("/api/strategies/" + id(approved)).session(other)).andExpect(status().isNotFound());

        // Market data comes from the loaded files, and AI is honestly unavailable without a key.
        mvc.perform(get("/api/market-data/status").session(session)).andExpect(jsonPath("$.connected").value(true));
        mvc.perform(get("/api/market-data/candles").param("symbol", "SYN1").param("interval", "1d").param("limit", "5").session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5));
        mvc.perform(post("/api/strategies/generate").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body(new GenerateRequest("buy when sma crosses"))))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void wrongPasswordIsRejectedWithAGenericMessage() throws Exception {
        String email = "login-" + UUID.randomUUID() + "@example.test";
        signup(email);
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body(new LoginRequest(email, "wrong-password-1"))))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.message").value("Incorrect email or password."));
    }
}
