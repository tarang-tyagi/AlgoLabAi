package com.algolab.engine;

import com.algolab.model.Api.SimulationSettings;
import java.util.ArrayList;
import java.util.List;

/**
 * Long-only, one position at a time, whole units for percent-of-equity sizing.
 * Costs per side = notional * (transactionCostBps + slippageBps) / 10000, charged when incurred.
 * Trade prices are the raw fill prices. grossPnl is before costs.
 */
public final class Simulator {
    public record TradeRow(int number, int entryIndex, int exitIndex, double entryPrice, double exitPrice, double quantity,
                           double gross, double costs, double net, double returnPct, String reason) {}

    public record Result(List<TradeRow> trades, double[] equity, int skippedTrades) {}

    public static final String REASON_EXIT = "Exit rule signal";
    public static final String REASON_STOP = "Stop-loss";
    public static final String REASON_TAKE = "Take-profit";
    public static final String REASON_END = "End of test period";

    private Simulator() {}

    private static final class State {
        final String sizingMethod;
        final double sizingValue;
        final double rate;
        double cash;
        double qty;
        double entryPrice;
        double entryCost;
        int entryIndex;
        boolean inPosition;
        int skipped;
        final List<TradeRow> trades = new ArrayList<>();

        State(SimulationSettings s) {
            sizingMethod = s.positionSizing().method();
            sizingValue = s.positionSizing().value();
            rate = (s.transactionCostBps() + s.slippageBps()) / 10_000.0;
            cash = s.initialCapital();
        }

        void open(int index, double price) {
            double quantity;
            if ("percent_equity".equals(sizingMethod)) {
                double requested = Math.floor(cash * sizingValue / 100.0 / price);
                double affordable = Math.floor(cash / (price * (1 + rate)));
                quantity = Math.min(requested, affordable);
                if (quantity < 1) {
                    skipped++;
                    return;
                }
            } else {
                quantity = sizingValue * price * (1 + rate) <= cash ? sizingValue : 0;
                if (quantity <= 0) {
                    skipped++;
                    return;
                }
            }
            entryCost = quantity * price * rate;
            cash -= quantity * price + entryCost;
            qty = quantity;
            entryPrice = price;
            entryIndex = index;
            inPosition = true;
        }

        void close(int index, double price, String reason) {
            double exitCost = qty * price * rate;
            cash += qty * price - exitCost;
            double gross = (price - entryPrice) * qty;
            double costs = entryCost + exitCost;
            double net = gross - costs;
            trades.add(new TradeRow(trades.size() + 1, entryIndex, index, entryPrice, price, qty, gross, costs, net,
                    net / (entryPrice * qty) * 100.0, reason));
            qty = 0;
            inPosition = false;
        }
    }

    public static Result run(List<Bar> bars, boolean[] entrySignal, boolean[] exitSignal,
                             Double stopLossPct, Double takeProfitPct, SimulationSettings settings) {
        int n = bars.size();
        boolean nextOpen = "next_bar_open".equals(settings.executionTiming());
        State st = new State(settings);
        double[] equity = new double[n];
        boolean pendingEntry = false;
        boolean pendingExit = false;

        for (int i = 0; i < n; i++) {
            Bar b = bars.get(i);
            boolean exitedThisBar = false;

            if (nextOpen) {
                if (pendingExit && st.inPosition) {
                    st.close(i, b.open(), REASON_EXIT);
                    exitedThisBar = true;
                }
                pendingExit = false;
                if (pendingEntry && !st.inPosition) st.open(i, b.open());
                pendingEntry = false;
            }

            if (st.inPosition) {
                boolean stopHit = false;
                boolean takeHit = false;
                double stop = 0;
                double take = 0;
                if (stopLossPct != null) {
                    stop = st.entryPrice * (1 - stopLossPct / 100.0);
                    stopHit = b.low() <= stop;
                }
                if (takeProfitPct != null) {
                    take = st.entryPrice * (1 + takeProfitPct / 100.0);
                    takeHit = b.high() >= take;
                }
                if (stopHit) { // the stop wins when both levels are touched in one bar
                    st.close(i, b.open() < stop ? b.open() : stop, REASON_STOP);
                    exitedThisBar = true;
                } else if (takeHit) {
                    st.close(i, b.open() > take ? b.open() : take, REASON_TAKE);
                    exitedThisBar = true;
                }
            }

            boolean lastBar = i == n - 1;
            if (st.inPosition && exitSignal[i]) {
                if (nextOpen) {
                    if (!lastBar) pendingExit = true;
                } else {
                    st.close(i, b.close(), REASON_EXIT);
                    exitedThisBar = true;
                }
            } else if (!st.inPosition && !exitedThisBar && entrySignal[i]) {
                if (nextOpen) {
                    if (!lastBar) pendingEntry = true;
                } else {
                    st.open(i, b.close());
                }
            }

            if (lastBar && st.inPosition) st.close(i, b.close(), REASON_END);
            equity[i] = st.cash + st.qty * b.close();
        }
        return new Result(st.trades, equity, st.skipped);
    }
}
