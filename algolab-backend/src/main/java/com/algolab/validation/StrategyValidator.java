package com.algolab.validation;

import com.algolab.config.AppProperties;
import com.algolab.model.Api.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Server-side validation. Rules and messages match the frontend (src/utils/validateStrategy.ts) and may be stricter.
 * Issue paths are dot paths such as entry.conditions.0.fast.period.
 */
@Component
public class StrategyValidator {
    public static final Pattern SYMBOL = Pattern.compile("^[A-Z0-9][A-Z0-9.\\-^=]{0,19}$");
    private static final Set<String> TYPES = Set.of("trend_following", "mean_reversion", "momentum", "other");
    private static final Set<String> SIZING = Set.of("percent_equity", "fixed_quantity");
    private static final Set<String> COMPARATORS = Set.of("gt", "gte", "lt", "lte");
    private static final Set<String> DIRECTIONS = Set.of("above", "below");
    private static final Set<String> FIELDS = Set.of("open", "high", "low", "close");
    private static final int MAX_CONDITIONS = 10;

    private final List<String> markets;
    private final List<String> timeframes;

    @Autowired
    public StrategyValidator(AppProperties props) {
        this(props.supportedMarkets(), props.supportedTimeframes());
    }

    public StrategyValidator(List<String> markets, List<String> timeframes) {
        this.markets = markets;
        this.timeframes = timeframes;
    }

    public static boolean inRange(Double v, double min, double max) {
        return v != null && Double.isFinite(v) && v >= min && v <= max;
    }

    static boolean isInt(Double v) {
        return v != null && Double.isFinite(v) && v == Math.floor(v);
    }

    public List<ValidationIssue> validate(StrategyConfig c) {
        List<ValidationIssue> out = new ArrayList<>();
        if (c == null) {
            out.add(new ValidationIssue("config", "A strategy configuration is required."));
            return out;
        }
        String name = c.name() == null ? "" : c.name().trim();
        if (name.isEmpty()) out.add(new ValidationIssue("name", "Enter a strategy name."));
        else if (name.length() > 80) out.add(new ValidationIssue("name", "Use 80 characters or fewer."));
        if (c.description() != null && c.description().length() > 1000) out.add(new ValidationIssue("description", "Use 1000 characters or fewer."));

        String symbol = c.instrument() == null ? "" : c.instrument().trim().toUpperCase();
        if (symbol.isEmpty()) out.add(new ValidationIssue("instrument", "Enter an instrument symbol."));
        else if (!SYMBOL.matcher(symbol).matches()) out.add(new ValidationIssue("instrument", "Use letters, numbers, and . - ^ = only (maximum 20 characters)."));

        if (c.market() == null || c.market().isBlank() || !markets.contains(c.market())) out.add(new ValidationIssue("market", "Select a supported market."));
        if (c.timeframe() == null || c.timeframe().isBlank() || !timeframes.contains(c.timeframe())) out.add(new ValidationIssue("timeframe", "Select a supported timeframe."));
        if (c.strategyType() == null || !TYPES.contains(c.strategyType())) out.add(new ValidationIssue("strategyType", "Select a strategy type."));

        group("entry", "Entry", c.entry(), out);
        group("exit", "Exit", c.exit(), out);

        optional("stopLoss", c.stopLoss(), out);
        optional("takeProfit", c.takeProfit(), out);
        validateSizing("positionSizing", c.positionSizing(), out);
        if (!inRange(c.initialCapital(), 100, 1_000_000_000)) out.add(new ValidationIssue("initialCapital", "Enter an amount between 100 and 1,000,000,000."));
        if (!inRange(c.transactionCostBps(), 0, 1000)) out.add(new ValidationIssue("transactionCostBps", "Enter a value between 0 and 1000 basis points."));
        return out;
    }

    public void validateSizing(String path, PositionSizing s, List<ValidationIssue> out) {
        if (s == null || s.method() == null || !SIZING.contains(s.method())) {
            out.add(new ValidationIssue(path + ".method", "Select a position-sizing method."));
            return;
        }
        if (s.method().equals("percent_equity") && !inRange(s.value(), 1, 100)) {
            out.add(new ValidationIssue(path + ".value", "Enter a percentage between 1 and 100."));
        }
        if (s.method().equals("fixed_quantity") && !(s.value() != null && Double.isFinite(s.value()) && s.value() > 0)) {
            out.add(new ValidationIssue(path + ".value", "Enter a quantity greater than zero."));
        }
    }

