package com.algolab.model;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/**
 * Wire types. They mirror src/types/index.ts in the frontend exactly.
 * Numeric inputs are boxed (Double) so that null and fractional values reach the validator,
 * which reports precise messages, instead of failing during JSON binding.
 */
public final class Api {
    private Api() {}

    // ---- Rule operands and conditions ----

    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, include = JsonTypeInfo.As.PROPERTY, property = "kind")
    @JsonSubTypes({
        @JsonSubTypes.Type(value = PriceOperand.class, name = "price"),
        @JsonSubTypes.Type(value = SmaOperand.class, name = "sma"),
        @JsonSubTypes.Type(value = EmaOperand.class, name = "ema"),
        @JsonSubTypes.Type(value = RsiOperand.class, name = "rsi"),
        @JsonSubTypes.Type(value = ValueOperand.class, name = "value")
    })
    public sealed interface Operand permits PriceOperand, SmaOperand, EmaOperand, RsiOperand, ValueOperand {}

    public record PriceOperand(String field) implements Operand {}

    public record SmaOperand(Double period) implements Operand {}

    public record EmaOperand(Double period) implements Operand {}

    public record RsiOperand(Double period) implements Operand {}

    public record ValueOperand(Double value) implements Operand {}

    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, include = JsonTypeInfo.As.PROPERTY, property = "type")
    @JsonSubTypes({
        @JsonSubTypes.Type(value = CompareCondition.class, name = "compare"),
        @JsonSubTypes.Type(value = CrossoverCondition.class, name = "crossover"),
        @JsonSubTypes.Type(value = RsiCrossCondition.class, name = "rsi_threshold_cross")
    })
    public sealed interface Condition permits CompareCondition, CrossoverCondition, RsiCrossCondition {
        String id();
    }

    public record CompareCondition(String id, Operand left, String op, Operand right) implements Condition {}

    public record CrossoverCondition(String id, Operand fast, Operand slow, String direction) implements Condition {}

    public record RsiCrossCondition(String id, Double period, Double level, String direction) implements Condition {}

    public record ConditionGroup(String operator, List<Condition> conditions) {}

    public record OptionalRule(Boolean enabled, Double percent) {}

    public record PositionSizing(String method, Double value) {}

    public record StrategyConfig(
            String name,
            String description,
            String instrument,
            String market,
            String timeframe,
            String strategyType,
            ConditionGroup entry,
            ConditionGroup exit,
            OptionalRule stopLoss,
            OptionalRule takeProfit,
            PositionSizing positionSizing,
            Double initialCapital,
            Double transactionCostBps) {}

    // ---- Strategies ----

    public record StoredStrategy(
            String id, StrategyConfig config, String status, int version,
            String createdAt, String updatedAt, String lastBacktestId) {}

    public record StrategyWrite(StrategyConfig config, String status) {}

    public record ValidateRequest(StrategyConfig config) {}

    public record ValidationIssue(String path, String message) {}

    public record ValidationResult(boolean valid, List<ValidationIssue> issues) {}

    public record GenerateRequest(String description) {}

    public record GenerateDraftResult(StrategyConfig config, String unsupportedReason, List<String> notes, String source) {}

    // ---- Backtests ----

    public record SimulationSettings(
            Double initialCapital, PositionSizing positionSizing, Double transactionCostBps,
            Double slippageBps, String executionTiming, String benchmarkSymbol) {}

    public record BacktestRequest(
            String strategyId, String instrument, String market, String timeframe,
            String startDate, String endDate, SimulationSettings settings) {}

    public record BacktestMetrics(
            Double initialCapital, Double finalEquity, Double grossProfit, Double totalCosts, Double netProfit,
            Double totalReturnPct, Double maxDrawdownPct, Double winRatePct, Integer tradeCount,
            Double profitFactor, Double benchmarkReturnPct) {}

    public record BacktestRun(
            String id, String strategyId, String strategyName, StrategyConfig config, SimulationSettings settings,
            String instrument, String market, String timeframe, String startDate, String endDate,
            String status, String error, String createdAt, String currency, String benchmarkSymbol,
            String dataProvider, String engineVersion, boolean illustrative, BacktestMetrics metrics) {}

    public record Trade(
            String id, int number, String entryDate, String exitDate, String side,
            double entryPrice, double exitPrice, double quantity,
            double grossPnl, double costs, double netPnl, double returnPct, String exitReason) {}

    public record EquityPoint(String date, double equity, Double benchmarkEquity, Double drawdownPct) {}

    // ---- Market data ----

    public record InstrumentInfo(
            String symbol, String name, String market, String currency, String provider,
            List<String> intervals, String coverageStart, String coverageEnd, List<String> qualityWarnings) {}

    public record Candle(String timestamp, double open, double high, double low, double close, Double volume) {}

    public record MarketDataStatus(boolean connected, String provider, String lastSuccessfulFetch, String message) {}

    // ---- Assistant ----

    public record ChatContext(String page, String backtestId, StrategyConfig strategy) {}

    public record ChatRequest(String message, ChatContext context, String conversationId) {}

    public record BacktestPlan(
            StrategyConfig draft, String startDate, String endDate,
            SimulationSettings settings, List<String> assumptions) {}

    public record AssistantAction(String type, StrategyConfig draft, BacktestPlan plan) {
        public AssistantAction(String type, StrategyConfig draft) {
            this(type, draft, null);
        }
    }

    public record ChatResponse(String conversationId, String reply, List<AssistantAction> actions) {}

    // ---- Auth ----

    public record SessionUser(String id, String email, String name) {}

    public record LoginRequest(String email, String password) {}

    public record SignupRequest(String name, String email, String password, Boolean acceptedTerms) {}

    public record ForgotPasswordRequest(String email) {}

    public record ResetPasswordRequest(String token, String password) {}

    // ---- Errors ----

    public record ErrorBody(String message, List<ValidationIssue> issues) {}
}
