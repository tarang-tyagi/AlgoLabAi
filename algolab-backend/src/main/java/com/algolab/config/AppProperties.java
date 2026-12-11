package com.algolab.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "algolab")
public record AppProperties(
        String allowedOrigins,
        String appBaseUrl,
        String csrfCookieDomain,
        String termsVersion,
        String engineVersion,
        List<String> supportedMarkets,
        List<String> supportedTimeframes,
        Mail mail,
        Llm llm,
        MarketData marketData,
        Backtest backtest,
        Google google) {

    public record Mail(boolean enabled, String from, boolean logLinks) {}

    public record Llm(String provider, String apiKey, String model, int dailyMessageLimit) {}

    public record MarketData(String provider, String csvDir) {}

    public record Backtest(int maxCandles) {}

    public record Google(String clientId, String clientSecret, String redirectUri) {}
}
