package com.algolab.validation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.algolab.model.Api.*;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

public class StrategyValidatorTest {
    private final StrategyValidator validator = new StrategyValidator(List.of("NASDAQ", "NYSE", "NSE"), List.of("1d", "1h"));

    public static StrategyConfig valid() {
        return new StrategyConfig("SMA 20/50", "", "SPY", "NYSE", "1d", "trend_following",
                new ConditionGroup("AND", List.of(new CrossoverCondition("a", new SmaOperand(20.0), new SmaOperand(50.0), "above"))),
                new ConditionGroup("AND", List.of(new CrossoverCondition("b", new SmaOperand(20.0), new SmaOperand(50.0), "below"))),
                new OptionalRule(false, 5.0), new OptionalRule(false, 10.0), new PositionSizing("percent_equity", 100.0), 10000.0, 10.0);
    }

    private Set<String> paths(StrategyConfig c) {
        return validator.validate(c).stream().map(ValidationIssue::path).collect(Collectors.toSet());
    }

    @Test
    void acceptsACompleteStrategy() {
        assertEquals(List.of(), validator.validate(valid()));
    }

    @Test
    void reportsEachProblemAtTheFieldThatCausesIt() {
        StrategyConfig bad = new StrategyConfig(" ", "", "", "XXX", "5m", "other", new ConditionGroup("AND", List.of()),
                new ConditionGroup("AND", List.of(
                        new CrossoverCondition("b", new SmaOperand(50.0), new SmaOperand(20.0), "below"),
                        new RsiCrossCondition("r", 1.5, 150.0, "above"),
                        new CompareCondition("c", new ValueOperand(1.0), "gt", new ValueOperand(2.0)))),
                new OptionalRule(true, 0.0), new OptionalRule(false, 10.0), new PositionSizing("percent_equity", 0.0), 5.0, 2000.0);
        Set<String> p = paths(bad);
        for (String expected : List.of("name", "instrument", "market", "timeframe", "entry.conditions", "exit.conditions.0.fast.period",
                "exit.conditions.1.period", "exit.conditions.1.level", "exit.conditions.2", "stopLoss.percent", "positionSizing.value",
                "initialCapital", "transactionCostBps")) {
            assertTrue(p.contains(expected), "missing issue at " + expected + " in " + p);
        }
    }

    @Test
    void nullNumbersAreReportedNotThrown() {
        StrategyConfig c = new StrategyConfig("n", "", "SPY", "NYSE", "1d", "other",
                new ConditionGroup("AND", List.of(new CompareCondition("z", new SmaOperand(null), "gt", new ValueOperand(1.0)))),
                valid().exit(), new OptionalRule(false, 1.0), new OptionalRule(false, 1.0), new PositionSizing("percent_equity", 100.0), 10000.0, 10.0);
        assertTrue(paths(c).contains("entry.conditions.0.left.period"));
    }

    @Test
    void disabledStopLossIsNotValidated() {
        StrategyConfig c = valid();
        StrategyConfig withStop = new StrategyConfig(c.name(), c.description(), c.instrument(), c.market(), c.timeframe(), c.strategyType(),
                c.entry(), c.exit(), new OptionalRule(false, Double.NaN), c.takeProfit(), c.positionSizing(), c.initialCapital(), c.transactionCostBps());
        assertEquals(List.of(), validator.validate(withStop));
    }
}