    private void optional(String path, OptionalRule r, List<ValidationIssue> out) {
        if (r != null && Boolean.TRUE.equals(r.enabled()) && !inRange(r.percent(), 0.1, 100)) {
            out.add(new ValidationIssue(path + ".percent", "Enter a percentage between 0.1 and 100."));
        }
    }

    private void group(String base, String label, ConditionGroup g, List<ValidationIssue> out) {
        if (g == null || g.conditions() == null || g.conditions().isEmpty()) {
            out.add(new ValidationIssue(base + ".conditions", label + " needs at least one condition."));
            return;
        }
        if (g.operator() == null || !(g.operator().equals("AND") || g.operator().equals("OR"))) {
            out.add(new ValidationIssue(base + ".operator", "Combine conditions with AND or OR."));
        }
        if (g.conditions().size() > MAX_CONDITIONS) {
            out.add(new ValidationIssue(base + ".conditions", label + " allows at most " + MAX_CONDITIONS + " conditions."));
        }
        for (int i = 0; i < g.conditions().size(); i++) {
            condition(base + ".conditions." + i, g.conditions().get(i), out);
        }
    }

    private void operand(String path, Operand o, List<ValidationIssue> out) {
        switch (o) {
            case null -> out.add(new ValidationIssue(path, "Choose a value for this side of the comparison."));
            case PriceOperand p -> {
                if (p.field() == null || !FIELDS.contains(p.field())) out.add(new ValidationIssue(path + ".field", "Choose open, high, low, or close."));
            }
            case SmaOperand s -> period(path, s.period(), 2, 500, out);
            case EmaOperand e -> period(path, e.period(), 2, 500, out);
            case RsiOperand r -> period(path, r.period(), 2, 100, out);
            case ValueOperand v -> {
                if (v.value() == null || !Double.isFinite(v.value())) out.add(new ValidationIssue(path + ".value", "Enter a number."));
            }
        }
    }

    private void period(String path, Double p, int min, int max, List<ValidationIssue> out) {
        if (!(isInt(p) && p >= min && p <= max)) out.add(new ValidationIssue(path + ".period", "Use a whole number from " + min + " to " + max + "."));
    }

    private void condition(String path, Condition c, List<ValidationIssue> out) {
        switch (c) {
            case null -> out.add(new ValidationIssue(path, "This condition is empty."));
            case CompareCondition x -> {
                operand(path + ".left", x.left(), out);
                operand(path + ".right", x.right(), out);
                if (x.op() == null || !COMPARATORS.contains(x.op())) out.add(new ValidationIssue(path + ".op", "Choose a comparison."));
                if (x.left() instanceof ValueOperand && x.right() instanceof ValueOperand) {
                    out.add(new ValidationIssue(path, "Compare an indicator or price against something. Two fixed numbers never change."));
                }
            }
            case CrossoverCondition x -> {
                operand(path + ".fast", x.fast(), out);
                operand(path + ".slow", x.slow(), out);
                if (!isMa(x.fast())) out.add(new ValidationIssue(path + ".fast", "The fast side must be an SMA or EMA."));
                if (!isMa(x.slow())) out.add(new ValidationIssue(path + ".slow", "The slow side must be an SMA or EMA."));
                if (x.direction() == null || !DIRECTIONS.contains(x.direction())) out.add(new ValidationIssue(path + ".direction", "Choose above or below."));
                Double fp = maPeriod(x.fast());
                Double sp = maPeriod(x.slow());
                if (fp != null && sp != null && x.fast().getClass() == x.slow().getClass() && fp >= sp) {
                    out.add(new ValidationIssue(path + ".fast.period", "The fast period must be shorter than the slow period."));
                }
            }
            case RsiCrossCondition x -> {
                period(path, x.period(), 2, 100, out);
                if (!inRange(x.level(), 0, 100)) out.add(new ValidationIssue(path + ".level", "RSI levels run from 0 to 100."));
                if (x.direction() == null || !DIRECTIONS.contains(x.direction())) out.add(new ValidationIssue(path + ".direction", "Choose above or below."));
            }
        }
    }

    private static boolean isMa(Operand o) {
        return o instanceof SmaOperand || o instanceof EmaOperand;
    }

    private static Double maPeriod(Operand o) {
        if (o instanceof SmaOperand s) return s.period();
        if (o instanceof EmaOperand e) return e.period();
        return null;
    }
}
